const DB = require('../database');
const { getOrLoadCached, invalidateCachedKey } = require('./freePlanCache');

const CUSTOMIZATION_SETTING_KEY = 'site_customization';
const CUSTOMIZATION_CACHE_KEY = 'settings:site_customization';

const COLOR_PRESETS = {
  navy: { primaryColor: '#2563eb', primaryHover: '#1d4ed8', sidebarColor: '#122844', surfaceColor: '#f8fafc' },
  coffee: { primaryColor: '#8a4424', primaryHover: '#70351a', sidebarColor: '#3c2415', surfaceColor: '#faf7f2' },
  emerald: { primaryColor: '#059669', primaryHover: '#047857', sidebarColor: '#063729', surfaceColor: '#f4fbf8' },
  indigo: { primaryColor: '#4f46e5', primaryHover: '#4338ca', sidebarColor: '#1e1b4b', surfaceColor: '#f6f7fb' },
  amber: { primaryColor: '#d97706', primaryHover: '#b45309', sidebarColor: '#451a03', surfaceColor: '#fffbf2' },
  rose: { primaryColor: '#e11d48', primaryHover: '#be123c', sidebarColor: '#4c0519', surfaceColor: '#fff5f7' }
};

const VALID_PRESETS = new Set(Object.keys(COLOR_PRESETS));
const VALID_FONT_FAMILIES = new Set(['sarabun', 'system', 'rounded']);
const VALID_FONT_SIZES = new Set(['compact', 'normal', 'large']);
const VALID_RADII = new Set(['sharp', 'standard', 'rounded']);
const VALID_LAYOUT_WIDTHS = new Set(['standard', 'wide']);
const VALID_TONES = new Set(['info', 'warning', 'success', 'danger']);
const VALID_AUDIENCES = new Set(['all', 'staff', 'guest']);
const VALID_WIDGET_COLORS = new Set(['blue', 'emerald', 'amber', 'rose', 'indigo', 'slate', 'coffee']);

const DEFAULT_DASHBOARD_SECTIONS = [
  { id: 'quick_actions', label: 'เมนูด่วนประจำวัน', subtitle: 'ทางลัดสำหรับเริ่มงานประจำวัน', visible: true, iconKey: 'Sparkles' },
  { id: 'kpi_cards', label: 'สรุปตัวชี้วัดหลัก (KPI)', subtitle: 'ภาพรวมเครื่องจักรและผลการตรวจ', visible: true, iconKey: 'TrendingUp' },
  { id: 'pie_carousel', label: 'กราฟวงกลมสรุปสัดส่วน (Pie Chart Analytics)', subtitle: 'เลื่อนแถบเพื่อดูสัดส่วนผลตรวจ อุปกรณ์รายแผนก สถานะสติกเกอร์ และการแก้ไขจุดชำรุด', visible: true, iconKey: 'PieChart' },
  { id: 'pd_breakdown', label: 'โครงสร้างแผนก PD (PD1 / PD2 · Mixing / Packing / เครนและรอกรายวัน)', subtitle: 'ติดตามผลประจำเดือนและสรุปรายวัน → รายเดือน', visible: true, iconKey: 'Layers' },
  { id: 'dept_bar_chart', label: 'ความคืบหน้าการตรวจเช็คแยกตามแผนก', subtitle: 'เปรียบเทียบจำนวนเครื่องที่ตรวจแล้ว vs คงเหลือในแต่ละส่วนงาน', visible: true, iconKey: 'BarChart3' },
  { id: 'dept_table', label: 'ตารางควบคุมสถานะและสติกเกอร์แยกตามแผนก', subtitle: 'คลิกที่แต่ละแผนกเพื่อติดตามผลความคืบหน้า', visible: true, iconKey: 'ShieldCheck' },
  { id: 'defects_list', label: 'สรุปข้อบกพร่อง / จุดชำรุดประจำเดือน', subtitle: 'ติดตามอุปกรณ์ที่พบปัญหาและสถานะการซ่อมบำรุง', visible: true, iconKey: 'AlertTriangle' }
];

