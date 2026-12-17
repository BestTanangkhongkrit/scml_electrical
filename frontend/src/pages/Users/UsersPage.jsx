import { useState, useEffect } from 'react'
import api from '../../utils/api'
import { useDepartments } from '../../contexts/DepartmentContext'
import toast from 'react-hot-toast'
import { Plus, Pencil, UserX, UserCheck, Shield } from 'lucide-react'

const ROLE_LABELS = { admin: 'Admin', she: 'SHE', representative: 'ตัวแทนแผนก', inspector: 'ผู้ตรวจ' }
const ROLE_COLORS = { admin: 'bg-purple-100 text-purple-700', she: 'bg-blue-100 text-blue-700', representative: 'bg-teal-100 text-teal-700', inspector: 'bg-green-100 text-green-700' }

function UserModal({ userData, onClose, onSaved }) {
  const { departments } = useDepartments()
  const [form, setForm] = useState(userData || { employeeId:'', name:'', username:'', password:'', role:'inspector', department: departments[0]?.code || 'PD', position:'', isActive:true })
  const [saving, setSaving] = useState(false)
  const isEdit = !!userData?._id

  const handleSubmit = async (e) => {
    e.preventDefault(); setSaving(true)
    try {
      if (isEdit) {
        const { password, ...data } = form
        await api.put(`/users/${userData._id}`, data)
      } else {
        await api.post('/users', form)
      }
      toast.success(isEdit ? 'แก้ไขผู้ใช้สำเร็จ' : 'เพิ่มผู้ใช้สำเร็จ')
      onSaved()
    } catch (err) { toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-100">
          <h2 className="text-lg font-bold">{isEdit ? 'แก้ไขผู้ใช้' : 'เพิ่มผู้ใช้ใหม่'}</h2>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">รหัสพนักงาน *</label>
            <input className="input" value={form.employeeId} onChange={e=>setForm(p=>({...p,employeeId:e.target.value}))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">ชื่อ-นามสกุล *</label>
            <input className="input" value={form.name} onChange={e=>setForm(p=>({...p,name:e.target.value}))} required />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Username *</label>
            <input className="input" value={form.username} onChange={e=>setForm(p=>({...p,username:e.target.value}))} required disabled={isEdit} />
          </div>
          {!isEdit && (
            <div>
              <label className="block text-sm font-medium mb-1">รหัสผ่าน *</label>
              <input type="password" className="input" value={form.password} onChange={e=>setForm(p=>({...p,password:e.target.value}))} required minLength={6} />
            </div>
          )}
          <div>
            <label className="block text-sm font-medium mb-1">Role *</label>
            <select className="input" value={form.role} onChange={e=>setForm(p=>({...p,role:e.target.value}))}>
              <option value="inspector">ผู้ตรวจ</option>
              <option value="representative">ตัวแทนแผนก (ขอเบิกสติกเกอร์)</option>
              <option value="she">SHE</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {(form.role === 'representative' || form.role === 'inspector') && (
            <div>
              <label className="block text-sm font-medium mb-1">แผนกที่รับผิดชอบ</label>
              <select className="input" value={form.department || ''} onChange={e=>setForm(p=>({...p,department:e.target.value || null}))}>
                <option value="">ไม่มีแผนกที่รับผิดชอบ</option>
                {departments.map(d=><option key={d.code} value={d.code}>{d.code} — {d.name}</option>)}
              </select>
            </div>
          )}
          <div className="flex gap-3 pt-2">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">ยกเลิก</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function UsersPage() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal] = useState(null)

  const load = async () => {
    setLoading(true)
    try { const res = await api.get('/users'); setUsers(res.data.data) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  const handleToggle = async (u) => {
    try {
      await api.put(`/users/${u._id}`, { isActive: !u.isActive })
      toast.success(u.isActive ? 'ระงับบัญชีสำเร็จ' : 'เปิดใช้งานบัญชีสำเร็จ')
      load()
    } catch (err) { toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด') }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
          <Shield className="w-6 h-6 text-blue-600" /> จัดการผู้ใช้งาน
        </h1>
        <button onClick={() => setModal('add')} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" /> เพิ่มผู้ใช้
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"/></div>
      ) : (
        <div className="card p-0 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr className="text-left text-gray-500">
                <th className="px-4 py-3">รหัสพนักงาน</th>
                <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                <th className="px-4 py-3">Username</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">แผนก</th>
                <th className="px-4 py-3">สถานะ</th>
                <th className="px-4 py-3 text-center">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {users.map(u => (
                <tr key={u._id} className={`border-b border-gray-50 hover:bg-gray-50 ${!u.isActive ? 'opacity-50' : ''}`}>
                  <td className="px-4 py-3 font-mono">{u.employeeId}</td>
                  <td className="px-4 py-3 font-medium">{u.name}</td>
                  <td className="px-4 py-3 text-gray-500">{u.username}</td>
                  <td className="px-4 py-3">
                    <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${ROLE_COLORS[u.role]}`}>
                      {ROLE_LABELS[u.role]}
                    </span>
                  </td>
                  <td className="px-4 py-3">{u.department || '-'}</td>
                  <td className="px-4 py-3">
                    <span className={u.isActive ? 'badge-pass' : 'badge-fail'}>
                      {u.isActive ? 'ใช้งาน' : 'ระงับ'}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-center gap-2">
                      <button onClick={() => setModal(u)} title="แก้ไข"
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-lg"><Pencil className="w-4 h-4"/></button>
                      <button onClick={() => handleToggle(u)} title={u.isActive ? 'ระงับ' : 'เปิดใช้งาน'}
                        className={`p-1.5 rounded-lg ${u.isActive ? 'text-red-500 hover:bg-red-50' : 'text-green-600 hover:bg-green-50'}`}>
                        {u.isActive ? <UserX className="w-4 h-4"/> : <UserCheck className="w-4 h-4"/>}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modal && (
        <UserModal
          userData={modal === 'add' ? null : modal}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); load() }}
        />
      )}
    </div>
  )
}
