import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  LayoutDashboard, Zap, ClipboardCheck, Tag, UserCheck, LogOut,
  Shield, User, ListChecks
} from 'lucide-react'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็คอุปกรณ์', icon: ClipboardCheck },
  { to: '/equipment', label: 'ทะเบียนอุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์ความปลอดภัย', icon: Tag },
  { to: '/account', label: 'จัดการบัญชี (Account)', icon: UserCheck },
  { to: '/equipment-types', label: 'จัดการประเภท & เช็คลิสต์', icon: ListChecks, adminOnly: true },
]

const mobileTopNav = [
  { to: '/', label: 'หน้าแรก', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็ค', icon: ClipboardCheck },
  { to: '/equipment', label: 'อุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์', icon: Tag },
  { to: '/account', label: 'บัญชี', icon: User },
]

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  she: 'เจ้าหน้าที่ จป. (SHE)',
  representative: 'ตัวแทนแผนก',
  inspector: 'ผู้ตรวจ'
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 bg-[#122844] text-white flex-col shadow-2xl flex-shrink-0">
        {/* App Brand Header */}
        <div className="flex items-center gap-3 px-6 py-5 border-b border-blue-900/60 bg-[#0d1d32]">
          <div className="bg-gradient-to-tr from-blue-600 to-cyan-500 p-2.5 rounded-xl shadow-md shadow-blue-500/20">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="font-extrabold text-sm tracking-wide text-white">E-Electrical Safety</div>
            <div className="text-cyan-400 text-xs font-medium">SCML Thailand · JDE Peet's</div>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="px-3 py-4 flex-1 space-y-1 overflow-y-auto">
          {navItems
            .filter(item => !item.adminOnly || user?.role === 'admin')
            .map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold transition-all ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-bold'
                    : 'text-blue-200 hover:bg-blue-900/60 hover:text-white'
                }`
              }
            >
              <Icon className="w-5 h-5 flex-shrink-0" />
              {label}
            </NavLink>
          ))}
        </nav>

        {/* User Card & Logout in Sidebar */}
        <div className="border-t border-blue-900/60 bg-[#0d1d32] p-4">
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

          <button
            onClick={handleLogout}
            className="flex items-center justify-center gap-2 text-red-300 hover:text-white hover:bg-red-600/20 py-2 px-3 rounded-xl text-xs font-semibold transition-all w-full"
          >
            <LogOut className="w-4 h-4" /> ออกจากระบบ
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Mobile & Tablet Top Navigation Bar (moved up from bottom, replaces hamburger header) */}
        <nav className="flex lg:hidden bg-white/95 backdrop-blur-md border-b border-gray-200/90 px-2 py-2 justify-around items-center flex-shrink-0 z-30 shadow-xs">
          {mobileTopNav.map(({ to, label, icon: Icon }) => (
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
        </nav>

        {/* Desktop Top Header */}
        <header className="hidden lg:flex bg-white border-b border-gray-200/80 px-6 py-3 items-center justify-between gap-4 flex-shrink-0 shadow-xs">
          <div>
            <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              SCML (Thailand) Co., Ltd.
            </span>
            <div className="text-sm font-bold text-gray-800">
              ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน
            </div>
          </div>

          {/* User info on Topbar */}
          <div className="flex items-center gap-3">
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
