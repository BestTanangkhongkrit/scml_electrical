import { useState, useEffect } from 'react'
import { useEquipmentDisplay } from '../contexts/EquipmentDisplayContext'
import toast from 'react-hot-toast'
import { Eye, EyeOff, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react'

export default function EquipmentDisplaySettingsModal({ isOpen, onClose }) {
  const {
    hiddenFields,
    fieldsCatalog,
    updatedBy,
    updateDisplaySettings,
    resetDisplaySettings
  } = useEquipmentDisplay()

  const [draftHidden, setDraftHidden] = useState(() => new Set(hiddenFields || []))
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setDraftHidden(new Set(hiddenFields || []))
    }
  }, [isOpen, hiddenFields])

  if (!isOpen) return null

  const toggleField = (key) => {
    setDraftHidden(prev => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const handleHideAll = () => {
    setDraftHidden(new Set(fieldsCatalog.map(f => f.key)))
  }

  const handleShowAll = () => {
    setDraftHidden(new Set())
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const orderedHidden = fieldsCatalog.map(f => f.key).filter(k => draftHidden.has(k))
      await updateDisplaySettings(orderedHidden)
      toast.success('บันทึกการตั้งค่าการแสดงผลข้อมูลอุปกรณ์สำเร็จ')
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถบันทึกการตั้งค่าได้')
    } finally {
      setSaving(false)
    }
  }

  const handleReset = async () => {
    setSaving(true)
    try {
      await resetDisplaySettings()
      setDraftHidden(new Set())
      toast.success('คืนค่าให้แสดงข้อมูลอุปกรณ์ทั้งหมดแล้ว')
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถคืนค่าเริ่มต้นได้')
    } finally {
      setSaving(false)
    }
  }

  const groups = []
  for (const field of fieldsCatalog) {
    let g = groups.find(item => item.name === field.group)
    if (!g) {
      g = { name: field.group || 'ข้อมูลทั่วไป', fields: [] }
      groups.push(g)
    }
    g.fields.push(field)
  }

  const visibleCount = fieldsCatalog.length - draftHidden.size
  const hiddenCount = draftHidden.size

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-5 sm:p-6 border-b border-gray-100 flex items-start justify-between gap-3 sticky top-0 bg-white z-10 rounded-t-3xl">
          <div className="flex items-start gap-2.5">
            <div className="p-2.5 rounded-2xl bg-slate-100 text-slate-700">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-gray-900">
                ตั้งค่าการแสดงผลข้อมูลอุปกรณ์ (Admin)
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                เลือกเปิด/ปิดข้อมูลที่จะแสดงบนการ์ดอุปกรณ์ (แสดง {visibleCount} · ซ่อน {hiddenCount} รายการ)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-700 p-1.5 rounded-xl hover:bg-gray-100"
            aria-label="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-100 text-xs text-blue-900 leading-relaxed">
            การตั้งค่านี้มีผลเฉพาะการแสดงผลบนการ์ดรายการเท่านั้น <strong>การลงทะเบียนเพิ่มหรือแก้ไขข้อมูลอุปกรณ์ยังคงกรอกข้อมูลครบทุกช่องตามปกติ</strong> และผู้ใช้ยังสามารถกดปุ่ม <strong>"ดูเพิ่มเติม"</strong> แบบย่อเพื่อเปิดดูข้อมูลที่ซ่อนไว้ได้เมื่อต้องการ
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleShowAll}
                className="px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100 transition-colors"
              >
                แสดงทั้งหมด
              </button>
              <button
                type="button"
                onClick={handleHideAll}
                className="px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors"
              >
                ซ่อนทั้งหมด
              </button>
            </div>
            {updatedBy && (
              <span className="text-[11px] text-gray-400">
                แก้ไขล่าสุดโดย: {updatedBy}
              </span>
            )}
          </div>

          <div className="space-y-4">
            {groups.map(group => (
              <div key={group.name} className="space-y-2">
                <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wide px-1">
                  {group.name}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {group.fields.map(field => {
                    const isHidden = draftHidden.has(field.key)
                    return (
                      <button
                        key={field.key}
                        type="button"
                        onClick={() => toggleField(field.key)}
                        className={`p-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 ${
                          isHidden
                            ? 'bg-slate-50 border-slate-200 text-slate-500 hover:border-slate-300'
                            : 'bg-white border-blue-200 text-gray-900 shadow-xs hover:border-blue-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className={`text-xs font-bold truncate ${isHidden ? 'text-slate-500' : 'text-gray-900'}`}>
                            {field.label}
                          </div>
                          <div className="text-[11px] text-gray-400 truncate mt-0.5">
                            {field.description}
                          </div>
                        </div>
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1 flex-shrink-0 ${
                            isHidden
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-emerald-100 text-emerald-700'
                          }`}
                        >
                          {isHidden ? (
                            <>
                              <EyeOff className="w-3 h-3" /> ซ่อน
                            </>
                          ) : (
                            <>
                              <Eye className="w-3 h-3" /> แสดง
                            </>
                          )}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="px-3.5 py-2 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-100 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> คืนค่าเริ่มต้น (แสดงทั้งหมด)
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="btn-secondary px-4 py-2 text-xs sm:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="btn-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
              >
                <Save className="w-4 h-4" />
                {saving ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่า'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