const DEFAULT_NAV_ITEMS = [
  { id: 'dashboard', to: '/', label: 'Dashboard', mobileLabel: 'หน้าแรก', iconKey: 'LayoutDashboard', visible: true },
  { id: 'inspection', to: '/inspection', label: 'ตรวจเช็คอุปกรณ์', mobileLabel: 'ตรวจเช็ค', iconKey: 'ClipboardCheck', visible: true },
  { id: 'equipment', to: '/equipment', label: 'ทะเบียนอุปกรณ์', mobileLabel: 'อุปกรณ์', iconKey: 'Zap', visible: true },
  { id: 'sticker', to: '/sticker', label: 'สติกเกอร์ความปลอดภัย', mobileLabel: 'สติกเกอร์', iconKey: 'Tag', visible: true },
  { id: 'account', to: '/account', label: 'จัดการบัญชี (Account)', mobileLabel: 'บัญชี', iconKey: 'UserCheck', visible: true },
  { id: 'equipment_types', to: '/equipment-types', label: 'จัดการประเภท & เช็คลิสต์', mobileLabel: 'เช็คลิสต์', iconKey: 'ListChecks', visible: true },
  { id: 'admin_studio', to: '/admin-studio', label: 'ปรับแต่งระบบ (Admin Studio)', mobileLabel: 'Studio', iconKey: 'Sliders', visible: true }
];

const DEFAULT_CUSTOMIZATION = {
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
    sections: DEFAULT_DASHBOARD_SECTIONS,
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
  navigation: DEFAULT_NAV_ITEMS,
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
};

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

function cleanStr(val, fallback = '', maxLen = 160) {
  if (val === undefined || val === null) return fallback;
  const s = String(val).trim().slice(0, maxLen);
  return s || fallback;
}

function cleanColor(val, fallback) {
  const s = String(val || '').trim();
  return HEX_RE.test(s) ? s.toLowerCase() : fallback;
}

function darkenHex(hex, amount = 0.14) {
  if (!HEX_RE.test(hex)) return '#1d4ed8';
  const num = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.round(((num >> 16) & 255) * (1 - amount)));
  const g = Math.max(0, Math.round(((num >> 8) & 255) * (1 - amount)));
  const b = Math.max(0, Math.round((num & 255) * (1 - amount)));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function cleanBool(val, fallback = true) {
  if (val === undefined || val === null) return fallback;
  if (val === true || val === 'true' || val === '1' || val === 1) return true;
  if (val === false || val === 'false' || val === '0' || val === 0) return false;
  return fallback;
}

function cleanUrl(raw) {
  const s = String(raw || '').trim().slice(0, 500);
  if (!s) return '';
  if (s.startsWith('/') || s.startsWith('https://') || s.startsWith('http://')) {
    return s;
  }
  return '';
}

function normalizeTheme(raw = {}) {
  const preset = VALID_PRESETS.has(raw.preset) ? raw.preset : DEFAULT_CUSTOMIZATION.theme.preset;
  const presetColors = COLOR_PRESETS[preset] || COLOR_PRESETS.navy;
  const primaryColor = cleanColor(raw.primaryColor, presetColors.primaryColor);
  return {
    preset,
    primaryColor,
    primaryHover: cleanColor(raw.primaryHover, darkenHex(primaryColor)),
    sidebarColor: cleanColor(raw.sidebarColor, presetColors.sidebarColor),
    surfaceColor: cleanColor(raw.surfaceColor, presetColors.surfaceColor),
    fontFamily: VALID_FONT_FAMILIES.has(raw.fontFamily) ? raw.fontFamily : DEFAULT_CUSTOMIZATION.theme.fontFamily,
    fontSize: VALID_FONT_SIZES.has(raw.fontSize) ? raw.fontSize : DEFAULT_CUSTOMIZATION.theme.fontSize,
    cardRadius: VALID_RADII.has(raw.cardRadius) ? raw.cardRadius : DEFAULT_CUSTOMIZATION.theme.cardRadius,
    layoutWidth: VALID_LAYOUT_WIDTHS.has(raw.layoutWidth) ? raw.layoutWidth : DEFAULT_CUSTOMIZATION.theme.layoutWidth
  };
}

