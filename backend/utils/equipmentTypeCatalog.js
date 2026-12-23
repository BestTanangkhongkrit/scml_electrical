const DB = require('../database');
const { getOrLoadCached, invalidateCachedKey } = require('./freePlanCache');
const {
  EQUIPMENT_CHECKLISTS,
  ALIASES,
  ALL_32_EQUIPMENT_TYPES,
  getChecklistForType,
  getDefaultChecklist
} = require('../data/checklists');
const { DAILY_EQUIPMENT_TYPES } = require('./inspectionSummary');

const EQ_TYPES_CACHE_KEY = 'catalog:equipment_types:all';

const VALID_FREQUENCIES = new Set(['monthly', 'daily']);
const VALID_OPTION_STYLES = new Set(['pass_fail', 'normal_abnormal']);

function isNonVisualChecklistItem(itemText = '') {
  const s = String(itemText || '').trim();
  return /^\s*(?:ไม่มี)?เสียง(?:ผิดปกติ|ดัง|มอเตอร์)/i.test(s);
}

function resolveItemPhotoRequired(items = [], rawFlags = null, defaultRequirePhoto = true) {
  let parsedFlags = rawFlags;
  if (typeof parsedFlags === 'string') {
    try {
      parsedFlags = JSON.parse(parsedFlags);
    } catch {
      parsedFlags = null;
    }
  }
  const flagList = Array.isArray(parsedFlags) ? parsedFlags : [];
  return (Array.isArray(items) ? items : []).map((text, idx) => {
    const raw = idx < flagList.length ? flagList[idx] : undefined;
    if (typeof raw === 'boolean') return raw;
    if (raw === 'true' || raw === '1' || raw === 1) return true;
    if (raw === 'false' || raw === '0' || raw === 0) return false;
    if (!defaultRequirePhoto) return false;
    return !isNonVisualChecklistItem(text);
  });
}

function getBuiltinIdForIndex(index) {
  return `builtin-${String(index + 1).padStart(2, '0')}`;
}

function getBuiltinNameById(id) {
  const match = String(id || '').match(/^builtin-(\d+)$/);
  if (!match) return null;
  const idx = Number(match[1]) - 1;
  return ALL_32_EQUIPMENT_TYPES[idx] || null;
}

function buildDefaultTemplateForBuiltin(typeName, index) {
  const isDaily = DAILY_EQUIPMENT_TYPES.includes(typeName);
  const items = Array.isArray(EQUIPMENT_CHECKLISTS[typeName])
    ? [...EQUIPMENT_CHECKLISTS[typeName]]
    : getDefaultChecklist();

  return {
    _id: getBuiltinIdForIndex(index),
    id: getBuiltinIdForIndex(index),
    name: typeName,
    isBuiltin: true,
    frequency: isDaily ? 'daily' : 'monthly',
    optionStyle: 'pass_fail',
    allowNa: true,
    requirePhoto: true,
    description: isDaily
      ? "ตรวจเช็ครายวันและสรุปผลเป็นรายเดือนตามมาตรฐาน SCML / JDE Peet's"
      : "ตามมาตรฐาน SCML / JDE Peet's Inspection Check Sheet",
    items,
    itemPhotoRequired: resolveItemPhotoRequired(items, null, true),
    sortOrder: index + 1,
    isActive: true,
    updatedBy: ''
  };
}

let pendingSeedPromise = null;

async function ensureDefaultEquipmentTypesSeeded() {
  if (!DB.EquipmentType || typeof DB.EquipmentType.find !== 'function') {
    return ALL_32_EQUIPMENT_TYPES.map((name, idx) => buildDefaultTemplateForBuiltin(name, idx));
  }

  if (pendingSeedPromise) {
    return pendingSeedPromise;
  }

  pendingSeedPromise = (async () => {
    try {
      const existing = await DB.EquipmentType.find({});
      const existingIds = new Set(existing.map(r => String(r._id || r.id || '')));
      const existingNamesLower = new Set(existing.map(r => String(r.name || '').trim().toLowerCase()).filter(Boolean));

      const missing = [];
      for (let idx = 0; idx < ALL_32_EQUIPMENT_TYPES.length; idx++) {
        const typeName = ALL_32_EQUIPMENT_TYPES[idx];
        const builtinId = getBuiltinIdForIndex(idx);
        if (existingIds.has(builtinId) || existingNamesLower.has(typeName.toLowerCase())) {
          continue;
        }
        missing.push(buildDefaultTemplateForBuiltin(typeName, idx));
      }

      if (missing.length > 0) {
        for (const row of missing) {
          try {
            await DB.EquipmentType.create(row);
          } catch (err) {
            // Ignore race/duplicate errors when multiple workers seed simultaneously
            if (err?.code !== 11000) throw err;
          }
        }
        return await DB.EquipmentType.find({});
      }

      return existing;
    } finally {
      pendingSeedPromise = null;
    }
  })();

  return pendingSeedPromise;
}

