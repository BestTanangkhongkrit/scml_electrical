import { useState, useEffect, useRef } from 'react'
import { resolveAssetUrl } from '../utils/api'
import { ChevronLeft, ChevronRight, X, Image as ImageIcon } from 'lucide-react'

export default function EquipmentPhotoViewerModal({ equipment, initialIndex = 0, onClose }) {
  const photos = Array.isArray(equipment?.photos) ? equipment.photos.filter(Boolean) : []
  const [index, setIndex] = useState(() =>
    Math.min(Math.max(0, initialIndex), Math.max(0, photos.length - 1))
  )
  const touchStartXRef = useRef(null)

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose()
      if (photos.length > 1 && e.key === 'ArrowLeft') {
        setIndex(prev => (prev - 1 + photos.length) % photos.length)
      }
      if (photos.length > 1 && e.key === 'ArrowRight') {
        setIndex(prev => (prev + 1) % photos.length)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [photos.length, onClose])

  if (!equipment || photos.length === 0) return null

  const activeUrl = resolveAssetUrl(photos[index] || photos[0])

  const handleTouchStart = (e) => {
    if (photos.length <= 1) return
    touchStartXRef.current = e.touches?.[0]?.clientX ?? null
  }

  const handleTouchEnd = (e) => {
    if (photos.length <= 1 || touchStartXRef.current === null) return
    const endX = e.changedTouches?.[0]?.clientX
    if (typeof endX === 'number') {
      const delta = endX - touchStartXRef.current
      if (Math.abs(delta) > 45) {
        setIndex(prev => (delta < 0 ? (prev + 1) % photos.length : (prev - 1 + photos.length) % photos.length))
      }
    }
    touchStartXRef.current = null
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[94vh]"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-4 sm:p-5 border-b border-gray-100 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 text-sm sm:text-base flex items-center gap-2 truncate">
              <ImageIcon className="w-4 h-4 text-blue-600 flex-shrink-0" />
              <span className="font-mono text-blue-700">{equipment.assetId}</span>
              <span className="truncate">{equipment.name}</span>
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              ภาพที่ {index + 1} จาก {photos.length} ภาพ{photos.length > 1 ? ' · ปัดซ้าย-ขวาเพื่อเลื่อนดูได้' : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <a
              href={activeUrl}
              target="_blank"
              rel="noreferrer"
              className="text-xs font-semibold text-blue-600 hover:underline px-2.5 py-1 rounded-lg bg-blue-50"
            >
              เปิดภาพเต็ม
            </a>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
              aria-label="ปิดหน้าต่างรูปภาพ"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          className="relative bg-slate-950 flex items-center justify-center min-h-[300px] sm:min-h-[420px] max-h-[75vh]"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <img
            src={activeUrl}
            alt={`${equipment.assetId} (${index + 1})`}
            className="max-h-[75vh] w-auto max-w-full object-contain select-none"
          />

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex(prev => (prev - 1 + photos.length) % photos.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors"
                aria-label="ภาพก่อนหน้า"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex(prev => (prev + 1) % photos.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors"
                aria-label="ภาพถัดไป"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>

        {photos.length > 1 && (
          <div className="p-3 bg-gray-50 border-t border-gray-100 flex items-center gap-2 overflow-x-auto">
            {photos.map((src, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setIndex(i)}
                className={`w-16 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${
                  i === index ? 'border-blue-600 ring-2 ring-blue-500/30' : 'border-gray-200 opacity-75 hover:opacity-100'
                }`}
              >
                <img
                  src={resolveAssetUrl(src)}
                  alt={`${equipment.assetId} thumbnail ${i + 1}`}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