function normalizeDashboard(raw = {}) {
  const defaultMap = new Map(DEFAULT_DASHBOARD_SECTIONS.map(s => [s.id, s]));
  const rawSections = Array.isArray(raw.sections) ? raw.sections : [];
  const seen = new Set();
  const sections = [];

  for (const item of rawSections) {
    const id = String(item?.id || '').trim();
    const base = defaultMap.get(id);
    if (!base || seen.has(id)) continue;
    seen.add(id);
    sections.push({
      id,
      label: cleanStr(item.label, base.label, 120),
      subtitle: item.subtitle !== undefined && item.subtitle !== null ? String(item.subtitle).trim().slice(0, 220) : base.subtitle,
      visible: cleanBool(item.visible, true),
      iconKey: cleanStr(item.iconKey, base.iconKey, 40)
    });
  }
  for (const base of DEFAULT_DASHBOARD_SECTIONS) {
    if (!seen.has(base.id)) sections.push({ ...base });
  }

  const rawKpi = raw.kpiLabels || {};
  const defKpi = DEFAULT_CUSTOMIZATION.dashboard.kpiLabels;
  const kpiLabels = {
    totalEquipment: cleanStr(rawKpi.totalEquipment, defKpi.totalEquipment, 80),
    inspected: cleanStr(rawKpi.inspected, defKpi.inspected, 80),
    passed: cleanStr(rawKpi.passed, defKpi.passed, 80),
    defects: cleanStr(rawKpi.defects, defKpi.defects, 80)
  };

  const rawQa = raw.quickActions || {};
  const defQa = DEFAULT_CUSTOMIZATION.dashboard.quickActions;
  const quickActions = {};
  for (const key of ['inspection', 'sticker', 'account']) {
    const item = rawQa[key] || {};
    quickActions[key] = {
      title: cleanStr(item.title, defQa[key].title, 80),
      subtitle: cleanStr(item.subtitle, defQa[key].subtitle, 140),
      iconKey: cleanStr(item.iconKey, defQa[key].iconKey, 40),
      visible: cleanBool(item.visible, true)
    };
  }

  const announcements = (Array.isArray(raw.announcements) ? raw.announcements : [])
    .slice(0, 12)
    .filter(a => a && typeof a === 'object' && String(a.title || a.message || '').trim())
    .map((a, idx) => ({
      id: cleanStr(a.id, `ann_${idx + 1}`, 60),
      title: cleanStr(a.title, 'ประกาศระบบ', 120),
      message: String(a.message || '').trim().slice(0, 320),
      tone: VALID_TONES.has(a.tone) ? a.tone : 'info',
      iconKey: cleanStr(a.iconKey, 'Bell', 40),
      visible: cleanBool(a.visible, true),
      audience: VALID_AUDIENCES.has(a.audience) ? a.audience : 'all'
    }));

  const customWidgets = (Array.isArray(raw.customWidgets) ? raw.customWidgets : [])
    .slice(0, 16)
    .filter(w => w && typeof w === 'object' && String(w.title || '').trim())
    .map((w, idx) => ({
      id: cleanStr(w.id, `wid_${idx + 1}`, 60),
      title: cleanStr(w.title, 'เมนูลัด', 90),
      subtitle: String(w.subtitle || '').trim().slice(0, 160),
      url: cleanUrl(w.url),
      openInNewTab: cleanBool(w.openInNewTab, false),
      iconKey: cleanStr(w.iconKey, 'Sparkles', 40),
      color: VALID_WIDGET_COLORS.has(w.color) ? w.color : 'blue',
      visible: cleanBool(w.visible, true),
      audience: VALID_AUDIENCES.has(w.audience) ? w.audience : 'all'
    }));

  return {
    headerTitle: cleanStr(raw.headerTitle, DEFAULT_CUSTOMIZATION.dashboard.headerTitle, 120),
    sections,
    kpiLabels,
    quickActions,
    announcements,
    customWidgets
  };
}

