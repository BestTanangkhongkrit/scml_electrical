import toast from 'react-hot-toast'
import { resolveAssetUrl } from '../utils/api'
import { Camera, Upload, XCircle } from 'lucide-react'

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
    const lowerName = String(file.name || '').toLowerCase()
    const lowerType = String(file.type || '').toLowerCase()
    const isSvg = lowerType.includes('svg') || lowerName.endsWith('.svg')
    const isImage = lowerType.startsWith('image/') || /\.(jpg|jpeg|png|webp|heic)$/i.test(lowerName)
    if (!isImage || isSvg) {
      toast.error(`ไฟล์ "${file.name}" ไม่รองรับ กรุณาเลือกไฟล์รูปภาพ (jpg, png, webp, heic)`)
      continue
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error(`ไฟล์ "${file.name}" มีขนาดเกิน 15MB`)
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

export default function PhotoAttachmentField({
  label,
  existingPhotos = [],
  newPhotoPreviews = [],
  maxPhotos = MAX_UPLOAD_PHOTOS,
  cameraLabel = 'ถ่ายรูปภาพ',
  uploadLabel = 'เลือกรูปภาพจากเครื่อง',
  helperText,
  onSelectFiles,
  onRemoveExisting,
  onRemoveNew
}) {
  const totalPhotos = existingPhotos.length + newPhotoPreviews.length

  const handleInputChange = (e) => {
    const files = e.target.files
    e.target.value = ''
    onSelectFiles?.(files)
  }

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
          <Camera className="w-3.5 h-3.5 text-blue-600" />
          {label}
        </label>
        <span className="text-[11px] font-semibold text-gray-400">
          {totalPhotos}/{maxPhotos} ภาพ
        </span>
      </div>

      {totalPhotos < maxPhotos && (
        <div className="border-2 border-dashed border-blue-200 bg-blue-50/40 rounded-2xl p-3.5 space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer transition-colors shadow-xs">
              <Camera className="w-4 h-4 flex-shrink-0" />
              <span>{cameraLabel}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                multiple
                className="hidden"
                onChange={handleInputChange}
              />
            </label>
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-white hover:bg-gray-50 text-gray-700 border border-gray-300 text-xs font-bold cursor-pointer transition-colors">
              <Upload className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span>{uploadLabel}</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleInputChange}
              />
            </label>
          </div>
          {helperText && (
            <p className="text-[11px] text-gray-500 text-center">{helperText}</p>
          )}
        </div>
      )}

      {totalPhotos > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {existingPhotos.map((src, i) => (
            <div key={`existing-${i}`} className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50 shadow-xs">
              <img
                src={resolveAssetUrl(src)}
                alt={`รูปเดิม ${i + 1}`}
                className="w-full h-20 object-cover"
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
                className="w-full h-20 object-cover"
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
