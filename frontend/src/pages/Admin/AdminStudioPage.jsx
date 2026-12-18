import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  useCustomization,
  THEME_PRESETS,
  DEFAULT_CUSTOMIZATION,
  applyCustomizationCssVars
} from '../../contexts/CustomizationContext'
import { useBranding } from '../../contexts/BrandingContext'
import BrandingSettingsModal from '../../components/BrandingSettingsModal'
import { ICON_CATALOG, AppSymbolIcon } from '../../utils/iconCatalog'
import {
  Sliders, Palette, LayoutDashboard, Navigation, Shield, Image as ImageIcon,
  Save, RotateCcw, ArrowUp, ArrowDown, Eye, EyeOff, Plus, Trash2, Sparkles, Pencil
} from 'lucide-react'

const STUDIO_TABS = [
  { key: 'theme', label: 'สี ฟอนต์ & รูปแบบ', icon: Palette },
  { key: 'dashboard', label: 'Dashboard & ปุ่มลัด', icon: LayoutDashboard },
  { key: 'navigation', label: 'เมนู สัญลักษณ์ & คำศัพท์', icon: Navigation },
  { key: 'modes', label: 'โหมด & สิทธิ์ระบบ', icon: Shield },
  { key: 'branding', label: 'โลโก้ & ธีม Login', icon: ImageIcon }
]