function normalizeNavigation(raw = []) {
  const defaultMap = new Map(DEFAULT_NAV_ITEMS.map(n => [n.id, n]));
  const list = Array.isArray(raw) ? raw : [];
  const seen = new Set();
  const out = [];

  for (const item of list) {
    const id = String(item?.id || '').trim();
    const base = defaultMap.get(id);
    if (!base || seen.has(id)) continue;
    seen.add(id);
    const keepMandatoryVisible = id === 'account' || id === 'admin_studio';
    out.push({
      id,
      to: base.to,
      label: cleanStr(item.label, base.label, 60),
      mobileLabel: cleanStr(item.mobileLabel, base.mobileLabel, 24),
      iconKey: cleanStr(item.iconKey, base.iconKey, 40),
      visible: keepMandatoryVisible ? true : cleanBool(item.visible, true)
    });
  }
  for (const base of DEFAULT_NAV_ITEMS) {
    if (!seen.has(base.id)) out.push({ ...base });
  }
  return out;
}

function normalizeLabelsAndSymbols(raw = {}) {
  const def = DEFAULT_CUSTOMIZATION.labelsAndSymbols;
  const rRes = raw.inspectionResults || {};
  const rStick = raw.stickerStatuses || {};
  const rBtns = raw.uiButtons || {};
  const rSyms = Array.isArray(raw.extraSymbols) ? raw.extraSymbols : def.extraSymbols;

  return {
    inspectionResults: {
      passLabel: cleanStr(rRes.passLabel, def.inspectionResults.passLabel, 30),
      passSymbol: cleanStr(rRes.passSymbol, def.inspectionResults.passSymbol, 10),
      failLabel: cleanStr(rRes.failLabel, def.inspectionResults.failLabel, 30),
      failSymbol: cleanStr(rRes.failSymbol, def.inspectionResults.failSymbol, 10),
      naLabel: cleanStr(rRes.naLabel, def.inspectionResults.naLabel, 20),
      naSymbol: cleanStr(rRes.naSymbol, def.inspectionResults.naSymbol, 10)
    },
    stickerStatuses: {
      not_requested: cleanStr(rStick.not_requested, def.stickerStatuses.not_requested, 40),
      pending: cleanStr(rStick.pending, def.stickerStatuses.pending, 40),
      approved: cleanStr(rStick.approved, def.stickerStatuses.approved, 40),
      partial_affixed: cleanStr(rStick.partial_affixed, def.stickerStatuses.partial_affixed, 40),
      affixed: cleanStr(rStick.affixed, def.stickerStatuses.affixed, 40)
    },
    uiButtons: {
      inspectAction: cleanStr(rBtns.inspectAction, def.uiButtons.inspectAction, 40),
      reinspectAction: cleanStr(rBtns.reinspectAction, def.uiButtons.reinspectAction, 40),
      addEquipmentAction: cleanStr(rBtns.addEquipmentAction, def.uiButtons.addEquipmentAction, 50),
      equipmentRegistryTitle: cleanStr(rBtns.equipmentRegistryTitle, def.uiButtons.equipmentRegistryTitle, 90),
      inspectionPageTitle: cleanStr(rBtns.inspectionPageTitle, def.uiButtons.inspectionPageTitle, 90)
    },
    extraSymbols: rSyms
      .slice(0, 20)
      .filter(s => s && typeof s === 'object' && String(s.symbol || '').trim() && String(s.label || '').trim())
      .map((s, idx) => ({
        id: cleanStr(s.id, `sym_${idx + 1}`, 40),
        symbol: cleanStr(s.symbol, '★', 10),
        label: cleanStr(s.label, 'สัญลักษณ์', 40),
        meaning: String(s.meaning || '').trim().slice(0, 140)
      }))
  };
}

