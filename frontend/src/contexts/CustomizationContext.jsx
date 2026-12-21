import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api from '../utils/api'
import { useAuth } from './AuthContext'

export const THEME_PRESETS = {
  navy: { label: 'น้ำเงินหลัก (SCML Navy)', primaryColor: '#2563eb', primaryHover: '#1d4ed8', sidebarColor: '#122844', surfaceColor: '#f8fafc' },
  coffee: { label: "ครีม-น้ำตาล (JDE Peet's)", primaryColor: '#8a4424', primaryHover: '#70351a', sidebarColor: '#3c2415', surfaceColor: '#faf7f2' },
  emerald: { label: 'เขียวนิรภัย (SHE Green)', primaryColor: '#059669', primaryHover: '#047857', sidebarColor: '#063729', surfaceColor: '#f4fbf8' },
  indigo: { label: 'ครามทันสมัย (Indigo Studio)', primaryColor: '#4f46e5', primaryHover: '#4338ca', sidebarColor: '#1e1b4b', surfaceColor: '#f6f7fb' },
  amber: { label: 'ส้มอำพัน (Alert Amber)', primaryColor: '#d97706', primaryHover: '#b45309', sidebarColor: '#451a03', surfaceColor: '#fffbf2' },
  rose: { label: 'แดงทับทิม (Safety Crimson)', primaryColor: '#e11d48', primaryHover: '#be123c', sidebarColor: '#4c0519', surfaceColor: '#fff5f7' }
}

