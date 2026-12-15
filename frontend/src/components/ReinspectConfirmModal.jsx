import { formatDate } from '../utils/constants'
import { AlertTriangle, CheckCircle, RotateCcw, X } from 'lucide-react'

export default function ReinspectConfirmModal({
  target,
  onCancel,
  onConfirm
}) {
  if (!target || !target.equipment) return null

  const { equipment: eq, latestInspection, dateLabel } = target
  const isPass = latestInspection?.overallResult === 'pass'
  const editHist = Array.isArray(latestInspection?.editHistory) ? latestInspection.editHistory : []
  const lastEdit = editHist.length > 0 ? editHist[editHist.length - 1] : null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-5 border-b border-gray-100 flex items-center justify-between gap-3 bg-amber-50/70">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <RotateCcw className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-base">ยืนยันการตรวจเช็คซ้ำ</h3>
              <p className="text-xs text-amber-800">
                {dateLabel ? `วันที่ ${dateLabel} มีผลตรวจแล้ว` : 'อุปกรณ์นี้ถูกตรวจเช็คแล้วในเดือนนี้'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full text-gray-400 hover:text-gray-700 hover:bg-white/70 transition-colors"
            aria-label="ปิด"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-sm">
          <div className="p-3.5 rounded-2xl border border-gray-200 bg-gray-50 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-blue-700 text-xs px-2 py-0.5 bg-blue-100 rounded-md">
                {eq.assetId}
              </span>
              <span className="font-bold text-gray-900">{eq.name}</span>
            </div>
            {latestInspection && (
              <div className="text-xs text-gray-600 space-y-1 pt-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span>ผลตรวจล่าสุด:</span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-bold text-[11px] ${
                    isPass ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                  }`}>
                    {isPass ? <CheckCircle className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                    {isPass ? 'ผ่านเกณฑ์' : 'ไม่ผ่านเกณฑ์'}
                  </span>
                </div>
                <div>ตรวจเมื่อ: <strong className="text-gray-800">{formatDate(latestInspection.submittedAt)}</strong> (โดย {latestInspection.inspectorName || '-'})</div>
                {lastEdit && (
                  <div className="text-amber-800">แก้ไขล่าสุด: {formatDate(lastEdit.editedAt)}</div>
                )}
              </div>
            )}
          </div>

          <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
            คุณต้องการยืนยันเปิดแบบฟอร์มเพื่อ<strong className="text-gray-900">ตรวจเช็คซ้ำ</strong>สำหรับเครื่อง <strong className="font-mono">{eq.assetId}</strong> หรือไม่?
          </p>
          <p className="text-[11px] text-gray-500 bg-blue-50/60 border border-blue-100 rounded-xl px-3 py-2">
            หากบันทึกผลตรวจใหม่ ระบบจะใช้ผลตรวจล่าสุดในการอัปเดตสถานะบนหน้า Dashboard
          </p>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="btn-secondary flex-1 py-2.5 text-sm font-semibold"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              onClick={() => onConfirm?.(target)}
              className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <RotateCcw className="w-4 h-4" /> ยืนยันตรวจซ้ำ
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
