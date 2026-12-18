import { useState, useEffect, useCallback } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useBranding } from '../contexts/BrandingContext'
import api from '../utils/api'
import {
  LayoutDashboard, Zap, ClipboardCheck, Tag, UserCheck, LogOut,
  Shield, User, ListChecks, Bell, Eye
} from 'lucide-react'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็คอุปกรณ์', icon: ClipboardCheck },
  { to: '/equipment', label: 'ทะเบียนอุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์ความปลอดภัย', icon: Tag, hideForGuest: true },
  { to: '/account', label: 'จัดการบัญชี (Account)', icon: UserCheck, hideForGuest: true },
  { to: '/equipment-types', label: 'จัดการประเภท & เช็คลิสต์', icon: ListChecks, adminOnly: true },
]

const mobileTopNav = [
  { to: '/', label: 'หน้าแรก', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็ค', icon: ClipboardCheck },
  { to: '/equipment', label: 'อุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์', icon: Tag, hideForGuest: true },
  { to: '/account', label: 'บัญชี', icon: User, hideForGuest: true },
]

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  she: 'เจ้าหน้าที่ จป. (SHE)',
  representative: 'ตัวแทนแผนก',
  inspector: 'ผู้ตรวจ',
  guest: 'ผู้เยี่ยมชม (Guest)'
}

