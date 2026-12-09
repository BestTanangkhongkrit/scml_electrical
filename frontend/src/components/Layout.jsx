import { Outlet, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import {
  LayoutDashboard, Zap, ClipboardCheck, Tag, UserCheck, LogOut,
  Menu, X, Shield, Database, Cloud, User
} from 'lucide-react'
import { useState } from 'react'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็คอุปกรณ์', icon: ClipboardCheck },
  { to: '/equipment', label: 'ทะเบียนอุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์ความปลอดภัย', icon: Tag },
  { to: '/account', label: 'จัดการบัญชี (Account)', icon: UserCheck },
]

const mobileBottomNav = [
  { to: '/', label: 'หน้าแรก', icon: LayoutDashboard },
  { to: '/inspection', label: 'ตรวจเช็ค', icon: ClipboardCheck },
  { to: '/equipment', label: 'อุปกรณ์', icon: Zap },
  { to: '/sticker', label: 'สติกเกอร์', icon: Tag },
  { to: '/account', label: 'บัญชี', icon: User },
]

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบ (Admin)',
  she: 'เจ้าหน้าที่ จป. (SHE)',
  representative: 'ตัวแทนประจำแผนก'
}

export default function Layout() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden font-sans">
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-40 w-64 bg-[#122844] text-white transform transition-transform duration-200 ease-in-out
          ${open ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0 lg:static lg:inset-0 flex flex-col shadow-2xl
        `}
      >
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

        {/* Cloud & SQL Infrastructure Status */}
        <div className="px-4 py-3 border-b border-blue-900/40 bg-blue-950/40 text-[11px] text-blue-200 space-y-1">
          <div className="flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-blue-400" />
            <span>Database: <strong className="text-white">SQL Engine</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-sky-400" />
            <span>Storage: <strong className="text-white">Azure Blob Service</strong></span>
          </div>
        </div>

        {/* Sidebar Nav Links */}
        <nav className="px-3 py-4 flex-1 space-y-1 overflow-y-auto">
          {navItems.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onClick={() => setOpen(false)}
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
            onClick={() => setOpen(false)}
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

      {/* Mobile Drawer Overlay */}
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="bg-white border-b border-gray-200/80 px-4 py-3 flex items-center justify-between gap-4 flex-shrink-0 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 rounded-xl hover:bg-gray-100 text-gray-700"
              onClick={() => setOpen(true)}
              aria-label="Toggle Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="hidden sm:block">
              <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
                SCML (Thailand) Co., Ltd.
              </span>
              <div className="text-sm font-bold text-gray-800">
                ระบบตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน
              </div>
            </div>
          </div>

          {/* User info on Topbar */}
          <div className="flex items-center gap-3">
            <div className="text-right hidden sm:block">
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
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8">
          <Outlet />
        </main>

        {/* MOBILE STICKY BOTTOM NAVIGATION BAR */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur-md border-t border-gray-200 px-2 py-1.5 flex justify-around items-center z-30 shadow-lg">
          {mobileBottomNav.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center py-1 px-3 rounded-xl transition-all ${
                  isActive
                    ? 'text-blue-600 font-bold scale-105'
                    : 'text-gray-400 hover:text-gray-700'
                }`
              }
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[10px] leading-tight">{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