export const DEFAULT_CUSTOMIZATION = {
  theme: {
    preset: 'navy',
    primaryColor: '#2563eb',
    primaryHover: '#1d4ed8',
    sidebarColor: '#122844',
    surfaceColor: '#f8fafc',
    fontFamily: 'sarabun',
    fontSize: 'normal',
    cardRadius: 'standard',
    layoutWidth: 'standard'
  },
  dashboard: {
    headerTitle: 'Dashboard สรุปผลความปลอดภัยไฟฟ้า',
    sections: [
      { id: 'quick_actions', label: 'เมนูด่วนประจำวัน', subtitle: 'ทางลัดสำหรับเริ่มงานประจำวัน', visible: true, iconKey: 'Sparkles' },
      { id: 'kpi_cards', label: 'สรุปตัวชี้วัดหลัก (KPI)', subtitle: 'ภาพรวมเครื่องจักรและผลการตรวจ', visible: true, iconKey: 'TrendingUp' },
      { id: 'pie_carousel', label: 'กราฟวงกลมสรุปสัดส่วน (Pie Chart Analytics)', subtitle: 'เลื่อนแถบเพื่อดูสัดส่วนผลตรวจ อุปกรณ์รายแผนก สถานะสติกเกอร์ และการแก้ไขจุดชำรุด', visible: true, iconKey: 'PieChart' },
      { id: 'pd_breakdown', label: 'โครงสร้างแผนก PD (PD1 / PD2 · Mixing / Packing / เครนและรอกรายวัน)', subtitle: 'ติดตามผลประจำเดือนและสรุปรายวัน → รายเดือน', visible: true, iconKey: 'Layers' },
      { id: 'dept_bar_chart', label: 'ความคืบหน้าการตรวจเช็คแยกตามแผนก', subtitle: 'เปรียบเทียบจำนวนเครื่องที่ตรวจแล้ว vs คงเหลือในแต่ละส่วนงาน', visible: true, iconKey: 'BarChart3' },
      { id: 'dept_table', label: 'ตารางควบคุมสถานะและสติกเกอร์แยกตามแผนก', subtitle: 'คลิกที่แต่ละแผนกเพื่อติดตามผลความคืบหน้า', visible: true, iconKey: 'ShieldCheck' },
      { id: 'defects_list', label: 'สรุปข้อบกพร่อง / จุดชำรุดประจำเดือน', subtitle: 'ติดตามอุปกรณ์ที่พบปัญหาและสถานะการซ่อมบำรุง', visible: true, iconKey: 'AlertTriangle' }
    ],
    kpiLabels: {
      totalEquipment: 'เครื่องใช้ไฟฟ้าทั้งหมด',
      inspected: 'ตรวจเช็คแล้วเดือนนี้',
      passed: 'ผ่านเกณฑ์ความปลอดภัย',
      defects: 'พบข้อบกพร่อง/รอแก้ไข'
    },
    quickActions: {
      inspection: { title: 'เริ่มตรวจเช็คอุปกรณ์', subtitle: 'บันทึกผลตรวจเช็ค + ภาพถ่ายจริง', iconKey: 'ClipboardCheck', visible: true },
      sticker: { title: 'ขอเบิกสติกเกอร์ประจำเดือน', subtitle: 'รับรองความปลอดภัยประจำเครื่อง', iconKey: 'Tag', visible: true },
      account: { title: 'จัดการบัญชีผู้ตรวจ', subtitle: 'ข้อมูลส่วนตัวและสิทธิ์การใช้งาน', iconKey: 'UserCheck', visible: true }
    },
    announcements: [],
    customWidgets: []
  },
  navigation: [
    { id: 'dashboard', to: '/', label: 'Dashboard', mobileLabel: 'หน้าแรก', iconKey: 'LayoutDashboard', visible: true },
    { id: 'inspection', to: '/inspection', label: 'ตรวจเช็คอุปกรณ์', mobileLabel: 'ตรวจเช็ค', iconKey: 'ClipboardCheck', visible: true },
    { id: 'equipment', to: '/equipment', label: 'ทะเบียนอุปกรณ์', mobileLabel: 'อุปกรณ์', iconKey: 'Zap', visible: true },
    { id: 'sticker', to: '/sticker', label: 'สติกเกอร์ความปลอดภัย', mobileLabel: 'สติกเกอร์', iconKey: 'Tag', visible: true },
    { id: 'account', to: '/account', label: 'จัดการบัญชี (Account)', mobileLabel: 'บัญชี', iconKey: 'UserCheck', visible: true },
    { id: 'equipment_types', to: '/equipment-types', label: 'จัดการประเภท & เช็คลิสต์', mobileLabel: 'เช็คลิสต์', iconKey: 'ListChecks', visible: true },
    { id: 'admin_studio', to: '/admin-studio', label: 'ปรับแต่งระบบ (Admin Studio)', mobileLabel: 'Studio', iconKey: 'Sliders', visible: true }
  ],
  labelsAndSymbols: {
    inspectionResults: {
      passLabel: 'ผ่าน',
      passSymbol: '✓',
      failLabel: 'ไม่ผ่าน',
      failSymbol: '✗',
      naLabel: 'N/A',
      naSymbol: '—'
    },
    stickerStatuses: {
      not_requested: 'ยังไม่ขอเบิก',
      pending: 'รอ จป. อนุมัติ',
      approved: 'อนุมัติแล้ว (รอติด)',
      partial_affixed: 'ติดแล้วบางส่วน (ยังไม่ครบ)',
      affixed: 'ติดสติกเกอร์ครบแล้ว'
    },
    uiButtons: {
      inspectAction: 'ตรวจเช็คอุปกรณ์',
      reinspectAction: 'ตรวจซ้ำ',
      addEquipmentAction: 'เพิ่มเครื่องใช้ไฟฟ้าใหม่',
      equipmentRegistryTitle: 'ทะเบียนเครื่องใช้ไฟฟ้าและเครื่องจักร',
      inspectionPageTitle: 'ตรวจเช็คความปลอดภัยประจำเดือน'
    },
    extraSymbols: [
      { id: 'sym_pass', symbol: '✓', label: 'ผ่านเกณฑ์', meaning: 'อุปกรณ์อยู่ในสภาพปลอดภัยพร้อมใช้งาน' },
      { id: 'sym_fail', symbol: '✗', label: 'ไม่ผ่าน / ชำรุด', meaning: 'พบข้อบกพร่อง ต้องแจ้งซ่อมหรืองดใช้งาน' },
      { id: 'sym_na', symbol: '—', label: 'N/A', meaning: 'ไม่เกี่ยวข้องกับอุปกรณ์ชิ้นนี้' }
    ]
  },
  modesAndRoles: {
    guestEnabled: true,
    allowSelfRegister: true,
    allowForgotPassword: true,
    guestPermissions: {
      viewCharts: true,
      viewDefects: true,
      viewInspectionHistory: true,
      bannerText: 'โหมดเยี่ยมชม (Guest Mode · ดูอย่างเดียว)'
    },
    roleLabels: {
      admin: 'ผู้ดูแลระบบ (Admin)',
      she: 'เจ้าหน้าที่ จป. (SHE)',
      representative: 'ตัวแทนแผนก (ขอเบิกสติกเกอร์)',
      inspector: 'ผู้ตรวจความปลอดภัย',
      guest: 'ผู้เยี่ยมชม (Guest)'
    }
  }
}

