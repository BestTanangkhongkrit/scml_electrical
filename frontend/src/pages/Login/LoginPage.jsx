import { useState, useEffect } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useBranding } from '../../contexts/BrandingContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useNavigate } from 'react-router-dom'
import api from '../../utils/api'
import toast from 'react-hot-toast'
import {
  Shield, Eye, EyeOff, User, Lock, KeyRound,
  UserCheck, ArrowLeft
} from 'lucide-react'

function ForgotPasswordModal({ isOpen, initialUsername = '', isCoffee, onClose }) {
  const [username, setUsername] = useState(initialUsername)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setUsername(initialUsername || '')
    }
  }, [isOpen, initialUsername])

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    e.preventDefault()
    const clean = String(username || '').trim()
    if (!clean) {
      toast.error('กรุณากรอกชื่อผู้ใช้งานที่ต้องการรีเซ็ท')
      return
    }
    setSubmitting(true)
    try {
      const res = await api.post('/auth/forgot-password', { username: clean })
      toast.success(res.data?.message || 'ส่งแจ้งเตือนไปยังแอดมินเรียบร้อยแล้ว')
      onClose?.()
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถส่งคำขอรีเซ็ตรหัสผ่านได้')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-100 w-full max-w-md p-6 sm:p-7 space-y-5 animate-in fade-in zoom-in-95">
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
              isCoffee ? 'bg-[#f6efe4] text-[#8a4424]' : 'bg-blue-50 text-blue-600'
            }`}
          >
            <KeyRound className="w-6 h-6" />
          </div>
          <h3 className="text-xl font-extrabold text-slate-900">ขอรีเซ็ทรหัสผ่าน</h3>
          <p className="text-sm text-slate-500 leading-relaxed max-w-sm">
            ระบบจะส่งการแจ้งเตือนไปยังแอดมิน เพื่อให้แอดมินทำการรีเซ็ทรหัสผ่านเป็น &quot;0000&quot; ให้แก่คุณ
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1.5">
              ชื่อผู้ใช้งานที่ต้องการรีเซ็ท
            </label>
            <input
              type="text"
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="กรอกชื่อผู้ใช้งานของคุณ"
              required
              className={`w-full h-11 px-4 rounded-xl border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                isCoffee
                  ? 'bg-[#fbf8f1] border-[#e3d9c6] focus:border-[#8a4424] focus:ring-[#8a4424]/20'
                  : 'bg-slate-50 border-slate-200 focus:border-blue-500 focus:ring-blue-500/20'
              }`}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className={`h-11 rounded-xl text-sm font-bold transition-colors ${
                isCoffee
                  ? 'bg-[#f5efe2] hover:bg-[#ebe1cd] text-[#4c3423]'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`h-11 rounded-xl text-sm font-bold text-white shadow-md transition-colors disabled:opacity-60 ${
                isCoffee
                  ? 'bg-[#8a4424] hover:bg-[#70351a] shadow-[#8a4424]/20'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
              }`}
            >
              {submitting ? 'กำลังส่ง...' : 'ส่งแจ้งเตือนแอดมิน'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default function LoginPage() {
  const { login, loginAsGuest, register } = useAuth()
  const { branding } = useBranding()
  const { customization } = useCustomization()
  const { departments } = useDepartments()
  const navigate = useNavigate()

  const allowGuest = customization?.modesAndRoles?.guestEnabled !== false
  const allowSelfRegister = customization?.modesAndRoles?.allowSelfRegister !== false
  const allowForgotPassword = customization?.modesAndRoles?.allowForgotPassword !== false

  const [activeTab, setActiveTab] = useState('login') // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [guestLoading, setGuestLoading] = useState(false)
  const [showPwd, setShowPwd] = useState(false)
  const [showForgotModal, setShowForgotModal] = useState(false)

  // Login state
  const [loginForm, setLoginForm] = useState({ username: '', password: '' })

  // Register state
  const [regForm, setRegForm] = useState({
    name: '',
    employeeId: '',
    username: '',
    password: '',
    confirmPassword: '',
    department: 'PD',
    position: '',
    responsibleArea: '',
    phone: '',
    role: 'inspector'
  })

  useEffect(() => {
    if (regForm.department && departments.length > 0 && !departments.some(d => d.code === regForm.department)) {
      setRegForm(p => ({ ...p, department: departments[0].code }))
    }
  }, [departments, regForm.department])

  const isCoffee = branding.loginTheme !== 'blue'

  const handleLoginSubmit = async (e) => {
    e.preventDefault()
    setLoading(true)
    try {
      await login(loginForm.username, loginForm.password)
      toast.success('เข้าสู่ระบบสำเร็จ')
      navigate('/')
    } catch (err) {
      toast.error(err.response?.data?.message || 'เข้าสู่ระบบไม่สำเร็จ ตรวจสอบ Username และรหัสผ่าน')
    } finally {
      setLoading(false)
    }
  }

  const handleGuestAccess = async () => {
    setGuestLoading(true)
    try {
      await loginAsGuest()
      toast.success('เข้าสู่ระบบโหมดเยี่ยมชม (Guest Mode — ดูข้อมูลอย่างเดียว)')
      navigate('/')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถเข้าสู่โหมดเยี่ยมชมได้')
    } finally {
      setGuestLoading(false)
    }
  }

  const handleRegisterSubmit = async (e) => {
    e.preventDefault()
    if (regForm.password !== regForm.confirmPassword) {
      toast.error('รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน')
      return
    }
    if (regForm.password.length < 6) {
      toast.error('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร')
      return
    }

    setLoading(true)
    try {
      await register({
        name: regForm.name,
        employeeId: regForm.employeeId,
        username: regForm.username,
        password: regForm.password,
        department: regForm.department,
        position: regForm.position,
        responsibleArea: regForm.responsibleArea,
        phone: regForm.phone
      })
      toast.success('ลงทะเบียนและเข้าสู่ระบบสำเร็จ')
      navigate('/')
    } catch (err) {
      toast.error(err.response?.data?.message || 'การลงทะเบียนไม่สำเร็จ')
    } finally {
      setLoading(false)
    }
  }

  const showDemoAccounts =
    import.meta.env.DEV || import.meta.env.VITE_SHOW_DEMO_ACCOUNTS === 'true'

  const quickFill = (u, p) => {
    setLoginForm({ username: u, password: p })
    toast.success(`เลือกบัญชี ${u}`)
  }

  const showSecondary = branding.showSecondaryLogo !== false && Boolean(branding.secondaryLogoUrl)
  const inputCls = isCoffee
    ? 'w-full h-12 rounded-xl border border-[#e3d9c6] bg-[#fbf8f1] text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#8a4424] focus:ring-2 focus:ring-[#8a4424]/20 transition-colors'
    : 'w-full h-12 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-colors'

  const accentLinkCls = isCoffee
    ? 'text-[#8a4424] hover:text-[#662f16] font-bold transition-colors'
    : 'text-blue-600 hover:text-blue-700 font-bold transition-colors'

  return (
    <div
      className={`min-h-screen flex items-center justify-center p-4 transition-colors ${
        isCoffee
          ? 'bg-gradient-to-b from-[#faf7f2] via-[#f5efe6] to-[#efe7db]'
          : 'bg-gradient-to-br from-[#122844] via-[#1e3a5f] to-[#2d5491]'
      }`}
    >
      <div
        className={`bg-white rounded-3xl w-full p-6 sm:p-9 transition-all ${
          activeTab === 'register' ? 'max-w-lg' : 'max-w-[440px]'
        } ${
          isCoffee
            ? 'shadow-xl shadow-[#7a4526]/10 border border-[#ebe1d3]'
            : 'shadow-2xl border border-white/10'
        }`}
      >
        {/* Brand Logos & Header */}
        <div className="flex flex-col items-center text-center mb-6">
          <div className="flex items-center justify-center gap-3 mb-3.5 min-h-[60px]">
            {branding.primaryLogoUrl ? (
              <img
                src={branding.primaryLogoUrl}
                alt={branding.appName || 'Company Logo'}
                className="max-h-16 sm:max-h-20 max-w-[220px] object-contain"
              />
            ) : (
              <div
                className={`p-3.5 rounded-2xl shadow-md flex items-center justify-center ${
                  isCoffee
                    ? 'bg-gradient-to-tr from-[#70351a] to-[#a65a34] shadow-[#8a4424]/25'
                    : 'bg-gradient-to-tr from-blue-700 to-cyan-500 shadow-blue-500/30'
                }`}
              >
                <Shield className="w-8 h-8 text-white" />
              </div>
            )}

            {showSecondary && (
              <>
                <span className="h-10 w-px bg-slate-200" />
                <img
                  src={branding.secondaryLogoUrl}
                  alt={branding.companyName || 'Secondary Logo'}
                  className="max-h-14 sm:max-h-16 max-w-[140px] object-contain"
                />
              </>
            )}
          </div>

          <h1 className="text-2xl sm:text-[26px] font-extrabold text-slate-900 tracking-tight leading-snug">
            {branding.appName || 'E-Electrical Safety'}
          </h1>
          <p className="text-slate-600 text-sm mt-1 font-medium leading-relaxed">
            {branding.appSubtitle || 'ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน'}
          </p>
          {branding.companyTagline && (
            <span
              className={`inline-block mt-2.5 px-3 py-0.5 text-[11px] font-semibold rounded-full border ${
                isCoffee
                  ? 'bg-[#faf4ea] text-[#7a4224] border-[#e7dac5]'
                  : 'bg-blue-50 text-blue-700 border-blue-200'
              }`}
            >
              {branding.companyTagline}
            </span>
          )}
        </div>

        {/* Form Content */}
        {activeTab === 'login' ? (
          <div className="space-y-4">
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-1.5">
                  ชื่อผู้ใช้งาน <span className="font-normal text-slate-500">(Username)</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    className={`${inputCls} pl-10 pr-4`}
                    placeholder="กรอกชื่อผู้ใช้งาน (ตัวพิมพ์เล็ก/ใหญ่ได้)"
                    value={loginForm.username}
                    onChange={e => setLoginForm(p => ({ ...p, username: e.target.value }))}
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-sm font-bold text-slate-700">
                    รหัสผ่าน <span className="font-normal text-slate-500">(Password)</span>
                  </label>
                  {allowForgotPassword && (
                    <button
                      type="button"
                      onClick={() => setShowForgotModal(true)}
                      className={`text-xs ${accentLinkCls}`}
                    >
                      ลืมรหัสผ่าน?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type={showPwd ? 'text' : 'password'}
                    className={`${inputCls} pl-10 pr-11`}
                    placeholder="กรอกรหัสผ่าน"
                    value={loginForm.password}
                    onChange={e => setLoginForm(p => ({ ...p, password: e.target.value }))}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(p => !p)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700"
                    aria-label={showPwd ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || guestLoading}
                className={`w-full h-12 rounded-xl text-base font-bold text-white shadow-md transition-all disabled:opacity-60 ${
                  isCoffee
                    ? 'bg-[#8a4424] hover:bg-[#70351a] shadow-[#8a4424]/25'
                    : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/25'
                }`}
              >
                {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
              </button>
            </form>

            {allowGuest && (
              <>
                {/* Divider */}
                <div className="relative flex items-center py-1">
                  <div className={`flex-grow border-t ${isCoffee ? 'border-[#ebe2d5]' : 'border-slate-200'}`} />
                  <span className="flex-shrink mx-3 text-xs text-slate-400 font-medium">หรือ</span>
                  <div className={`flex-grow border-t ${isCoffee ? 'border-[#ebe2d5]' : 'border-slate-200'}`} />
                </div>

                {/* Guest Mode Button */}
                <button
                  type="button"
                  disabled={loading || guestLoading}
                  onClick={handleGuestAccess}
                  className={`w-full h-12 rounded-xl text-sm font-bold border transition-colors flex items-center justify-center gap-2 disabled:opacity-60 ${
                    isCoffee
                      ? 'bg-[#f6f1e4] hover:bg-[#ece2ca] border-[#e2d6bc] text-[#4c3423]'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{guestLoading ? 'กำลังเข้าสู่โหมดเยี่ยมชม...' : 'กดเพื่อเข้าเยี่ยมชม (Guest Mode)'}</span>
                </button>
              </>
            )}

            {/* Register Link Footer */}
            {allowSelfRegister && (
              <div className="text-center text-sm text-slate-500 pt-1">
                ยังไม่มีบัญชีผู้ใช้งาน?{' '}
                <button
                  type="button"
                  onClick={() => setActiveTab('register')}
                  className={accentLinkCls}
                >
                  สมัครสมาชิกใหม่
                </button>
              </div>
            )}

            {/* Quick Demo Accounts (Development / Demo mode only) */}
            {showDemoAccounts && (
              <div className="mt-4 p-3.5 bg-blue-50/70 rounded-xl text-xs text-blue-800 border border-blue-100">
                <div className="font-semibold mb-2">บัญชีทดสอบด่วน (คลิกเพื่อเลือก):</div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => quickFill('admin', 'admin1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 font-medium text-center"
                  >
                    👑 Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('she', 'she1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 font-medium text-center"
                  >
                    🛡️ จป. (SHE)
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('rep_pd', 'rep1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 font-medium text-center"
                  >
                    🏭 ตัวแทน PD
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-left">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <button
                type="button"
                onClick={() => setActiveTab('login')}
                className={`inline-flex items-center gap-1.5 text-xs ${accentLinkCls}`}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>กลับไปหน้าเข้าสู่ระบบ</span>
              </button>
              <span className="text-xs font-bold text-slate-600">ลงทะเบียนผู้ใช้งานใหม่</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ชื่อ-นามสกุล / ชื่อผู้ตรวจ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  placeholder="เช่น นายมะม่วง สวนผล"
                  value={regForm.name}
                  onChange={e => setRegForm(p => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  รหัสพนักงาน <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  placeholder="เช่น PD002"
                  value={regForm.employeeId}
                  onChange={e => setRegForm(p => ({ ...p, employeeId: e.target.value }))}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  แผนกที่รับผิดชอบ
                </label>
                <select
                  className="input text-sm py-2"
                  value={regForm.department}
                  onChange={e => setRegForm(p => ({ ...p, department: e.target.value }))}
                >
                  <option value="">ไม่มีแผนกที่รับผิดชอบ</option>
                  {departments.map(d => (
                    <option key={d.code} value={d.code}>
                      {d.code} — {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ตำแหน่งของพนักงาน
                </label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  placeholder="เช่น เจ้าหน้าที่ฝ่ายผลิต, ช่างเทคนิค"
                  value={regForm.position}
                  onChange={e => setRegForm(p => ({ ...p, position: e.target.value }))}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">
                พื้นที่รับผิดชอบ (Location / Zone) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                className="input text-sm py-2"
                placeholder="เช่น อาคารผลิต สาย 1, ห้อง Lab"
                value={regForm.responsibleArea}
                onChange={e => setRegForm(p => ({ ...p, responsibleArea: e.target.value }))}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Username <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  placeholder="ภาษาอังกฤษ (เช่น mango_pd)"
                  value={regForm.username}
                  onChange={e => setRegForm(p => ({ ...p, username: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  เบอร์โทรศัพท์ติดต่อ
                </label>
                <input
                  type="text"
                  className="input text-sm py-2"
                  placeholder="เช่น 081-234-5678"
                  value={regForm.phone}
                  onChange={e => setRegForm(p => ({ ...p, phone: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  รหัสผ่าน (Password) <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  className="input text-sm py-2"
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  value={regForm.password}
                  onChange={e => setRegForm(p => ({ ...p, password: e.target.value }))}
                  required
                  minLength={6}
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  ยืนยันรหัสผ่าน <span className="text-red-500">*</span>
                </label>
                <input
                  type="password"
                  className="input text-sm py-2"
                  placeholder="พิมพ์รหัสผ่านซ้ำอีกครั้ง"
                  value={regForm.confirmPassword}
                  onChange={e => setRegForm(p => ({ ...p, confirmPassword: e.target.value }))}
                  required
                  minLength={6}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className={`w-full h-11 rounded-xl text-sm font-bold text-white shadow-md transition-colors mt-2 ${
                isCoffee
                  ? 'bg-[#8a4424] hover:bg-[#70351a] shadow-[#8a4424]/25'
                  : 'bg-blue-600 hover:bg-blue-700 shadow-blue-500/20'
              }`}
            >
              {loading ? 'กำลังลงทะเบียน...' : 'ยืนยันการลงทะเบียนสมาชิก'}
            </button>
          </form>
        )}
      </div>

      <ForgotPasswordModal
        isOpen={showForgotModal}
        initialUsername={loginForm.username}
        isCoffee={isCoffee}
        onClose={() => setShowForgotModal(false)}
      />
    </div>
  )
}
