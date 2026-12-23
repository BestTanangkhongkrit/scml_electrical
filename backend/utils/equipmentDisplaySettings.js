const DB = require('../database');
const { getOrLoadCached, invalidateCachedKey } = require('./freePlanCache');

const EQUIPMENT_DISPLAY_SETTING_KEY = 'equipment_display_fields';
const EQUIPMENT_DISPLAY_CACHE_KEY = 'settings:equipment_display_fields';

const EQUIPMENT_DISPLAY_FIELDS = [
  {
    key: 'assetId',
    label: 'รหัสอุปกรณ์',
    description: 'รหัสอ้างอิงอุปกรณ์ เช่น HR-001, PD-005',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'name',
    label: 'ชื่อเครื่องใช้ไฟฟ้า / เครื่องจักร',
    description: 'ชื่อเรียกรายการเครื่องใช้ไฟฟ้า',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'department',
    label: 'แผนกที่รับผิดชอบ',
    description: 'ป้ายชื่อแผนกและกลุ่มย่อย (เช่น PD1/PD2, QA/QC)',
    group: 'ข้อมูลหลัก'
  },
  {
    key: 'type',
    label: 'ประเภทอุปกรณ์',
    description: 'ประเภทหมวดหมู่เครื่องใช้ไฟฟ้า',
    group: 'ข้อมูลเครื่อง'
  },
  {
    key: 'serialNumber',
    label: 'หมายเลขเครื่องจักรหรืออุปกรณ์',
    description: 'หมายเลขเครื่องจักรหรือรหัสประจำตัวเครื่อง',
    group: 'ข้อมูลเครื่อง'
  },
  {
    key: 'location',
    label: 'ตำแหน่งติดตั้ง',
    description: 'จุดติดตั้งหรือสถานที่ตั้งของอุปกรณ์',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsibleArea',
    label: 'พื้นที่รับผิดชอบ',
    description: 'พื้นที่ดูแลรับผิดชอบที่ระบุไว้',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsiblePerson',
    label: 'ผู้ควบคุมดูแล',
    description: 'ชื่อผู้รับผิดชอบดูแลเครื่อง',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'responsiblePosition',
    label: 'ตำแหน่ง',
    description: 'ตำแหน่งงานของผู้ควบคุมดูแล',
    group: 'สถานที่ & ผู้ดูแล'
  },
  {
    key: 'brandModel',
    label: 'ยี่ห้อ / รุ่น',
    description: 'ข้อมูลยี่ห้อและรุ่นของอุปกรณ์',
    group: 'อื่นๆ'
  },
  {
    key: 'notes',
    label: 'รายละเอียดเพิ่มเติม',
    description: 'บันทึกเพิ่มเติมและหมายเหตุเฉพาะเครื่อง',
    group: 'อื่นๆ'
  },
  {
    key: 'photos',
    label: 'รูปภาพประกอบอุปกรณ์',
    description: 'รูปถ่ายของตัวอุปกรณ์บนการ์ดแสดงผล',
    group: 'อื่นๆ'
  }
];

const VALID_EQUIPMENT_DISPLAY_KEYS = new Set(EQUIPMENT_DISPLAY_FIELDS.map(f => f.key));

function sanitizeHiddenFields(raw) {
  let list = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];
  const chosen = new Set(
    list
      .map(k => String(k || '').trim())
      .filter(k => VALID_EQUIPMENT_DISPLAY_KEYS.has(k))
  );
  return EQUIPMENT_DISPLAY_FIELDS.map(f => f.key).filter(k => chosen.has(k));
}

function buildVisibleFieldsMap(hiddenFields) {
  const hiddenSet = new Set(sanitizeHiddenFields(hiddenFields));
  const map = {};
  for (const field of EQUIPMENT_DISPLAY_FIELDS) {
    map[field.key] = !hiddenSet.has(field.key);
  }
  return map;
}

function buildDisplaySettingsResponse(doc = null) {
  const hiddenFields = sanitizeHiddenFields(doc?.settingValue || []);
  return {
    settingKey: EQUIPMENT_DISPLAY_SETTING_KEY,
    hiddenFields,
    visibleFields: buildVisibleFieldsMap(hiddenFields),
    fieldsCatalog: EQUIPMENT_DISPLAY_FIELDS,
    updatedBy: doc?.updatedBy || '',
    updatedAt: doc?.updatedAt || null
  };
}

function validateEquipmentDisplayInput(body = {}) {
  if (body.hiddenFields !== undefined) {
    if (!Array.isArray(body.hiddenFields)) {
      return { error: 'รูปแบบรายการข้อมูลที่ซ่อนไม่ถูกต้อง' };
    }
    return { hiddenFields: sanitizeHiddenFields(body.hiddenFields) };
  }

  if (body.visibleFields && typeof body.visibleFields === 'object' && !Array.isArray(body.visibleFields)) {
    const hidden = [];
    for (const field of EQUIPMENT_DISPLAY_FIELDS) {
      if (Object.prototype.hasOwnProperty.call(body.visibleFields, field.key) && body.visibleFields[field.key] === false) {
        hidden.push(field.key);
      }
    }
    return { hiddenFields: hidden };
  }

  return { error: 'กรุณาระบุข้อมูลตั้งค่าการแสดงผลอุปกรณ์' };
}

async function getEquipmentDisplaySettings() {
  if (!DB.AppSetting) {
    return buildDisplaySettingsResponse(null);
  }
  const doc = await getOrLoadCached(
    EQUIPMENT_DISPLAY_CACHE_KEY,
    () => DB.AppSetting.findOne({ settingKey: EQUIPMENT_DISPLAY_SETTING_KEY }),
    { scope: DB.AppSetting }
  );
  return buildDisplaySettingsResponse(doc);
}

async function saveEquipmentDisplaySettings(hiddenFields, updatedBy = '') {
  const cleanHidden = sanitizeHiddenFields(hiddenFields);
  if (!DB.AppSetting) {
    return buildDisplaySettingsResponse({ settingValue: cleanHidden, updatedBy, updatedAt: new Date().toISOString() });
  }
  const existing = await DB.AppSetting.findOne({ settingKey: EQUIPMENT_DISPLAY_SETTING_KEY });
  let saved;
  if (existing) {
    saved = await DB.AppSetting.findByIdAndUpdate(
      existing._id || existing.id,
      { settingValue: cleanHidden, updatedBy },
      { new: true }
    );
  } else {
    saved = await DB.AppSetting.create({
      settingKey: EQUIPMENT_DISPLAY_SETTING_KEY,
      settingValue: cleanHidden,
      updatedBy
    });
  }
  invalidateCachedKey(EQUIPMENT_DISPLAY_CACHE_KEY, DB.AppSetting);
  return buildDisplaySettingsResponse(saved);
}

module.exports = {
  EQUIPMENT_DISPLAY_SETTING_KEY,
  EQUIPMENT_DISPLAY_FIELDS,
  VALID_EQUIPMENT_DISPLAY_KEYS,
  sanitizeHiddenFields,
  buildVisibleFieldsMap,
  buildDisplaySettingsResponse,
  validateEquipmentDisplayInput,
  getEquipmentDisplaySettings,
  saveEquipmentDisplaySettings
};