function normalizeModesAndRoles(raw = {}) {
  const def = DEFAULT_CUSTOMIZATION.modesAndRoles;
  const gPerms = raw.guestPermissions || {};
  const rRoles = raw.roleLabels || {};

  return {
    guestEnabled: cleanBool(raw.guestEnabled, def.guestEnabled),
    allowSelfRegister: cleanBool(raw.allowSelfRegister, def.allowSelfRegister),
    allowForgotPassword: cleanBool(raw.allowForgotPassword, def.allowForgotPassword),
    guestPermissions: {
      viewCharts: cleanBool(gPerms.viewCharts, def.guestPermissions.viewCharts),
      viewDefects: cleanBool(gPerms.viewDefects, def.guestPermissions.viewDefects),
      viewInspectionHistory: cleanBool(gPerms.viewInspectionHistory, def.guestPermissions.viewInspectionHistory),
      bannerText: cleanStr(gPerms.bannerText, def.guestPermissions.bannerText, 80)
    },
    roleLabels: {
      admin: cleanStr(rRoles.admin, def.roleLabels.admin, 50),
      she: cleanStr(rRoles.she, def.roleLabels.she, 50),
      representative: cleanStr(rRoles.representative, def.roleLabels.representative, 60),
      inspector: cleanStr(rRoles.inspector, def.roleLabels.inspector, 50),
      guest: cleanStr(rRoles.guest, def.roleLabels.guest, 50)
    }
  };
}

function normalizeCustomizationConfig(raw = {}, base = DEFAULT_CUSTOMIZATION) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const merged = {
    theme: { ...(base.theme || DEFAULT_CUSTOMIZATION.theme), ...(src.theme || {}) },
    dashboard: { ...(base.dashboard || DEFAULT_CUSTOMIZATION.dashboard), ...(src.dashboard || {}) },
    navigation: src.navigation !== undefined ? src.navigation : (base.navigation || DEFAULT_NAV_ITEMS),
    labelsAndSymbols: {
      ...(base.labelsAndSymbols || DEFAULT_CUSTOMIZATION.labelsAndSymbols),
      ...(src.labelsAndSymbols || {}),
      inspectionResults: {
        ...(base.labelsAndSymbols?.inspectionResults || DEFAULT_CUSTOMIZATION.labelsAndSymbols.inspectionResults),
        ...(src.labelsAndSymbols?.inspectionResults || {})
      },
      stickerStatuses: {
        ...(base.labelsAndSymbols?.stickerStatuses || DEFAULT_CUSTOMIZATION.labelsAndSymbols.stickerStatuses),
        ...(src.labelsAndSymbols?.stickerStatuses || {})
      },
      uiButtons: {
        ...(base.labelsAndSymbols?.uiButtons || DEFAULT_CUSTOMIZATION.labelsAndSymbols.uiButtons),
        ...(src.labelsAndSymbols?.uiButtons || {})
      }
    },
    modesAndRoles: {
      ...(base.modesAndRoles || DEFAULT_CUSTOMIZATION.modesAndRoles),
      ...(src.modesAndRoles || {}),
      guestPermissions: {
        ...(base.modesAndRoles?.guestPermissions || DEFAULT_CUSTOMIZATION.modesAndRoles.guestPermissions),
        ...(src.modesAndRoles?.guestPermissions || {})
      },
      roleLabels: {
        ...(base.modesAndRoles?.roleLabels || DEFAULT_CUSTOMIZATION.modesAndRoles.roleLabels),
        ...(src.modesAndRoles?.roleLabels || {})
      }
    }
  };

  return {
    theme: normalizeTheme(merged.theme),
    dashboard: normalizeDashboard(merged.dashboard),
    navigation: normalizeNavigation(merged.navigation),
    labelsAndSymbols: normalizeLabelsAndSymbols(merged.labelsAndSymbols),
    modesAndRoles: normalizeModesAndRoles(merged.modesAndRoles)
  };
}

