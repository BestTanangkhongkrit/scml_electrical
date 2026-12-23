import { useState, useEffect, useCallback, useRef } from 'react'
import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { useBranding } from '../contexts/BrandingContext'
import { useCustomization } from '../contexts/CustomizationContext'
import { resolveIconComponent } from '../utils/iconCatalog'
import api from '../utils/api'
import {
  LayoutDashboard, Zap, ClipboardCheck, Tag, UserCheck, LogOut,
  Shield, User, ListChecks, Bell, Eye, Sliders, Pencil, X
} from 'lucide-react'

const FALLBACK_ICON_BY_ID = {
  dashboard: LayoutDashboard,
  inspection: ClipboardCheck,
  equipment: Zap,
  sticker: Tag,
  account: UserCheck,
  equipment_types: ListChecks,
  admin_studio: Sliders
}

const ADMIN_ONLY_IDS = new Set(['equipment_types', 'admin_studio'])
const GUEST_HIDDEN_IDS = new Set(['sticker', 'account', 'equipment_types', 'admin_studio'])

export default function Layout() {
  const { user, logout } = useAuth()
  const { branding } = useBranding()
  const { customization, editMode, setEditMode, getRoleLabel } = useCustomization()
  const navigate = useNavigate()
  const isGuest = user?.role === 'guest'
  const isAdmin = user?.role === 'admin'
  const [pendingResetCount, setPendingResetCount] = useState(0)
  const lastResetPollMsRef = useRef(0)

  const refreshResetCount = useCallback(async ({ force = false } = {}) => {
    if (!isAdmin) {
      setPendingResetCount(0)
      return
    }
    const now = Date.now()
    if (!force && now - lastResetPollMsRef.current < 60000) {
      return
    }
    lastResetPollMsRef.current = now
    try {
      const res = await api.get('/users/password-reset-requests')
      setPendingResetCount(Number(res.data?.pendingCount || 0))
    } catch {
      // Non-blocking alert poll
    }
  }, [isAdmin])

  useEffect(() => {
    if (!isAdmin) return undefined
    refreshResetCount({ force: true })
    const onFocus = () => {
      if (document.visibilityState === 'visible') refreshResetCount()
    }
    const onCustom = () => refreshResetCount({ force: true })
    window.addEventListener('focus', onFocus)
    window.addEventListener('scml-reset-requests-updated', onCustom)
    const timerId = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshResetCount({ force: true })
    }, 300000)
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

  const configuredNav = Array.isArray(customization?.navigation) ? customization.navigation : []
  const visibleNavItems = configuredNav.filter(item => {
    if (ADMIN_ONLY_IDS.has(item.id) && !isAdmin) return false
    if (isGuest && GUEST_HIDDEN_IDS.has(item.id)) return false
    if (!item.visible && !(isAdmin && (item.id === 'account' || item.id === 'admin_studio'))) return false
    return true
  })

  const visibleMobileNav = visibleNavItems
    .filter(item => !['equipment_types', 'admin_studio'].includes(item.id))
    .slice(0, 5)
    .map(item => ({
      ...item,
      mobileIcon: item.id === 'account' ? User : resolveIconComponent(item.iconKey, FALLBACK_ICON_BY_ID[item.id])
    }))

  const showSecondary = branding.showSecondaryLogo !== false && Boolean(branding.secondaryLogoUrl)
  const sidebarColor = customization?.theme?.sidebarColor || '#122844'
  const primaryColor = customization?.theme?.primaryColor || '#2563eb'
  const surfaceColor = customization?.theme?.surfaceColor || '#f8fafc'
  const guestBannerText =
    customization?.modesAndRoles?.guestPermissions?.bannerText || 'โหมดเยี่ยมชม (Guest Mode · ดูอย่างเดียว)'

  return (
    <div className="flex h-screen overflow-hidden font-sans" style={{ backgroundColor: surfaceColor }}>
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:flex w-64 text-white flex-col shadow-2xl flex-shrink-0 transition-colors"
        style={{ backgroundColor: sidebarColor }}
      >
        {/* App Brand Header */}
        <div className="flex items-center gap-3 px-5 py-5 border-b border-white/10 bg-black/20">
          {branding.primaryLogoUrl ? (
            <div className="w-11 h-11 rounded-xl bg-white p-1.5 flex items-center justify-center flex-shrink-0 shadow-md">
              <img src={branding.primaryLogoUrl} alt={branding.appName || 'Logo'} className="max-w-full max-h-full object-contain" />
            </div>
          ) : (
            <div
              className="p-2.5 rounded-xl shadow-md flex-shrink-0"
              style={{ backgroundColor: primaryColor }}
            >
              <Shield className="w-6 h-6 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="font-extrabold text-sm tracking-wide text-white truncate">
              {branding.appName || 'E-Electrical Safety'}
            </div>
            <div className="text-cyan-300 text-xs font-medium truncate">
              {branding.companyTagline || "SCML Thailand · JDE Peet's"}
            </div>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="px-3 py-4 flex-1 space-y-1 overflow-y-auto">
          {visibleNavItems.map(item => {
            const Icon = resolveIconComponent(item.iconKey, FALLBACK_ICON_BY_ID[item.id] || LayoutDashboard)
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                style={({ isActive }) => (isActive ? { backgroundColor: primaryColor } : undefined)}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                    isActive
                      ? 'text-white shadow-md font-bold'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-5 h-5 flex-shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.to === '/account' && isAdmin && pendingResetCount > 0 && (
                  <span
                    className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold leading-none shadow-xs"
                    title={`มีคำขอรีเซ็ตรหัสผ่านรอตรวจสอบ ${pendingResetCount} รายการ`}
                  >
                    {pendingResetCount}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* User Card & Logout in Sidebar */}
        <div className="border-t border-white/10 bg-black/20 p-4">
          {isGuest ? (
            <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/30 mb-2.5 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Eye className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{getRoleLabel('guest')}</span>
              </div>
              <div className="text-[11px] text-white/80 leading-snug">
                ดูข้อมูลได้อย่างเดียว (ทุกแผนก)
              </div>
            </div>
          ) : (
            <NavLink
              to="/account"
              className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/10 transition-colors mb-2 text-left w-full group"
            >
              <div
                className="w-10 h-10 rounded-xl text-white font-bold flex items-center justify-center text-sm shadow flex-shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                {user?.name?.[0] || 'U'}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-bold text-white truncate group-hover:text-cyan-300 transition-colors">
                  {user?.name}
                </div>
                <div className="text-xs text-white/75 truncate">
                  {getRoleLabel(user?.role)} {user?.department ? `· ${user.department}` : ''}
                </div>
              </div>
            </NavLink>
          )}

          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 text-red-300 hover:text-white hover:bg-red-600/25 py-2 px-3 rounded-xl text-xs font-semibold transition-all w-full"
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
          {visibleMobileNav.map(item => {
            const Icon = item.mobileIcon
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                style={({ isActive }) => (isActive ? { color: primaryColor } : undefined)}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all min-w-[54px] ${
                    isActive
                      ? 'bg-blue-50/90 font-bold'
                      : 'text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                  }`
                }
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="text-[11px] leading-tight truncate max-w-[64px]">{item.mobileLabel || item.label}</span>
              </NavLink>
            )
          })}
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('/admin-studio')}
              className={`flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all min-w-[54px] ${
                editMode ? 'bg-indigo-600 text-white font-bold' : 'text-indigo-700 bg-indigo-50 font-semibold'
              }`}
              title="Admin Studio"
            >
              <Sliders className="w-5 h-5 mb-0.5" />
              <span className="text-[11px] leading-tight">Studio</span>
            </button>
          )}
          {isGuest && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex flex-col items-center justify-center py-1.5 px-2.5 rounded-xl transition-all min-w-[54px] text-amber-700 bg-amber-50 hover:bg-amber-100 font-bold"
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
              {guestBannerText}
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
              <span className="text-xs font-semibold uppercase tracking-wider block truncate" style={{ color: primaryColor }}>
                {branding.companyName || 'SCML (Thailand) Co., Ltd.'}
              </span>
              <div className="text-sm font-bold text-gray-800 truncate">
                {branding.appSubtitle || 'ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน'}
              </div>
            </div>
          </div>

          {/* Right controls: Pending reset alerts (Admin) + Edit Mode Toggle + User Info */}
          <div className="flex items-center gap-2.5 flex-shrink-0">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setEditMode(v => !v)}
                  className={`h-9 px-3 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-all ${
                    editMode
                      ? 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-600 shadow-sm'
                      : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border-indigo-200'
                  }`}
                  title="เปิด/ปิด โหมดแก้ไขหน้า Dashboard และข้อความโดยตรง"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>{editMode ? 'กำลังแก้ไขเว็บ (คลิกเพื่อออก)' : 'โหมดแก้ไขเว็บ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/admin-studio')}
                  className="h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                  title="เปิด Admin Studio ตั้งค่าทั้งระบบ"
                >
                  <Sliders className="w-3.5 h-3.5 text-slate-600" />
                  <span>Studio</span>
                </button>
              </>
            )}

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
                  <span>{guestBannerText}</span>
                </span>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-primary h-9 px-3.5 rounded-xl text-xs font-bold"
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
                  style={{ backgroundColor: primaryColor }}
                  className="w-9 h-9 rounded-xl text-white font-bold flex items-center justify-center text-sm shadow-sm hover:ring-2 hover:ring-blue-400 transition-all"
                  title="จัดการบัญชี"
                >
                  {user?.name?.[0] || 'U'}
                </NavLink>
              </>
            )}
          </div>
        </header>

        {/* Active Admin Edit Mode Floating Bar */}
        {isAdmin && editMode && (
          <div className="bg-indigo-600 text-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs flex-shrink-0 shadow-sm">
            <div className="flex items-center gap-2 font-semibold">
              <Pencil className="w-3.5 h-3.5 flex-shrink-0" />
              <span>
                โหมดแก้ไขเว็บ (Edit Mode) เปิดอยู่ — บนหน้า Dashboard สามารถกด ซ่อน/แสดง เลื่อนลำดับ แก้ข้อความ และเพิ่มปุ่มลัด/ประกาศได้ทันที
              </span>
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => navigate('/admin-studio')}
                className="px-2.5 py-1 rounded-lg bg-white text-indigo-700 font-bold hover:bg-indigo-50 transition-colors"
              >
                ตั้งค่าทั้งหมดใน Admin Studio
              </button>
              <button
                type="button"
                onClick={() => setEditMode(false)}
                className="px-2.5 py-1 rounded-lg bg-indigo-700 hover:bg-indigo-800 text-white font-bold inline-flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" /> ปิดโหมดแก้ไข
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Page Body */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
