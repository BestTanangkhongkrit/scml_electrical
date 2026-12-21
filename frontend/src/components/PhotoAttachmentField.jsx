import { useState } from 'react'
import toast from 'react-hot-toast'
import { resolveAssetUrl } from '../utils/api'
import {
  compressImageFile,
  formatBytes,
  isCandidateImageFile,
  MAX_RAW_INPUT_BYTES
} from '../utils/imageCompression'
import { Camera, CameraOff, Upload, XCircle, Loader2 } from 'lucide-react'

export const MAX_UPLOAD_PHOTOS = 5
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024

export function filterValidImageFiles(fileList, currentTotal, maxPhotos = MAX_UPLOAD_PHOTOS) {
  const selected = Array.from(fileList || [])
  if (selected.length === 0) return []

  const remaining = maxPhotos - currentTotal
  if (remaining <= 0) {
    toast.error(`แนบรูปภาพได้สูงสุด ${maxPhotos} ภาพ`)
    return []
  }

  const valid = []
  for (const file of selected) {
    if (!file || file.size === 0) {
      toast.error('ไม่พบข้อมูลรูปภาพที่เลือก กรุณาลองถ่ายหรือเลือกใหม่อีกครั้ง')
      continue
    }
    if (!isCandidateImageFile(file)) {
      toast.error(`ไฟล์ "${file.name || 'ไม่ทราบชื่อ'}" ไม่รองรับ กรุณาเลือกไฟล์รูปภาพ (jpg, png, webp, heic)`)
      continue
    }
    if (file.size > MAX_RAW_INPUT_BYTES) {
      toast.error(`ไฟล์ "${file.name || 'รูปภาพ'}" มีขนาดใหญ่เกินไป (เกิน 40MB)`)
      continue
    }
    valid.push(file)
  }

  if (valid.length === 0) return []
  if (valid.length > remaining) {
    toast.error(`เลือกรูปเพิ่มเติมได้อีก ${remaining} ภาพ (สูงสุด ${maxPhotos} ภาพ)`)
  }
  return valid.slice(0, remaining)
}

/**
 * Validate, resize, and JPEG-compress captured/selected photos in memory before adding to form state.
 * Processing sequentially avoids mobile memory spikes when handling multiple high-res camera shots.
 */
export async function prepareValidCompressedImages(fileList, currentTotal, maxPhotos = MAX_UPLOAD_PHOTOS) {
  const candidates = filterValidImageFiles(fileList, currentTotal, maxPhotos)
  if (candidates.length === 0) return []

  const accepted = []
  let totalBefore = 0
  let totalAfter = 0

  for (const file of candidates) {
    let processed = file
    try {
      processed = await compressImageFile(file)
    } catch {
      const lowerName = String(file.name || '').toLowerCase()
      const lowerType = String(file.type || '').toLowerCase()
      const explicitImage = lowerType.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic|heif)$/i.test(lowerName)
      if (!explicitImage) {
        toast.error(`ไม่สามารถอ่านไฟล์รูปภาพ "${file.name || 'ไม่ทราบชื่อ'}" ได้`)
        continue
      }
    }

    if (!processed || processed.size === 0) {
      toast.error('ไฟล์รูปภาพว่างเปล่า กรุณาลองใหม่อีกครั้ง')
      continue
    }
    if (processed.size > MAX_PHOTO_BYTES) {
      toast.error(`ไฟล์ "${file.name || 'รูปภาพ'}" ยังมีขนาดเกิน 15MB หลังย่อขนาด`)
      continue
    }

    totalBefore += file.size
    totalAfter += processed.size
    accepted.push(processed)
  }

  if (accepted.length > 0) {
    if (totalAfter < totalBefore) {
      toast.success(`แนบและย่อขนาดรูปภาพ ${accepted.length} ภาพ (${formatBytes(totalBefore)} → ${formatBytes(totalAfter)})`)
    } else {
      toast.success(`แนบรูปภาพ ${accepted.length} ภาพแล้ว`)
    }
  }

  return accepted
}