function buildCustomizationResponse(doc = null) {
  const cfg = normalizeCustomizationConfig(doc?.settingValue || {});
  return {
    settingKey: CUSTOMIZATION_SETTING_KEY,
    ...cfg,
    presets: COLOR_PRESETS,
    updatedBy: doc?.updatedBy || '',
    updatedAt: doc?.updatedAt || null
  };
}

async function getCustomizationSettings() {
  if (!DB?.AppSetting?.findOne) {
    return buildCustomizationResponse(null);
  }
  const doc = await getOrLoadCached(
    CUSTOMIZATION_CACHE_KEY,
    () => DB.AppSetting.findOne({ settingKey: CUSTOMIZATION_SETTING_KEY }),
    { scope: DB.AppSetting }
  );
  return buildCustomizationResponse(doc);
}

async function saveCustomizationSettings(patch, updatedBy = '') {
  const existing = await DB.AppSetting.findOne({ settingKey: CUSTOMIZATION_SETTING_KEY });
  const current = normalizeCustomizationConfig(existing?.settingValue || {});
  const normalized = normalizeCustomizationConfig(patch, current);

  const saved = existing
    ? await DB.AppSetting.findByIdAndUpdate(
        existing._id || existing.id,
        { settingValue: normalized, updatedBy: String(updatedBy || '') },
        { new: true }
      )
    : await DB.AppSetting.create({
        settingKey: CUSTOMIZATION_SETTING_KEY,
        settingValue: normalized,
        updatedBy: String(updatedBy || '')
      });

  invalidateCachedKey(CUSTOMIZATION_CACHE_KEY, DB.AppSetting);
  return buildCustomizationResponse(saved || { settingValue: normalized, updatedBy, updatedAt: new Date().toISOString() });
}

async function resetCustomizationSettings(section = '', updatedBy = '') {
  if (section && Object.prototype.hasOwnProperty.call(DEFAULT_CUSTOMIZATION, section)) {
    const existing = await DB.AppSetting.findOne({ settingKey: CUSTOMIZATION_SETTING_KEY });
    const current = normalizeCustomizationConfig(existing?.settingValue || {});
    const patched = { ...current, [section]: DEFAULT_CUSTOMIZATION[section] };
    return saveCustomizationSettings(patched, updatedBy);
  }
  const fresh = normalizeCustomizationConfig(DEFAULT_CUSTOMIZATION);
  const existing = await DB.AppSetting.findOne({ settingKey: CUSTOMIZATION_SETTING_KEY });
  const saved = existing
    ? await DB.AppSetting.findByIdAndUpdate(
        existing._id || existing.id,
        { settingValue: fresh, updatedBy: String(updatedBy || '') },
        { new: true }
      )
    : await DB.AppSetting.create({
        settingKey: CUSTOMIZATION_SETTING_KEY,
        settingValue: fresh,
        updatedBy: String(updatedBy || '')
      });
  invalidateCachedKey(CUSTOMIZATION_CACHE_KEY, DB.AppSetting);
  return buildCustomizationResponse(saved || { settingValue: fresh, updatedBy, updatedAt: new Date().toISOString() });
}

module.exports = {
  CUSTOMIZATION_SETTING_KEY,
  COLOR_PRESETS,
  DEFAULT_DASHBOARD_SECTIONS,
  DEFAULT_NAV_ITEMS,
  DEFAULT_CUSTOMIZATION,
  normalizeCustomizationConfig,
  getCustomizationSettings,
  saveCustomizationSettings,
  resetCustomizationSettings
};