export default function Layout() {
  const { user, logout } = useAuth()
  const { branding } = useBranding()
  const navigate = useNavigate()
  const isGuest = user?.role === 'guest'
  const isAdmin = user?.role === 'admin'
  const [pendingResetCount, setPendingResetCount] = useState(0)

  const refreshResetCount = useCallback(async () => {
    if (!isAdmin) {
      setPendingResetCount(0)
      return
    }
    try {
      const res = await api.get('/users/password-reset-requests')
      setPendingResetCount(Number(res.data?.pendingCount || 0))
    } catch {
      // Non-blocking alert poll
    }
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return undefined
    refreshResetCount()
    const onFocus = () => refreshResetCount()
    const onCustom = () => refreshResetCount()
    window.addEventListener('focus', onFocus)
    window.addEventListener('scml-reset-requests-updated', onCustom)
    const timerId = window.setInterval(refreshResetCount, 60000)
    return () => {
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('scml-reset-requests-updated', onCustom)
      window.clearInterval(timerId)
    }
  }, [isAdmin, refreshResetCount])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const visibleNavItems = navItems.filter(item => {
    if (item.adminOnly && !isAdmin) return false
    if (item.hideForGuest && isGuest) return false
    return true
  })

  const visibleMobileNav = mobileTopNav.filter(item => {
    if (item.hideForGuest && isGuest) return false
    return true
  })

  const showSecondary = branding.showSecondaryLogo !== false && Boolean(branding.secondaryLogoUrl)

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#122844] text-white flex-col shadow-2xl flex-shrink-0">
        {/* App Brand Header */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-blue-900/60 bg-[#0d1d32]">
          {branding.primaryLogoUrl ? (
            <div className="w-11 h-11 rounded-xl bg-white p-1.5 flex items-center justify-center flex-shrink-0 shadow-md">
              <img src={branding.primaryLogoUrl} alt={branding.appName || 'Logo'} className="max-w-full max-h-full object-contain" />
            </div>
          ) : (
            <div className="bg-gradient-to-tr from-blue-600 to-cyan-500 p-2.5 rounded-xl shadow-md shadow-blue-500/20 flex-shrink-0">
              <Shield className="w-6 h-6 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-extrabold text-sm tracking-wide text-white truncate">
              {branding.appName || 'E-Electrical Safety'}
            </div>
            <div className="text-cyan-400 text-xs font-medium truncate">
              {branding.companyTagline || "SCML Thailand · JDE Peet's"}
            </div>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="px-3 py-4 flex-1 space-y-1 overflow-y-auto">
          {visibleNavItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-bold'
                    : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
                }`
              }
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-5 h-5 flex-shrink-0" />
                <span className="truncate">{label}</span>
              </span>
              {to === '/account' && isAdmin && pendingResetCount > 0 && (
                <span
                  className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold leading-none shadow-xs"
                  title={`มีคำขอรีเซ็ตรหัสผ่านรอตรวจสอบ ${pendingResetCount} รายการ`}
                >
                  {pendingResetCount}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* User Card & Logout in Sidebar */}
        <div className="border-t border-blue-900/60 bg-[#0d1d32] p-4">
          {isGuest ? (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 mb-2.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                <span>โหมดเยี่ยมชม (Guest Mode)</span>
              </div>
              <div className="text-[11px] text-blue-200/90 leading-snug">
                ดูข้อมูลได้อย่างเดียว (ทุกแผนก)
              </div>
            </div>
          ) : (
            <NavLink
              to="/account"
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-blue-900/40 transition-colors mb-2 text-left w-full group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600/80 text-white font-bold flex items-center justify-center text-sm shadow">
                {user?.name?.[0] || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                  {user?.name}
                </div>
                <div className="text-xs text-blue-300 truncate">
                  {ROLE_LABELS[user?.role] || user?.role} {user?.department ? `· ${user.department}` : ''}
                </div>
              </div>
            </NavLink>
          )}

          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 text-red-300 hover:text-white hover:bg-red-600/20 py-2 px-3 rounded-xl text-xs font-semibold transition-all w-full"
          >
            <LogOut className="w-4 h-4" />
            <span>{isGuest ? 'เข้าสู่ระบบด้วยบัญชี' : 'ออกจากระบบ'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile & Tablet Top Navigation Bar */}
        <nav className="flex lg:hidden bg-white/95 backdrop-blur-md border-b border-gray-200/90 px-2 py-2 justify-around items-center flex-shrink-0 z-30 shadow-xs">
          {visibleMobileNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all min-w-[56px] ${
                  isActive
                    ? 'text-blue-600 bg-blue-50/90 font-bold'
                    : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                }`
              }
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[11px] leading-tight">{label}</span>
            </NavLink>
          ))}
          {isGuest && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all min-w-[56px] text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold"
              title="เข้าสู่ระบบด้วยบัญชีผู้ใช้"
            >
              <LogOut className="w-5 h-5 mb-0.5" />
              <span className="text-[11px] leading-tight">เข้าสู่ระบบ</span>
            </button>
          )}
        </nav>

        {/* Mobile Guest Banner */}
        {isGuest && (
          <div className="flex lg:hidden items-center justify-between gap-2 px-3.5 py-1.5 bg-amber-50 border-b border-amber-200 text-[11px] text-amber-900 flex-shrink-0">
            <span className="font-bold inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5 text-amber-600" />
              โหมดเยี่ยมชม (Guest Mode · ดูอย่างเดียว)
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="font-bold text-blue-700 hover:underline whitespace-nowrap"
            >
              เข้าสู่ระบบ
            </button>
          </div>
        )}

        {/* Desktop Top Header */}
        <header className="hidden lg:flex bg-white border-b border-gray-200/80 px-6 py-3 items-center justify-between gap-4 flex-shrink-0 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            {showSecondary && (
              <div className="h-9 max-w-[110px] flex items-center flex-shrink-0">
                <img
                  src={branding.secondaryLogoUrl}
                  alt={branding.companyName || 'Brand Logo'}
                  className="max-h-full max-w-full object-contain"
                />
              </div>
            )}
            <div className="min-w-0">
              <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider block truncate">
                {branding.companyName || 'SCML (Thailand) Co., Ltd.'}
              </span>
              <div className="text-sm font-bold text-gray-800 truncate">
                {branding.appSubtitle || 'ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน'}
              </div>
            </div>
          </div>

          {/* Right controls: Pending reset alerts (Admin) + User Info */}
          <div className="flex items-center gap-3 flex-shrink-0">
            {isAdmin && pendingResetCount > 0 && (
              <button
                type="button"
                onClick={() => navigate('/account?tab=all-users')}
                className="h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Bell className="w-3.5 h-3.5 animate-pulse" />
                <span>คำขอรีเซ็ตรหัส ({pendingResetCount})</span>
              </button>
            )}

            {isGuest ? (
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold">
                  <Eye className="w-3.5 h-3.5 text-amber-600" />
                  <span>Guest Mode · ดูอย่างเดียว</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                >
                  เข้าสู่ระบบด้วยบัญชี
                </button>
              </div>
            ) : (
              <>
                <div className="text-right">
                  <div className="text-sm font-bold text-gray-900">{user?.name}</div>
                  <div className="text-xs text-gray-500">
                    {user?.department ? `แผนก ${user.department}` : 'ส่วนกลาง'} · {user?.responsibleArea || 'ประจำโรงงาน'}
                  </div>
                </div>
                <NavLink
                  to="/account"
                  className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center text-sm shadow-sm hover:ring-2 hover:ring-blue-400 transition-all"
                  title="จัดการบัญชี"
                >
                  {user?.name?.[0] || 'U'}
                </NavLink>
              </>
            )}
          </div>
        </header>

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