export default function PhotoAttachmentField({
  label,
  required = false,
  compact = false,
  existingPhotos = [],
  newPhotoPreviews = [],
  maxPhotos = MAX_UPLOAD_PHOTOS,
  cameraLabel = 'ถ่ายรูปภาพ',
  uploadLabel = 'เลือกรูปภาพจากเครื่อง',
  helperText,
  photoUnavailable = false,
  photoUnavailableLabel = 'ไม่สามารถถ่ายรูปได้',
  photoUnavailableNote = '',
  onTogglePhotoUnavailable,
  onChangePhotoUnavailableNote,
  onSelectFiles,
  onRemoveExisting,
  onRemoveNew,
  onCompressingChange
}) {
  const [compressing, setCompressing] = useState(false)
  const totalPhotos = existingPhotos.length + newPhotoPreviews.length

  const handleInputChange = async (e) => {
    const inputEl = e.currentTarget
    const files = Array.from(inputEl.files || [])
    if (files.length === 0) return

    setCompressing(true)
    onCompressingChange?.(true)
    try {
      await onSelectFiles?.(files)
    } finally {
      // Clear only after files are cloned and read into compressed in-memory Files
      // so mobile browsers never wipe the live FileList or temp camera handle prematurely.
      inputEl.value = ''
      setCompressing(false)
      onCompressingChange?.(false)
    }
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          {photoUnavailable ? (
            <CameraOff className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
          ) : (
            <Camera className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
          )}
          <span>
            {label}
            {required && !photoUnavailable && <span className="text-red-500 ml-1">*</span>}
          </span>
        </label>
        <span className={`text-[11px] font-semibold flex-shrink-0 ${photoUnavailable ? 'text-amber-700' : 'text-gray-400'}`}>
          {photoUnavailable ? 'ไม่สามารถถ่ายรูปได้' : `${totalPhotos}/${maxPhotos} ภาพ`}
        </span>
      </div>

      {photoUnavailable ? (
        <div className={`border-2 border-amber-200 bg-amber-50/75 rounded-2xl ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <CameraOff className="w-4 h-4 text-amber-600 flex-shrink-0" />
              <span>ระบุแล้วว่าไม่สามารถถ่ายรูปได้ (ข้ามการแนบรูปส่วนนี้)</span>
            </span>
            {onTogglePhotoUnavailable && (
              <button
                type="button"
                onClick={() => onTogglePhotoUnavailable(false)}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 text-[11px] font-bold inline-flex items-center gap-1 transition-colors"
              >
                <Camera className="w-3 h-3" />
                <span>กลับมาแนบรูปภาพ</span>
              </button>
            )}
          </div>
          {onChangePhotoUnavailableNote && (
            <input
              type="text"
              value={photoUnavailableNote}
              onChange={e => onChangePhotoUnavailableNote(e.target.value)}
              placeholder="เหตุผลเพิ่มเติม (ถ้ามี) เช่น เครื่องอยู่ในที่สูง / พื้นที่ห้ามถ่ายภาพ / ปิดฝาครอบ..."
              className="w-full px-3 py-1.5 rounded-xl border border-amber-200 bg-white text-xs text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
          )}
        </div>
      ) : totalPhotos < maxPhotos && (
        <div className={`border-2 border-dashed border-blue-200 bg-blue-50/40 rounded-2xl ${compact ? 'p-2.5 space-y-1.5' : 'p-3.5 space-y-2'}`}>
          <div className={`grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}>
            <label
              className={`relative flex items-center justify-center gap-1.5 px-3 ${compact ? 'py-2' : 'py-2.5'} rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors shadow-xs ${
                compressing ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {compressing ? (
                <Loader2 className="w-4 h-4 animate-spin flex-shrink-0" />
              ) : (
                <Camera className="w-4 h-4 flex-shrink-0" />
              )}
              <span className="truncate">{compressing ? 'กำลังย่อขนาด...' : cameraLabel}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                disabled={compressing}
                className="sr-only"
                onChange={handleInputChange}
              />
            </label>
            <label
              className={`relative flex items-center justify-center gap-1.5 px-3 ${compact ? 'py-2' : 'py-2.5'} rounded-xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 text-xs font-bold transition-colors ${
                compressing ? 'opacity-60 cursor-wait' : 'cursor-pointer'
              }`}
            >
              {compressing ? (
                <Loader2 className="w-4 h-4 animate-spin text-blue-600 flex-shrink-0" />
              ) : (
                <Upload className="w-4 h-4 text-blue-600 flex-shrink-0" />
              )}
              <span className="truncate">{compressing ? 'กำลังประมวลผล...' : uploadLabel}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                disabled={compressing}
                className="sr-only"
                onChange={handleInputChange}
              />
            </label>
          </div>
          {onTogglePhotoUnavailable && (
            <button
              type="button"
              disabled={compressing}
              onClick={() => onTogglePhotoUnavailable(true)}
              className={`w-full flex items-center justify-center gap-1.5 px-3 ${compact ? 'py-1.5' : 'py-2'} rounded-xl border border-amber-300 bg-amber-50/90 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-colors disabled:opacity-50`}
            >
              <CameraOff className="w-3.5 h-3.5 flex-shrink-0" />
              <span>{photoUnavailableLabel}</span>
            </button>
          )}
          {helperText && (
            <p className="text-[11px] text-gray-500 text-center">{helperText}</p>
          )}
        </div>
      )}

      {!photoUnavailable && totalPhotos > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {existingPhotos.map((src, i) => (
            <div key={`existing-${i}`} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-xs">
              <img
                src={resolveAssetUrl(src)}
                alt={`รูปเดิม ${i + 1}`}
                className={`w-full ${compact ? 'h-16' : 'h-20'} object-cover`}
              />
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/60 text-white text-[9px] font-semibold">
                เดิม
              </span>
              <button
                type="button"
                onClick={() => onRemoveExisting?.(i)}
                className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 shadow hover:bg-red-700 transition-colors"
                title="ลบรูปภาพ"
                aria-label="ลบรูปภาพ"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>
          ))}
          {newPhotoPreviews.map((src, i) => (
            <div key={`new-${i}`} className="relative rounded-xl overflow-hidden border border-blue-200 bg-blue-50 shadow-xs">
              <img
                src={src}
                alt={`รูปใหม่ ${i + 1}`}
                className={`w-full ${compact ? 'h-16' : 'h-20'} object-cover`}
              />
              <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-blue-600/90 text-white text-[9px] font-semibold">
                ใหม่
              </span>
              <button
                type="button"
                onClick={() => onRemoveNew?.(i)}
                className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 shadow hover:bg-red-700 transition-colors"
                title="ลบรูปภาพ"
                aria-label="ลบรูปภาพ"
              >
                <XCircle className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