function sortEquipmentTypes(rows = []) {
  return [...rows].sort((a, b) => {
    const orderDiff = Number(a.sortOrder ?? 100) - Number(b.sortOrder ?? 100);
    if (orderDiff !== 0) return orderDiff;
    const createdDiff = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    if (createdDiff !== 0) return createdDiff;
    return String(a.name || '').localeCompare(String(b.name || ''), 'th');
  });
}

function invalidateEquipmentTypeCache() {
  invalidateCachedKey('catalog:equipment_types:', DB.EquipmentType);
}

async function listEquipmentTypes({ activeOnly = false } = {}) {
  const rows = await getOrLoadCached(
    EQ_TYPES_CACHE_KEY,
    () => ensureDefaultEquipmentTypesSeeded(),
    { scope: DB.EquipmentType }
  );
  const filtered = activeOnly ? rows.filter(r => r && r.isActive !== false) : rows;
  return sortEquipmentTypes(filtered).map(row => {
    const items = Array.isArray(row.items) ? row.items : [];
    const reqPhoto = row.requirePhoto !== false;
    return {
      ...row,
      itemPhotoRequired: resolveItemPhotoRequired(items, row.itemPhotoRequired, reqPhoto)
    };
  });
}

async function getDailyTypeSet() {
  const rows = await listEquipmentTypes({ activeOnly: false });
  return new Set(
    rows
      .filter(r => r && r.frequency === 'daily')
      .map(r => String(r.name || '').trim())
      .filter(Boolean)
  );
}

function formatTemplateResponse(row, fallbackTypeName = '') {
  if (!row) {
    const items = getDefaultChecklist();
    return {
      equipmentType: fallbackTypeName,
      frequency: DAILY_EQUIPMENT_TYPES.includes(fallbackTypeName) ? 'daily' : 'monthly',
      optionStyle: 'pass_fail',
      allowNa: true,
      requirePhoto: true,
      description: "ตามมาตรฐาน SCML / JDE Peet's Inspection Check Sheet",
      items,
      itemPhotoRequired: resolveItemPhotoRequired(items, null, true),
      isBuiltin: false,
      matchedTypeId: null
    };
  }

  const items = Array.isArray(row.items) && row.items.length > 0
    ? row.items
    : getDefaultChecklist();
  const requirePhoto = row.requirePhoto !== false;

  return {
    equipmentType: row.name || fallbackTypeName,
    frequency: row.frequency === 'daily' ? 'daily' : 'monthly',
    optionStyle: row.optionStyle === 'normal_abnormal' ? 'normal_abnormal' : 'pass_fail',
    allowNa: row.allowNa !== false,
    requirePhoto,
    description: row.description || '',
    items,
    itemPhotoRequired: resolveItemPhotoRequired(items, row.itemPhotoRequired, requirePhoto),
    isBuiltin: Boolean(row.isBuiltin),
    matchedTypeId: row._id || row.id || null
  };
}

async function resolveChecklistTemplate(typeName = '', equipName = '') {
  const rows = await listEquipmentTypes({ activeOnly: false });
  const rawType = String(typeName || '').trim();
  const rawEquip = String(equipName || '').trim();

  if (rawType) {
    const direct = rows.find(r => String(r.name || '').trim() === rawType);
    if (direct) return formatTemplateResponse(direct, rawType);

    const ci = rows.find(r => String(r.name || '').trim().toLowerCase() === rawType.toLowerCase());
    if (ci) return formatTemplateResponse(ci, rawType);
  }

  const aliasTarget = ALIASES[rawType] || ALIASES[rawEquip];
  if (aliasTarget) {
    const aliasRow = rows.find(r => String(r.name || '').trim() === aliasTarget);
    if (aliasRow) return formatTemplateResponse(aliasRow, rawType || aliasTarget);
  }

  const targetStr = `${rawType} ${rawEquip}`.toLowerCase().trim();
  const normType = rawType.toLowerCase();
  if (targetStr) {
    const subMatch = rows.find((r) => {
      const keyLower = String(r.name || '').trim().toLowerCase();
      return keyLower && (targetStr.includes(keyLower) || (normType && keyLower.includes(normType)));
    });
    if (subMatch) return formatTemplateResponse(subMatch, rawType);
  }

  // Fallback to default checklist (still honors custom type strings safely)
  const fallbackItems = getChecklistForType(rawType, rawEquip);
  return {
    equipmentType: rawType || 'อุปกรณ์ไฟฟ้าทั่วไป',
    frequency: DAILY_EQUIPMENT_TYPES.includes(rawType) ? 'daily' : 'monthly',
    optionStyle: 'pass_fail',
    allowNa: true,
    requirePhoto: true,
    description: "ตามมาตรฐาน SCML / JDE Peet's Inspection Check Sheet",
    items: fallbackItems,
    itemPhotoRequired: resolveItemPhotoRequired(fallbackItems, null, true),
    isBuiltin: false,
    matchedTypeId: null
  };
}

function parseBooleanInput(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (val === true || val === 'true' || val === 1 || val === '1') return true;
  if (val === false || val === 'false' || val === 0 || val === '0') return false;
  return fallback;
}

