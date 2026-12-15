import { formatDate } from '../utils/constants'
import { History } from 'lucide-react'

export default function InspectionEditHistoryBox({ editHistory = [], compact = false }) {
  const entries = Array.isArray(editHistory) ? editHistory.filter(Boolean) : []
  if (entries.length === 0) return null

  const ordered = [...entries].reverse()

  return (
    <div className={`rounded-2xl border border-amber-200 bg-amber-50/70 ${compact ? 'p-2.5 space-y-1.5' : 'p-4 space-y-2.5'}`}>
      <div className={`font-bold text-amber-900 flex items-center justify-between gap-2 ${compact ? 'text-[11px]' : 'text-xs sm:text-sm'}`}>
        <span className="flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" />
          ประวัติการแก้ไขผลการตรวจ ({entries.length} ครั้ง)
        </span>
        <span className="text-[10px] font-semibold text-amber-700">
          แก้ไขล่าสุด: {formatDate(ordered[0]?.editedAt)}
        </span>
      </div>

      <div className="space-y-2">
        {ordered.map((entry, idx) => {
          const editNumber = entries.length - idx
          return (
            <div
              key={`${entry.editedAt || idx}-${idx}`}
              className="bg-white/90 border border-amber-200/80 rounded-xl p-2.5 text-xs space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="font-bold text-amber-900">
                  ครั้งที่ {editNumber} · แก้ไขเมื่อ {formatDate(entry.editedAt)}
                </span>
                {entry.editedBy && (
                  <span className="text-[11px] font-semibold text-gray-700 bg-amber-100/70 px-2 py-0.5 rounded-md">
                    โดย {entry.editedBy}
                  </span>
                )}
              </div>
              {entry.reason && (
                <div className="text-[11px] text-gray-700">
                  <span className="font-semibold text-gray-500">เหตุผล:</span> {entry.reason}
                </div>
              )}
              {Array.isArray(entry.changes) && entry.changes.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {entry.changes.map((chg, ci) => (
                    <span
                      key={ci}
                      className="text-[10px] font-medium px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200/70"
                    >
                      {chg}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
