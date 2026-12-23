import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../contexts/AuthContext'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import api from '../../utils/api'
import DepartmentManagerModal from '../../components/DepartmentManagerModal'
import EquipmentDisplaySettingsModal from '../../components/EquipmentDisplaySettingsModal'
import BrandingSettingsModal from '../../components/BrandingSettingsModal'
import {
  getDefaultEquipmentPermissions,
  getUserEquipmentPermissions,
  getDefaultCrossDeptPermission,
  canUserCrossDepartmentInspect,
  PERMISSION_DURATION_UNITS,
  MAX_PERMISSION_DURATION_AMOUNT,
  parseDurationSpec,
  formatDurationLabel,
  getUserPermissionExpiry,
  formatPermissionRemaining,
  formatExpiryShortBadge,
  sortUsersForHierarchy
} from '../../utils/permissions'
import toast from 'react-hot-toast'
import {
  User, Shield, KeyRound, Save, Plus, Pencil, UserX, UserCheck, Search,
  Building, MapPin, Phone, Hash, Database, Cloud, ListChecks, Briefcase, LogOut,
  SlidersHorizontal, Check, XCircle, Clock, Pin, PinOff, Trash2, Eye, EyeOff, Copy,
  Palette, Bell, RotateCcw, RefreshCw
} from 'lucide-react'

async function copyPasswordText(text, onCopied) {
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    onCopied?.()
    toast.success('คัดลอกรหัสผ่านแล้ว')
  } catch {
    toast.error('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกจากหน้าจอ')
  }
}

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  she: 'เจ้าหน้าที่ จป. (SHE)',
  representative: 'ตัวแทนแผนก (ขอเบิกสติกเกอร์)',
  inspector: 'ผู้ตรวจความปลอดภัย'
}
const ROLE_SHORT_LABELS = {
  admin: 'Admin',
  she: 'จป. (SHE)',
  representative: 'ตัวแทนแผนก',
  inspector: 'ผู้ตรวจ'
}
const ROLE_BADGES = {
  admin: 'bg-purple-50 text-purple-700 border-purple-200',
  she: 'bg-blue-50 text-blue-700 border-blue-200',
  representative: 'bg-teal-50 text-teal-700 border-teal-200',
  inspector: 'bg-emerald-50 text-emerald-700 border-emerald-200'
}
const ROLE_AVATAR_GRADIENTS = {
  admin: 'from-purple-600 to-indigo-600 shadow-purple-500/20',
  she: 'from-blue-600 to-indigo-600 shadow-blue-500/20',
  representative: 'from-teal-600 to-cyan-600 shadow-teal-500/20',
  inspector: 'from-emerald-600 to-teal-600 shadow-emerald-500/20'
}

