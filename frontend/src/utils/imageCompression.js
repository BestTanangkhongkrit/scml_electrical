export const DEFAULT_MAX_DIMENSION = 1280
export const DEFAULT_JPEG_QUALITY = 0.76
export const SECONDARY_JPEG_QUALITY = 0.62
export const TARGET_SOFT_MAX_BYTES = 450 * 1024
export const MAX_RAW_INPUT_BYTES = 40 * 1024 * 1024

const NON_IMAGE_EXTENSIONS = /\.(pdf|docx?|xlsx?|pptx?|txt|csv|zip|rar|7z|mp4|mov|avi|mp3|wav)$/i
const KNOWN_IMAGE_EXTENSIONS = /\.(jpg|jpeg|png|webp|heic|heif|jfif|avif|bmp|gif)$/i

export function formatBytes(bytes) {
  const value = Number(bytes) || 0
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`
  return `${(value / (1024 * 1024)).toFixed(1)} MB`
}

export function isCandidateImageFile(file) {
  if (!file) return false
  const lowerName = String(file.name || '').toLowerCase()
  const lowerType = String(file.type || '').toLowerCase()

  if (lowerType.includes('svg') || lowerName.endsWith('.svg')) {
    return false
  }
  if (NON_IMAGE_EXTENSIONS.test(lowerName)) {
    return false
  }
  if (lowerType.startsWith('image/')) {
    return true
  }
  if (KNOWN_IMAGE_EXTENSIONS.test(lowerName)) {
    return true
  }
  // Some Android camera intents omit file.type and extension on captured photo files
  return lowerType === '' && !lowerName.includes('.') && file.size > 0
}

export function computeResizedDimensions(width, height, maxDimension = DEFAULT_MAX_DIMENSION) {
  const safeW = Math.max(1, Number(width) || 1)
  const safeH = Math.max(1, Number(height) || 1)
  const maxSide = Math.max(safeW, safeH)
  if (maxSide <= maxDimension) {
    return { width: safeW, height: safeH, resized: false }
  }
  const scale = maxDimension / maxSide
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
    resized: true
  }
}

function buildCompressedFilename(originalName) {
  const raw = String(originalName || '').trim()
  const base = raw ? raw.replace(/\.[^.]+$/, '') : ''
  const safeBase = base || `photo-${Date.now()}`
  return `${safeBase}.jpg`
}

function canvasToJpegBlob(canvas, quality) {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) return resolve(blob)
          reject(new Error('ไม่สามารถบีบอัดไฟล์รูปภาพได้'))
        },
        'image/jpeg',
        quality
      )
      return
    }
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      const parts = dataUrl.split(',')
      const bin = atob(parts[1] || '')
      const bytes = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
      resolve(new Blob([bytes], { type: 'image/jpeg' }))
    } catch (err) {
      reject(err)
    }
  })
}

async function loadDrawableSource(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close?.()
      }
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return await new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: () => URL.revokeObjectURL(objectUrl)
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพนี้ได้'))
    }
    img.src = objectUrl
  })
}

/**
 * Downscale and JPEG-compress a captured/uploaded image in-browser so Azure Blob Storage
 * and mobile uploads remain fast and compact while keeping inspection details clear.
 */
export async function compressImageFile(
  file,
  {
    maxDimension = DEFAULT_MAX_DIMENSION,
    quality = DEFAULT_JPEG_QUALITY,
    secondaryQuality = SECONDARY_JPEG_QUALITY,
    softMaxBytes = TARGET_SOFT_MAX_BYTES
  } = {}
) {
  if (!file || typeof document === 'undefined') {
    return file
  }

  let drawable
  try {
    drawable = await loadDrawableSource(file)
    const { width: targetW, height: targetH, resized } = computeResizedDimensions(
      drawable.width,
      drawable.height,
      maxDimension
    )

    // Already small JPEG/WEBP within dimensions — preserve original without double-encoding
    const lowerType = String(file.type || '').toLowerCase()
    const isAlreadyCompactFormat = lowerType === 'image/jpeg' || lowerType === 'image/webp'
    if (!resized && isAlreadyCompactFormat && file.size > 0 && file.size <= 160 * 1024) {
      return file
    }

    const canvas = document.createElement('canvas')
    canvas.width = targetW
    canvas.height = targetH
    const ctx = canvas.getContext('2d')
    if (!ctx) return file

    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, targetW, targetH)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(drawable.source, 0, 0, targetW, targetH)

    let blob = await canvasToJpegBlob(canvas, quality)
    if (blob.size > softMaxBytes && secondaryQuality < quality) {
      const smallerBlob = await canvasToJpegBlob(canvas, secondaryQuality)
      if (smallerBlob.size < blob.size) {
        blob = smallerBlob
      }
    }

    // Only keep compressed result if smaller OR dimensions were reduced / converted from heavy PNG/extensionless camera file
    if (!resized && file.size > 0 && blob.size >= file.size && isAlreadyCompactFormat) {
      return file
    }

    const outName = buildCompressedFilename(file.name)
    return new File([blob], outName, {
      type: 'image/jpeg',
      lastModified: file.lastModified || Date.now()
    })
  } finally {
    drawable?.cleanup?.()
  }
}
