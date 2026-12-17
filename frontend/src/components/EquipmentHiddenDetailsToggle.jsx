import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { resolveAssetUrl } from '../utils/api'
import { useDepartments } from '../contexts/DepartmentContext'
import { useEquipmentDisplay } from '../contexts/EquipmentDisplayContext'
import { getHiddenEquipmentDetails } from '../utils/equipmentDisplay'
import { formatSubUnitLabel } from '../utils/pdGroups'

export default function EquipmentHiddenDetailsToggle({
  equipment,
  theme = 'light',
  onPreviewPhotos
}) {
  const [expanded, setExpanded] = useState(false)
  const { hiddenFields } = useEquipmentDisplay()
  const { getDeptName } = useDepartments()

  if (!equipment || !Array.isArray(hiddenFields) || hiddenFields.length === 0) {
    return null
  }

  const { items, equipmentPhotos, hasHidden } = getHiddenEquipmentDetails(equipment, hiddenFields, {
    getDeptName,
    formatSubUnitLabel
  })

  if (!hasHidden) return null

  const isDark = theme === 'dark'

  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setExpanded(prev => !prev)}
          className={`text-[11px] font-medium inline-flex items-center gap-0.5 py-0.5 transition-colors ${
            isDark
              ? 'text-blue-200/70 hover:text-white'
              : 'text-slate-400 hover:text-slate-600'
          }`}
        >
          <span>{expanded ? 'ซ่อน' : 'ดูเพิ่มเติม'}</span>
          <ChevronDown className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {expanded && (
        <div
          className={`rounded-xl p-2.5 text-xs space-y-2 ${
            isDark
              ? 'bg-white/10 border border-white/10 text-blue-100'
              : 'bg-slate-50/90 border border-slate-200/70 text-slate-600'
          }`}
        >
          {items.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
              {items.map(entry => (
                <div key={entry.key} className={entry.key === 'notes' ? 'sm:col-span-2 break-words' : 'min-w-0 break-words'}>
                  <span className={isDark ? 'text-blue-200/75' : 'text-slate-400'}>{entry.label}:</span>{' '}
                  <span className={`font-medium ${entry.mono ? 'font-mono' : ''} ${isDark ? 'text-white' : 'text-slate-800'}`}>
                    {entry.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {equipmentPhotos.length > 0 && (
            <div className="space-y-1 pt-0.5">
              <div className={`text-[11px] ${isDark ? 'text-blue-200/80' : 'text-slate-400'}`}>
                รูปภาพประกอบอุปกรณ์ ({equipmentPhotos.length} ภาพ):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {equipmentPhotos.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => onPreviewPhotos?.(equipmentPhotos, i)}
                    className="w-14 h-14 rounded-lg overflow-hidden border border-slate-200/80 bg-white hover:opacity-90 transition-opacity"
                    title="คลิกเพื่อดูรูปขนาดใหญ่"
                  >
                    <img
                      src={resolveAssetUrl(src)}
                      alt={`${equipment.name || 'equipment'}-${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
