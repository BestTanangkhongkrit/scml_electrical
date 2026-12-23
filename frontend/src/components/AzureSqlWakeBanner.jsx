import { useState, useEffect } from 'react'
import { Database, Loader2, X } from 'lucide-react'

export default function AzureSqlWakeBanner() {
  const [wakeInfo, setWakeInfo] = useState(null)

  useEffect(() => {
    const onWakeEvent = (event) => {
      const detail = event?.detail || {}
      if (!detail.active) {
        setWakeInfo(null)
        return
      }
      setWakeInfo({
        attempt: Number(detail.attempt || 1),
        maxRetries: Number(detail.maxRetries || 3),
        message: detail.message || 'กำลังปลุกฐานข้อมูล Microsoft Azure SQL (Free Plan) จากโหมดพักระบบ...'
      })
    }

    window.addEventListener('scml-azure-wake', onWakeEvent)
    return () => window.removeEventListener('scml-azure-wake', onWakeEvent)
  }, [])

  if (!wakeInfo) return null

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-[100] w-[calc(100%-1.5rem)] max-w-lg rounded-2xl border border-amber-300 bg-amber-50/95 backdrop-blur-md px-4 py-3 shadow-xl text-amber-950"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 rounded-xl bg-amber-100 text-amber-700 flex-shrink-0">
          <Loader2 className="w-4 h-4 animate-spin" />
        </div>
        <div className="min-w-0 flex-1 text-xs">
          <div className="font-extrabold flex items-center gap-1.5 text-amber-950">
            <Database className="w-3.5 h-3.5 text-amber-700 flex-shrink-0" />
            <span>กำลังเชื่อมต่อ Azure SQL Free Plan (ครั้งที่ {wakeInfo.attempt}/{wakeInfo.maxRetries})</span>
          </div>
          <p className="text-[11px] text-amber-800 mt-0.5 leading-snug">
            {wakeInfo.message} ระบบจะโหลดข้อมูลให้อัตโนมัติภายในประมาณ 15-45 วินาที
          </p>
        </div>
        <button
          type="button"
          onClick={() => setWakeInfo(null)}
          className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors flex-shrink-0"
          aria-label="ปิดการแจ้งเตือน"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