function normalizeChecklistItemsInput(rawItems) {
  let list = rawItems;
  if (typeof rawItems === 'string') {
    try {
      list = JSON.parse(rawItems);
    } catch {
      list = rawItems.split(/\r?\n/);
    }
  }
  if (!Array.isArray(list)) return null;

  const items = [];
  const extractedFlags = [];
  let hasExtractedFlags = false;
  for (const entry of list) {
    const isObj = typeof entry === 'object' && entry !== null;
    const text = String(isObj ? (entry.item || entry.label || '') : (entry || '')).trim();
    if (!text) continue;
    items.push(text);
    if (isObj && entry.requirePhoto !== undefined) {
      hasExtractedFlags = true;
      extractedFlags.push(parseBooleanInput(entry.requirePhoto, true));
    } else {
      extractedFlags.push(undefined);
    }
  }

  return {
    items,
    extractedFlags: hasExtractedFlags ? extractedFlags : null
  };
}

function validateAndNormalizeEquipmentTypeInput(body = {}, existing = null) {
  const isUpdate = Boolean(existing);
  const nameRaw = body.name !== undefined ? String(body.name || '').trim() : existing?.name;
  if (!nameRaw) {
    return { error: 'กรุณาระบุชื่อประเภทอุปกรณ์ไฟฟ้า' };
  }
  if (nameRaw.length > 150) {
    return { error: 'ชื่อประเภทอุปกรณ์ต้องไม่เกิน 150 ตัวอักษร' };
  }

  let frequency = existing?.frequency || 'monthly';
  if (body.frequency !== undefined) {
    const f = String(body.frequency || '').trim();
    if (!VALID_FREQUENCIES.has(f)) {
      return { error: 'รูปแบบรอบการตรวจต้องเป็น monthly (รายเดือน) หรือ daily (รายวัน) เท่านั้น' };
    }
    frequency = f;
  }

  let optionStyle = existing?.optionStyle || 'pass_fail';
  if (body.optionStyle !== undefined) {
    const style = String(body.optionStyle || '').trim();
    if (!VALID_OPTION_STYLES.has(style)) {
      return { error: 'รูปแบบตัวเลือกคำตอบไม่ถูกต้อง' };
    }
    optionStyle = style;
  }

  let items = Array.isArray(existing?.items) ? [...existing.items] : [];
  let extractedFlags = null;
  if (body.items !== undefined || !isUpdate) {
    const parsed = normalizeChecklistItemsInput(body.items);
    if (parsed === null) {
      return { error: 'ข้อมูลรายการเช็คลิสต์ไม่ถูกต้อง' };
    }
    if (parsed.items.length === 0) {
      return { error: 'ต้องมีหัวข้อตรวจเช็คอย่างน้อย 1 ข้อ' };
    }
    if (parsed.items.length > 60) {
      return { error: 'หัวข้อตรวจเช็คต้องไม่เกิน 60 ข้อต่อประเภท' };
    }
    items = parsed.items;
    extractedFlags = parsed.extractedFlags;
  }

  const allowNa = parseBooleanInput(body.allowNa, existing ? existing.allowNa !== false : true);
  const requirePhoto = parseBooleanInput(body.requirePhoto, existing ? existing.requirePhoto !== false : true);
  const isActive = parseBooleanInput(body.isActive, existing ? existing.isActive !== false : true);
  const description = body.description !== undefined
    ? String(body.description || '').trim().slice(0, 255)
    : (existing?.description || '');

  let rawFlags = body.itemPhotoRequired !== undefined ? body.itemPhotoRequired : extractedFlags;
  if (rawFlags === null && existing && Array.isArray(existing.items) && Array.isArray(existing.itemPhotoRequired)) {
    // Preserve previous per-item photo settings matched by exact item text when caller didn't resend flags
    const existingByLabel = new Map();
    existing.items.forEach((lbl, idx) => {
      if (idx < existing.itemPhotoRequired.length && typeof existing.itemPhotoRequired[idx] === 'boolean') {
        existingByLabel.set(String(lbl || '').trim(), existing.itemPhotoRequired[idx]);
      }
    });
    rawFlags = items.map(lbl => existingByLabel.get(String(lbl || '').trim()));
  }
  const itemPhotoRequired = resolveItemPhotoRequired(items, rawFlags, requirePhoto);

  return {
    data: {
      name: nameRaw,
      frequency,
      optionStyle,
      allowNa,
      requirePhoto,
      description,
      items,
      itemPhotoRequired,
      isActive
    }
  };
}

module.exports = {
  ALL_32_EQUIPMENT_TYPES,
  isNonVisualChecklistItem,
  resolveItemPhotoRequired,
  getBuiltinIdForIndex,
  getBuiltinNameById,
  buildDefaultTemplateForBuiltin,
  ensureDefaultEquipmentTypesSeeded,
  invalidateEquipmentTypeCache,
  listEquipmentTypes,
  getDailyTypeSet,
  resolveChecklistTemplate,
  validateAndNormalizeEquipmentTypeInput
};
