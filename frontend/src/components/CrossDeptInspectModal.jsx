import { useState, useEffect } from 'react'
import { useDepartments } from '../contexts/DepartmentContext'
import { canUserCrossDepartmentInspect, isDepartmentScopedRole } from '../utils/permissions'
import { AlertTriangle, ShieldAlert, CheckCircle, X } from 'lucide-react'

export function isCrossDeptEquipment(user, equipment) {
  const userDept = String(user?.department || '').trim().toUpperCase()
  const equipDept = String(equipment?.department || '').trim().toUpperCase()
  return Boolean(isDepartmentScopedRole(user?.role) && userDept && equipDept && userDept !== equipDept)
}

export function isUnauthorizedCrossDeptInspection(user, equipment) {
  if (!user || !equipment || user.role === 'admin') return false
  if (canUserCrossDepartmentInspect(user)) return false
  const userDept = String(user?.department || '').trim().toUpperCase()
  const equipDept = String(equipment?.department || '').trim().toUpperCase()
  return Boolean(!userDept || (equipDept && userDept !== equipDept))
}

export default function CrossDeptInspectModal({
  target,
  user,
  onCancel,
  onConfirm
}) {
  const { getDeptName } = useDepartments()
  const [reason, setReason] = useState('')

  useEffect(() => {
    setReason(target?.crossDepartmentReason || '')
  }, [target])

  if (!target || !target.equipment) return null

  const eq = target.equipment
  const userDept = String(user?.department || '').trim().toUpperCase()
  const equipDept = String(eq.department || '').trim().toUpperCase()

  return (
    <div
      className="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        <div className="p-5 border-b border-amber-100 flex items-center justify-between gap-3 bg-amber-50/90">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-100 text-amber-700">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 text-base">
                แจ้งเตือน: ตรวจเช็คอุปกรณ์แผนกอื่น
              </h3>
              <p className="text-xs text-amber-800">
                สำหรับการตรวจเช็คแทนแผนกอื่นในยามจำเป็นเท่านั้น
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
          <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/40 space-y-2 text-xs sm:text-sm">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-mono font-bold text-blue-700 text-xs px-2 py-0.5 bg-blue-100 rounded-md">
                {eq.assetId}
              </span>
              <span className="font-bold text-gray-900">{eq.name}</span>
            </div>
            <div className="grid grid-cols-1 gap-1 text-xs text-gray-700 pt-1">
              <div>
                แผนกของคุณ:{' '}
                <strong className="text-gray-900">
                  {userDept} ({getDeptName(userDept)})
                </strong>
              </div>
              <div>
                แผนกเจ้าของอุปกรณ์:{' '}
                <strong className="text-amber-800">
                  {equipDept} ({getDeptName(equipDept)})
                </strong>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-2 text-xs sm:text-sm text-gray-800 font-semibold leading-relaxed">
            <AlertTriangle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <span>
              คุณกำลังจะเข้าตรวจเช็คอุปกรณ์ของแผนก <strong className="text-amber-800">{equipDept}</strong> แทนแผนกเจ้าของ — ต้องการตรวจแผนกอื่นใช่หรือไม่?
            </span>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-700 mb-1">
              เหตุผลความจำเป็นในการตรวจแทน
            </label>
            <input
              type="text"
              className="input text-xs sm:text-sm"
              placeholder="เช่น ผู้ตรวจประจำแผนกไม่อยู่ / กรณีเร่งด่วน (เว้นว่างได้)"
              value={reason}
              onChange={e => setReason(e.target.value)}
            />
          </div>

          <p className="text-[11px] text-gray-500 bg-blue-50/70 border border-blue-100 rounded-xl px-3 py-2">
            ระบบจะบันทึกข้อมูลการตรวจแทนโดยแผนก {userDept} เพื่อตรวจสอบย้อนหลัง และอัปเดตผลตรวจเข้าสู่แผนก {equipDept} ตามปกติ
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
              onClick={() => onConfirm?.({ ...target, crossDepartmentReason: reason.trim() })}
              className="flex-1 py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
            >
              <CheckCircle className="w-4 h-4" /> ยืนยัน ตรวจแผนกอื่น
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
