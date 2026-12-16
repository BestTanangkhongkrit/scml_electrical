import { useState, useEffect, useCallback } from 'react'
import api from '../utils/api'
import { useDepartments } from '../contexts/DepartmentContext'
import toast from 'react-hot-toast'
import {
  Building2, Plus, Pencil, Trash2, RotateCcw, X, Save, Check, Eye, EyeOff, Lock
} from 'lucide-react'

export default function DepartmentManagerModal({ isOpen, onClose, onChanged }) {
  const { refreshDepartments } = useDepartments()
  const [departments, setDepartments] = useState([])
  const [userCounts, setUserCounts] = useState({})
  const [equipmentCounts, setEquipmentCounts] = useState({})
  const [loading, setLoading] = useState(false)

  // Add department form
  const [showAddForm, setShowAddForm] = useState(false)
  const [newForm, setNewForm] = useState({ code: '', name: '', shortName: '' })
  const [adding, setAdding] = useState(false)

  // Inline edit state
  const [editingId, setEditingId] = useState(null)
  const [editForm, setEditForm] = useState({ code: '', name: '', shortName: '', isActive: true })
  const [savingEdit, setSavingEdit] = useState(false)

  const loadManageList = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/departments/manage')
      if (res.data?.success) {
        setDepartments(res.data.data || [])
        setUserCounts(res.data.userCounts || {})
        setEquipmentCounts(res.data.equipmentCounts || {})
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถโหลดรายการแผนกได้')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (isOpen) {
      loadManageList()
      setEditingId(null)
      setShowAddForm(false)
    }
  }, [isOpen, loadManageList])

  if (!isOpen) return null

  const handleCreate = async (e) => {
    e.preventDefault()
    const cleanCode = newForm.code.trim().toUpperCase()
    const cleanName = newForm.name.trim()
    const cleanShort = newForm.shortName.trim() || cleanName

    if (!cleanCode || !cleanName) {
      toast.error('กรุณากรอกรหัสย่อแผนกและชื่อแผนกให้ครบถ้วน')
      return
    }

    setAdding(true)
    try {
      const res = await api.post('/departments', {
        code: cleanCode,
        name: cleanName,
        shortName: cleanShort,
        isActive: true
      })
      toast.success(res.data?.message || `เพิ่มแผนก ${cleanCode} สำเร็จ`)
      setNewForm({ code: '', name: '', shortName: '' })
      setShowAddForm(false)
      await Promise.all([loadManageList(), refreshDepartments()])
      onChanged?.(res.data?.data?.code || cleanCode, 'create')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถเพิ่มแผนกได้')
    } finally {
      setAdding(false)
    }
  }

  const startEdit = (dept) => {
    const id = dept._id || dept.id
    setEditingId(id)
    setEditForm({
      code: dept.code || '',
      name: dept.name || '',
      shortName: dept.shortName || dept.name || '',
      isActive: dept.isActive !== false
    })
  }

  const handleSaveEdit = async (dept) => {
    const id = dept._id || dept.id
    const cleanCode = editForm.code.trim().toUpperCase()
    const cleanName = editForm.name.trim()
    const cleanShort = editForm.shortName.trim() || cleanName

    if (!cleanCode || !cleanName) {
      toast.error('กรุณากรอกรหัสย่อและชื่อแผนกให้ครบถ้วน')
      return
    }

    setSavingEdit(true)
    try {
      const res = await api.put(`/departments/${id}`, {
        code: cleanCode,
        name: cleanName,
        shortName: cleanShort,
        isActive: editForm.isActive
      })
      toast.success(res.data?.message || 'บันทึกข้อมูลแผนกสำเร็จ')
      setEditingId(null)
      await Promise.all([loadManageList(), refreshDepartments()])
      onChanged?.(res.data?.data?.code || cleanCode, 'update')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถแก้ไขข้อมูลแผนกได้')
    } finally {
      setSavingEdit(false)
    }
  }

  const handleResetBuiltin = async (dept) => {
    const id = dept._id || dept.id
    if (!window.confirm(`ต้องการรีเซ็ตชื่อแผนก "${dept.code}" กลับเป็นค่ามาตรฐานเริ่มต้นหรือไม่?`)) return
    try {
      const res = await api.post(`/departments/${id}/reset`)
      toast.success(res.data?.message || 'รีเซ็ตชื่อแผนกสำเร็จ')
      await Promise.all([loadManageList(), refreshDepartments()])
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถรีเซ็ตแผนกได้')
    }
  }

  const handleDelete = async (dept) => {
    const id = dept._id || dept.id
    if (!window.confirm(`ยืนยันการลบแผนก "${dept.code} — ${dept.name}" ออกจากระบบ?`)) return
    try {
      const res = await api.delete(`/departments/${id}`)
      toast.success(res.data?.message || 'ลบแผนกเรียบร้อย')
      await Promise.all([loadManageList(), refreshDepartments()])
      onChanged?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถลบแผนกได้')
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/55 backdrop-blur-[1px]">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-50 to-blue-50/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-gray-900 truncate">
                จัดการแผนกที่รับผิดชอบ / รายชื่อแผนก
              </h2>
              <p className="text-xs text-gray-500 truncate">
                แก้ไขชื่อแผนก เพิ่มแผนกใหม่ หรือเปิด/ซ่อนแผนกในระบบ (อัปเดตทันทีทุกหน้า)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
            title="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Add Department Bar / Form */}
          {!showAddForm ? (
            <div className="flex items-center justify-between gap-3 bg-blue-50/70 border border-blue-100 rounded-xl px-4 py-3">
              <div className="text-xs text-blue-800">
                ต้องการเพิ่มแผนกใหม่นอกเหนือจากแผนกปัจจุบัน? กดปุ่มเพิ่มแผนกได้ทันที
              </div>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" /> เพิ่มแผนกใหม่
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleCreate}
              className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-blue-900 flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> เพิ่มแผนกใหม่เข้าสู่ระบบ
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="text-xs text-gray-500 hover:text-gray-800"
                >
                  ยกเลิก
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    รหัสย่อแผนก *
                  </label>
                  <input
                    className="input text-sm font-mono uppercase"
                    placeholder="เช่น IT, ENG, RD"
                    maxLength={15}
                    value={newForm.code}
                    onChange={e => setNewForm(p => ({ ...p, code: e.target.value.toUpperCase() }))}
                    required
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    อังกฤษ/ตัวเลข 2-15 ตัว (ใช้เป็นรหัสเครื่อง)
                  </p>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    ชื่อแผนกฉบับเต็ม *
                  </label>
                  <input
                    className="input text-sm"
                    placeholder="เช่น ฝ่ายเทคโนโลยีสารสนเทศ (IT)"
                    value={newForm.name}
                    onChange={e => setNewForm(p => ({ ...p, name: e.target.value }))}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  ชื่อย่อสำหรับแสดงในบัตรและตาราง
                </label>
                <input
                  className="input text-sm"
                  placeholder="เว้นว่างไว้เพื่อใช้ชื่อแผนกฉบับเต็ม"
                  value={newForm.shortName}
                  onChange={e => setNewForm(p => ({ ...p, shortName: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="btn-secondary text-xs py-2 px-3"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={adding}
                  className="btn-primary text-xs py-2 px-4 flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  {adding ? 'กำลังเพิ่ม...' : 'บันทึกแผนกใหม่'}
                </button>
              </div>
            </form>
          )}

          {/* Department List */}
          {loading ? (
            <div className="flex justify-center py-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
          ) : (
            <div className="space-y-2.5">
              {departments.map((dept) => {
                const id = dept._id || dept.id
                const isEditing = editingId === id
                const uCount = userCounts[dept.code] || 0
                const eCount = equipmentCounts[dept.code] || 0
                const codeLocked = dept.isBuiltin || eCount > 0
                const canDelete = !dept.isBuiltin && uCount === 0 && eCount === 0

                if (isEditing) {
                  return (
                    <div
                      key={id}
                      className="border-2 border-blue-300 bg-white rounded-xl p-4 space-y-3 shadow-sm"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            รหัสย่อแผนก {codeLocked && <Lock className="w-3 h-3 inline text-gray-400" />}
                          </label>
                          <input
                            className={`input text-sm font-mono uppercase ${codeLocked ? 'bg-gray-100 text-gray-500 cursor-not-allowed' : ''}`}
                            value={editForm.code}
                            onChange={e => setEditForm(p => ({ ...p, code: e.target.value.toUpperCase() }))}
                            disabled={codeLocked}
                            maxLength={15}
                            required
                          />
                          {codeLocked && (
                            <p className="text-[10px] text-gray-400 mt-1">
                              {dept.isBuiltin
                                ? 'ล็อกรหัสมาตรฐานเพื่อคงรหัสเครื่อง'
                                : `มีอุปกรณ์ใช้งานอยู่ ${eCount} เครื่อง`}
                            </p>
                          )}
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            ชื่อแผนกฉบับเต็ม *
                          </label>
                          <input
                            className="input text-sm"
                            value={editForm.name}
                            onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))}
                            required
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-1">
                            ชื่อย่อแสดงผล
                          </label>
                          <input
                            className="input text-sm"
                            value={editForm.shortName}
                            onChange={e => setEditForm(p => ({ ...p, shortName: e.target.value }))}
                            placeholder="เว้นว่างเพื่อใช้ชื่อฉบับเต็ม"
                          />
                        </div>
                        <label className="flex items-center gap-2.5 text-xs font-medium text-gray-700 sm:mt-5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                            checked={editForm.isActive}
                            onChange={e => setEditForm(p => ({ ...p, isActive: e.target.checked }))}
                          />
                          แสดงเป็นตัวเลือกในระบบ (Active)
                        </label>
                      </div>
                      <div className="flex justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="btn-secondary text-xs py-1.5 px-3"
                        >
                          ยกเลิก
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => handleSaveEdit(dept)}
                          className="btn-primary text-xs py-1.5 px-3.5 flex items-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingEdit ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
                        </button>
                      </div>
                    </div>
                  )
                }

                return (
                  <div
                    key={id}
                    className={`border rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                      dept.isActive !== false
                        ? 'bg-white border-gray-200 hover:border-gray-300'
                        : 'bg-gray-50 border-gray-200 opacity-75'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-bold text-xs px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                          {dept.code}
                        </span>
                        <span className="font-semibold text-sm text-gray-900 truncate">
                          {dept.name}
                        </span>
                        {dept.isBuiltin ? (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                            แผนกหลัก
                          </span>
                        ) : (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-medium">
                            แผนกเพิ่มเติม
                          </span>
                        )}
                        {dept.isActive === false && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-medium inline-flex items-center gap-0.5">
                            <EyeOff className="w-2.5 h-2.5" /> ซ่อนจากตัวเลือก
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 mt-1 flex items-center gap-3 flex-wrap">
                        <span>ชื่อย่อ: <strong className="text-gray-700">{dept.shortName || dept.name}</strong></span>
                        <span>ผู้ใช้งาน {uCount} คน</span>
                        <span>อุปกรณ์ {eCount} เครื่อง</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startEdit(dept)}
                        className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors flex items-center gap-1"
                        title="แก้ไขชื่อแผนก"
                      >
                        <Pencil className="w-3.5 h-3.5" /> แก้ไข
                      </button>

                      {dept.isBuiltin ? (
                        <button
                          type="button"
                          onClick={() => handleResetBuiltin(dept)}
                          className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-200 transition-colors flex items-center gap-1"
                          title="รีเซ็ตกลับเป็นชื่อมาตรฐานเริ่มต้น"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> รีเซ็ต
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDelete(dept)}
                          disabled={!canDelete}
                          className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1 transition-colors ${
                            canDelete
                              ? 'border-red-200 text-red-600 hover:bg-red-50'
                              : 'border-gray-200 text-gray-300 cursor-not-allowed'
                          }`}
                          title={
                            canDelete
                              ? 'ลบแผนกนี้'
                              : 'ไม่สามารถลบได้เนื่องจากยังมีผู้ใช้งานหรืออุปกรณ์อยู่ในแผนก'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" /> ลบ
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-gray-100 bg-gray-50 flex items-center justify-between">
          <span className="text-xs text-gray-500">
            ทั้งหมด {departments.length} แผนก (เปิดใช้งาน {departments.filter(d => d.isActive !== false).length} แผนก)
          </span>
          <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4">
            ปิดหน้าต่าง
          </button>
        </div>
      </div>
    </div>
  )
}