function SymbolSelect({ value, onChange, label }) {
  return (
    <div>
      {label && <label className="block text-[11px] font-semibold text-slate-600 mb-1">{label}</label>}
      <div className="flex items-center gap-2">
        <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center flex-shrink-0 text-slate-700">
          <AppSymbolIcon iconKey={value} className="w-4 h-4" />
        </div>
        <select
          className="input text-xs py-1.5 h-9 flex-1"
          value={value || 'Sparkles'}
          onChange={e => onChange(e.target.value)}
        >
          {ICON_CATALOG.map(ic => (
            <option key={ic.key} value={ic.key}>
              {ic.label} ({ic.key})
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}

export default function AdminStudioPage() {
  const {
    customization,
    savingCustomization,
    editMode,
    setEditMode,
    saveCustomization,
    resetCustomization
  } = useCustomization()
  const { branding } = useBranding()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()

  const [activeTab, setActiveTab] = useState(() => {
    const t = searchParams.get('tab')
    return STUDIO_TABS.some(s => s.key === t) ? t : 'theme'
  })
  const [draft, setDraft] = useState(() => JSON.parse(JSON.stringify(customization)))
  const [dirty, setDirty] = useState(false)
  const [showBrandingModal, setShowBrandingModal] = useState(false)

  useEffect(() => {
    if (!dirty) {
      setDraft(JSON.parse(JSON.stringify(customization)))
    }
  }, [customization, dirty])

  // Live preview CSS variables cleanly while editing Theme tab, revert on unmount if unsaved
  useEffect(() => {
    applyCustomizationCssVars(draft.theme)
    return () => {
      applyCustomizationCssVars(customization.theme)
    }
  }, [draft.theme, customization.theme])

  const changeTab = (key) => {
    setActiveTab(key)
    setSearchParams({ tab: key })
  }

  const updateDraft = (updater) => {
    setDirty(true)
    setDraft(prev => updater(JSON.parse(JSON.stringify(prev))))
  }

  const handleSaveAll = async () => {
    try {
      await saveCustomization(draft)
      setDirty(false)
      toast.success('บันทึกการปรับแต่งทั้ง Web App เรียบร้อยแล้ว')
    } catch (err) {
      toast.error(err.response?.data?.message || 'ไม่สามารถบันทึกการปรับแต่งได้')
    }
  }

  const handleReset = async (sectionKey = '') => {
    try {
      const updated = await resetCustomization(sectionKey)
      setDraft(JSON.parse(JSON.stringify(updated)))
      setDirty(false)
      toast.success(sectionKey ? 'คืนค่าหมวดนี้เป็นค่าเริ่มต้นแล้ว' : 'คืนค่าการปรับแต่งทั้งหมดเป็นค่าเริ่มต้นแล้ว')
    } catch (err) {
      toast.error(err.response?.data?.message || 'คืนค่าเริ่มต้นไม่สำเร็จ')
    }
  }

  const moveArrayItem = (arr, index, delta) => {
    const nextIdx = index + delta
    if (nextIdx < 0 || nextIdx >= arr.length) return arr
    const copy = [...arr]
    const [picked] = copy.splice(index, 1)
    copy.splice(nextIdx, 0, picked)
    return copy
  }

  const addAnnouncement = () => {
    updateDraft(d => {
      d.dashboard.announcements.unshift({
        id: `ann_${Date.now()}`,
        title: 'ประกาศแจ้งเตือนประจำเดือน',
        message: 'กรุณาตรวจสอบสภาพสายไฟและปลั๊กไฟให้ครบทุกจุดก่อนขอเบิกสติกเกอร์',
        tone: 'info',
        iconKey: 'Bell',
        visible: true,
        audience: 'all'
      })
      return d
    })
  }

  const addCustomWidget = () => {
    updateDraft(d => {
      d.dashboard.customWidgets.push({
        id: `wid_${Date.now()}`,
        title: 'คู่มือความปลอดภัย',
        subtitle: 'แนวทางตรวจเช็คเครื่องใช้ไฟฟ้าประจำโรงงาน',
        url: '/inspection',
        openInNewTab: false,
        iconKey: 'BookOpen',
        color: 'indigo',
        visible: true,
        audience: 'all'
      })
      return d
    })
  }

  const addExtraSymbol = () => {
    updateDraft(d => {
      d.labelsAndSymbols.extraSymbols.push({
        id: `sym_${Date.now()}`,
        symbol: '★',
        label: 'จุดตรวจพิเศษ',
        meaning: 'ต้องตรวจสอบสายดินและเบรกเกอร์เป็นพิเศษ'
      })
      return d
    })
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      {/* Studio Header */}
      <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
              <Sliders className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-extrabold text-slate-900">
                  Admin Studio · โหมดแก้ไขและปรับแต่ง Web App
                </h1>
                {dirty && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[11px] font-bold border border-amber-200">
                    มีการแก้ไขที่ยังไม่บันทึก
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                แก้ไขสี ฟอนต์ รูปแบบ จัดเรียงหน้า Dashboard เพิ่มปุ่มลัด/ประกาศ สัญลักษณ์ เมนู คำศัพท์ และโหมดสิทธิ์ต่างๆ
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditMode(true)
                navigate('/')
              }}
              className="h-10 px-3.5 rounded-xl border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-indigo-800 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>ไปแก้ไขตรงบน Dashboard</span>
            </button>
            <button
              type="button"
              onClick={() => setEditMode(v => !v)}
              className={`h-10 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${
                editMode
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>โหมดแก้ไขบนหน้าเว็บ: {editMode ? 'เปิดอยู่' : 'ปิด'}</span>
            </button>
            <button
              type="button"
              disabled={savingCustomization}
              onClick={handleSaveAll}
              className="btn-primary h-10 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm"
            >
              <Save className="w-4 h-4" />
              <span>{savingCustomization ? 'กำลังบันทึก...' : 'บันทึกทั้งหมด'}</span>
            </button>
          </div>
        </div>

        {/* Studio Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 bg-slate-100 p-1.5 rounded-xl border border-slate-200">
          {STUDIO_TABS.map(t => {
            const Icon = t.icon
            const active = activeTab === t.key
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => changeTab(t.key)}
                className={`h-10 px-2.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all ${
                  active ? 'bg-white text-blue-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                <span className="truncate">{t.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* TAB 1: THEME, COLORS, FONTS & LAYOUT */}
      {activeTab === 'theme' && (
        <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">ชุดสี ธีมหลัก ตัวอักษร และการจัดรูปแบบ</h2>
              <p className="text-xs text-slate-500">เลือกชุดสีสำเร็จรูปหรือกำหนดสีเอง ตัวอย่างสีจะแสดงผลทันทีแบบ Real-time</p>
            </div>
            <button
              type="button"
              onClick={() => handleReset('theme')}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> คืนค่าธีมเริ่มต้น
            </button>
          </div>

          {/* Preset Cards */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-2">ชุดสีสำเร็จรูป (Color Theme Presets)</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {Object.entries(THEME_PRESETS).map(([presetKey, p]) => {
                const selected = draft.theme.preset === presetKey
                return (
                  <button
                    key={presetKey}
                    type="button"
                    onClick={() =>
                      updateDraft(d => ({
                        ...d,
                        theme: {
                          ...d.theme,
                          preset: presetKey,
                          primaryColor: p.primaryColor,
                          primaryHover: p.primaryHover,
                          sidebarColor: p.sidebarColor,
                          surfaceColor: p.surfaceColor
                        }
                      }))
                    }
                    className={`p-3 rounded-2xl border-2 text-left flex items-center gap-3 transition-all ${
                      selected ? 'border-blue-600 bg-blue-50/40 shadow-xs' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <span className="w-6 h-6 rounded-lg border border-black/10" style={{ backgroundColor: p.sidebarColor }} />
                      <span className="w-6 h-6 rounded-lg border border-black/10" style={{ backgroundColor: p.primaryColor }} />
                      <span className="w-6 h-6 rounded-lg border border-slate-300" style={{ backgroundColor: p.surfaceColor }} />
                    </div>
                    <span className="text-xs font-bold text-slate-800 truncate">{p.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom Color Pickers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200">
            {[
              { field: 'primaryColor', label: 'สีปุ่มหลัก & จุดเน้น (Primary Accent)' },
              { field: 'sidebarColor', label: 'สีแถบเมนูด้านข้าง (Sidebar)' },
              { field: 'surfaceColor', label: 'สีพื้นหลังหน้าเว็บ (Background)' }
            ].map(c => (
              <div key={c.field} className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">{c.label}</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={draft.theme[c.field] || '#2563eb'}
                    onChange={e =>
                      updateDraft(d => {
                        d.theme[c.field] = e.target.value
                        if (c.field === 'primaryColor') d.theme.primaryHover = e.target.value
                        return d
                      })
                    }
                    className="w-10 h-9 rounded-lg border border-slate-300 bg-white cursor-pointer p-0.5"
                  />
                  <input
                    type="text"
                    value={draft.theme[c.field] || ''}
                    onChange={e =>
                      updateDraft(d => {
                        d.theme[c.field] = e.target.value
                        return d
                      })
                    }
                    className="input text-xs font-mono h-9"
                  />
                </div>
              </div>
            ))}
          </div>

          {/* Font, Scale, Radius & Width */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ชุดแบบอักษรมาตรฐาน (Font)</label>
              <select
                className="input text-xs sm:text-sm"
                value={draft.theme.fontFamily}
                onChange={e => updateDraft(d => ({ ...d, theme: { ...d.theme, fontFamily: e.target.value } }))}
              >
                <option value="sarabun">Sarabun / Noto Sans Thai (ค่าเริ่มต้น)</option>
                <option value="system">System UI (อ่านคมชัด)</option>
                <option value="rounded">Tahoma / Leelawadee (โค้งอ่านง่าย)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ขนาดตัวอักษรทั้งแอป</label>
              <select
                className="input text-xs sm:text-sm"
                value={draft.theme.fontSize}
                onChange={e => updateDraft(d => ({ ...d, theme: { ...d.theme, fontSize: e.target.value } }))}
              >
                <option value="compact">กะทัดรัด (แสดงข้อมูลได้เยอะ)</option>
                <option value="normal">มาตรฐาน (ค่าเริ่มต้น)</option>
                <option value="large">ขนาดใหญ่ (อ่านง่ายบนมือถือ/แท็บเล็ต)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ความโค้งมนของกรอบและการ์ด</label>
              <select
                className="input text-xs sm:text-sm"
                value={draft.theme.cardRadius}
                onChange={e => updateDraft(d => ({ ...d, theme: { ...d.theme, cardRadius: e.target.value } }))}
              >
                <option value="sharp">ขอบคมเรียบร้อย (Compact Radius)</option>
                <option value="standard">โค้งมาตรฐาน (Default)</option>
                <option value="rounded">โค้งมนพิเศษ (Soft Rounded)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ความกว้างพื้นที่แสดงผล</label>
              <select
                className="input text-xs sm:text-sm"
                value={draft.theme.layoutWidth}
                onChange={e => updateDraft(d => ({ ...d, theme: { ...d.theme, layoutWidth: e.target.value } }))}
              >
                <option value="standard">กว้างมาตรฐาน (อ่านสบาย)</option>
                <option value="wide">ขยายเต็มหน้าจอ (Wide Screen)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DASHBOARD SECTIONS, KPI LABELS, ANNOUNCEMENTS & CUSTOM BUTTONS */}
      {activeTab === 'dashboard' && (
        <div className="space-y-5">
          {/* Section 2A: Announcements */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">แถบประกาศแจ้งเตือนบน Dashboard</h2>
                <p className="text-xs text-slate-500">เพิ่มข้อความประกาศ ข้อควรระวัง หรือกำหนดกลุ่มผู้เห็นได้ (พนักงาน / Guest / ทุกคน)</p>
              </div>
              <button
                type="button"
                onClick={addAnnouncement}
                className="h-9 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> เพิ่มประกาศ
              </button>
            </div>

            {draft.dashboard.announcements.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                ยังไม่มีประกาศระบบ กด &quot;+ เพิ่มประกาศ&quot; เพื่อสร้างแถบแจ้งเตือนบน Dashboard
              </div>
            ) : (
              <div className="space-y-3">
                {draft.dashboard.announcements.map((ann, idx) => (
                  <div key={ann.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        className="input text-xs sm:text-sm sm:col-span-2"
                        placeholder="หัวข้อประกาศ"
                        value={ann.title}
                        onChange={e => updateDraft(d => { d.dashboard.announcements[idx].title = e.target.value; return d })}
                      />
                      <div className="flex items-center gap-1.5">
                        <select
                          className="input text-xs flex-1"
                          value={ann.tone}
                          onChange={e => updateDraft(d => { d.dashboard.announcements[idx].tone = e.target.value; return d })}
                        >
                          <option value="info">โทนสีฟ้า (ข้อมูล)</option>
                          <option value="warning">โทนสีเหลือง (เตือน)</option>
                          <option value="success">โทนสีเขียว (สำเร็จ)</option>
                          <option value="danger">โทนสีแดง (สำคัญ/เร่งด่วน)</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => updateDraft(d => { d.dashboard.announcements[idx].visible = !d.dashboard.announcements[idx].visible; return d })}
                          className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600"
                          title={ann.visible ? 'ซ่อนประกาศ' : 'แสดงประกาศ'}
                        >
                          {ann.visible ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateDraft(d => { d.dashboard.announcements.splice(idx, 1); return d })}
                          className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                          title="ลบประกาศ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <input
                        type="text"
                        className="input text-xs sm:col-span-2"
                        placeholder="รายละเอียดข้อความ"
                        value={ann.message}
                        onChange={e => updateDraft(d => { d.dashboard.announcements[idx].message = e.target.value; return d })}
                      />
                      <select
                        className="input text-xs"
                        value={ann.audience}
                        onChange={e => updateDraft(d => { d.dashboard.announcements[idx].audience = e.target.value; return d })}
                      >
                        <option value="all">ผู้เห็น: ทุกคน (รวม Guest)</option>
                        <option value="staff">ผู้เห็น: เฉพาะพนักงานที่ล็อกอิน</option>
                        <option value="guest">ผู้เห็น: เฉพาะโหมด Guest</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2B: Custom Quick Shortcut Widgets */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">ปุ่มลัดและฟังก์ชันเสริมเพิ่มเติมบน Dashboard</h2>
                <p className="text-xs text-slate-500">สร้างปุ่มลัดเพิ่มเองสำหรับเปิดหน้าในระบบ หรือเปิดคู่มือ/แบบฟอร์มภายนอก</p>
              </div>
              <button
                type="button"
                onClick={addCustomWidget}
                className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> เพิ่มปุ่มลัดใหม่
              </button>
            </div>

            {draft.dashboard.customWidgets.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                ยังไม่มีปุ่มลัดเพิ่มเติม กด &quot;+ เพิ่มปุ่มลัดใหม่&quot; เพื่อเพิ่มปุ่มบน Dashboard
              </div>
            ) : (
              <div className="space-y-3">
                {draft.dashboard.customWidgets.map((w, idx) => (
                  <div key={w.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/50 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <input
                        type="text"
                        className="input text-xs"
                        placeholder="ชื่อปุ่มลัด"
                        value={w.title}
                        onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].title = e.target.value; return d })}
                      />
                      <input
                        type="text"
                        className="input text-xs"
                        placeholder="คำอธิบายสั้นๆ"
                        value={w.subtitle}
                        onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].subtitle = e.target.value; return d })}
                      />
                      <input
                        type="text"
                        className="input text-xs font-mono"
                        placeholder="/equipment หรือ https://..."
                        value={w.url}
                        onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].url = e.target.value; return d })}
                      />
                      <div className="flex items-center gap-1.5">
                        <select
                          className="input text-xs flex-1"
                          value={w.color}
                          onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].color = e.target.value; return d })}
                        >
                          <option value="blue">สีน้ำเงิน</option>
                          <option value="emerald">สีเขียว</option>
                          <option value="indigo">สีคราม</option>
                          <option value="amber">สีส้ม</option>
                          <option value="rose">สีแดง</option>
                          <option value="coffee">สีน้ำตาล</option>
                          <option value="slate">สีเทาเข้ม</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => updateDraft(d => { d.dashboard.customWidgets[idx].visible = !d.dashboard.customWidgets[idx].visible; return d })}
                          className="p-2 rounded-lg border border-slate-200 bg-white"
                          title={w.visible ? 'ซ่อนปุ่ม' : 'แสดงปุ่ม'}
                        >
                          {w.visible ? <Eye className="w-4 h-4 text-emerald-600" /> : <EyeOff className="w-4 h-4 text-slate-400" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateDraft(d => { d.dashboard.customWidgets.splice(idx, 1); return d })}
                          className="p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600"
                          title="ลบปุ่ม"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center">
                      <SymbolSelect
                        value={w.iconKey}
                        onChange={iconKey => updateDraft(d => { d.dashboard.customWidgets[idx].iconKey = iconKey; return d })}
                      />
                      <select
                        className="input text-xs"
                        value={w.audience}
                        onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].audience = e.target.value; return d })}
                      >
                        <option value="all">ผู้เห็น: ทุกคน</option>
                        <option value="staff">ผู้เห็น: เฉพาะพนักงานที่ล็อกอิน</option>
                        <option value="guest">ผู้เห็น: เฉพาะ Guest Mode</option>
                      </select>
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(w.openInNewTab)}
                          onChange={e => updateDraft(d => { d.dashboard.customWidgets[idx].openInNewTab = e.target.checked; return d })}
                          className="rounded border-slate-300 text-blue-600"
                        />
                        เปิดในแท็บใหม่ (สำหรับลิงก์ภายนอก)
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 2C: Built-in Sections Order, Visibility & Labels */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">จัดเรียง ซ่อน/แสดง และแก้ข้อความบน Dashboard</h2>
                <p className="text-xs text-slate-500">ปรับลำดับการแสดงผลแต่ละส่วนและคำกำกับตัวเลข KPI</p>
              </div>
              <button
                type="button"
                onClick={() => handleReset('dashboard')}
                className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> คืนค่า Dashboard
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">หัวข้อหน้า Dashboard</label>
              <input
                type="text"
                className="input text-sm"
                value={draft.dashboard.headerTitle}
                onChange={e => updateDraft(d => { d.dashboard.headerTitle = e.target.value; return d })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {[
                { key: 'totalEquipment', title: 'ชื่อช่อง KPI ที่ 1' },
                { key: 'inspected', title: 'ชื่อช่อง KPI ที่ 2' },
                { key: 'passed', title: 'ชื่อช่อง KPI ที่ 3' },
                { key: 'defects', title: 'ชื่อช่อง KPI ที่ 4' }
              ].map(k => (
                <div key={k.key}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{k.title}</label>
                  <input
                    type="text"
                    className="input text-xs"
                    value={draft.dashboard.kpiLabels[k.key] || ''}
                    onChange={e => updateDraft(d => { d.dashboard.kpiLabels[k.key] = e.target.value; return d })}
                  />
                </div>
              ))}
            </div>

            <div className="space-y-2">
              {draft.dashboard.sections.map((sec, idx) => (
                <div
                  key={sec.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    sec.visible ? 'bg-white border-slate-200' : 'bg-slate-50 border-dashed border-slate-300 opacity-75'
                  }`}
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => updateDraft(d => { d.dashboard.sections = moveArrayItem(d.dashboard.sections, idx, -1); return d })}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-30"
                        title="เลื่อนขึ้น"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.dashboard.sections.length - 1}
                        onClick={() => updateDraft(d => { d.dashboard.sections = moveArrayItem(d.dashboard.sections, idx, 1); return d })}
                        className="p-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-30"
                        title="เลื่อนลง"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        className="input text-xs font-bold"
                        value={sec.label}
                        onChange={e => updateDraft(d => { d.dashboard.sections[idx].label = e.target.value; return d })}
                      />
                      <input
                        type="text"
                        className="input text-xs"
                        placeholder="คำอธิบายใต้หัวข้อ"
                        value={sec.subtitle}
                        onChange={e => updateDraft(d => { d.dashboard.sections[idx].subtitle = e.target.value; return d })}
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateDraft(d => { d.dashboard.sections[idx].visible = !d.dashboard.sections[idx].visible; return d })}
                    className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 flex-shrink-0 ${
                      sec.visible ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {sec.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    <span>{sec.visible ? 'แสดงอยู่' : 'ซ่อนอยู่'}</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: NAVIGATION MENUS, SYMBOLS & LABELS */}
      {activeTab === 'navigation' && (
        <div className="space-y-5">
          {/* Nav Items */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">ชื่อเมนู ไอคอน (Symbol) และการเรียงลำดับ</h2>
                <p className="text-xs text-slate-500">ปรับคำเรียก ไอคอน และลำดับของแถบเมนูด้านข้างและแถบมือถือ</p>
              </div>
              <button
                type="button"
                onClick={() => handleReset('navigation')}
                className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> คืนค่าเมนูเริ่มต้น
              </button>
            </div>

            <div className="space-y-2.5">
              {draft.navigation.map((nav, idx) => {
                const isMandatory = nav.id === 'account' || nav.id === 'admin_studio'
                return (
                  <div key={nav.id} className="p-3 rounded-2xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                    <div className="lg:col-span-1 flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => updateDraft(d => { d.navigation = moveArrayItem(d.navigation, idx, -1); return d })}
                        className="p-1.5 rounded bg-white border border-slate-200 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.navigation.length - 1}
                        onClick={() => updateDraft(d => { d.navigation = moveArrayItem(d.navigation, idx, 1); return d })}
                        className="p-1.5 rounded bg-white border border-slate-200 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="lg:col-span-4">
                      <input
                        type="text"
                        className="input text-xs font-bold"
                        placeholder="ชื่อเมนูหลัก"
                        value={nav.label}
                        onChange={e => updateDraft(d => { d.navigation[idx].label = e.target.value; return d })}
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <input
                        type="text"
                        className="input text-xs"
                        placeholder="ชื่อบนมือถือ"
                        value={nav.mobileLabel}
                        onChange={e => updateDraft(d => { d.navigation[idx].mobileLabel = e.target.value; return d })}
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <SymbolSelect
                        value={nav.iconKey}
                        onChange={iconKey => updateDraft(d => { d.navigation[idx].iconKey = iconKey; return d })}
                      />
                    </div>
                    <div className="lg:col-span-2 flex justify-end">
                      <button
                        type="button"
                        disabled={isMandatory}
                        onClick={() => updateDraft(d => { d.navigation[idx].visible = !d.navigation[idx].visible; return d })}
                        className={`h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 ${
                          nav.visible ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-200 text-slate-600'
                        } disabled:opacity-50`}
                        title={isMandatory ? 'เมนูระบบสำคัญไม่สามารถซ่อนได้' : 'เปิด/ปิดเมนู'}
                      >
                        {nav.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        <span>{isMandatory ? 'จำเป็น' : nav.visible ? 'แสดง' : 'ซ่อน'}</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Labels & Symbols */}
          <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">คำศัพท์ ปุ่ม สัญลักษณ์ผลตรวจ และสถานะต่างๆ</h2>
                <p className="text-xs text-slate-500">ปรับความหมายปุ่ม ผ่าน/ไม่ผ่าน/N/A สถานะสติกเกอร์ และเพิ่มสัญลักษณ์ความปลอดภัย</p>
              </div>
              <button
                type="button"
                onClick={() => handleReset('labelsAndSymbols')}
                className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> คืนค่าคำศัพท์
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { symKey: 'passSymbol', lblKey: 'passLabel', title: 'สัญลักษณ์ & คำว่า "ผ่าน"' },
                { symKey: 'failSymbol', lblKey: 'failLabel', title: 'สัญลักษณ์ & คำว่า "ไม่ผ่าน"' },
                { symKey: 'naSymbol', lblKey: 'naLabel', title: 'สัญลักษณ์ & คำว่า "N/A"' }
              ].map(row => (
                <div key={row.lblKey} className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-bold text-slate-700">{row.title}</div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      className="input text-sm text-center w-16 font-bold"
                      value={draft.labelsAndSymbols.inspectionResults[row.symKey] || ''}
                      onChange={e => updateDraft(d => { d.labelsAndSymbols.inspectionResults[row.symKey] = e.target.value; return d })}
                    />
                    <input
                      type="text"
                      className="input text-xs flex-1"
                      value={draft.labelsAndSymbols.inspectionResults[row.lblKey] || ''}
                      onChange={e => updateDraft(d => { d.labelsAndSymbols.inspectionResults[row.lblKey] = e.target.value; return d })}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                { k: 'not_requested', label: 'สถานะ: ยังไม่ขอเบิก' },
                { k: 'pending', label: 'สถานะ: รอ จป. อนุมัติ' },
                { k: 'approved', label: 'สถานะ: อนุมัติแล้ว' },
                { k: 'affixed', label: 'สถานะ: ติดสติกเกอร์ครบ' }
              ].map(st => (
                <div key={st.k}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{st.label}</label>
                  <input
                    type="text"
                    className="input text-xs"
                    value={draft.labelsAndSymbols.stickerStatuses[st.k] || ''}
                    onChange={e => updateDraft(d => { d.labelsAndSymbols.stickerStatuses[st.k] = e.target.value; return d })}
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { k: 'inspectAction', label: 'ปุ่มเริ่มตรวจเช็ค' },
                { k: 'reinspectAction', label: 'ปุ่มตรวจซ้ำ' },
                { k: 'addEquipmentAction', label: 'ปุ่มเพิ่มอุปกรณ์ใหม่' },
                { k: 'inspectionPageTitle', label: 'หัวข้อหน้าตรวจเช็ค' },
                { k: 'equipmentRegistryTitle', label: 'หัวข้อหน้าทะเบียนอุปกรณ์' }
              ].map(b => (
                <div key={b.k}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{b.label}</label>
                  <input
                    type="text"
                    className="input text-xs"
                    value={draft.labelsAndSymbols.uiButtons[b.k] || ''}
                    onChange={e => updateDraft(d => { d.labelsAndSymbols.uiButtons[b.k] = e.target.value; return d })}
                  />
                </div>
              ))}
            </div>

            {/* Extra Safety Symbols Legend */}
            <div className="pt-2 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold text-slate-800">คำอธิบายสัญลักษณ์เพิ่มเติม (Symbol Legend on Dashboard)</h3>
                  <p className="text-[11px] text-slate-500">เพิ่ม/แก้ไขความหมายของสัญลักษณ์ความปลอดภัยที่แสดงให้พนักงานดู</p>
                </div>
                <button
                  type="button"
                  onClick={addExtraSymbol}
                  className="h-8 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> เพิ่มสัญลักษณ์
                </button>
              </div>
              <div className="space-y-2">
                {draft.labelsAndSymbols.extraSymbols.map((sym, idx) => (
                  <div key={sym.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <input
                      type="text"
                      className="input text-sm text-center font-bold sm:col-span-1"
                      value={sym.symbol}
                      onChange={e => updateDraft(d => { d.labelsAndSymbols.extraSymbols[idx].symbol = e.target.value; return d })}
                    />
                    <input
                      type="text"
                      className="input text-xs font-semibold sm:col-span-3"
                      placeholder="ชื่อเรียก"
                      value={sym.label}
                      onChange={e => updateDraft(d => { d.labelsAndSymbols.extraSymbols[idx].label = e.target.value; return d })}
                    />
                    <input
                      type="text"
                      className="input text-xs sm:col-span-7"
                      placeholder="ความหมาย/คำอธิบาย"
                      value={sym.meaning}
                      onChange={e => updateDraft(d => { d.labelsAndSymbols.extraSymbols[idx].meaning = e.target.value; return d })}
                    />
                    <button
                      type="button"
                      onClick={() => updateDraft(d => { d.labelsAndSymbols.extraSymbols.splice(idx, 1); return d })}
                      className="sm:col-span-1 p-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 flex justify-center"
                      title="ลบสัญลักษณ์"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: MODES & ROLE LABELS */}
      {activeTab === 'modes' && (
        <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">ควบคุมโหมดการทำงานของระบบ & ชื่อสิทธิ์ (Roles)</h2>
              <p className="text-xs text-slate-500">เปิด/ปิด Guest Mode, สมัครสมาชิกด้วยตนเอง, ลืมรหัสผ่าน, ขอบเขตการดูของ Guest และคำเรียกสิทธิ์</p>
            </div>
            <button
              type="button"
              onClick={() => handleReset('modesAndRoles')}
              className="h-8 px-3 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-600 text-xs font-semibold inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" /> คืนค่าโหมดเริ่มต้น
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {[
              { key: 'guestEnabled', title: 'เปิดใช้งานโหมดเยี่ยมชม (Guest Mode)', desc: 'แสดงปุ่มกดเข้าเยี่ยมชมแบบอ่านอย่างเดียวบนหน้า Login' },
              { key: 'allowSelfRegister', title: 'อนุญาตสมัครสมาชิกใหม่จากหน้า Login', desc: 'เปิดให้พนักงานลงทะเบียนสร้างบัญชีผู้ตรวจด้วยตนเองได้' },
              { key: 'allowForgotPassword', title: 'เปิดปุ่ม "ลืมรหัสผ่าน?" แจ้งเตือน Admin', desc: 'อนุญาตให้ผู้ใช้งานส่งคำขอรีเซ็ตรหัสเป็น "0000" ถึงแอดมิน' }
            ].map(sw => (
              <label key={sw.key} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(draft.modesAndRoles[sw.key])}
                  onChange={e => updateDraft(d => { d.modesAndRoles[sw.key] = e.target.checked; return d })}
                  className="mt-1 rounded border-slate-300 text-blue-600"
                />
                <div>
                  <div className="text-xs font-bold text-slate-900">{sw.title}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{sw.desc}</div>
                </div>
              </label>
            ))}
          </div>

          <div className="p-4 rounded-2xl border border-amber-200 bg-amber-50/50 space-y-3">
            <div className="text-xs font-extrabold text-amber-950">ตั้งค่าการแสดงผลในโหมดเยี่ยมชม (Guest Mode Scope)</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { key: 'viewCharts', label: 'แสดงกราฟวงกลมและกราฟแท่งบน Dashboard' },
                { key: 'viewDefects', label: 'แสดงรายการจุดเสี่ยง/ข้อบกพร่องบน Dashboard' },
                { key: 'viewInspectionHistory', label: 'เปิดดูประวัติการตรวจจากหน้าทะเบียนอุปกรณ์' }
              ].map(gp => (
                <label key={gp.key} className="p-2.5 rounded-xl bg-white border border-amber-200 flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.modesAndRoles.guestPermissions[gp.key])}
                    onChange={e => updateDraft(d => { d.modesAndRoles.guestPermissions[gp.key] = e.target.checked; return d })}
                    className="rounded border-slate-300 text-amber-600"
                  />
                  <span>{gp.label}</span>
                </label>
              ))}
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-amber-900 mb-1">ข้อความป้ายแสดงสถานะ Guest Mode</label>
              <input
                type="text"
                className="input text-xs bg-white"
                value={draft.modesAndRoles.guestPermissions.bannerText || ''}
                onChange={e => updateDraft(d => { d.modesAndRoles.guestPermissions.bannerText = e.target.value; return d })}
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-xs font-extrabold text-slate-800">ชื่อแสดงผลของสิทธิ์การใช้งานแต่ละระดับ (Role Labels)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { k: 'admin', label: 'สิทธิ์ระดับ 1 (admin)' },
                { k: 'she', label: 'สิทธิ์ระดับ 2 (she)' },
                { k: 'representative', label: 'สิทธิ์ระดับ 3 (representative)' },
                { k: 'inspector', label: 'สิทธิ์ระดับ 4 (inspector)' },
                { k: 'guest', label: 'ผู้เยี่ยมชม (guest)' }
              ].map(rl => (
                <div key={rl.k}>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">{rl.label}</label>
                  <input
                    type="text"
                    className="input text-xs"
                    value={draft.modesAndRoles.roleLabels[rl.k] || ''}
                    onChange={e => updateDraft(d => { d.modesAndRoles.roleLabels[rl.k] = e.target.value; return d })}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: LOGO & LOGIN BRANDING */}
      {activeTab === 'branding' && (
        <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">โลโก้บริษัท โลโก้รอง ชื่อระบบ และธีมหน้าล็อกอิน</h2>
              <p className="text-xs text-slate-500">อัปโหลดโลโก้หลัก โลโก้รอง สลับธีมหน้า Login ระหว่างครีม-น้ำตาลกับน้ำเงิน-ฟ้า และแก้ชื่อองค์กร</p>
            </div>
            <button
              type="button"
              onClick={() => setShowBrandingModal(true)}
              className="btn-primary h-10 px-4 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Palette className="w-4 h-4" />
              <span>แก้ไขโลโก้ & ธีมหน้า Login</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-bold text-slate-700">โลโก้หลัก (Login & Sidebar)</div>
              <div className="h-16 bg-white rounded-lg border border-slate-200 flex items-center justify-center p-2">
                {branding.primaryLogoUrl
                  ? <img src={branding.primaryLogoUrl} alt="Primary Logo" className="max-h-full max-w-full object-contain" />
                  : <span className="text-slate-400">ใช้ไอคอนโล่เริ่มต้น</span>}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <div className="font-bold text-slate-700">โลโก้รอง (มุมหัวเว็บ)</div>
              <div className="h-16 bg-white rounded-lg border border-slate-200 flex items-center justify-center p-2">
                {branding.secondaryLogoUrl
                  ? <img src={branding.secondaryLogoUrl} alt="Secondary Logo" className="max-h-full max-w-full object-contain" />
                  : <span className="text-slate-400">ยังไม่ตั้งค่า</span>}
              </div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-slate-700">ชื่อ & ธีมหน้าล็อกอิน</div>
              <div className="font-semibold text-slate-900">{branding.appName}</div>
              <div className="text-slate-500 truncate">{branding.appSubtitle}</div>
              <div className="text-[11px] font-bold text-amber-800 pt-1">
                ธีมหน้า Login: {branding.loginTheme === 'blue' ? 'โทนน้ำเงิน-ฟ้า' : "โทนครีม-น้ำตาล (JDE Peet's)"}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Footer Save / Global Reset */}
      <div className="bg-white rounded-2xl border border-slate-200/85 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          disabled={savingCustomization}
          onClick={() => handleReset('')}
          className="h-10 px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>คืนค่าทั้งระบบกลับเป็นค่าเริ่มต้น</span>
        </button>

        <button
          type="button"
          disabled={savingCustomization}
          onClick={handleSaveAll}
          className="btn-primary h-10 px-6 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 shadow-sm ml-auto"
        >
          <Save className="w-4 h-4" />
          <span>{savingCustomization ? 'กำลังบันทึก...' : 'บันทึกการปรับแต่งทั้งหมด'}</span>
        </button>
      </div>

      <BrandingSettingsModal
        isOpen={showBrandingModal}
        onClose={() => setShowBrandingModal(false)}
      />
    </div>
  )
}
