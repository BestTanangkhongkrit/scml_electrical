import { resolveAssetUrl } from '../utils/api'
import { Camera, Image as ImageIcon, ZoomIn, Zap } from 'lucide-react'

function PhotoSlot({
  label,
  emptyLabel,
  photos,
  accentClass,
  Icon,
  compact = false,
  onPreview
}) {
  const validPhotos = Array.isArray(photos) ? photos.filter(Boolean) : []
  const hasPhoto = validPhotos.length > 0

  if (compact) {
    return (
      <div className="flex flex-col items-center gap-1">
        {hasPhoto ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onPreview?.(validPhotos, label)
            }}
            className="relative w-14 h-12 rounded-lg overflow-hidden border border-gray-200 bg-gray-100 group shadow-2xs"
            title={`ดู${label}ขนาดใหญ่`}
          >
            <img
              src={resolveAssetUrl(validPhotos[0])}
              alt={label}
              loading="lazy"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
            />
            {validPhotos.length > 1 && (
              <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/70 text-white text-[9px] font-bold">
                {validPhotos.length}
              </span>
            )}
          </button>
        ) : (
          <div className="w-14 h-12 rounded-lg border border-dashed border-gray-200 bg-gray-50 flex items-center justify-center text-gray-300">
            <ImageIcon className="w-4 h-4" />
          </div>
        )}
        <span className="text-[10px] font-semibold text-gray-500 whitespace-nowrap leading-none">
          {label}
        </span>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className={`text-[11px] font-bold flex items-center gap-1 truncate ${accentClass}`}>
        <Icon className="w-3.5 h-3.5 flex-shrink-0" />
        <span className="truncate">{label}</span>
      </div>

      {hasPhoto ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            onPreview?.(validPhotos, label)
          }}
          className="relative w-full h-28 sm:h-32 rounded-xl overflow-hidden border border-gray-200 bg-gray-100 group block text-left"
          title={`แตะเพื่อดู${label}ขนาดใหญ่`}
        >
          <img
            src={resolveAssetUrl(validPhotos[0])}
            alt={label}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
          />
          <span className="absolute bottom-1.5 right-1.5 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold flex items-center gap-1 backdrop-blur-xs">
            <ZoomIn className="w-2.5 h-2.5" />
            {validPhotos.length > 1 ? `${validPhotos.length} ภาพ` : 'ขยาย'}
          </span>
        </button>
      ) : (
        <div className="w-full h-28 sm:h-32 rounded-xl border border-dashed border-gray-200 bg-gray-50/80 flex flex-col items-center justify-center gap-1 text-gray-400 px-2 text-center">
          <ImageIcon className="w-5 h-5 text-gray-300" />
          <span className="text-[10px] font-medium leading-tight">{emptyLabel}</span>
        </div>
      )}
    </div>
  )
}

export default function InspectionPhotoPair({
  equipmentPhotos = [],
  latestInspectionPhotos = [],
  compact = false,
  onPreview
}) {
  if (compact) {
    return (
      <div className="inline-flex items-start justify-center gap-3">
        <PhotoSlot
          label="รูปอุปกรณ์"
          emptyLabel="ไม่มีรูป"
          photos={equipmentPhotos}
          accentClass="text-blue-700"
          Icon={Zap}
          compact
          onPreview={onPreview}
        />
        <PhotoSlot
          label="รูปการตรวจเช็คล่าสุด"
          emptyLabel="ไม่มีรูป"
          photos={latestInspectionPhotos}
          accentClass="text-emerald-700"
          Icon={Camera}
          compact
          onPreview={onPreview}
        />
      </div>
    )
  }

  return (
    <div className="grid grid-cols-2 gap-2.5">
      <PhotoSlot
        label="รูปอุปกรณ์"
        emptyLabel="ยังไม่มีรูปอุปกรณ์"
        photos={equipmentPhotos}
        accentClass="text-blue-700"
        Icon={Zap}
        onPreview={onPreview}
      />
      <PhotoSlot
        label="รูปการตรวจเช็คล่าสุด"
        emptyLabel="ยังไม่มีรูปตรวจเช็ค"
        photos={latestInspectionPhotos}
        accentClass="text-emerald-700"
        Icon={Camera}
        onPreview={onPreview}
      />
    </div>
  )
}