export default function ManageAccountPage() {
  const { user, updateProfile, refreshUser, logout } = useAuth()
  const { departments, getDeptName, getDeptShortName } = useDepartments()
  const { customization, getRoleLabel } = useCustomization()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const accountWidthCls = customization?.theme?.layoutWidth === 'wide' ? 'max-w-full' : 'max-w-6xl'
  const isAdminOrShe = user?.role === 'admin' || user?.role === 'she'
  const isAdmin = user?.role === 'admin'

  const [activeTab, setActiveTab] = useState(() => {
    const requested = searchParams.get('tab')
    return ['profile', 'all-users', 'system'].includes(requested) ? requested : 'profile'
  }) // 'profile' | 'all-users' | 'system'

  // My Profile Form State
  const [profileForm, setProfileForm] = useState({
    name: user?.name || '',
    department: user?.department || '',
    position: user?.position || '',
    responsibleArea: user?.responsibleArea || '',
    phone: user?.phone || ''
  })
  const [savingProfile, setSavingProfile] = useState(false)

  // Password Change Form State
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [changingPwd, setChangingPwd] = useState(false)

  // All Users State (Admin / SHE)
  const [usersList, setUsersList] = useState([])
  const [loadingUsers, setLoadingUsers] = useState(false)
  const [userModal, setUserModal] = useState(null) // null | { mode: 'create' | 'edit' | 'resetPwd', data }
  const [searchUser, setSearchUser] = useState('')
  const [deptFilter, setDeptFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('') // '' | 'active' | 'inactive'
  const [deleteConfirmUser, setDeleteConfirmUser] = useState(null)
  const [deletingUser, setDeletingUser] = useState(false)
  const [showDeptManager, setShowDeptManager] = useState(false)
  const [showDisplaySettings, setShowDisplaySettings] = useState(false)
  const [showBrandingModal, setShowBrandingModal] = useState(false)
  const [resetRequests, setResetRequests] = useState([])
  const [resolvingResetId, setResolvingResetId] = useState(null)
  const [createdDeptEvent, setCreatedDeptEvent] = useState(null)
  const [permGrantModal, setPermGrantModal] = useState(null) // { user, key, label }
  const [revealedPasswords, setRevealedPasswords] = useState({}) // { [userId]: { password, hasPassword, visible } }
  const [loadingPasswordIds, setLoadingPasswordIds] = useState({})
  const [copiedPasswordId, setCopiedPasswordId] = useState(null)
  const [nowTick, setNowTick] = useState(() => Date.now())

  // System & Cloud Storage State
  const [systemStatus, setSystemStatus] = useState(null)
  const [loadingSystemStatus, setLoadingSystemStatus] = useState(false)

  useEffect(() => {
    if (user) {
      setProfileForm({
        name: user.name || '',
        department: user.department || '',
        position: user.position || '',
        responsibleArea: user.responsibleArea || '',
        phone: user.phone || ''
      })
    }
  }, [user])

  useEffect(() => {
    const requested = searchParams.get('tab')
    if (isAdmin && ['profile', 'all-users', 'system'].includes(requested)) {
      setActiveTab(requested)
    }
  }, [searchParams, isAdmin])

  useEffect(() => {
    if (isAdminOrShe) {
      loadUsers()
    }
    if (isAdmin) {
      loadResetRequests()
    }
  }, [])

  useEffect(() => {
    if (isAdmin && activeTab === 'system') {
      loadSystemStatus()
    }
  }, [isAdmin, activeTab])

  const loadUsers = async ({ force = false } = {}) => {
    setLoadingUsers(true)
    try {
      const res = await api.get('/users', { forceRefresh: force })
      setUsersList(res.data.data || [])
      setNowTick(Date.now())
    } catch {
      // silent or handled
    } finally {
      setLoadingUsers(false)
    }
  }

  const loadResetRequests = async () => {
    if (!isAdmin) return
    try {
      const res = await api.get('/users/password-reset-requests')
      setResetRequests(Array.isArray(res.data?.data) ? res.data.data : [])
    } catch {
      // ignore non-critical alert load error
    }
  }

  const handleResolveResetRequest = async (reqItem, resetPassword = '0000') => {
    if (!isAdmin || !reqItem?.id) return
    setResolvingResetId(reqItem.id)
    try {
      const res = await api.post(`/users/password-reset-requests/${reqItem.id}/resolve`, {
        newPassword: resetPassword
      })
      toast.success(res.data?.message || `รีเซ็ตรหัสผ่านของ "${reqItem.name}" เป็น "${resetPassword}" เรียบร้อย`)
      if (reqItem.userId) {
        setRevealedPasswords(prev => {
          if (!prev[reqItem.userId]) return prev
          const next = { ...prev }
          delete next[reqItem.userId]
          return next
        })
      }
      await Promise.all([loadResetRequests(), loadUsers()])
      window.dispatchEvent(new Event('scml-reset-requests-updated'))
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถรีเซ็ตรหัสผ่านได้')
    } finally {
      setResolvingResetId(null)
    }
  }

  const handleDismissResetRequest = async (reqItem) => {
    if (!isAdmin || !reqItem?.id) return
    setResolvingResetId(reqItem.id)
    try {
      await api.post(`/users/password-reset-requests/${reqItem.id}/dismiss`)
      toast.success('ปิดการแจ้งเตือนคำขอรีเซ็ตแล้ว')
      await loadResetRequests()
      window.dispatchEvent(new Event('scml-reset-requests-updated'))
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถปิดการแจ้งเตือนได้')
    } finally {
      setResolvingResetId(null)
    }
  }

  const loadSystemStatus = async ({ force = false } = {}) => {
    if (loadingSystemStatus && force) return
    setLoadingSystemStatus(true)
    try {
      const res = await api.get('/system/status', { forceRefresh: force })
      setSystemStatus(res.data)
    } catch {
      // keep existing status card clean
    } finally {
      setLoadingSystemStatus(false)
    }
  }

  const handleProfileSubmit = async (e) => {
    e.preventDefault()
    setSavingProfile(true)
    try {
      await updateProfile(profileForm)
      toast.success('อัปเดตข้อมูลส่วนตัวสำเร็จ')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถอัปเดตข้อมูลได้')
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (e) => {
    e.preventDefault()
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      toast.error('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน')
      return
    }
    if (pwdForm.newPassword.length < 6) {
      toast.error('รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร')
      return
    }

    setChangingPwd(true)
    try {
      await api.post('/auth/change-password', {
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword
      })
      toast.success('เปลี่ยนรหัสผ่านสำเร็จ')
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
    } catch (err) {
      toast.error(err.response?.data?.message || 'เปลี่ยนรหัสผ่านไม่สำเร็จ')
    } finally {
      setChangingPwd(false)
    }
  }

  const handleToggleUserStatus = async (targetUser) => {
    if (!isAdmin) {
      toast.error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถเปลี่ยนสถานะได้')
      return
    }
    try {
      await api.put(`/users/${targetUser._id || targetUser.id}`, { isActive: !targetUser.isActive })
      toast.success(targetUser.isActive ? 'ระงับการใช้งานบัญชีสำเร็จ' : 'เปิดใช้งานบัญชีสำเร็จ')
      loadUsers()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    }
  }

  const handleToggleUserPin = async (targetUser) => {
    if (!isAdmin) {
      toast.error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถปักหมุดบัญชีได้')
      return
    }
    try {
      const nextPinned = !Boolean(targetUser.isPinned)
      await api.patch(`/users/${targetUser._id || targetUser.id}/pin`, { isPinned: nextPinned })
      toast.success(nextPinned ? `ปักหมุด "${targetUser.name}" ไว้บนสุดเรียบร้อย` : `ถอนการปักหมุด "${targetUser.name}" เรียบร้อย`)
      loadUsers()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถปักหมุดบัญชีได้')
    }
  }

  const handleDeleteUserConfirm = async () => {
    if (!isAdmin || !deleteConfirmUser) return
    const targetId = deleteConfirmUser._id || deleteConfirmUser.id
    setDeletingUser(true)
    try {
      const res = await api.delete(`/users/${targetId}`)
      toast.success(res.data?.message || `ลบบัญชี "${deleteConfirmUser.name}" เรียบร้อยแล้ว`)
      setDeleteConfirmUser(null)
      setRevealedPasswords(prev => {
        if (!prev[targetId]) return prev
        const next = { ...prev }
        delete next[targetId]
        return next
      })
      loadUsers()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถลบบัญชีผู้ใช้งานได้')
    } finally {
      setDeletingUser(false)
    }
  }

  const fetchUserPasswordById = async (targetUserId, { force = false, makeVisible } = {}) => {
    const uid = String(targetUserId || '')
    if (!isAdmin || !uid) return null
    const existing = revealedPasswords[uid]
    if (!force && existing && existing.hasPassword !== undefined) {
      if (typeof makeVisible === 'boolean') {
        setRevealedPasswords(prev => ({
          ...prev,
          [uid]: { ...existing, visible: makeVisible }
        }))
      }
      return existing
    }

    setLoadingPasswordIds(prev => ({ ...prev, [uid]: true }))
    try {
      const res = await api.get(`/users/${uid}/password`, { cache: false, forceRefresh: true })
      const data = res.data?.data || {}
      const entry = {
        password: data.password ?? null,
        hasPassword: Boolean(data.hasPassword && data.password !== null),
        visible: typeof makeVisible === 'boolean' ? makeVisible : Boolean(existing?.visible)
      }
      setRevealedPasswords(prev => ({ ...prev, [uid]: entry }))
      return entry
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถดูรหัสผ่านได้')
      return null
    } finally {
      setLoadingPasswordIds(prev => ({ ...prev, [uid]: false }))
    }
  }

  const handleToggleCardPassword = async (targetUser) => {
    const uid = String(targetUser?._id || targetUser?.id || '')
    if (!uid) return
    const current = revealedPasswords[uid]
    if (current?.visible) {
      setRevealedPasswords(prev => ({
        ...prev,
        [uid]: { ...prev[uid], visible: false }
      }))
      return
    }
    await fetchUserPasswordById(uid, { force: true, makeVisible: true })
  }

  const handleCopyCardPassword = (uid, plainPassword) => {
    copyPasswordText(plainPassword, () => {
      setCopiedPasswordId(uid)
      setTimeout(() => {
        setCopiedPasswordId(prev => (prev === uid ? null : prev))
      }, 1500)
    })
  }

  const openPermissionModal = (targetUser, permKey, permLabel) => {
    if (!isAdmin) {
      toast.error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถกำหนดสิทธิ์ได้')
      return
    }
    if (targetUser.role === 'admin') return
    setPermGrantModal({ user: targetUser, key: permKey, label: permLabel })
  }

  const handleApplyPermissionGrant = async (targetUser, permKey, permLabel, enabled, durationSpec = 'permanent') => {
    if (!isAdmin) {
      toast.error('เฉพาะผู้ดูแลระบบ (Admin) เท่านั้นที่สามารถกำหนดสิทธิ์ได้')
      return
    }
    if (targetUser.role === 'admin') return
    try {
      const durValue = typeof durationSpec === 'string'
        ? durationSpec
        : parseDurationSpec(durationSpec).key
      const payload = {
        [permKey]: Boolean(enabled),
        permissionDurations: {
          [permKey]: enabled ? durValue : 'permanent'
        }
      }
      await api.put(`/users/${targetUser._id || targetUser.id}`, payload)
      const summaryLabel = formatDurationLabel(durValue, { withTempPrefix: true })
      toast.success(
        enabled
          ? `เปิดสิทธิ์ "${permLabel}" ให้ ${targetUser.name} (${summaryLabel}) เรียบร้อย`
          : `ปิดสิทธิ์ "${permLabel}" ของ ${targetUser.name} เรียบร้อย`
      )
      setPermGrantModal(null)
      loadUsers()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถอัปเดตสิทธิ์ได้')
    }
  }

  const filteredUsers = sortUsersForHierarchy(
    usersList.filter(u => {
      const q = searchUser.toLowerCase()
      const matchesSearch = !q ||
        u.name?.toLowerCase().includes(q) ||
        u.username?.toLowerCase().includes(q) ||
        u.employeeId?.toLowerCase().includes(q) ||
        u.position?.toLowerCase().includes(q) ||
        u.responsibleArea?.toLowerCase().includes(q)
      const matchesDept = !deptFilter
        ? true
        : deptFilter === '__NONE__'
          ? !u.department
          : u.department === deptFilter
      const matchesRole = !roleFilter ? true : u.role === roleFilter
      const isUserActive = u.isActive !== false
      const matchesStatus = !statusFilter
        ? true
        : statusFilter === 'active'
          ? isUserActive
          : !isUserActive
      return matchesSearch && matchesDept && matchesRole && matchesStatus
    })
  )

  const pendingResetRequests = resetRequests.filter(r => r.status === 'pending')

  return (
    <div className={`space-y-6 ${accountWidthCls} mx-auto pb-8`}>
      {/* Page Header (Admin only) */}
      {isAdmin && (
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/80 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 flex-shrink-0 flex items-center justify-center bg-blue-100/70 text-blue-700 rounded-xl">
                <User className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 leading-snug">
                  จัดการบัญชีผู้ใช้งาน <span className="whitespace-nowrap">(Manage Account)</span>
                </h1>
                <p className="text-xs sm:text-sm text-gray-500 mt-0.5 leading-relaxed">
                  ข้อมูลผู้ตรวจความปลอดภัย ระบบสิทธิ์ และการดูแล<span className="whitespace-nowrap">บัญชีผู้ใช้งาน</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/equipment-types')}
              className="w-full sm:w-auto h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors shadow-xs flex-shrink-0"
            >
              <ListChecks className="w-4 h-4 flex-shrink-0" />
              <span>ประเภท & เช็คลิสต์</span>
            </button>
          </div>

          {/* Equal-width Navigation Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 bg-gray-100 p-1.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveTab('profile')}
              className={`w-full h-10 px-3 rounded-lg inline-flex items-center justify-center whitespace-nowrap transition-all ${
                activeTab === 'profile' ? 'bg-white text-blue-700 shadow-sm font-semibold' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              ข้อมูลบัญชีของฉัน
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('all-users')}
              className={`w-full h-10 px-3 rounded-lg inline-flex items-center justify-center whitespace-nowrap transition-all ${
                activeTab === 'all-users' ? 'bg-white text-blue-700 shadow-sm font-semibold' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              รายชื่อผู้ตรวจทั้งหมด ({usersList.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('system')}
              className={`w-full h-10 px-3 rounded-lg inline-flex items-center justify-center whitespace-nowrap transition-all ${
                activeTab === 'system' ? 'bg-white text-blue-700 shadow-sm font-semibold' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              ฐานข้อมูล SQL & Azure
            </button>
          </div>
        </div>
      )}

      {/* Pending Password Reset Notifications (Admin Only) */}
      {isAdmin && pendingResetRequests.length > 0 && (
        <div className="bg-rose-50/90 border border-rose-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-rose-900">
              <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center flex-shrink-0">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-extrabold text-rose-950">
                  แจ้งเตือนคำขอรีเซ็ตรหัสผ่านจากผู้ใช้งาน ({pendingResetRequests.length} รายการ)
                </h2>
                <p className="text-xs text-rose-700">
                  กดปุ่ม &quot;รีเซ็ตเป็น 0000&quot; เพื่อตั้งรหัสผ่านให้พนักงานเข้าสู่ระบบได้ทันที หรือเลือกตั้งรหัสใหม่เอง
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {pendingResetRequests.map(reqItem => {
              const matchedUser = usersList.find(
                u =>
                  String(u._id || u.id) === String(reqItem.userId) ||
                  String(u.username || '').toLowerCase() === String(reqItem.username || '').toLowerCase()
              )
              const busy = resolvingResetId === reqItem.id
              return (
                <div
                  key={reqItem.id}
                  className="bg-white rounded-xl border border-rose-200/80 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{reqItem.name || reqItem.username}</span>
                      <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                        @{reqItem.username}
                      </span>
                      {reqItem.department && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[10px] font-bold">
                          {reqItem.department}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      รหัสพนักงาน: {reqItem.employeeId || '-'} · ส่งคำขอเมื่อ{' '}
                      {reqItem.requestedAt
                        ? new Date(reqItem.requestedAt).toLocaleString('th-TH', { dateStyle: 'short', timeStyle: 'short' })
                        : '-'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleResolveResetRequest(reqItem, '0000')}
                      className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors shadow-2xs disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{busy ? 'กำลังรีเซ็ต...' : 'รีเซ็ตเป็น "0000"'}</span>
                    </button>
                    {matchedUser && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setUserModal({ mode: 'edit', data: matchedUser })}
                        className="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>ตั้งรหัสเอง</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDismissResetRequest(reqItem)}
                      className="h-9 px-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 text-xs font-semibold"
                      title="ปิดการแจ้งเตือน"
                    >
                      ปิด
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 1: PROFILE & PASSWORD */}
      {(!isAdmin || activeTab === 'profile') && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* User Card Summary */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-2xl flex items-center justify-center font-bold text-xl shadow-md shadow-blue-500/20">
                {user?.name?.[0] || 'U'}
              </div>
              <div>
                <h2 className="font-bold text-gray-900 text-base">{user?.name}</h2>
                <span className={`inline-block text-[11px] font-semibold px-2.5 py-0.5 rounded-full border mt-1 ${ROLE_BADGES[user?.role] || 'bg-gray-100'}`}>
                  {getRoleLabel(user?.role) || ROLE_LABELS[user?.role] || user?.role}
                </span>
              </div>
            </div>

            <hr className="border-gray-100" />

            <div className="space-y-3 text-xs sm:text-sm text-gray-600">
              <div className="flex items-center gap-2">
                <Hash className="w-4 h-4 text-gray-400" />
                <span className="text-gray-500">รหัสพนักงาน:</span>
                <span className="font-semibold text-gray-800 ml-auto">{user?.employeeId || '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-gray-400" />
                <span className="text-gray-500">แผนกที่รับผิดชอบ:</span>
                <span className="font-semibold text-gray-800 ml-auto text-right">
                  {user?.department ? `${user.department} — ${getDeptName(user.department)}` : 'ไม่มีแผนกที่รับผิดชอบ'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-gray-400" />
                <span className="text-gray-500">ตำแหน่ง:</span>
                <span className="font-semibold text-gray-800 ml-auto text-right">{user?.position || '-'}</span>
              </div>
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-gray-400" />
                <span className="text-gray-500">พื้นที่รับผิดชอบ:</span>
                <span className="font-semibold text-gray-800 ml-auto text-right">{user?.responsibleArea || 'ตามที่ได้รับมอบหมาย'}</span>
              </div>
              <div className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-gray-400" />
                <span className="text-gray-500">เบอร์โทรศัพท์:</span>
                <span className="font-semibold text-gray-800 ml-auto">{user?.phone || '-'}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-gray-100">
              <button
                type="button"
                onClick={() => {
                  logout()
                  navigate('/login')
                }}
                className="w-full py-2.5 px-4 rounded-xl border border-red-200 bg-red-50/70 hover:bg-red-100 text-red-700 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>ออกจากระบบ</span>
              </button>
            </div>
          </div>

          {/* Edit Profile & Password Sections */}
          <div className="lg:col-span-2 space-y-6">
            {/* Edit Profile Form */}
            <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm">
              <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
                <User className="w-5 h-5 text-blue-600" /> แก้ไขข้อมูลผู้ตรวจความปลอดภัย
              </h2>

              <form onSubmit={handleProfileSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      ชื่อ-นามสกุล / ชื่อผู้ตรวจ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      className="input"
                      value={profileForm.name}
                      onChange={e => setProfileForm(p => ({ ...p, name: e.target.value }))}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      ตำแหน่งของพนักงาน
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="เช่น หัวหน้าแผนก, ช่างเทคนิค, แม่บ้าน"
                      value={profileForm.position}
                      onChange={e => setProfileForm(p => ({ ...p, position: e.target.value }))}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      พื้นที่รับผิดชอบ (Responsible Area / Location)
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="เช่น โรงอาหาร, ไลน์ผลิต 1, ห้อง Lab"
                      value={profileForm.responsibleArea}
                      onChange={e => setProfileForm(p => ({ ...p, responsibleArea: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      เบอร์โทรศัพท์ติดต่อ
                    </label>
                    <input
                      type="text"
                      className="input"
                      placeholder="เช่น 081-234-5678"
                      value={profileForm.phone}
                      onChange={e => setProfileForm(p => ({ ...p, phone: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-gray-700">
                      แผนกที่รับผิดชอบ
                    </label>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setShowDeptManager(true)}
                        className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                      >
                        <Pencil className="w-3 h-3" /> แก้ไขชื่อ / เพิ่มแผนก
                      </button>
                    )}
                  </div>
                  <select
                    className="input"
                    value={profileForm.department || ''}
                    onChange={e => setProfileForm(p => ({ ...p, department: e.target.value }))}
                    disabled={!isAdmin}
                  >
                    <option value="">ไม่มีแผนกที่รับผิดชอบ</option>
                    {departments.map(d => (
                      <option key={d.code} value={d.code}>
                        {d.code} — {d.name}
                      </option>
                    ))}
                  </select>
                  {!isAdmin && (
                    <p className="text-[11px] text-gray-400 mt-1">* หากต้องการเปลี่ยนแผนก กรุณาแจ้งผู้ดูแลระบบ (Admin)</p>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={savingProfile} className="btn-primary flex items-center gap-2">
                    <Save className="w-4 h-4" />
                    {savingProfile ? 'กำลังบันทึก...' : 'บันทึกการเปลี่ยนแปลง'}
                  </button>
                </div>
              </form>
            </div>

            {/* Change Password Form */}
            <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm">
              <h2 className="text-base font-bold text-gray-900 mb-4 flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-600" /> เปลี่ยนรหัสผ่าน (Change Password)
              </h2>

              <form onSubmit={handlePasswordSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    รหัสผ่านปัจจุบัน <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="password"
                    className="input"
                    placeholder="กรอกรหัสผ่านเดิม"
                    value={pwdForm.currentPassword}
                    onChange={e => setPwdForm(p => ({ ...p, currentPassword: e.target.value }))}
                    required
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      รหัสผ่านใหม่ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="input"
                      placeholder="อย่างน้อย 6 ตัวอักษร"
                      value={pwdForm.newPassword}
                      onChange={e => setPwdForm(p => ({ ...p, newPassword: e.target.value }))}
                      required
                      minLength={6}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      ยืนยันรหัสผ่านใหม่ <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="password"
                      className="input"
                      placeholder="พิมพ์รหัสผ่านใหม่อีกครั้ง"
                      value={pwdForm.confirmPassword}
                      onChange={e => setPwdForm(p => ({ ...p, confirmPassword: e.target.value }))}
                      required
                      minLength={6}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button type="submit" disabled={changingPwd} className="btn-secondary flex items-center gap-2">
                    <KeyRound className="w-4 h-4" />
                    {changingPwd ? 'กำลังบันทึก...' : 'เปลี่ยนรหัสผ่าน'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: ALL USERS LIST & MANAGEMENT (Admin only) */}
      {activeTab === 'all-users' && isAdmin && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-sm p-4 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
                  ทะเบียนบัญชีผู้ใช้งานระบบ
                </h2>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {filteredUsers.length} จาก {usersList.length} บัญชี
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                จัดการสิทธิ์ตัวแทนตรวจความปลอดภัยประจำแผนก ({departments.length} แผนก) และการอนุญาตตรวจข้ามแผนก
              </p>
            </div>

            {isAdmin && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowBrandingModal(true)}
                  className="h-9 px-3.5 rounded-xl border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                >
                  <Palette className="w-3.5 h-3.5 text-amber-700" /> โลโก้ & ธีมระบบ
                </button>
                <button
                  type="button"
                  onClick={() => setShowDisplaySettings(true)}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-600" /> ตั้งค่าแสดงข้อมูลอุปกรณ์
                </button>
                <button
                  type="button"
                  onClick={() => setShowDeptManager(true)}
                  className="h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                >
                  <Building className="w-3.5 h-3.5 text-blue-600" /> จัดการแผนก
                </button>
                <button
                  type="button"
                  onClick={() => setUserModal({ mode: 'create', data: { role: 'inspector', department: '', isActive: true } })}
                  className="h-9 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm shadow-blue-600/20"
                >
                  <Plus className="w-4 h-4" /> เพิ่มผู้ใช้งานใหม่
                </button>
              </div>
            )}
          </div>

          {/* Role Summary & Account Status Filter Pills */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { key: '', label: `ทั้งหมด (${usersList.length})` },
                { key: 'admin', label: `Admin (${usersList.filter(u => u.role === 'admin').length})` },
                { key: 'she', label: `จป. SHE (${usersList.filter(u => u.role === 'she').length})` },
                { key: 'representative', label: `ตัวแทนแผนก (${usersList.filter(u => u.role === 'representative').length})` },
                { key: 'inspector', label: `ผู้ตรวจ (${usersList.filter(u => u.role === 'inspector').length})` }
              ].map(tab => {
                const active = roleFilter === tab.key
                return (
                  <button
                    key={tab.key || 'all'}
                    type="button"
                    onClick={() => setRoleFilter(tab.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 flex-shrink-0">
              {[
                {
                  key: '',
                  label: `ทุกสถานะ (${usersList.length})`,
                  activeCls: 'bg-slate-900 text-white border-slate-900',
                  idleCls: 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                },
                {
                  key: 'active',
                  label: `ใช้งาน (${usersList.filter(u => u.isActive !== false).length})`,
                  dotCls: 'bg-emerald-500',
                  activeCls: 'bg-emerald-600 text-white border-emerald-600',
                  idleCls: 'bg-emerald-50/70 text-emerald-700 border-emerald-200 hover:bg-emerald-100/70'
                },
                {
                  key: 'inactive',
                  label: `ระงับใช้งาน (${usersList.filter(u => u.isActive === false).length})`,
                  dotCls: 'bg-rose-500',
                  activeCls: 'bg-rose-600 text-white border-rose-600',
                  idleCls: 'bg-rose-50/70 text-rose-700 border-rose-200 hover:bg-rose-100/70'
                }
              ].map(st => {
                const active = statusFilter === st.key
                return (
                  <button
                    key={st.key || 'all-status'}
                    type="button"
                    onClick={() => setStatusFilter(st.key)}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all border inline-flex items-center gap-1.5 shadow-2xs ${
                      active ? st.activeCls : st.idleCls
                    }`}
                  >
                    {st.dotCls && (
                      <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : st.dotCls}`} />
                    )}
                    <span>{st.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <div className="relative sm:col-span-7">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="ค้นหาตามชื่อ, ตำแหน่ง, รหัสพนักงาน, Username, พื้นที่..."
                className="w-full h-10 pl-10 pr-9 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors"
                value={searchUser}
                onChange={e => setSearchUser(e.target.value)}
              />
              {searchUser && (
                <button
                  type="button"
                  onClick={() => setSearchUser('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  aria-label="ล้างคำค้นหา"
                >
                  <XCircle className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="sm:col-span-5">
              <select
                className="w-full h-10 px-3 rounded-xl border border-slate-200 bg-slate-50/50 focus:bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-colors"
                value={deptFilter}
                onChange={e => setDeptFilter(e.target.value)}
              >
                <option value="">ทุกแผนก ({departments.length} แผนก)</option>
                <option value="__NONE__">ไม่มีแผนกที่รับผิดชอบ</option>
                {departments.map(d => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* User Cards List */}
          {loadingUsers ? (
            <div className="py-12 text-center text-slate-400 text-sm">กำลังโหลดรายชื่อผู้ใช้...</div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-12 text-center text-slate-400 text-sm bg-slate-50/60 rounded-2xl border border-dashed border-slate-200">
              ไม่พบบัญชีผู้ใช้ตามเงื่อนไขที่ค้นหา
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Desktop Column Header */}
              <div className="hidden lg:grid lg:grid-cols-12 gap-4 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 border-b border-slate-100">
                <div className="col-span-4">ผู้ใช้งาน / รหัสพนักงาน</div>
                <div className="col-span-3">แผนก · ตำแหน่ง · พื้นที่</div>
                <div className="col-span-3">สิทธิ์จัดการอุปกรณ์ & ข้ามแผนก</div>
                <div className="col-span-2 text-right">จัดการ</div>
              </div>

              {filteredUsers.map(u => {
                const perms = {
                  ...getUserEquipmentPermissions(u, nowTick),
                  canCrossDepartmentInspect: canUserCrossDepartmentInspect(u, nowTick)
                }
                const permButtons = [
                  {
                    key: 'canAddEquipment',
                    short: 'เพิ่ม',
                    label: 'เพิ่มอุปกรณ์',
                    activeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200 shadow-2xs'
                  },
                  {
                    key: 'canEditEquipment',
                    short: 'แก้ไข',
                    label: 'แก้ไขอุปกรณ์',
                    activeCls: 'bg-blue-50 text-blue-700 border-blue-200 shadow-2xs'
                  },
                  {
                    key: 'canDeleteEquipment',
                    short: 'ลบ',
                    label: 'ลบอุปกรณ์',
                    activeCls: 'bg-rose-50 text-rose-700 border-rose-200 shadow-2xs'
                  },
                  {
                    key: 'canCrossDepartmentInspect',
                    short: 'ข้ามแผนก',
                    label: 'ตรวจเช็คข้ามแผนก',
                    activeCls: 'bg-amber-50 text-amber-800 border-amber-200 shadow-2xs'
                  }
                ]
                const avatarGrad = u.isActive
                  ? (ROLE_AVATAR_GRADIENTS[u.role] || ROLE_AVATAR_GRADIENTS.representative)
                  : 'from-slate-400 to-slate-500'
                const shortDept = u.department ? getDeptShortName(u.department) : ''
                const uid = String(u._id || u.id || '')
                const isSelfUser = uid === String(user?._id || user?.id)
                const pwdInfo = revealedPasswords[uid]
                const isPwdLoading = Boolean(loadingPasswordIds[uid])

                return (
                  <div
                    key={u._id || u.id}
                    className={`rounded-2xl border p-3.5 sm:p-4 transition-all grid grid-cols-1 lg:grid-cols-12 lg:items-center gap-3.5 ${
                      !u.isActive
                        ? 'bg-rose-50/25 border-rose-200 hover:border-rose-300 hover:shadow-sm'
                        : u.isPinned
                          ? 'bg-amber-50/25 border-amber-300 hover:border-amber-400 hover:shadow-sm'
                          : 'bg-white border-slate-200/85 hover:border-blue-200 hover:shadow-sm'
                    }`}
                  >
                    {/* Col 1: Avatar + Identity + Role + Pin + Status */}
                    <div className="lg:col-span-4 flex items-start gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${avatarGrad} text-white font-extrabold text-sm flex items-center justify-center flex-shrink-0 shadow-sm`}>
                        {u.name?.[0] || 'U'}
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-slate-900 text-sm leading-snug truncate">
                            {u.name}
                          </span>
                          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                            ROLE_BADGES[u.role] || 'bg-slate-100 text-slate-700 border-slate-200'
                          }`}>
                            {ROLE_SHORT_LABELS[u.role] || ROLE_LABELS[u.role] || u.role}
                          </span>
                          {u.isPinned && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
                              <Pin className="w-2.5 h-2.5 fill-amber-600 text-amber-700" /> ปักหมุด
                            </span>
                          )}
                          {!u.isActive && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-600 text-white border border-rose-600 whitespace-nowrap shadow-2xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-white" />
                              ระงับใช้งาน
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                          <span className="font-medium text-slate-600">รหัส: {u.employeeId || '-'}</span>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-[11px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded-md">
                            @{u.username}
                          </span>
                          {isAdmin && (
                            pwdInfo?.visible ? (
                              pwdInfo.hasPassword && pwdInfo.password !== null ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-300 bg-amber-50 text-amber-900 text-[11px] font-mono font-semibold max-w-full">
                                  <KeyRound className="w-3 h-3 text-amber-600 flex-shrink-0" />
                                  <span className="truncate max-w-[140px]" title={pwdInfo.password}>{pwdInfo.password}</span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyCardPassword(uid, pwdInfo.password)}
                                    className="p-0.5 rounded hover:bg-amber-200/70 text-amber-700 transition-colors"
                                    title="คัดลอกรหัสผ่าน"
                                    aria-label="คัดลอกรหัสผ่าน"
                                  >
                                    {copiedPasswordId === uid ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCardPassword(u)}
                                    className="p-0.5 rounded hover:bg-amber-200/70 text-amber-700 transition-colors"
                                    title="ซ่อนรหัสผ่าน"
                                    aria-label="ซ่อนรหัสผ่าน"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                  </button>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-slate-500 text-[11px]">
                                  <span>ยังไม่มีรหัสเดิม</span>
                                  <button
                                    type="button"
                                    onClick={() => setUserModal({ mode: 'edit', data: u })}
                                    className="text-blue-600 hover:underline font-semibold ml-0.5"
                                  >
                                    ตั้งใหม่
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleCardPassword(u)}
                                    className="p-0.5 rounded hover:bg-slate-200 text-slate-500 transition-colors"
                                    title="ซ่อน"
                                    aria-label="ซ่อน"
                                  >
                                    <EyeOff className="w-3 h-3" />
                                  </button>
                                </span>
                              )
                            ) : (
                              <button
                                type="button"
                                disabled={isPwdLoading}
                                onClick={() => handleToggleCardPassword(u)}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-slate-600 hover:text-amber-800 text-[11px] font-medium transition-colors whitespace-nowrap disabled:opacity-60"
                                title={u.hasViewablePassword === false ? 'ตรวจสอบข้อมูลรหัสผ่านเดิม' : 'ดูรหัสผ่านของผู้ใช้งาน'}
                              >
                                <Eye className="w-3 h-3" />
                                <span>{isPwdLoading ? 'กำลังดึง...' : 'ดูรหัสผ่าน'}</span>
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Col 2: Department, Position & Responsible Area */}
                    <div className="lg:col-span-3 min-w-0 space-y-1 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.department ? (
                          <>
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white font-bold text-[10px] tracking-wide whitespace-nowrap">
                              {u.department}
                            </span>
                            <span className="font-semibold text-slate-700 truncate" title={getDeptName(u.department)}>
                              {shortDept || getDeptName(u.department)}
                            </span>
                          </>
                        ) : (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 font-medium text-[11px] border border-slate-200">
                            ไม่มีแผนกที่รับผิดชอบ
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        {u.position && (
                          <span className="inline-flex items-center gap-1 text-blue-700 font-semibold">
                            <Briefcase className="w-3 h-3 text-blue-500 flex-shrink-0" />
                            <span className="truncate">{u.position}</span>
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 text-slate-500 min-w-0">
                          <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" />
                          <span className="truncate">{u.responsibleArea || 'ไม่ระบุพื้นที่'}</span>
                        </span>
                      </div>
                    </div>

                    {/* Col 3: Uniform 2x2 Permissions Grid */}
                    <div className="lg:col-span-3">
                      {u.role === 'admin' ? (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-50 text-purple-700 border border-purple-200 text-xs font-bold whitespace-nowrap">
                          <Shield className="w-3.5 h-3.5" />
                          <span>ครบทุกสิทธิ์ (Admin)</span>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                          {permButtons.map(pb => {
                            const enabled = Boolean(perms[pb.key])
                            const expStr = enabled ? getUserPermissionExpiry(u, pb.key, nowTick) : null
                            const expBadge = expStr ? formatExpiryShortBadge(expStr, nowTick) : ''
                            const expRemaining = expStr ? formatPermissionRemaining(expStr, nowTick) : ''
                            const hoverTitle = isAdmin
                              ? (enabled
                                  ? `${pb.label}: เปิดอยู่ (${expRemaining || 'ถาวร'}) — คลิกเพื่อกำหนดเวลาหรือปิดสิทธิ์`
                                  : `คลิกเพื่อเปิดสิทธิ์${pb.label} (กำหนดเวลาถาวร/ชั่วคราว)`)
                              : (enabled ? `${pb.label}: ${expRemaining || 'ถาวร'}` : `${pb.label}: ปิด`)
                            if (isAdmin) {
                              return (
                                <button
                                  key={pb.key}
                                  type="button"
                                  onClick={() => openPermissionModal(u, pb.key, pb.label)}
                                  title={hoverTitle}
                                  className={`h-8 px-2 rounded-xl text-[11px] font-bold border transition-all inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                                    enabled
                                      ? `${pb.activeCls} hover:opacity-85`
                                      : 'bg-slate-50 text-slate-400 border-slate-200 hover:border-slate-300 hover:text-slate-600'
                                  }`}
                                >
                                  {enabled ? (
                                    <Check className="w-3 h-3 flex-shrink-0 stroke-[2.5]" />
                                  ) : (
                                    <span className="w-1.5 h-1.5 rounded-full bg-slate-300 flex-shrink-0" />
                                  )}
                                  <span>{pb.short}</span>
                                  {enabled && expBadge && (
                                    <span className="ml-0.5 px-1 py-px rounded bg-white/85 text-[9px] font-extrabold tracking-tight border border-current/20 inline-flex items-center gap-0.5">
                                      <Clock className="w-2.5 h-2.5" />
                                      {expBadge}
                                    </span>
                                  )}
                                </button>
                              )
                            }
                            return (
                              <span
                                key={pb.key}
                                title={hoverTitle}
                                className={`h-8 px-2 rounded-xl text-[11px] font-semibold border inline-flex items-center justify-center gap-1 whitespace-nowrap ${
                                  enabled ? pb.activeCls : 'bg-slate-50 text-slate-400 border-slate-200'
                                }`}
                              >
                                {enabled && <Check className="w-3 h-3 flex-shrink-0" />}
                                <span>{pb.short}</span>
                                {enabled && expBadge && (
                                  <span className="ml-0.5 px-1 py-px rounded bg-white/85 text-[9px] font-extrabold border border-current/20 inline-flex items-center gap-0.5">
                                    <Clock className="w-2.5 h-2.5" />
                                    {expBadge}
                                  </span>
                                )}
                              </span>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {/* Col 4: Status & Action Buttons (Pin / Edit / Suspend / Delete) */}
                    {isAdmin && (
                      <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-1.5 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                        <span className={`lg:hidden inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          u.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-rose-600 text-white border border-rose-600'
                        }`}>
                          {u.isActive ? '● ใช้งานปกติ' : '● ระงับใช้งาน'}
                        </span>
                        <div className="flex items-center gap-1 ml-auto">
                          <button
                            type="button"
                            onClick={() => handleToggleUserPin(u)}
                            className={`p-2 rounded-xl border transition-colors ${
                              u.isPinned
                                ? 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
                                : 'border-slate-200 bg-white hover:bg-amber-50 hover:border-amber-200 text-slate-400 hover:text-amber-600'
                            }`}
                            title={u.isPinned ? 'ถอนการปักหมุดบัญชี' : 'ปักหมุดบัญชีไว้บนสุด'}
                            aria-label={u.isPinned ? 'ถอนการปักหมุดบัญชี' : 'ปักหมุดบัญชีไว้บนสุด'}
                          >
                            {u.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setUserModal({ mode: 'edit', data: u })}
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 text-slate-600 hover:text-blue-600 transition-colors"
                            title="แก้ไขข้อมูลและสิทธิ์"
                            aria-label="แก้ไขข้อมูลและสิทธิ์"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleUserStatus(u)}
                            className={`p-2 rounded-xl border transition-colors ${
                              u.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600'
                                : 'border-rose-600 bg-rose-600 hover:bg-rose-700 text-white shadow-2xs'
                            }`}
                            title={u.isActive ? 'ใช้งานปกติ (คลิกเพื่อระงับการใช้งาน)' : 'ถูกระงับใช้งาน (คลิกเพื่อเปิดใช้งาน)'}
                            aria-label={u.isActive ? 'ใช้งานปกติ (คลิกเพื่อระงับการใช้งาน)' : 'ถูกระงับใช้งาน (คลิกเพื่อเปิดใช้งาน)'}
                          >
                            {u.isActive ? <UserCheck className="w-3.5 h-3.5" /> : <UserX className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            disabled={isSelfUser}
                            onClick={() => setDeleteConfirmUser(u)}
                            className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-rose-50 hover:border-rose-300 text-slate-500 hover:text-rose-600 disabled:opacity-35 disabled:pointer-events-none transition-colors"
                            title={isSelfUser ? 'ไม่สามารถลบบัญชีตัวเองได้' : 'ลบบัญชีผู้ใช้งาน'}
                            aria-label={isSelfUser ? 'ไม่สามารถลบบัญชีตัวเองได้' : 'ลบบัญชีผู้ใช้งาน'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SQL DATABASE & MICROSOFT AZURE BLOB STORAGE STATUS (Admin only) */}
      {activeTab === 'system' && isAdmin && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* SQL Database Status Card */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 text-blue-700 rounded-xl">
                <Database className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">ฐานข้อมูล SQL Database</h3>
                <span className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border mt-1 ${
                  systemStatus?.database?.isLiveConfigured
                    ? 'bg-green-100 text-green-700 border-green-200'
                    : 'bg-amber-100 text-amber-700 border-amber-200'
                }`}>
                  {systemStatus?.database?.mode || 'Azure SQL Ready'}
                </span>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              ระบบจัดเก็บข้อมูลในโครงสร้างตารางเชิงสัมพันธ์ (Relational SQL Tables) เชื่อมต่อกับ
              <strong> {systemStatus?.database?.engine || 'Microsoft Azure SQL Database'}</strong>
            </p>

            <div className="p-4 bg-gray-50 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-gray-500">Engine:</span>
                <span className="font-semibold text-blue-600">{systemStatus?.database?.engine || 'Microsoft Azure SQL Database'}</span>
              </div>
              {systemStatus?.database?.server && (
                <div className="flex justify-between font-mono">
                  <span className="text-gray-500">Azure SQL Server:</span>
                  <span className="font-semibold text-emerald-600">{systemStatus.database.server}</span>
                </div>
              )}
              <div className="flex justify-between font-mono">
                <span className="text-gray-500">Schema File:</span>
                <span className="font-semibold text-blue-600">{systemStatus?.database?.schemaFile || 'database/schema.sql'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">ตาราง users:</span>
                <span className="font-semibold">{systemStatus?.database?.tables?.users || usersList.length} รายการ</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">ตาราง equipments:</span>
                <span className="font-semibold">{systemStatus?.database?.tables?.equipments || '-'} เครื่อง</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">ตาราง inspections:</span>
                <span className="font-semibold">{systemStatus?.database?.tables?.inspections || '-'} ประวัติการตรวจ</span>
              </div>
            </div>
          </div>

          {/* Microsoft Azure Storage Status Card */}
          <div className="bg-white p-6 rounded-2xl border border-gray-200/80 shadow-sm space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-sky-100 text-sky-700 rounded-xl">
                <Cloud className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900">Microsoft Azure Blob Storage</h3>
                <span className={`inline-block px-2.5 py-0.5 text-xs font-semibold rounded-full border mt-1 ${
                  systemStatus?.storage?.isLiveConfigured
                    ? 'bg-blue-100 text-blue-700 border-blue-200'
                    : 'bg-amber-100 text-amber-700 border-amber-200'
                }`}>
                  {systemStatus?.storage?.mode || 'Azure Storage Ready'}
                </span>
              </div>
            </div>

            <p className="text-sm text-gray-600">
              จัดเก็บรูปภาพหลักฐานการตรวจเช็คสภาพเครื่องมือ (ก่อนและหลังการตรวจ) บนคลาวด์
              <strong> Microsoft Azure Blob Storage Service</strong> เพื่อความปลอดภัยและความเสถียร 100%
            </p>

            <div className="p-4 bg-sky-50/60 rounded-xl space-y-2 text-xs">
              <div className="flex justify-between font-mono">
                <span className="text-gray-500">Service:</span>
                <span className="font-semibold text-sky-800">Microsoft Azure Storage</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-gray-500">Container:</span>
                <span className="font-semibold text-sky-800">{systemStatus?.storage?.containerName || 'scml-safety-inspections'}</span>
              </div>
              <div className="flex justify-between font-mono">
                <span className="text-gray-500">Storage Account:</span>
                <span className="font-semibold text-gray-700">{systemStatus?.storage?.accountName || 'scmlsafety'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">การเข้าถึงรูปภาพ:</span>
                <span className="font-semibold text-emerald-700">HTTPS Direct CDN / Safe Token</span>
              </div>
            </div>
          </div>

          {/* Azure Free Plan Optimization Card */}
          <div className="bg-white p-6 rounded-2xl border border-emerald-200/80 shadow-sm space-y-4 md:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-emerald-100 text-emerald-700 rounded-xl">
                  <Shield className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">
                    โหมดประหยัดทรัพยากร Microsoft Azure Free Plan (App Service F1 + SQL Free)
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    บีบอัด Gzip + แคชฝั่งเว็บ (อัปเดตเมื่อ เพิ่ม/ลบ/แก้ไข/กดรีเฟรชเท่านั้น ไม่ยิงพื้นหลัง) และปลุก SQL Auto-Pause อัตโนมัติ
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => loadSystemStatus({ force: true })}
                  disabled={loadingSystemStatus}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border border-gray-200 bg-gray-50 hover:bg-gray-100 text-gray-700 transition-colors disabled:opacity-60"
                  title="รีเฟรชสถานะระบบล่าสุด"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingSystemStatus ? 'animate-spin text-emerald-700' : ''}`} />
                  รีเฟรชสถานะ
                </button>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {systemStatus?.azureFreePlan?.appServiceTier || 'Free (F1) Optimized'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100">
                <div className="text-gray-500">Gzip Compression</div>
                <div className="font-bold text-emerald-800 mt-0.5">
                  {systemStatus?.azureFreePlan?.gzipCompression ? 'เปิดใช้งานแล้ว (~75% smaller)' : 'พร้อมใช้งาน'}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100">
                <div className="text-gray-500">Azure SQL Auto-Pause Wake</div>
                <div className="font-bold text-blue-800 mt-0.5">
                  Retry อัตโนมัติ (Pool Max: {systemStatus?.azureFreePlan?.sqlPoolMax || 5})
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-100">
                <div className="text-gray-500">โหมดดึงข้อมูล &amp; แคช</div>
                <div className="font-bold text-indigo-800 mt-0.5">
                  อัปเดตเฉพาะ เพิ่ม/ลบ/แก้ไข (Hit {systemStatus?.azureFreePlan?.catalogCache?.hits ?? 0})
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-amber-50/60 border border-amber-100">
                <div className="text-gray-500">Frontend Code Splitting</div>
                <div className="font-bold text-amber-900 mt-0.5">
                  React Lazy + 30d Asset Cache
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Add / Edit User (Admin Only) */}
      {userModal && (
        <UserEditModal
          modal={userModal}
          departments={departments}
          createdDeptEvent={createdDeptEvent}
          revealedEntry={userModal.data ? revealedPasswords[String(userModal.data._id || userModal.data.id)] : null}
          loadingPassword={userModal.data ? Boolean(loadingPasswordIds[String(userModal.data._id || userModal.data.id)]) : false}
          onRevealPassword={targetId => fetchUserPasswordById(targetId, { force: true })}
          onManageDepartments={() => setShowDeptManager(true)}
          onClose={() => setUserModal(null)}
          onSaved={() => {
            const editedId = userModal.data ? String(userModal.data._id || userModal.data.id) : null
            if (editedId) {
              setRevealedPasswords(prev => {
                if (!prev[editedId]) return prev
                const next = { ...prev }
                delete next[editedId]
                return next
              })
            }
            setUserModal(null)
            loadUsers()
            if (editedId && editedId === String(user?._id || user?.id)) {
              refreshUser?.({ force: true })
            }
            if (isAdmin) {
              loadResetRequests()
              window.dispatchEvent(new Event('scml-reset-requests-updated'))
            }
          }}
        />
      )}

      {/* Modal Grant / Set Duration / Revoke User Permission (Admin Only) */}
      {isAdmin && permGrantModal && (
        <PermissionGrantModal
          target={permGrantModal}
          onClose={() => setPermGrantModal(null)}
          onApply={handleApplyPermissionGrant}
        />
      )}

      {/* Modal Confirm Delete User (Admin Only) */}
      {isAdmin && deleteConfirmUser && (
        <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 border-b border-rose-100 bg-rose-50/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center flex-shrink-0">
                  <Trash2 className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-rose-950">ยืนยันการลบบัญชีผู้ใช้งาน</h3>
                  <p className="text-[11px] text-rose-700 truncate">
                    @{deleteConfirmUser.username} · {ROLE_SHORT_LABELS[deleteConfirmUser.role] || deleteConfirmUser.role}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={deletingUser}
                onClick={() => setDeleteConfirmUser(null)}
                className="p-1.5 rounded-lg text-rose-400 hover:text-rose-700 hover:bg-rose-100 transition-colors"
                aria-label="ปิดหน้าต่าง"
              >
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs text-slate-700">
              <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200 space-y-1">
                <div className="font-bold text-sm text-slate-900">{deleteConfirmUser.name}</div>
                <div className="text-slate-500">
                  รหัสพนักงาน: {deleteConfirmUser.employeeId || '-'} · {deleteConfirmUser.department || 'ไม่มีแผนกที่รับผิดชอบ'}
                </div>
              </div>
              <p className="leading-relaxed text-slate-600">
                คุณต้องการลบบัญชีผู้ใช้งานนี้ออกจากระบบถาวรใช่หรือไม่? บัญชีนี้จะไม่สามารถเข้าสู่ระบบได้อีก
                <span className="font-semibold text-slate-800"> แต่ประวัติการตรวจเช็คและรูปภาพเดิมที่ผู้ตรวจเคยบันทึกไว้จะยังคงอยู่ในระบบครบถ้วนเพื่อการตรวจสอบ (Audit)</span>
              </p>

              <div className="flex gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={() => setDeleteConfirmUser(null)}
                  className="btn-secondary flex-1"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  disabled={deletingUser}
                  onClick={handleDeleteUserConfirm}
                  className="flex-1 py-2.5 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {deletingUser ? 'กำลังลบ...' : 'ยืนยันลบผู้ใช้งาน'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Manage Departments (Admin Only) */}
      {isAdmin && (
        <>
          <DepartmentManagerModal
            isOpen={showDeptManager}
            onClose={() => setShowDeptManager(false)}
            onChanged={(code, action) => {
              loadUsers()
              if (activeTab === 'system') {
                loadSystemStatus({ force: true })
              }
              if (action === 'create' && code) {
                setCreatedDeptEvent({ code, ts: Date.now() })
              }
            }}
          />
          <EquipmentDisplaySettingsModal
            isOpen={showDisplaySettings}
            onClose={() => setShowDisplaySettings(false)}
          />
          <BrandingSettingsModal
            isOpen={showBrandingModal}
            onClose={() => setShowBrandingModal(false)}
          />
        </>
      )}
    </div>
  )
}

function UserEditModal({
  modal,
  departments,
  createdDeptEvent,
  revealedEntry,
  loadingPassword,
  onRevealPassword,
  onManageDepartments,
  onClose,
  onSaved
}) {
  const isCreate = modal.mode === 'create'
  const [form, setForm] = useState(() => {
    const data = modal.data || {}
    const perms = getUserEquipmentPermissions(data)
    return {
      ...data,
      ...perms,
      canCrossDepartmentInspect: canUserCrossDepartmentInspect(data)
    }
  })
  const [permDurations, setPermDurations] = useState(() => {
    const data = modal.data || {}
    const init = {}
    for (const k of ['canAddEquipment', 'canEditEquipment', 'canDeleteEquipment', 'canCrossDepartmentInspect']) {
      init[k] = {
        mode: getUserPermissionExpiry(data, k) ? 'keep' : 'permanent',
        amount: '1',
        unit: 'h'
      }
    }
    return init
  })
  const [saving, setSaving] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [copiedCurrent, setCopiedCurrent] = useState(false)

  const targetUserId = modal.data ? String(modal.data._id || modal.data.id || '') : ''

  const handleToggleStoredPassword = async () => {
    if (showCurrentPassword) {
      setShowCurrentPassword(false)
      return
    }
    const res = await onRevealPassword?.(targetUserId)
    if (res !== null) {
      setShowCurrentPassword(true)
    }
  }

  useEffect(() => {
    if (createdDeptEvent?.code) {
      setForm(p => ({ ...p, department: createdDeptEvent.code }))
    }
  }, [createdDeptEvent])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setSaving(true)
    try {
      const cleanDurations = {}
      if (form.role !== 'admin') {
        for (const k of ['canAddEquipment', 'canEditEquipment', 'canDeleteEquipment', 'canCrossDepartmentInspect']) {
          if (!form[k]) {
            cleanDurations[k] = 'permanent'
          } else {
            const cfg = permDurations[k] || { mode: 'permanent', amount: '1', unit: 'h' }
            cleanDurations[k] =
              cfg.mode === 'temporary'
                ? parseDurationSpec({ mode: 'temporary', amount: cfg.amount, unit: cfg.unit }).key
                : cfg.mode
          }
        }
      }
      const payload = {
        ...form,
        department: form.department ? form.department : null,
        ...(form.role === 'admin'
          ? {
              canAddEquipment: true,
              canEditEquipment: true,
              canDeleteEquipment: true,
              canCrossDepartmentInspect: true,
              permissionDurations: {}
            }
          : {
              canAddEquipment: Boolean(form.canAddEquipment),
              canEditEquipment: Boolean(form.canEditEquipment),
              canDeleteEquipment: Boolean(form.canDeleteEquipment),
              canCrossDepartmentInspect: Boolean(form.canCrossDepartmentInspect),
              permissionDurations: cleanDurations
            })
      }
      if (isCreate) {
        await api.post('/users', payload)
        toast.success('สร้างบัญชีผู้ใช้ใหม่สำเร็จ')
      } else {
        await api.put(`/users/${modal.data._id || modal.data.id}`, payload)
        toast.success('อัปเดตข้อมูลบัญชีสำเร็จ')
      }
      onSaved()
    } catch (err) {
      toast.error(err.response?.data?.message || 'เกิดข้อผิดพลาด')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <h3 className="font-bold text-gray-900 text-lg">
            {isCreate ? '➕ เพิ่มบัญชีผู้ใช้ใหม่' : '✏️ แก้ไขข้อมูลบัญชีผู้ใช้'}
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-2xl font-bold">&times;</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ชื่อ-นามสกุล / ชื่อผู้ตรวจ *
              </label>
              <input
                type="text"
                className="input text-sm"
                value={form.name || ''}
                onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                รหัสพนักงาน *
              </label>
              <input
                type="text"
                className="input text-sm"
                value={form.employeeId || ''}
                onChange={e => setForm(p => ({ ...p, employeeId: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                ตำแหน่งของพนักงาน
              </label>
              <input
                type="text"
                className="input text-sm"
                placeholder="เช่น หัวหน้าแผนก, ช่างเทคนิค"
                value={form.position || ''}
                onChange={e => setForm(p => ({ ...p, position: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                สิทธิ์การใช้งาน (Role) *
              </label>
              <select
                className="input text-sm"
                value={form.role || 'inspector'}
                onChange={e => {
                  const nextRole = e.target.value
                  const defaults = getDefaultEquipmentPermissions(nextRole)
                  setForm(p => ({
                    ...p,
                    role: nextRole,
                    ...defaults,
                    canCrossDepartmentInspect: getDefaultCrossDeptPermission(nextRole)
                  }))
                  setPermDurations({
                    canAddEquipment: { mode: 'permanent', amount: '1', unit: 'h' },
                    canEditEquipment: { mode: 'permanent', amount: '1', unit: 'h' },
                    canDeleteEquipment: { mode: 'permanent', amount: '1', unit: 'h' },
                    canCrossDepartmentInspect: { mode: 'permanent', amount: '1', unit: 'h' }
                  })
                }}
              >
                <option value="inspector">ผู้ตรวจความปลอดภัย (Inspector)</option>
                <option value="representative">ตัวแทนแผนก (ตรวจสอบและขอเบิกสติกเกอร์)</option>
                <option value="she">เจ้าหน้าที่ จป. (SHE)</option>
                <option value="admin">ผู้ดูแลระบบ (Admin)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                Username *
              </label>
              <input
                type="text"
                className="input text-sm"
                value={form.username || ''}
                onChange={e => setForm(p => ({ ...p, username: e.target.value }))}
                required
                disabled={!isCreate}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                {isCreate ? 'รหัสผ่าน *' : 'เปลี่ยนรหัสผ่านใหม่ (เว้นว่างได้)'}
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  className="input text-sm pr-10"
                  placeholder={isCreate ? 'รหัสผ่านอย่างน้อย 6 ตัว' : 'หากต้องการเปลี่ยนรหัส (อย่างน้อย 4 ตัว)'}
                  value={form.password || ''}
                  onChange={e => setForm(p => ({ ...p, password: e.target.value }))}
                  required={isCreate}
                  minLength={isCreate ? 6 : 4}
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword(v => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
                  title={showNewPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่านที่พิมพ์'}
                  aria-label={showNewPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่านที่พิมพ์'}
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>

          {!isCreate && (
            <div className="p-3 rounded-2xl border border-amber-200 bg-amber-50/60 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-amber-950 inline-flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                  รหัสผ่านปัจจุบันของพนักงาน
                </span>
                <div className="flex items-center gap-1.5">
                  {showCurrentPassword && revealedEntry?.hasPassword && revealedEntry?.password !== null && (
                    <button
                      type="button"
                      onClick={() => copyPasswordText(revealedEntry.password, () => {
                        setCopiedCurrent(true)
                        setTimeout(() => setCopiedCurrent(false), 1500)
                      })}
                      className="h-7 px-2.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-800 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                    >
                      {copiedCurrent ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedCurrent ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={loadingPassword}
                    onClick={handleToggleStoredPassword}
                    className="h-7 px-2.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-60"
                  >
                    {showCurrentPassword ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>
                      {loadingPassword
                        ? 'กำลังโหลด...'
                        : showCurrentPassword
                          ? 'ซ่อนรหัสผ่าน'
                          : 'ดูรหัสผ่าน'}
                    </span>
                  </button>
                </div>
              </div>

              {showCurrentPassword ? (
                revealedEntry?.hasPassword && revealedEntry?.password !== null ? (
                  <div className="px-3 py-2 rounded-xl bg-white border border-amber-200 font-mono text-sm font-bold text-slate-900 tracking-wide select-all break-all">
                    {revealedEntry.password}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-900 bg-white/80 rounded-xl px-3 py-2 border border-amber-200/80 leading-relaxed">
                    ยังไม่พบข้อมูลรหัสผ่านเดิมในระบบ (บัญชีสร้างไว้ก่อนอัปเดต) — ระบบจะบันทึกให้อัตโนมัติเมื่อพนักงานเข้าสู่ระบบครั้งถัดไป หรือ Admin ตั้งรหัสผ่านใหม่ในช่องด้านบน
                  </p>
                )
              ) : (
                <div className="px-3 py-1.5 rounded-xl bg-white/80 border border-amber-200/70 font-mono text-xs text-slate-500 flex items-center justify-between gap-2">
                  <span>••••••••</span>
                  <span className="font-sans text-[11px] text-amber-800">
                    {modal.data?.hasViewablePassword === false
                      ? 'รอล็อกอินครั้งถัดไป หรือตั้งรหัสผ่านใหม่'
                      : 'กด "ดูรหัสผ่าน" เพื่อแสดง'}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold text-gray-700">
                  แผนกที่รับผิดชอบ
                </label>
                {onManageDepartments && (
                  <button
                    type="button"
                    onClick={onManageDepartments}
                    className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 hover:underline flex items-center gap-1"
                  >
                    <Pencil className="w-3 h-3" /> แก้ไข / เพิ่มแผนก
                  </button>
                )}
              </div>
              <select
                className="input text-sm"
                value={form.department || ''}
                onChange={e => setForm(p => ({ ...p, department: e.target.value }))}
              >
                <option value="">ไม่มีแผนกที่รับผิดชอบ</option>
                {departments.map(d => (
                  <option key={d.code} value={d.code}>{d.code} — {d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                พื้นที่รับผิดชอบ (Location / Zone)
              </label>
              <input
                type="text"
                className="input text-sm"
                placeholder="เช่น อาคารผลิต 1, ห้อง Lab"
                value={form.responsibleArea || ''}
                onChange={e => setForm(p => ({ ...p, responsibleArea: e.target.value }))}
              />
            </div>
          </div>

          {/* Per-user Equipment Permissions */}
          <div className="p-3.5 rounded-2xl border border-blue-200 bg-blue-50/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-blue-950 flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-blue-600" />
                สิทธิ์การใช้งานและระยะเวลา (กำหนดได้รายคน)
              </span>
              {(form.role === 'representative' || form.role === 'inspector') && (
                <span className="text-[10px] font-semibold text-blue-700 bg-white px-2 py-0.5 rounded-full border border-blue-200">
                  {form.department ? `เฉพาะแผนก ${form.department}` : 'ไม่มีแผนกที่รับผิดชอบ'}
                </span>
              )}
            </div>

            {form.role === 'admin' ? (
              <p className="text-xs text-blue-800 bg-white/80 rounded-xl p-2.5 border border-blue-100">
                บัญชีผู้ดูแลระบบ (Admin) ได้รับสิทธิ์เพิ่ม แก้ไข ลบ และตรวจเช็คข้ามแผนกทั้งหมดแบบถาวรโดยอัตโนมัติ
              </p>
            ) : (
              <div className="space-y-2">
                {[
                  {
                    key: 'canAddEquipment',
                    title: 'สิทธิ์ในการเพิ่มอุปกรณ์',
                    desc: 'สามารถลงทะเบียนเครื่องใช้ไฟฟ้าใหม่เข้าทะเบียนอุปกรณ์ได้'
                  },
                  {
                    key: 'canEditEquipment',
                    title: 'สิทธิ์ในการแก้ไขอุปกรณ์',
                    desc: 'สามารถแก้ไขข้อมูล รูปภาพ และเปิด/งดใช้งานอุปกรณ์ชั่วคราวได้'
                  },
                  {
                    key: 'canDeleteEquipment',
                    title: 'สิทธิ์ในการลบอุปกรณ์',
                    desc: 'สามารถลบรายการอุปกรณ์ออกจากทะเบียนได้'
                  },
                  {
                    key: 'canCrossDepartmentInspect',
                    title: 'สิทธิ์ในการตรวจเช็คข้ามแผนก',
                    desc: 'สามารถดูและตรวจเช็คอุปกรณ์ รวมถึงสติกเกอร์ของแผนกอื่นนอกเหนือจากแผนกประจำได้'
                  }
                ].map(item => {
                  const checked = Boolean(form[item.key])
                  const existingExp = getUserPermissionExpiry(modal.data, item.key)
                  const rawCfg = permDurations[item.key]
                  const cfg = rawCfg && typeof rawCfg === 'object'
                    ? rawCfg
                    : { mode: existingExp ? 'keep' : 'permanent', amount: '1', unit: 'h' }
                  const effMode = !existingExp && cfg.mode === 'keep' ? 'permanent' : cfg.mode
                  const badgeLabel = effMode === 'keep'
                    ? formatPermissionRemaining(existingExp)
                    : effMode === 'permanent'
                      ? 'ถาวร'
                      : formatDurationLabel({ mode: 'temporary', amount: cfg.amount, unit: cfg.unit }, { withTempPrefix: true })
                  return (
                    <div
                      key={item.key}
                      className={`p-2.5 rounded-xl bg-white border transition-colors text-xs space-y-2 ${
                        checked ? 'border-blue-200' : 'border-gray-200'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={e => {
                            const nextChecked = e.target.checked
                            setForm(p => ({ ...p, [item.key]: nextChecked }))
                            if (!nextChecked) {
                              setPermDurations(d => ({
                                ...d,
                                [item.key]: { mode: 'permanent', amount: '1', unit: 'h' }
                              }))
                            }
                          }}
                          className="mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <span className="font-bold text-gray-800">{item.title}</span>
                            {checked && (
                              <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                effMode === 'keep'
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : effMode === 'permanent'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                              }`}>
                                <Clock className="w-2.5 h-2.5" />
                                {badgeLabel}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-gray-500">{item.desc}</div>
                        </div>
                      </label>

                      {checked && (
                        <div className="pl-6 pt-1.5 border-t border-slate-100 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              ระยะเวลาให้สิทธิ์:
                            </span>
                            <select
                              className="input text-xs py-1 px-2.5 h-8 w-auto min-w-[175px]"
                              value={effMode}
                              onChange={e => setPermDurations(d => ({
                                ...d,
                                [item.key]: { ...cfg, mode: e.target.value }
                              }))}
                            >
                              {existingExp && (
                                <option value="keep">
                                  คงเวลาเดิม ({formatPermissionRemaining(existingExp)})
                                </option>
                              )}
                              <option value="permanent">ถาวร (ไม่จำกัดเวลา)</option>
                              <option value="temporary">ชั่วคราว (ระบุตัวเลข)</option>
                            </select>
                          </div>

                          {effMode === 'temporary' && (
                            <TemporaryDurationFields
                              compact
                              amount={cfg.amount}
                              unit={cfg.unit}
                              onAmountChange={val => setPermDurations(d => ({
                                ...d,
                                [item.key]: { ...cfg, mode: 'temporary', amount: val }
                              }))}
                              onUnitChange={val => setPermDurations(d => ({
                                ...d,
                                [item.key]: { ...cfg, mode: 'temporary', unit: val }
                              }))}
                            />
                          )}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="flex gap-2 pt-3">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">
              ยกเลิก
            </button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? 'กำลังบันทึก...' : 'บันทึกข้อมูล'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

function TemporaryDurationFields({
  amount,
  unit,
  onAmountChange,
  onUnitChange,
  onActivate,
  compact = false,
  disabled = false
}) {
  const numVal = parseInt(amount, 10)
  const validNum = Number.isFinite(numVal) ? numVal : 1
  const stepBy = (delta) => {
    onActivate?.()
    const next = Math.min(MAX_PERMISSION_DURATION_AMOUNT, Math.max(1, validNum + delta))
    onAmountChange(String(next))
  }
  const handleBlur = () => {
    const raw = parseInt(amount, 10)
    const clamped = Math.min(MAX_PERMISSION_DURATION_AMOUNT, Math.max(1, Number.isFinite(raw) ? raw : 1))
    if (String(clamped) !== String(amount)) {
      onAmountChange(String(clamped))
    }
  }

  return (
    <div className={`grid grid-cols-2 ${compact ? 'gap-2' : 'gap-2.5'}`}>
      <div>
        {!compact && (
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">จำนวน</label>
        )}
        <div className="flex items-stretch rounded-xl border border-slate-200 bg-white overflow-hidden focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100">
          <button
            type="button"
            disabled={disabled || validNum <= 1}
            onClick={() => stepBy(-1)}
            aria-label="ลดจำนวนเวลา"
            className={`${compact ? 'px-2 text-xs' : 'px-3 text-sm'} font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors border-r border-slate-200`}
          >
            -
          </button>
          <input
            type="number"
            min={1}
            max={MAX_PERMISSION_DURATION_AMOUNT}
            inputMode="numeric"
            disabled={disabled}
            value={amount}
            onFocus={() => onActivate?.()}
            onChange={e => {
              onActivate?.()
              const raw = e.target.value
              if (raw === '') {
                onAmountChange('')
                return
              }
              const parsed = parseInt(raw, 10)
              if (Number.isFinite(parsed)) {
                onAmountChange(String(Math.min(MAX_PERMISSION_DURATION_AMOUNT, Math.max(0, parsed))))
              }
            }}
            onBlur={handleBlur}
            className={`w-full text-center font-bold text-slate-900 focus:outline-none bg-transparent ${
              compact ? 'py-1 text-xs' : 'py-2 text-sm'
            }`}
          />
          <button
            type="button"
            disabled={disabled || validNum >= MAX_PERMISSION_DURATION_AMOUNT}
            onClick={() => stepBy(1)}
            aria-label="เพิ่มจำนวนเวลา"
            className={`${compact ? 'px-2 text-xs' : 'px-3 text-sm'} font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors border-l border-slate-200`}
          >
            +
          </button>
        </div>
      </div>

      <div>
        {!compact && (
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">หน่วยเวลา</label>
        )}
        <select
          disabled={disabled}
          value={unit}
          onFocus={() => onActivate?.()}
          onChange={e => {
            onActivate?.()
            onUnitChange(e.target.value)
          }}
          className={`input w-full font-semibold text-slate-800 ${
            compact ? 'text-xs py-1 px-2.5 h-8' : 'text-sm py-2 px-3 h-[38px]'
          }`}
        >
          {PERMISSION_DURATION_UNITS.map(u => (
            <option key={u.key} value={u.key}>{u.label}</option>
          ))}
        </select>
      </div>
    </div>
  )
}

function PermissionGrantModal({ target, onClose, onApply }) {
  const { user: targetUser, key: permKey, label: permLabel } = target
  const currentEnabled = permKey === 'canCrossDepartmentInspect'
    ? canUserCrossDepartmentInspect(targetUser)
    : Boolean(getUserEquipmentPermissions(targetUser)[permKey])
  const currentExpiry = currentEnabled ? getUserPermissionExpiry(targetUser, permKey) : null
  const [grantMode, setGrantMode] = useState('permanent') // 'permanent' | 'temporary'
  const [tempAmount, setTempAmount] = useState('1')
  const [tempUnit, setTempUnit] = useState('h')
  const [submitting, setSubmitting] = useState(false)

  const tempSpec = parseDurationSpec({ mode: 'temporary', amount: tempAmount, unit: tempUnit })
  const previewExpiryText = new Date(Date.now() + tempSpec.ms).toLocaleString('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short'
  })

  const handleSubmit = async (enableFlag) => {
    setSubmitting(true)
    try {
      const durSpec = grantMode === 'permanent' ? 'permanent' : tempSpec.key
      await onApply(targetUser, permKey, permLabel, enableFlag, durSpec)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-slate-900/55 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden my-4">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3 bg-gradient-to-r from-slate-900 via-slate-800 to-blue-900 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center flex-shrink-0">
              <Shield className="w-4.5 h-4.5 text-blue-200" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold truncate">กำหนดสิทธิ์: {permLabel}</h3>
              <p className="text-[11px] text-slate-300 truncate">
                {targetUser.name} {targetUser.department ? `(${targetUser.department})` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
            aria-label="ปิดหน้าต่าง"
          >
            <XCircle className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Current Status Banner */}
          <div className={`p-3 rounded-2xl border text-xs flex items-start justify-between gap-2 ${
            currentEnabled
              ? (currentExpiry
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900')
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}>
            <div className="space-y-0.5">
              <div className="font-bold flex items-center gap-1.5">
                {currentEnabled ? <Check className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                <span>
                  สถานะปัจจุบัน:{' '}
                  {!currentEnabled
                    ? 'ปิดใช้งานอยู่'
                    : currentExpiry
                      ? `เปิดชั่วคราว (${formatPermissionRemaining(currentExpiry)})`
                      : 'เปิดใช้งานถาวร (ไม่จำกัดเวลา)'}
                </span>
              </div>
              {currentEnabled && currentExpiry && (
                <div className="text-[11px] opacity-85">
                  หมดอายุอัตโนมัติ: {new Date(currentExpiry).toLocaleString('th-TH', {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                  })}
                </div>
              )}
            </div>
            {currentEnabled && (
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] whitespace-nowrap transition-colors shadow-xs disabled:opacity-60"
              >
                ปิดสิทธิ์นี้
              </button>
            )}
          </div>

          {/* Grant Mode & Numeric Temporary Picker */}
          <div className="space-y-2.5">
            <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              เลือกรูปแบบและระยะเวลา
            </label>

            {/* Permanent Option Card */}
            <button
              type="button"
              onClick={() => setGrantMode('permanent')}
              className={`w-full px-3.5 py-3 rounded-2xl border text-left transition-all flex items-center justify-between gap-2 ${
                grantMode === 'permanent'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300 hover:bg-slate-50'
              }`}
            >
              <div>
                <div className="text-xs font-bold">ถาวร (ไม่จำกัดเวลา)</div>
                <div className={`text-[11px] ${grantMode === 'permanent' ? 'text-white/90' : 'text-slate-400'}`}>
                  Admin สามารถเปิดหรือปิดสิทธิ์นี้ได้ตลอดเวลา
                </div>
              </div>
              {grantMode === 'permanent' && <Check className="w-4 h-4 flex-shrink-0" />}
            </button>

            {/* Temporary Custom Number + Unit Option Card */}
            <div
              onClick={() => setGrantMode('temporary')}
              className={`rounded-2xl border p-3.5 transition-all space-y-3 cursor-pointer ${
                grantMode === 'temporary'
                  ? 'bg-blue-50/75 border-blue-500 ring-2 ring-blue-100'
                  : 'bg-white border-slate-200 hover:border-blue-300'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className={`text-xs font-bold ${grantMode === 'temporary' ? 'text-blue-950' : 'text-slate-800'}`}>
                    ชั่วคราว (ระบุระยะเวลา)
                  </div>
                  <div className={`text-[11px] ${grantMode === 'temporary' ? 'text-blue-700' : 'text-slate-400'}`}>
                    เลือกตัวเลขและหน่วยเวลา เมื่อครบกำหนดระบบจะปิดสิทธิ์อัตโนมัติ
                  </div>
                </div>
                {grantMode === 'temporary' && (
                  <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center flex-shrink-0">
                    <Check className="w-3 h-3 stroke-[2.5]" />
                  </span>
                )}
              </div>

              <div onClick={e => e.stopPropagation()}>
                <TemporaryDurationFields
                  amount={tempAmount}
                  unit={tempUnit}
                  disabled={submitting}
                  onActivate={() => setGrantMode('temporary')}
                  onAmountChange={setTempAmount}
                  onUnitChange={setTempUnit}
                />
              </div>

              {grantMode === 'temporary' && (
                <div className="px-2.5 py-1.5 rounded-xl bg-white border border-blue-200 text-[11px] text-blue-900 font-medium flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-blue-600 flex-shrink-0" />
                  <span>
                    ครบกำหนดใน <strong>{formatDurationLabel(tempSpec)}</strong> (สิ้นสุด {previewExpiryText})
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="btn-secondary flex-1"
            >
              ยกเลิก
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(true)}
              className="btn-primary flex-1"
            >
              {submitting
                ? 'กำลังบันทึก...'
                : (currentEnabled ? 'บันทึกการตั้งค่า' : 'ยืนยันการเปิดสิทธิ์')}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