const FONT_FAMILY_MAP = {
  sarabun: "'Sarabun', 'Noto Sans Thai', sans-serif",
  system: "system-ui, -apple-system, 'Segoe UI', 'Noto Sans Thai', sans-serif",
  rounded: "'Tahoma', 'Leelawadee UI', 'Noto Sans Thai', sans-serif"
}

const FONT_SIZE_MAP = {
  compact: '14.5px',
  normal: '16px',
  large: '17.5px'
}

const CARD_RADIUS_MAP = {
  sharp: '8px',
  standard: '16px',
  rounded: '24px'
}

function darkenHex(hex, factor = 0.14) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex || '')) return '#1d4ed8'
  const num = parseInt(hex.slice(1), 16)
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - factor)))
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - factor)))
  const b = Math.max(0, Math.round((num & 255) * (1 - factor)))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

export function applyCustomizationCssVars(theme = DEFAULT_CUSTOMIZATION.theme) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const merged = { ...DEFAULT_CUSTOMIZATION.theme, ...(theme || {}) }
  root.style.setProperty('--app-primary', merged.primaryColor)
  root.style.setProperty('--app-primary-hover', merged.primaryHover || darkenHex(merged.primaryColor))
  root.style.setProperty('--app-sidebar-bg', merged.sidebarColor)
  root.style.setProperty('--app-sidebar-deep', darkenHex(merged.sidebarColor, 0.25))
  root.style.setProperty('--app-surface-bg', merged.surfaceColor)
  root.style.setProperty('--app-font-family', FONT_FAMILY_MAP[merged.fontFamily] || FONT_FAMILY_MAP.sarabun)
  root.style.setProperty('--app-font-size', FONT_SIZE_MAP[merged.fontSize] || FONT_SIZE_MAP.normal)
  root.style.setProperty('--app-card-radius', CARD_RADIUS_MAP[merged.cardRadius] || CARD_RADIUS_MAP.standard)
  root.setAttribute('data-radius-mode', merged.cardRadius || 'standard')
}

function mergeCustomizationData(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {}
  return {
    theme: { ...DEFAULT_CUSTOMIZATION.theme, ...(src.theme || {}) },
    dashboard: {
      ...DEFAULT_CUSTOMIZATION.dashboard,
      ...(src.dashboard || {}),
      kpiLabels: { ...DEFAULT_CUSTOMIZATION.dashboard.kpiLabels, ...(src.dashboard?.kpiLabels || {}) },
      quickActions: {
        inspection: { ...DEFAULT_CUSTOMIZATION.dashboard.quickActions.inspection, ...(src.dashboard?.quickActions?.inspection || {}) },
        sticker: { ...DEFAULT_CUSTOMIZATION.dashboard.quickActions.sticker, ...(src.dashboard?.quickActions?.sticker || {}) },
        account: { ...DEFAULT_CUSTOMIZATION.dashboard.quickActions.account, ...(src.dashboard?.quickActions?.account || {}) }
      },
      sections: Array.isArray(src.dashboard?.sections) && src.dashboard.sections.length > 0
        ? src.dashboard.sections
        : DEFAULT_CUSTOMIZATION.dashboard.sections,
      announcements: Array.isArray(src.dashboard?.announcements) ? src.dashboard.announcements : [],
      customWidgets: Array.isArray(src.dashboard?.customWidgets) ? src.dashboard.customWidgets : []
    },
    navigation: Array.isArray(src.navigation) && src.navigation.length > 0
      ? src.navigation
      : DEFAULT_CUSTOMIZATION.navigation,
    labelsAndSymbols: {
      ...DEFAULT_CUSTOMIZATION.labelsAndSymbols,
      ...(src.labelsAndSymbols || {}),
      inspectionResults: {
        ...DEFAULT_CUSTOMIZATION.labelsAndSymbols.inspectionResults,
        ...(src.labelsAndSymbols?.inspectionResults || {})
      },
      stickerStatuses: {
        ...DEFAULT_CUSTOMIZATION.labelsAndSymbols.stickerStatuses,
        ...(src.labelsAndSymbols?.stickerStatuses || {})
      },
      uiButtons: {
        ...DEFAULT_CUSTOMIZATION.labelsAndSymbols.uiButtons,
        ...(src.labelsAndSymbols?.uiButtons || {})
      },
      extraSymbols: Array.isArray(src.labelsAndSymbols?.extraSymbols)
        ? src.labelsAndSymbols.extraSymbols
        : DEFAULT_CUSTOMIZATION.labelsAndSymbols.extraSymbols
    },
    modesAndRoles: {
      ...DEFAULT_CUSTOMIZATION.modesAndRoles,
      ...(src.modesAndRoles || {}),
      guestPermissions: {
        ...DEFAULT_CUSTOMIZATION.modesAndRoles.guestPermissions,
        ...(src.modesAndRoles?.guestPermissions || {})
      },
      roleLabels: {
        ...DEFAULT_CUSTOMIZATION.modesAndRoles.roleLabels,
        ...(src.modesAndRoles?.roleLabels || {})
      }
    },
    updatedBy: src.updatedBy || '',
    updatedAt: src.updatedAt || null
  }
}

