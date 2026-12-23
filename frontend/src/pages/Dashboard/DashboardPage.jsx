import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../utils/api'
import toast from 'react-hot-toast'
import { useAuth } from '../../contexts/AuthContext'
import { useCustomization } from '../../contexts/CustomizationContext'
import { AppSymbolIcon, resolveIconComponent } from '../../utils/iconCatalog'
import { formatMonth, getCurrentMonth, STICKER_STATUS_LABELS } from '../../utils/constants'
import { useDepartments } from '../../contexts/DepartmentContext'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
  PieChart, Pie
} from 'recharts'
import {
  AlertTriangle, CheckCircle, Zap, Tag, TrendingUp,
  ClipboardCheck, UserCheck, ArrowRight,
  ChevronLeft, ChevronRight, Layers, Calendar, RefreshCw,
  ArrowUp, ArrowDown, Eye, EyeOff, Pencil, Plus, ExternalLink, Info, Bell
} from 'lucide-react'

const StatCard = ({ icon: Icon, label, value, color, sub, textColor = 'text-gray-900' }) => (
  <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-200/80 shadow-sm flex items-center gap-3.5 hover:shadow-md transition-shadow">
    <div className={`${color} p-3 rounded-2xl shadow-sm text-white flex-shrink-0`}>
      <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
    </div>
    <div className="min-w-0">
      <div className={`text-xl sm:text-2xl font-extrabold ${textColor} leading-tight`}>{value}</div>
      <div className="text-xs sm:text-sm font-medium text-gray-500 truncate">{label}</div>
      {sub && <div className="text-[11px] text-gray-400 mt-0.5">{sub}</div>}
    </div>
  </div>
)

const WIDGET_BG_CLASSES = {
  blue: 'from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 shadow-blue-500/20',
  emerald: 'from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-emerald-500/20',
  amber: 'from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 shadow-amber-500/20',
  rose: 'from-rose-600 to-pink-600 hover:from-rose-700 hover:to-pink-700 shadow-rose-500/20',
  indigo: 'from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 shadow-indigo-500/20',
  coffee: 'from-[#8a4424] to-[#683118] hover:from-[#70351a] hover:to-[#542510] shadow-[#8a4424]/20',
  slate: 'from-slate-700 to-slate-900 hover:from-slate-800 hover:to-black shadow-slate-700/20'
}

const ANNOUNCEMENT_TONES = {
  info: 'bg-blue-50 border-blue-200 text-blue-900',
  warning: 'bg-amber-50 border-amber-200 text-amber-950',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-950',
  danger: 'bg-rose-50 border-rose-200 text-rose-950'
}

const stickerBadge = (status, resolveLabel, dept = null) => {
  const map = {
    not_requested: 'bg-gray-100 text-gray-700 border-gray-200',
    pending: 'bg-amber-100 text-amber-800 border-amber-200',
    approved: 'bg-blue-100 text-blue-800 border-blue-200',
    partial_affixed: 'bg-teal-50 text-teal-800 border-teal-200',
    affixed: 'bg-green-100 text-green-800 border-green-200',
  }
  const text =
    status === 'partial_affixed' && dept?.quantityApproved > 0 && dept?.totalEquipment > 0
      ? `ติดแล้ว ${dept.quantityApproved}/${dept.totalEquipment} (ยังไม่ครบ)`
      : (resolveLabel ? resolveLabel(status) : (STICKER_STATUS_LABELS[status] || status))
  return (
    <span className={`inline-block text-[11px] font-bold px-2 py-0.5 rounded-full border ${map[status] || 'bg-gray-100'}`}>
      {text}
    </span>
  )
}

