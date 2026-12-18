import { createElement } from 'react'
import {
  LayoutDashboard,
  ClipboardCheck,
  Zap,
  Tag,
  UserCheck,
  ListChecks,
  Sliders,
  Shield,
  ShieldCheck,
  AlertTriangle,
  Bell,
  CheckCircle,
  Wrench,
  Search,
  FileText,
  BookOpen,
  Calendar,
  Flame,
  Lightbulb,
  Star,
  Bookmark,
  Palette,
  Sparkles,
  Award,
  Compass,
  Info,
  TrendingUp,
  Layers,
  PieChart,
  BarChart3,
  ExternalLink
} from 'lucide-react'

export const ICON_CATALOG = [
  { key: 'LayoutDashboard', label: 'แดชบอร์ด', Icon: LayoutDashboard },
  { key: 'ClipboardCheck', label: 'ตรวจเช็ค', Icon: ClipboardCheck },
  { key: 'Zap', label: 'ไฟฟ้า', Icon: Zap },
  { key: 'Tag', label: 'สติกเกอร์', Icon: Tag },
  { key: 'UserCheck', label: 'บัญชีผู้ใช้', Icon: UserCheck },
  { key: 'ListChecks', label: 'เช็คลิสต์', Icon: ListChecks },
  { key: 'Sliders', label: 'ตั้งค่า', Icon: Sliders },
  { key: 'Shield', label: 'โล่ความปลอดภัย', Icon: Shield },
  { key: 'ShieldCheck', label: 'ผ่านเกณฑ์', Icon: ShieldCheck },
  { key: 'AlertTriangle', label: 'แจ้งเตือน/เสี่ยง', Icon: AlertTriangle },
  { key: 'Bell', label: 'กระดิ่งประกาศ', Icon: Bell },
  { key: 'CheckCircle', label: 'ถูกต้อง', Icon: CheckCircle },
  { key: 'Wrench', label: 'ซ่อมบำรุง', Icon: Wrench },
  { key: 'Search', label: 'ค้นหา', Icon: Search },
  { key: 'FileText', label: 'เอกสาร/คู่มือ', Icon: FileText },
  { key: 'BookOpen', label: 'ข้อปฏิบัติ', Icon: BookOpen },
  { key: 'Calendar', label: 'ปฏิทิน/รายวัน', Icon: Calendar },
  { key: 'Flame', label: 'ความปลอดภัยอัคคีภัย', Icon: Flame },
  { key: 'Lightbulb', label: 'ข้อแนะนำ', Icon: Lightbulb },
  { key: 'Star', label: 'สำคัญ', Icon: Star },
  { key: 'Bookmark', label: 'บุ๊กมาร์ก', Icon: Bookmark },
  { key: 'Palette', label: 'ธีมและสี', Icon: Palette },
  { key: 'Sparkles', label: 'เมนูด่วน', Icon: Sparkles },
  { key: 'Award', label: 'มาตรฐาน', Icon: Award },
  { key: 'Compass', label: 'นำทาง', Icon: Compass },
  { key: 'Info', label: 'ข้อมูล', Icon: Info },
  { key: 'TrendingUp', label: 'สถิติ KPI', Icon: TrendingUp },
  { key: 'Layers', label: 'โครงสร้างแผนก', Icon: Layers },
  { key: 'PieChart', label: 'กราฟวงกลม', Icon: PieChart },
  { key: 'BarChart3', label: 'กราฟแท่ง', Icon: BarChart3 },
  { key: 'ExternalLink', label: 'ลิงก์ภายนอก', Icon: ExternalLink }
]

const ICON_MAP = Object.fromEntries(ICON_CATALOG.map(entry => [entry.key, entry.Icon]))

export function resolveIconComponent(iconKey, fallback = Sparkles) {
  return ICON_MAP[iconKey] || fallback
}

export function AppSymbolIcon({ iconKey, fallback = Sparkles, className = 'w-5 h-5' }) {
  const IconComp = resolveIconComponent(iconKey, fallback)
  return createElement(IconComp, { className })
}