const CustomizationContext = createContext({
  customization: DEFAULT_CUSTOMIZATION,
  loadingCustomization: false,
  savingCustomization: false,
  editMode: false,
  setEditMode: () => {},
  refreshCustomization: async () => DEFAULT_CUSTOMIZATION,
  saveCustomization: async () => DEFAULT_CUSTOMIZATION,
  resetCustomization: async () => DEFAULT_CUSTOMIZATION,
  getRoleLabel: (role) => role,
  getStickerStatusLabel: (status) => status
})

export function CustomizationProvider({ children }) {
  const { user } = useAuth()
  const [customization, setCustomization] = useState(DEFAULT_CUSTOMIZATION)
  const [loadingCustomization, setLoadingCustomization] = useState(true)
  const [savingCustomization, setSavingCustomization] = useState(false)
  const [editMode, setEditModeState] = useState(false)

  const applyServerCustomization = useCallback((raw) => {
    const merged = mergeCustomizationData(raw)
    setCustomization(merged)
    applyCustomizationCssVars(merged.theme)
    return merged
  }, [])

  const refreshCustomization = useCallback(async () => {
    try {
      const res = await api.get('/settings/customization')
      if (res.data?.data) {
        return applyServerCustomization(res.data.data)
      }
      applyCustomizationCssVars(DEFAULT_CUSTOMIZATION.theme)
      return DEFAULT_CUSTOMIZATION
    } catch {
      applyCustomizationCssVars(DEFAULT_CUSTOMIZATION.theme)
      return DEFAULT_CUSTOMIZATION
    } finally {
      setLoadingCustomization(false)
    }
  }, [applyServerCustomization])

  useEffect(() => {
    refreshCustomization()
  }, [refreshCustomization])

  useEffect(() => {
    if (user?.role !== 'admin' && editMode) {
      setEditModeState(false)
    }
  }, [user?.role, editMode])

  const setEditMode = useCallback((nextVal) => {
    if (user?.role !== 'admin') {
      setEditModeState(false)
      return
    }
    setEditModeState(prev => (typeof nextVal === 'function' ? Boolean(nextVal(prev)) : Boolean(nextVal)))
  }, [user?.role])

  const saveCustomization = async (patch) => {
    setSavingCustomization(true)
    try {
      const res = await api.put('/settings/customization', patch)
      return applyServerCustomization(res.data?.data)
    } finally {
      setSavingCustomization(false)
    }
  }

  const resetCustomization = async (section = '') => {
    setSavingCustomization(true)
    try {
      const res = await api.post('/settings/customization/reset', { section })
      return applyServerCustomization(res.data?.data)
    } finally {
      setSavingCustomization(false)
    }
  }

  const getRoleLabel = useCallback((role) => {
    return customization?.modesAndRoles?.roleLabels?.[role]
      || DEFAULT_CUSTOMIZATION.modesAndRoles.roleLabels[role]
      || role
  }, [customization])

  const getStickerStatusLabel = useCallback((status) => {
    return customization?.labelsAndSymbols?.stickerStatuses?.[status]
      || DEFAULT_CUSTOMIZATION.labelsAndSymbols.stickerStatuses[status]
      || status
  }, [customization])

  return (
    <CustomizationContext.Provider
      value={{
        customization,
        loadingCustomization,
        savingCustomization,
        editMode: user?.role === 'admin' && editMode,
        setEditMode,
        refreshCustomization,
        saveCustomization,
        resetCustomization,
        getRoleLabel,
        getStickerStatusLabel
      }}
    >
      {children}
    </CustomizationContext.Provider>
  )
}

export const useCustomization = () => useContext(CustomizationContext)
