import { useState, useEffect } from 'react'
import { useAuth } from '../../contexts/AuthContext'
import { useDepartments } from '../../contexts/DepartmentContext'
import { useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { Shield, Eye, EyeOff, UserPlus, LogIn, Database, Cloud } from 'lucide-react'

export default function LoginPage() {
  const { login, register } = useAuth()
  const { departments } = useDepartments()
  const navigate = useNavigate()
  
  const [activeTab, setActiveTab] = useState('login') // 'login' | 'register'
  const [loading, setLoading] = useState(false)
  const [showPwd, setShowPwd] = useState(false)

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
    role: 'representative'
  })

  useEffect(() => {
    if (regForm.department && departments.length > 0 && !departments.some(d => d.code === regForm.department)) {
      setRegForm(p => ({ ...p, department: departments[0].code }))
    }
  }, [departments, regForm.department])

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#122844] via-[#1e3a5f] to-[#2d5491] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-8 transition-all">
        {/* Header & Logo */}
        <div className="flex flex-col items-center mb-6 text-center">
          <div className="bg-gradient-to-tr from-blue-700 to-cyan-500 p-4 rounded-2xl mb-3 shadow-lg shadow-blue-500/30">
            <Shield className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-2xl font-extrabold text-gray-900 tracking-tight">E-Electrical Safety Inspection</h1>
          <p className="text-gray-600 text-sm mt-0.5 font-medium">ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน</p>
          <span className="inline-block mt-2 px-3 py-1 bg-blue-50 text-blue-700 text-xs font-semibold rounded-full border border-blue-200">
            SCML (Thailand) Co., Ltd. · JDE Peet's
          </span>

          {/* Cloud & SQL Badges */}
          <div className="flex flex-wrap items-center justify-center gap-2 mt-3 text-[11px] text-gray-500">
            <span className="flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
              <Database className="w-3.5 h-3.5 text-blue-600" /> Database SQL (Azure SQL)
            </span>
            <span className="flex items-center gap-1 bg-slate-100 px-2.5 py-1 rounded-md border border-slate-200">
              <Cloud className="w-3.5 h-3.5 text-sky-600" /> Microsoft Azure Blob Storage
            </span>
          </div>
        </div>

        {/* Tab Switcher: Login / Register */}
        <div className="flex rounded-xl bg-gray-100 p-1 mb-6 border border-gray-200">
          <button
            type="button"
            onClick={() => setActiveTab('login')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-lg transition-all ${
              activeTab === 'login'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <LogIn className="w-4 h-4" /> เข้าสู่ระบบ (Login)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('register')}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-sm font-semibold rounded-lg transition-all ${
              activeTab === 'register'
                ? 'bg-white text-blue-700 shadow-sm'
                : 'text-gray-500 hover:text-gray-800'
            }`}
          >
            <UserPlus className="w-4 h-4" /> ลงทะเบียน (Register)
          </button>
        </div>

        {/* Form Content */}
        {activeTab === 'login' ? (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Username</label>
              <input
                type="text"
                className="input"
                placeholder="กรอก Username ของท่าน"
                value={loginForm.username}
                onChange={e => setLoginForm(p => ({ ...p, username: e.target.value }))}
                required
                autoFocus
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">รหัสผ่าน (Password)</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  className="input pr-10"
                  placeholder="กรอกรหัสผ่าน"
                  value={loginForm.password}
                  onChange={e => setLoginForm(p => ({ ...p, password: e.target.value }))}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPwd(p => !p)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-3 text-base font-semibold shadow-md shadow-blue-500/20 mt-2"
            >
              {loading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบ'}
            </button>

            {/* Quick Demo Accounts (Development / Demo mode only) */}
            {showDemoAccounts && (
              <div className="mt-5 p-3.5 bg-blue-50/70 rounded-xl text-xs text-blue-800 border border-blue-100">
                <div className="font-semibold mb-2 flex items-center justify-between">
                  <span>บัญชีทดสอบด่วน (คลิกเพื่อเลือก):</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => quickFill('admin', 'admin1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 text-left transition-colors font-medium text-center"
                  >
                    👑 Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('she', 'she1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 text-left transition-colors font-medium text-center"
                  >
                    🛡️ จป. (SHE)
                  </button>
                  <button
                    type="button"
                    onClick={() => quickFill('rep_pd', 'rep1234')}
                    className="p-1.5 bg-white border border-blue-200 rounded-lg hover:bg-blue-100 text-left transition-colors font-medium text-center"
                  >
                    🏭 ตัวแทน PD
                  </button>
                </div>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleRegisterSubmit} className="space-y-3.5 text-left">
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
              className="btn-primary w-full py-3 text-base font-semibold shadow-md shadow-blue-500/20 mt-2"
            >
              {loading ? 'กำลังลงทะเบียน...' : 'ยืนยันการลงทะเบียนผู้ตรวจ'}
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