function DashboardEditableBlock({
  section,
  idx,
  total,
  editMode,
  onMove,
  onToggleVisible,
  onEditMeta,
  children
}) {
  if (!editMode) {
    return section?.visible === false ? null : <>{children}</>
  }

  return (
    <div
      className={`relative rounded-3xl transition-all p-2.5 border-2 border-dashed ${
        section?.visible === false
          ? 'border-slate-300 bg-slate-100/70 opacity-60'
          : 'border-indigo-300 bg-indigo-50/15'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 px-1.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900">
          <AppSymbolIcon iconKey={section?.iconKey} className="w-3.5 h-3.5 text-indigo-600" />
          <span>{section?.label}</span>
          {section?.visible === false && (
            <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[10px]">
              ซ่อนอยู่สำหรับผู้ใช้
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onMove(idx, -1)}
            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 disabled:opacity-35"
            title="เลื่อนขึ้น"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={() => onMove(idx, 1)}
            className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 disabled:opacity-35"
            title="เลื่อนลง"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEditMeta(section)}
            className="p-1.5 rounded-lg bg-white border border-indigo-200 hover:bg-indigo-50 text-indigo-700"
            title="แก้ไขชื่อ/คำอธิบายส่วนนี้"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onToggleVisible(section.id)}
            className={`px-2 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 ${
              section?.visible === false
                ? 'bg-slate-700 text-white border-slate-700'
                : 'bg-white text-emerald-700 border-emerald-200'
            }`}
          >
            {section?.visible === false ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{section?.visible === false ? 'แสดงส่วนนี้' : 'ซ่อน'}</span>
          </button>
        </div>
      </div>
      {children}
    </div>
  )
}

/**
 * Pie Chart Carousel Component
 * Displays multiple pie charts in a single row with smooth carousel scrolling and swipe support
 */
function PieChartCarousel({ overall, departments, defects, getDeptHexColor }) {
  const scrollRef = useRef(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(true)
  const [currentIndex, setCurrentIndex] = useState(0)

  // 1. Chart 1: สัดส่วนผลการตรวจเช็คภาพรวม (Inspection Results)
  const pendingCount = Math.max(0, overall.totalEquipment - overall.inspected)
  const inspectionPieData = overall.totalEquipment > 0
    ? [
        { name: 'ผ่านเกณฑ์ความปลอดภัย', value: overall.passed, color: '#10b981' },
        { name: 'พบจุดเสี่ยง/ไม่ผ่าน', value: overall.failed, color: '#ef4444' },
        { name: 'ยังไม่ได้ตรวจเช็ค', value: pendingCount, color: '#cbd5e1' },
      ].filter(d => d.value > 0)
    : [{ name: 'ยังไม่มีอุปกรณ์ในระบบ', value: 1, color: '#e2e8f0' }]

  // 2. Chart 2: สัดส่วนอุปกรณ์เครื่องใช้ไฟฟ้าตามแผนก
  const deptPieData = departments.map(d => ({
    name: `${d.department}`,
    fullName: `${d.departmentName}`,
    value: d.totalEquipment,
    color: getDeptHexColor ? getDeptHexColor(d.department) : '#64748b'
  })).filter(d => d.value > 0)

  // 3. Chart 3: สัดส่วนสถานะการควบคุมสติกเกอร์ประจำแผนก (Safety Stickers by Dept)
  const stickerCounts = {
    affixed: departments.filter(d => d.stickerStatus === 'affixed').length,
    partial_affixed: departments.filter(d => d.stickerStatus === 'partial_affixed').length,
    approved: departments.filter(d => d.stickerStatus === 'approved').length,
    pending: departments.filter(d => d.stickerStatus === 'pending').length,
    not_requested: departments.filter(d => !d.stickerStatus || d.stickerStatus === 'not_requested').length,
  }
  const stickerPieData = [
    { name: 'ติดสติกเกอร์ครบแล้ว', value: stickerCounts.affixed, color: '#059669' },
    { name: 'ติดแล้วบางส่วน (ยังไม่ครบ)', value: stickerCounts.partial_affixed, color: '#0d9488' },
    { name: 'อนุมัติแล้ว (รอติด)', value: stickerCounts.approved, color: '#2563eb' },
    { name: 'รอ จป. อนุมัติ', value: stickerCounts.pending, color: '#f59e0b' },
    { name: 'ยังไม่ขอเบิก', value: stickerCounts.not_requested, color: '#94a3b8' },
  ].filter(d => d.value > 0)

  // 4. Chart 4: สัดส่วนการแก้ไขจุดชำรุด (Defect Resolution Status)
  const repairedCount = defects.filter(d => d.repairStatus === 'repaired').length
  const pendingRepairCount = defects.filter(d => d.repairStatus !== 'repaired').length
  const defectPieData = overall.defects > 0 ? [
    { name: 'ซ่อมแซมแล้ว', value: repairedCount, color: '#10b981' },
    { name: 'รอการซ่อมบำรุง', value: pendingRepairCount, color: '#f43f5e' }
  ].filter(d => d.value > 0) : [
    { name: 'ปลอดภัย 100% ไม่มีจุดชำรุด', value: 1, color: '#10b981' }
  ]

  const deptCount = departments.length || 0
  const pieCards = [
    {
      id: 'inspection-result',
      title: 'สัดส่วนผลการตรวจเช็คความปลอดภัย',
      subtitle: 'เปรียบเทียบ ผ่าน / ไม่ผ่าน / รอตรวจ',
      data: inspectionPieData,
      centerTitle: `${overall.totalEquipment > 0 ? Math.round((overall.passed / overall.totalEquipment) * 100) : 0}%`,
      centerSubtitle: 'อัตราผ่านเกณฑ์',
      totalLabel: `ตรวจแล้ว ${overall.inspected}/${overall.totalEquipment} เครื่อง`,
      legend: [
        { label: 'ผ่านเกณฑ์', value: overall.passed, color: '#10b981' },
        { label: 'ไม่ผ่าน', value: overall.failed, color: '#ef4444' },
        { label: 'รอตรวจ', value: pendingCount, color: '#cbd5e1' }
      ]
    },
    {
      id: 'equipment-distribution',
      title: `สัดส่วนอุปกรณ์ตาม ${deptCount} แผนก`,
      subtitle: 'การกระจายตัวของอุปกรณ์ในโรงงาน',
      data: deptPieData,
      centerTitle: `${overall.totalEquipment}`,
      centerSubtitle: 'เครื่องทั้งหมด',
      totalLabel: `ครอบคลุมครบทั้ง ${deptCount} แผนก`,
      legend: deptPieData.map(d => ({ label: d.name, value: d.value, color: d.color }))
    },
    {
      id: 'sticker-control',
      title: 'สถานะสติกเกอร์รับรองความปลอดภัย',
      subtitle: `การควบคุมการเบิกและติดสติกเกอร์ ${deptCount} แผนก`,
      data: stickerPieData,
      centerTitle: `${stickerCounts.affixed}/${deptCount}`,
      centerSubtitle: 'แผนกติดแล้ว',
      totalLabel: 'วงจรควบคุมสติกเกอร์ 100%',
      legend: [
        { label: 'ติดแล้ว', value: stickerCounts.affixed, color: '#059669' },
        { label: 'อนุมัติแล้ว', value: stickerCounts.approved, color: '#2563eb' },
        { label: 'รออนุมัติ', value: stickerCounts.pending, color: '#f59e0b' },
        { label: 'ยังไม่ขอ', value: stickerCounts.not_requested, color: '#94a3b8' }
      ]
    },
    {
      id: 'defect-resolution',
      title: 'สถานะการแก้ไขข้อบกพร่อง',
      subtitle: 'สัดส่วนรายการซ่อมแซมและการแก้ไข',
      data: defectPieData,
      centerTitle: overall.defects === 0 ? '100%' : `${repairedCount}/${overall.defects}`,
      centerSubtitle: overall.defects === 0 ? 'ความปลอดภัย' : 'รายการซ่อมแล้ว',
      totalLabel: overall.defects === 0 ? 'ไม่มีจุดชำรุดในระบบ' : `พบข้อบกพร่องรวม ${overall.defects} จุด`,
      legend: overall.defects > 0 ? [
        { label: 'ซ่อมแซมแล้ว', value: repairedCount, color: '#10b981' },
        { label: 'รอการซ่อม', value: pendingRepairCount, color: '#f43f5e' }
      ] : [
        { label: 'ปลอดภัยสมบูรณ์', value: '100%', color: '#10b981' }
      ]
    }
  ]

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const width = el.clientWidth || 1
    const idx = Math.max(0, Math.min(Math.round(el.scrollLeft / width), pieCards.length - 1))
    setCurrentIndex(idx)
    setCanScrollLeft(idx > 0)
    setCanScrollRight(idx < pieCards.length - 1)
  }, [pieCards.length])

  const scrollToSlide = useCallback((index, behavior = 'smooth') => {
    const el = scrollRef.current
    if (!el) return
    const clamped = Math.max(0, Math.min(index, pieCards.length - 1))
    el.scrollTo({
      left: clamped * el.clientWidth,
      behavior
    })
  }, [pieCards.length])

  const scroll = (direction) => {
    scrollToSlide(currentIndex + direction, 'smooth')
  }

  useEffect(() => {
    updateScrollButtons()
    const handleResize = () => {
      const el = scrollRef.current
      if (!el) return
      el.scrollTo({ left: currentIndex * el.clientWidth, behavior: 'auto' })
      updateScrollButtons()
    }
    window.addEventListener('resize', handleResize)
    return () => window.removeEventListener('resize', handleResize)
  }, [currentIndex, updateScrollButtons])

  return (
    <div className="bg-white p-3.5 sm:p-5 rounded-3xl border border-gray-200/80 shadow-sm space-y-3">
      {/* Compact Carousel Navigation Controls */}
      <div className="flex items-center justify-end gap-2">
        <span className="text-xs font-bold text-gray-400 mr-1">
          {currentIndex + 1} / {pieCards.length}
        </span>
        <button
          type="button"
          onClick={() => scroll(-1)}
          disabled={!canScrollLeft}
          className={`p-1.5 sm:p-2 rounded-xl border transition-all ${
            canScrollLeft
              ? 'bg-white hover:bg-gray-100 text-gray-800 border-gray-300 shadow-xs'
              : 'bg-gray-50 text-gray-300 border-gray-200 cursor-not-allowed'
          }`}
          aria-label="Previous Slide"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => scroll(1)}
          disabled={!canScrollRight}
          className={`p-1.5 sm:p-2 rounded-xl border transition-all ${
            canScrollRight
              ? 'bg-white hover:bg-gray-100 text-gray-800 border-gray-300 shadow-xs'
              : 'bg-gray-50 text-gray-300 border-gray-200 cursor-not-allowed'
          }`}
          aria-label="Next Slide"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* CAROUSEL ROW: FULL-WIDTH PIE CHARTS WITH SNAP SCROLL */}
      <div
        ref={scrollRef}
        onScroll={updateScrollButtons}
        className="flex w-full overflow-x-auto snap-x snap-mandatory touch-pan-x overscroll-x-contain focus:outline-none"
        style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
      >
        {pieCards.map((card, i) => {
          const cardTotal = card.data.reduce((sum, item) => sum + (Number(item.value) || 0), 0)
          return (
          <div
            key={card.id}
            className="w-full min-w-full flex-shrink-0 snap-center bg-slate-50/70 p-4 sm:p-6 rounded-2xl border border-gray-200/90 flex flex-col justify-between"
          >
            {/* Card Header */}
            <div>
              <div className="flex items-start justify-between gap-2 mb-1">
                <h3 className="font-bold text-gray-900 text-sm sm:text-base leading-tight">{card.title}</h3>
                <span className="text-[10px] font-bold bg-white text-gray-500 px-2.5 py-0.5 rounded-full border border-gray-200 flex-shrink-0">
                  กราฟที่ {i + 1}
                </span>
              </div>
              <p className="text-xs text-gray-500 mb-2">{card.subtitle}</p>

              {/* Donut Chart with Center Text */}
              <div className="relative h-52 sm:h-56 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Tooltip
                      formatter={(val, name) => {
                        const pct = typeof val === 'number' && cardTotal > 0 ? Math.round((val / cardTotal) * 100) : 0
                        return [`${val} (${pct}%)`, name]
                      }}
                      contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '11px', padding: '6px 10px' }}
                    />
                    <Pie
                      data={card.data}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={78}
                      paddingAngle={3}
                      stroke="none"
                    >
                      {card.data.map((entry, idx) => (
                        <Cell key={`cell-${idx}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>

                {/* Center text in donut hole */}
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg sm:text-xl font-black text-gray-800 leading-tight">
                    {card.centerTitle}
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-gray-400">
                    {card.centerSubtitle}
                  </span>
                </div>
              </div>
            </div>

            {/* Legend & Stats Breakdown */}
            <div className="pt-2.5 border-t border-gray-200/70 space-y-1.5 mt-2">
              <div className="flex flex-wrap justify-center sm:justify-start gap-x-4 gap-y-1 text-xs">
                {card.legend.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 text-[11px] sm:text-xs">
                    <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: item.color }} />
                    <span className="text-gray-600">{item.label}:</span>
                    <strong className="text-gray-900 font-bold">{item.value}</strong>
                  </div>
                ))}
              </div>
              <div className="text-[11px] text-gray-400 pt-1 flex items-center justify-between">
                <span>{card.totalLabel}</span>
                <span className="text-indigo-600 font-semibold">ปัดเพื่อดูภาพรวม →</span>
              </div>
            </div>
          </div>
          )
        })}
      </div>

      {/* Carousel Dot Indicators */}
      <div className="flex items-center justify-center gap-2 pt-0.5">
        {pieCards.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => scrollToSlide(idx)}
            className={`transition-all rounded-full ${
              currentIndex === idx
                ? 'w-7 h-2 bg-indigo-600'
                : 'w-2 h-2 bg-gray-300 hover:bg-gray-400'
            }`}
            aria-label={`Jump to slide ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  )
}

export default function DashboardPage() {
  const { user } = useAuth()
  const { getDeptName, getDeptHexColor } = useDepartments()
  const { customization, editMode, saveCustomization, getStickerStatusLabel } = useCustomization()
  const navigate = useNavigate()
  const isGuest = user?.role === 'guest'
  const isAdmin = user?.role === 'admin'
  const [editingSectionModal, setEditingSectionModal] = useState(null)

  const [month, setMonth] = useState(getCurrentMonth())
  const [data, setData] = useState(null)
  const [defects, setDefects] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [defectWarning, setDefectWarning] = useState('')
  const [lastUpdated, setLastUpdated] = useState(null)
  const requestSeqRef = useRef(0)
  const lastFetchedMsRef = useRef(0)

  const loadDashboard = useCallback(async ({ silent = false } = {}) => {
    const seq = ++requestSeqRef.current
    lastFetchedMsRef.current = Date.now()
    if (silent) setRefreshing(true)
    else setLoading(true)
    setError('')
    setDefectWarning('')

    try {
      const cacheBust = Date.now()
      const [sumResult, defResult] = await Promise.allSettled([
        api.get('/dashboard/summary', { params: { month, _t: cacheBust } }),
        api.get('/dashboard/defects', { params: { month, _t: cacheBust } })
      ])

      if (seq !== requestSeqRef.current) return

      if (sumResult.status === 'fulfilled') {
        setData(sumResult.value.data)
        setLastUpdated(new Date())
      } else {
        setError(sumResult.reason?.response?.data?.message || 'ไม่สามารถโหลดข้อมูล Dashboard ได้ กรุณาลองใหม่อีกครั้ง')
      }

      if (defResult.status === 'fulfilled') {
        setDefects(defResult.value.data?.data || [])
      } else {
        setDefectWarning('ไม่สามารถโหลดรายละเอียดข้อบกพร่องได้ชั่วคราว')
      }
    } finally {
      if (seq === requestSeqRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [month])

  useEffect(() => {
    loadDashboard({ silent: false })
  }, [loadDashboard])

  useEffect(() => {
    const MIN_FOCUS_REFRESH_MS = 60000
    const PASSIVE_POLL_MS = 300000 // 5 minutes (prevents burning F1 CPU minutes & lets Azure SQL Free auto-pause when idle)

    const handleFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return
      if (Date.now() - lastFetchedMsRef.current < MIN_FOCUS_REFRESH_MS) return
      loadDashboard({ silent: true })
    }
    window.addEventListener('focus', handleFocusOrVisible)
    document.addEventListener('visibilitychange', handleFocusOrVisible)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && (typeof document.hasFocus !== 'function' || document.hasFocus())) {
        loadDashboard({ silent: true })
      }
    }, PASSIVE_POLL_MS)

    return () => {
      window.removeEventListener('focus', handleFocusOrVisible)
      document.removeEventListener('visibilitychange', handleFocusOrVisible)
      clearInterval(timer)
    }
  }, [loadDashboard])

  if (loading && !data) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-600 mb-3" />
        <p className="text-gray-400 text-xs">กำลังโหลดข้อมูล Dashboard...</p>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="max-w-xl mx-auto my-16 bg-white border border-red-200 rounded-3xl p-6 text-center space-y-3 shadow-sm">
        <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-gray-900">โหลดข้อมูล Dashboard ไม่สำเร็จ</h2>
        <p className="text-xs text-red-600">{error || 'เกิดข้อผิดพลาดในการเชื่อมต่อกับเซิร์ฟเวอร์'}</p>
        <button
          type="button"
          onClick={() => loadDashboard({ silent: false })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          ลองใหม่อีกครั้ง
        </button>
      </div>
    )
  }

  const { overall, departments, pdBreakdown, qaqcBreakdown } = data
  const pendingDefectCount = overall.pendingDefects ?? defects.filter(d => d.repairStatus !== 'repaired').length

  const chartData = departments.map(d => ({
    name: d.department,
    ตรวจแล้ว: d.inspected,
    คงเหลือ: d.pending,
    ผ่าน: d.passed,
    ไม่ผ่าน: d.failed,
  }))

  const dashCfg = customization?.dashboard || {}
  const sectionsOrder = Array.isArray(dashCfg.sections) ? dashCfg.sections : []
  const kpiLabels = dashCfg.kpiLabels || {}
  const quickActionCfg = dashCfg.quickActions || {}
  const customThemeWidth = customization?.theme?.layoutWidth === 'wide' ? 'max-w-full' : 'max-w-6xl'
  const primaryAccentColor = customization?.theme?.primaryColor || '#2563eb'
  const guestViewCharts = customization?.modesAndRoles?.guestPermissions?.viewCharts !== false
  const guestViewDefects = customization?.modesAndRoles?.guestPermissions?.viewDefects !== false
  const resultSymbols = customization?.labelsAndSymbols?.inspectionResults || {}
  const extraSymbols = Array.isArray(customization?.labelsAndSymbols?.extraSymbols)
    ? customization.labelsAndSymbols.extraSymbols
    : []

  const visibleAnnouncements = (dashCfg.announcements || []).filter(a => {
    if (!a.visible) return false
    if (a.audience === 'guest') return isGuest
    if (a.audience === 'staff') return !isGuest
    return true
  })

  const visibleCustomWidgets = (dashCfg.customWidgets || []).filter(w => {
    if (!w.visible) return false
    if (w.audience === 'guest') return isGuest
    if (w.audience === 'staff') return !isGuest
    return true
  })

  const handleMoveSection = async (index, delta) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= sectionsOrder.length) return
    const nextSections = [...sectionsOrder]
    const [picked] = nextSections.splice(index, 1)
    nextSections.splice(nextIdx, 0, picked)
    try {
      await saveCustomization({ dashboard: { ...dashCfg, sections: nextSections } })
      toast.success('สลับตำแหน่งบล็อกบน Dashboard แล้ว')
    } catch {
      toast.error('ไม่สามารถสลับตำแหน่งได้')
    }
  }

  const handleToggleSectionVisible = async (sectionId) => {
    const nextSections = sectionsOrder.map(s => (s.id === sectionId ? { ...s, visible: !s.visible } : s))
    try {
      await saveCustomization({ dashboard: { ...dashCfg, sections: nextSections } })
      toast.success('อัปเดตการแสดงผลส่วนประกอบแล้ว')
    } catch {
      toast.error('ไม่สามารถอัปเดตได้')
    }
  }

  const handleSaveSectionMeta = async (e) => {
    e.preventDefault()
    if (!editingSectionModal) return
    const nextSections = sectionsOrder.map(s =>
      s.id === editingSectionModal.id
        ? { ...s, label: editingSectionModal.label, subtitle: editingSectionModal.subtitle }
        : s
    )
    try {
      await saveCustomization({ dashboard: { ...dashCfg, sections: nextSections } })
      toast.success('บันทึกข้อความหัวข้อเรียบร้อย')
      setEditingSectionModal(null)
    } catch {
      toast.error('บันทึกไม่สำเร็จ')
    }
  }

  const renderSectionContent = (sectionMeta) => {
    switch (sectionMeta.id) {
      case 'quick_actions': {
        const qaInsp = quickActionCfg.inspection || {}
        const qaSticker = quickActionCfg.sticker || {}
        const qaAccount = quickActionCfg.account || {}
        return (
          <div className="space-y-3">
            {isGuest ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  onClick={() => navigate('/inspection')}
                  className="p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl shadow-md shadow-blue-500/20 hover:from-blue-700 hover:to-indigo-700 transition-all flex items-center justify-between text-left group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-white/20 rounded-xl">
                      <ClipboardCheck className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">ดูหน้าตรวจเช็คอุปกรณ์</div>
                      <div className="text-xs text-blue-100">ดูผลการตรวจเช็คและภาพถ่าย (โหมดเยี่ยมชม)</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-white/70 group-hover:translate-x-1 transition-transform" />
                </button>

                <button
                  onClick={() => navigate('/equipment')}
                  className="p-4 bg-gradient-to-r from-slate-700 to-slate-900 text-white rounded-2xl shadow-md shadow-slate-700/20 hover:from-slate-800 hover:to-black transition-all flex items-center justify-between text-left group"
                >
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-white/20 rounded-xl">
                      <Zap className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">ดูทะเบียนอุปกรณ์ไฟฟ้า</div>
                      <div className="text-xs text-slate-300">สำรวจเครื่องใช้ไฟฟ้าทุกแผนก (ดูอย่างเดียว)</div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-white/70 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {qaInsp.visible !== false && (
                  <button
                    onClick={() => navigate('/inspection')}
                    className="p-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white rounded-2xl shadow-md shadow-blue-500/20 hover:from-blue-700 hover:to-indigo-700 transition-all flex items-center justify-between text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-white/20 rounded-xl">
                        <AppSymbolIcon iconKey={qaInsp.iconKey} fallback={ClipboardCheck} className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className="font-bold text-sm">{qaInsp.title || 'เริ่มตรวจเช็คอุปกรณ์'}</div>
                        <div className="text-xs text-blue-100">{qaInsp.subtitle || 'บันทึกผลตรวจเช็ค + ภาพถ่ายจริง'}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/70 group-hover:translate-x-1 transition-transform" />
                  </button>
                )}

                {qaSticker.visible !== false && (
                  <button
                    onClick={() => navigate('/sticker')}
                    className="p-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white rounded-2xl shadow-md shadow-emerald-500/20 hover:from-emerald-700 hover:to-teal-700 transition-all flex items-center justify-between text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-white/20 rounded-xl">
                        <AppSymbolIcon iconKey={qaSticker.iconKey} fallback={Tag} className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className="font-bold text-sm">{qaSticker.title || 'ขอเบิกสติกเกอร์ประจำเดือน'}</div>
                        <div className="text-xs text-emerald-100">{qaSticker.subtitle || 'รับรองความปลอดภัยประจำเครื่อง'}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/70 group-hover:translate-x-1 transition-transform" />
                  </button>
                )}

                {qaAccount.visible !== false && (
                  <button
                    onClick={() => navigate('/account')}
                    className="p-4 bg-gradient-to-r from-slate-700 to-slate-900 text-white rounded-2xl shadow-md shadow-slate-700/20 hover:from-slate-800 hover:to-black transition-all flex items-center justify-between text-left group"
                  >
                    <div className="flex items-center gap-3">
                      <div className="p-2.5 bg-white/20 rounded-xl">
                        <AppSymbolIcon iconKey={qaAccount.iconKey} fallback={UserCheck} className="w-5 h-5 text-white" />
                      </div>
                      <div>
                        <div className="font-bold text-sm">{qaAccount.title || 'จัดการบัญชีผู้ตรวจ'}</div>
                        <div className="text-xs text-slate-300">{qaAccount.subtitle || 'ข้อมูลส่วนตัวและสิทธิ์การใช้งาน'}</div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-white/70 group-hover:translate-x-1 transition-transform" />
                  </button>
                )}
              </div>
            )}

            {visibleCustomWidgets.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {visibleCustomWidgets.map(w => {
                  const gradient = WIDGET_BG_CLASSES[w.color] || WIDGET_BG_CLASSES.blue
                  const WidgetIcon = resolveIconComponent(w.iconKey)
                  const isExternal = Boolean(w.url && /^https?:\/\//i.test(w.url))
                  const content = (
                    <>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="p-2.5 bg-white/20 rounded-xl flex-shrink-0">
                          <WidgetIcon className="w-5 h-5 text-white" />
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-sm truncate">{w.title}</div>
                          {w.subtitle && <div className="text-xs text-white/85 truncate">{w.subtitle}</div>}
                        </div>
                      </div>
                      {isExternal ? (
                        <ExternalLink className="w-4 h-4 text-white/75 flex-shrink-0" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-white/75 group-hover:translate-x-1 transition-transform flex-shrink-0" />
                      )}
                    </>
                  )

                  if (isExternal) {
                    return (
                      <a
                        key={w.id}
                        href={w.url}
                        target={w.openInNewTab ? '_blank' : '_self'}
                        rel={w.openInNewTab ? 'noopener noreferrer' : undefined}
                        className={`p-4 bg-gradient-to-r ${gradient} text-white rounded-2xl shadow-md transition-all flex items-center justify-between text-left group`}
                      >
                        {content}
                      </a>
                    )
                  }
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => w.url && navigate(w.url)}
                      className={`p-4 bg-gradient-to-r ${gradient} text-white rounded-2xl shadow-md transition-all flex items-center justify-between text-left group`}
                    >
                      {content}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )
      }

      case 'kpi_cards':
        return (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              icon={Zap}
              label={kpiLabels.totalEquipment || 'เครื่องใช้ไฟฟ้าทั้งหมด'}
              value={overall.totalEquipment}
              color="bg-blue-600"
              sub={`ทะเบียนเครื่อง ${departments.length} แผนก`}
            />
            <StatCard
              icon={CheckCircle}
              label={kpiLabels.inspected || 'ตรวจเช็คแล้วเดือนนี้'}
              value={`${overall.inspected} / ${overall.totalEquipment}`}
              color="bg-emerald-600"
              sub={`ความคืบหน้า ${overall.completionRate}%`}
            />
            <StatCard
              icon={TrendingUp}
              label={kpiLabels.passed || 'ผ่านเกณฑ์ความปลอดภัย'}
              value={overall.passed}
              color="bg-indigo-600"
              sub="พร้อมเบิกสติกเกอร์"
            />
            <StatCard
              icon={AlertTriangle}
              label={kpiLabels.defects || 'พบข้อบกพร่อง/รอซ่อม'}
              value={pendingDefectCount}
              color="bg-rose-600"
              sub={
                pendingDefectCount > 0
                  ? 'ต้องดำเนินการแก้ไข'
                  : overall.defects > 0
                    ? `ซ่อมแซมแล้วครบ ${overall.defects} จุด`
                    : 'ไม่มีจุดชำรุด'
              }
              textColor={pendingDefectCount > 0 ? 'text-red-600' : 'text-gray-900'}
            />
          </div>
        )

      case 'pie_carousel':
        if (isGuest && !guestViewCharts && !editMode) return null
        return (
          <PieChartCarousel
            overall={overall}
            departments={departments}
            defects={defects}
            getDeptHexColor={getDeptHexColor}
          />
        )

      case 'dept_bar_chart':
        if (isGuest && !guestViewCharts && !editMode) return null
        return (
          <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-200/80 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-gray-900">
                  {sectionMeta.label || `ความคืบหน้าการตรวจเช็คแยกตาม ${departments.length} แผนก`}
                </h2>
                <p className="text-xs text-gray-500">
                  {sectionMeta.subtitle || 'เปรียบเทียบจำนวนเครื่องที่ตรวจแล้ว vs คงเหลือในแต่ละส่วนงาน'}
                </p>
              </div>
            </div>

            <div className="h-64 sm:h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '12px', border: '1px solid #e2e8f0', fontSize: '12px' }}
                  />
                  <Bar dataKey="ตรวจแล้ว" fill={primaryAccentColor} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="คงเหลือ" fill="#e2e8f0" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )

      case 'dept_table':
        return (
          <div className="bg-white rounded-3xl border border-gray-200/80 shadow-sm p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-gray-900">
                {sectionMeta.label || 'สถานะความคืบหน้าและสิทธิ์สติกเกอร์รายแผนก'}
              </h2>
              {sectionMeta.subtitle && <p className="text-xs text-gray-500 mt-0.5">{sectionMeta.subtitle}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {departments.map(d => {
                const isUserDept = user?.department === d.department
                return (
                  <div
                    key={d.department}
                    className={`p-4 rounded-2xl border transition-all ${
                      isUserDept
                        ? 'border-blue-400 bg-blue-50/40 ring-2 ring-blue-400/20 shadow-sm'
                        : 'border-gray-200 bg-white hover:border-gray-300'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-gray-900">{d.department}</span>
                        <span className="text-xs text-gray-500 truncate max-w-[140px]">
                          {getDeptName(d.department, d.departmentName)}
                        </span>
                      </div>
                      {stickerBadge(d.stickerStatus, getStickerStatusLabel, d)}
                    </div>

                    <div className="space-y-1">
                      <div className="flex justify-between text-xs font-semibold text-gray-600">
                        <span>ตรวจแล้ว: {d.inspected}/{d.totalEquipment} เครื่อง</span>
                        <span className="text-blue-600">{d.completionRate}%</span>
                      </div>
                      <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            d.completionRate === 100 ? 'bg-green-500' : ''
                          }`}
                          style={{
                            width: `${d.completionRate}%`,
                            backgroundColor: d.completionRate === 100 ? undefined : primaryAccentColor
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-gray-500 pt-2 border-t border-gray-100 mt-2">
                      <span className="text-green-600 font-medium">
                        {resultSymbols.passSymbol || '✓'} {resultSymbols.passLabel || 'ผ่าน'}: {d.passed}
                      </span>
                      <span className={d.failed > 0 ? 'text-red-600 font-bold' : 'text-gray-400'}>
                        {resultSymbols.failSymbol || '✗'} {resultSymbols.failLabel || 'ไม่ผ่าน'}: {d.failed}
                      </span>
                      <span>คงเหลือ: {d.pending}</span>
                      {d.suspendedCount > 0 && (
                        <span className="text-amber-700 font-semibold">งดใช้: {d.suspendedCount}</span>
                      )}
                    </div>

                    {Array.isArray(d.stickerUnits) && d.stickerUnits.length > 1 && (
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-gray-100 mt-2">
                        {d.stickerUnits.map(u => {
                          const cls =
                            u.stickerStatus === 'affixed'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : u.stickerStatus === 'partial_affixed'
                                ? 'bg-teal-50 text-teal-800 border-teal-200'
                                : u.stickerStatus === 'approved'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : u.stickerStatus === 'pending'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : u.allPassed100
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : 'bg-slate-50 text-slate-500 border-slate-200'
                          const stText =
                            u.stickerStatus === 'not_requested'
                              ? (u.allPassed100 ? 'พร้อมเบิก' : `${u.passed}/${u.totalEquipment}`)
                              : u.stickerStatus === 'partial_affixed' && u.quantityApproved > 0
                                ? `ติดแล้ว ${u.quantityApproved}/${u.totalEquipment}`
                                : (getStickerStatusLabel(u.stickerStatus) || STICKER_STATUS_LABELS[u.stickerStatus] || u.stickerStatus)
                          return (
                            <span
                              key={u.subUnit || u.label}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold ${cls}`}
                            >
                              <span>{u.label}:</span>
                              <span>{stText}</span>
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )

      case 'pd_breakdown':
        return (
          <div className="space-y-6">
            {pdBreakdown && (
              <div className="bg-white rounded-3xl border border-indigo-200/80 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <Layers className="w-5 h-5 text-indigo-600" />
                      {sectionMeta.label || 'โครงสร้างแผนก PD (PD1 / PD2 · Mixing / Packing / เครนและรอกรายวัน)'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {sectionMeta.subtitle || `แยกติดตามผลประจำเดือน ${formatMonth(month)} โดย "เครนและรอก (Mixing)" ตรวจรายวันแล้วสรุปผลรายเดือนอัตโนมัติ`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/inspection?tab=daily')}
                    className="btn-secondary text-xs py-2 px-3 rounded-xl flex items-center gap-1.5 self-start sm:self-auto"
                  >
                    <Calendar className="w-4 h-4 text-sky-600" />
                    ตารางตรวจรายวัน → รายเดือน (เครนและรอก)
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {['PD1', 'PD2'].map(lineKey => {
                    const line = pdBreakdown[lineKey]
                    if (!line) return null
                    const groupList = [
                      { key: 'mixing', data: line.groups.mixing, icon: '🥣', sub: 'ตรวจเช็คประจำเดือน' },
                      { key: 'packing', data: line.groups.packing, icon: '📦', sub: 'ตรวจเช็คประจำเดือน' },
                      { key: 'crane', data: line.groups.crane, icon: '🏗️', sub: `ตรวจรายวัน → สรุปรายเดือน (${line.groups.crane.daysInspectedTotal || 0} วันสะสม)` }
                    ]
                    return (
                      <div key={lineKey} className="p-4 rounded-2xl border border-indigo-100 bg-indigo-50/30 space-y-3">
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-extrabold text-sm text-indigo-950">{line.label}</span>
                            <span className="ml-2 text-xs font-bold text-indigo-700 bg-indigo-100 px-2 py-0.5 rounded-full">
                              รวม {line.totalEquipment} เครื่อง
                            </span>
                          </div>
                          <span className="text-xs font-extrabold text-blue-700">
                            ตรวจแล้ว {line.inspected}/{line.totalEquipment} ({line.completionRate}%)
                          </span>
                        </div>
                        <div className="space-y-2">
                          {groupList.map(({ key, data: g, icon, sub }) => (
                            <div key={key} className={`p-3 rounded-xl border bg-white ${key === 'crane' ? 'border-sky-200 bg-sky-50/40' : 'border-gray-200/80'}`}>
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="font-bold text-gray-900 flex items-center gap-1.5"><span>{icon}</span><span>{g.label}</span></div>
                                <span className={`font-bold ${g.completionRate === 100 && g.totalEquipment > 0 ? 'text-green-600' : 'text-blue-700'}`}>
                                  {g.inspected}/{g.totalEquipment} ({g.completionRate}%)
                                </span>
                              </div>
                              <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden my-1.5">
                                <div className={`h-full rounded-full ${g.completionRate === 100 && g.totalEquipment > 0 ? 'bg-green-500' : key === 'crane' ? 'bg-sky-500' : 'bg-blue-600'}`} style={{ width: `${g.completionRate}%` }} />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                                <span>{sub}</span>
                                <div className="flex items-center gap-2">
                                  <span className="text-green-600 font-semibold">ผ่าน: {g.passed}</span>
                                  <span className={g.failed > 0 ? 'text-red-600 font-bold' : ''}>ไม่ผ่าน: {g.failed}</span>
                                  <span>รอตรวจ: {g.pending}</span>
                                </div>
                              </div>
                            </div>
                          ))}
                          {line.groups.unassignedZone?.totalEquipment > 0 && (
                            <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 flex justify-between">
                              <span>⚠️ เครื่องใน {lineKey} ที่ยังไม่ระบุฝั่ง (Mixing/Packing)</span>
                              <strong>{line.groups.unassignedZone.totalEquipment} เครื่อง</strong>
                            </div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>

                {pdBreakdown.unassigned?.totalEquipment > 0 && (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2">
                    <span>⚠️ มีอุปกรณ์ในแผนก PD ที่ยังไม่ได้ระบุสายการผลิต (PD1 / PD2) จำนวน {pdBreakdown.unassigned.totalEquipment} เครื่อง</span>
                    <button type="button" onClick={() => navigate('/equipment')} className="font-bold text-amber-900 underline whitespace-nowrap">
                      จัดกลุ่มที่ทะเบียนอุปกรณ์
                    </button>
                  </div>
                )}
              </div>
            )}

            {qaqcBreakdown && (
              <div className="bg-white rounded-3xl border border-pink-200/80 shadow-sm p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                      <Layers className="w-5 h-5 text-pink-600" />
                      โครงสร้างแผนก QAQC (QA · QC1 / QC2)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                      แยกติดตามผลประจำเดือน {formatMonth(month)} — ส่วน QA (ไม่มีกลุ่มย่อย) และส่วน QC แยกเป็น QC1 และ QC2
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {qaqcBreakdown.QA && (
                    <div className="p-4 rounded-2xl border border-pink-100 bg-pink-50/30 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-extrabold text-sm text-pink-950">{qaqcBreakdown.QA.label}</span>
                          <span className="ml-2 text-xs font-bold text-pink-700 bg-pink-100 px-2 py-0.5 rounded-full">รวม {qaqcBreakdown.QA.totalEquipment} เครื่อง</span>
                        </div>
                        <span className="text-xs font-extrabold text-pink-700">ตรวจแล้ว {qaqcBreakdown.QA.inspected}/{qaqcBreakdown.QA.totalEquipment} ({qaqcBreakdown.QA.completionRate}%)</span>
                      </div>
                      <div className="p-3 rounded-xl border border-gray-200/80 bg-white space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="font-bold text-gray-900 flex items-center gap-1.5"><span>🔬</span><span>QA (ไม่มีกลุ่มย่อย)</span></div>
                          <span className={`font-bold ${qaqcBreakdown.QA.completionRate === 100 && qaqcBreakdown.QA.totalEquipment > 0 ? 'text-green-600' : 'text-pink-700'}`}>
                            {qaqcBreakdown.QA.inspected}/{qaqcBreakdown.QA.totalEquipment} ({qaqcBreakdown.QA.completionRate}%)
                          </span>
                        </div>
                        <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${qaqcBreakdown.QA.completionRate === 100 && qaqcBreakdown.QA.totalEquipment > 0 ? 'bg-green-500' : 'bg-pink-600'}`} style={{ width: `${qaqcBreakdown.QA.completionRate}%` }} />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                          <span>ตรวจเช็คประจำเดือน</span>
                          <div className="flex items-center gap-2">
                            <span className="text-green-600 font-semibold">ผ่าน: {qaqcBreakdown.QA.passed}</span>
                            <span className={qaqcBreakdown.QA.failed > 0 ? 'text-red-600 font-bold' : ''}>ไม่ผ่าน: {qaqcBreakdown.QA.failed}</span>
                            <span>รอตรวจ: {qaqcBreakdown.QA.pending}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {qaqcBreakdown.QC && (
                    <div className="p-4 rounded-2xl border border-pink-100 bg-pink-50/30 space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <span className="font-extrabold text-sm text-pink-950">{qaqcBreakdown.QC.label}</span>
                          <span className="ml-2 text-xs font-bold text-pink-700 bg-pink-100 px-2 py-0.5 rounded-full">รวม {qaqcBreakdown.QC.totalEquipment} เครื่อง</span>
                        </div>
                        <span className="text-xs font-extrabold text-pink-700">ตรวจแล้ว {qaqcBreakdown.QC.inspected}/{qaqcBreakdown.QC.totalEquipment} ({qaqcBreakdown.QC.completionRate}%)</span>
                      </div>
                      <div className="space-y-2">
                        {[
                          { key: 'QC1', data: qaqcBreakdown.QC.groups.QC1, icon: '🧪', sub: 'ตรวจเช็คประจำเดือน' },
                          { key: 'QC2', data: qaqcBreakdown.QC.groups.QC2, icon: '⚗️', sub: 'ตรวจเช็คประจำเดือน' }
                        ].map(({ key, data: g, icon, sub }) => (
                          <div key={key} className="p-3 rounded-xl border border-gray-200/80 bg-white">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="font-bold text-gray-900 flex items-center gap-1.5"><span>{icon}</span><span>QC · {g.label}</span></div>
                              <span className={`font-bold ${g.completionRate === 100 && g.totalEquipment > 0 ? 'text-green-600' : 'text-pink-700'}`}>
                                {g.inspected}/{g.totalEquipment} ({g.completionRate}%)
                              </span>
                            </div>
                            <div className="w-full bg-gray-100 h-1.5 rounded-full overflow-hidden my-1.5">
                              <div className={`h-full rounded-full ${g.completionRate === 100 && g.totalEquipment > 0 ? 'bg-green-500' : 'bg-pink-600'}`} style={{ width: `${g.completionRate}%` }} />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
                              <span>{sub}</span>
                              <div className="flex items-center gap-2">
                                <span className="text-green-600 font-semibold">ผ่าน: {g.passed}</span>
                                <span className={g.failed > 0 ? 'text-red-600 font-bold' : ''}>ไม่ผ่าน: {g.failed}</span>
                                <span>รอตรวจ: {g.pending}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                        {qaqcBreakdown.QC.groups.unassignedZone?.totalEquipment > 0 && (
                          <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 flex justify-between">
                            <span>⚠️ เครื่องใน QC ที่ยังไม่ระบุกลุ่มย่อย (QC1 / QC2)</span>
                            <strong>{qaqcBreakdown.QC.groups.unassignedZone.totalEquipment} เครื่อง</strong>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
                {qaqcBreakdown.unassigned?.totalEquipment > 0 && (
                  <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2 flex items-center justify-between gap-2">
                    <span>⚠️ มีอุปกรณ์ในแผนก QAQC ที่ยังไม่ได้ระบุหน่วยงานย่อย (QA / QC) จำนวน {qaqcBreakdown.unassigned.totalEquipment} เครื่อง</span>
                    <button type="button" onClick={() => navigate('/equipment')} className="font-bold text-amber-900 underline whitespace-nowrap">
                      จัดกลุ่มที่ทะเบียนอุปกรณ์
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )

      case 'defects_list':
        if (isGuest && !guestViewDefects && !editMode) return null
        if (defects.length === 0) return null
        return (
          <div className="bg-red-50/60 rounded-3xl border border-red-200 p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-red-900 text-base">
                <AlertTriangle className="w-5 h-5 text-red-600" />
                {sectionMeta.label || 'รายการเครื่องที่พบข้อบกพร่อง รอการซ่อมบำรุง'} ({defects.length} รายการ)
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {defects.map(def => (
                <div key={def._id || def.id} className="bg-white p-3.5 rounded-2xl border border-red-200 shadow-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-red-700 text-xs px-2 py-0.5 bg-red-100 rounded-md">
                      {def.equipment?.assetId}
                    </span>
                    <span className="text-xs text-gray-500">แผนก: {def.department}</span>
                  </div>
                  <div className="font-bold text-gray-900 text-sm">{def.equipment?.name}</div>
                  <p className="text-xs text-red-600 font-medium">{def.defectDescription}</p>
                  <div className="text-[11px] text-gray-400 flex items-center justify-between pt-1">
                    <span>ผู้ตรวจ: {def.inspectorName}</span>
                    <span className="font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                      {def.repairStatus === 'repaired' ? 'ซ่อมแซมแล้ว' : 'รอการซ่อม'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div className={`space-y-6 ${customThemeWidth} mx-auto pb-16`}>
      {(error || defectWarning) && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-2.5 rounded-2xl flex items-center justify-between gap-3 text-xs">
          <span>⚠️ {error || defectWarning}</span>
          <button
            type="button"
            onClick={() => loadDashboard({ silent: true })}
            className="font-bold underline hover:text-amber-950 whitespace-nowrap"
          >
            รีเฟรชข้อมูล
          </button>
        </div>
      )}

      {/* Top Header & Month Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-gray-200/80 shadow-sm">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900">
              {dashCfg.headerTitle || 'แผงควบคุม Dashboard'}
            </h1>
            <span className="bg-blue-100 text-blue-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              SCML · JDE Peet&apos;s
            </span>
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
            สรุปสถานะการตรวจเช็คความปลอดภัยเครื่องใช้ไฟฟ้าประจำเดือน {formatMonth(month)} (ครบทั้ง {departments.length} แผนก)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {lastUpdated && (
            <span className="text-[11px] text-gray-400 mr-1">
              อัปเดตล่าสุด {lastUpdated.toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
          <input
            type="month"
            value={month}
            onChange={e => setMonth(e.target.value || getCurrentMonth())}
            className="input w-auto text-xs sm:text-sm py-2 font-semibold bg-gray-50"
          />
          <button
            type="button"
            onClick={() => loadDashboard({ silent: true })}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-gray-50 hover:bg-gray-100 text-xs font-bold text-gray-700 transition-colors disabled:opacity-60"
            title="รีเฟรชข้อมูล Dashboard"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-blue-600' : ''}`} />
            รีเฟรช
          </button>
          {isAdmin && editMode && (
            <button
              type="button"
              onClick={() => navigate('/admin-studio?tab=dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              เพิ่มประกาศ / ปุ่มลัด
            </button>
          )}
        </div>
      </div>

      {/* Admin Announcement Banners */}
      {visibleAnnouncements.length > 0 && (
        <div className="space-y-2">
          {visibleAnnouncements.map(ann => (
            <div
              key={ann.id}
              className={`px-4 py-3 rounded-2xl border flex items-start gap-3 shadow-2xs ${
                ANNOUNCEMENT_TONES[ann.tone] || ANNOUNCEMENT_TONES.info
              }`}
            >
              <div className="mt-0.5 flex-shrink-0">
                <AppSymbolIcon iconKey={ann.iconKey} fallback={Bell} className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-extrabold">{ann.title}</div>
                {ann.message && <div className="text-xs opacity-90 mt-0.5 leading-relaxed">{ann.message}</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Dynamic Ordered Dashboard Sections */}
      {sectionsOrder.map((sec, idx) => {
        const inner = renderSectionContent(sec)
        if (!inner && !editMode) return null
        return (
          <DashboardEditableBlock
            key={sec.id}
            section={sec}
            idx={idx}
            total={sectionsOrder.length}
            editMode={isAdmin && editMode}
            onMove={handleMoveSection}
            onToggleVisible={handleToggleSectionVisible}
            onEditMeta={target => setEditingSectionModal({ ...target })}
          >
            {inner || (
              <div className="py-4 text-center text-xs text-slate-400">
                ({sec.label} — ยังไม่มีข้อมูลในเดือนนี้)
              </div>
            )}
          </DashboardEditableBlock>
        )
      })}

      {/* Safety Symbols Legend (when configured by Admin) */}
      {extraSymbols.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex flex-wrap items-center gap-3 text-xs shadow-2xs">
          <span className="font-bold text-slate-600 inline-flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-slate-400" />
            คำอธิบายสัญลักษณ์:
          </span>
          {extraSymbols.map(sym => (
            <span
              key={sym.id}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-700"
              title={sym.meaning || sym.label}
            >
              <strong className="text-sm leading-none">{sym.symbol}</strong>
              <span className="font-semibold">{sym.label}</span>
              {sym.meaning && <span className="text-slate-400 hidden sm:inline">· {sym.meaning}</span>}
            </span>
          ))}
        </div>
      )}

      {/* Quick Inline Rename Modal (Edit Mode) */}
      {editingSectionModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form onSubmit={handleSaveSectionMeta} className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md p-5 space-y-3.5">
            <h3 className="text-sm font-extrabold text-slate-900">แก้ไขหัวข้อบล็อกบน Dashboard</h3>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อหัวข้อ</label>
              <input
                type="text"
                className="input text-sm"
                value={editingSectionModal.label}
                onChange={e => setEditingSectionModal(p => ({ ...p, label: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">คำอธิบาย</label>
              <input
                type="text"
                className="input text-sm"
                value={editingSectionModal.subtitle || ''}
                onChange={e => setEditingSectionModal(p => ({ ...p, subtitle: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSectionModal(null)}
                className="btn-secondary text-xs"
              >
                ยกเลิก
              </button>
              <button type="submit" className="btn-primary text-xs font-bold">
                บันทึกหัวข้อ
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
