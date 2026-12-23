const DB = require('../database');
const { getOrLoadCached, invalidateCachedKey } = require('./freePlanCache');

const DEPT_CACHE_KEY = 'catalog:departments:all';

const BUILTIN_DEPARTMENTS = [
  { code: 'PD',   name: 'ฝ่ายผลิต (Production : PD)',                   shortName: 'ฝ่ายผลิต (PD)' },
  { code: 'HR',   name: 'ฝ่ายบุคคลและสวัสดิการ (HR & Facility : HR)', shortName: 'ฝ่ายบุคคลฯ (HR)' },
  { code: 'MT1',  name: 'ฝ่ายซ่อมบำรุง 1 (Maintenance 1 : MT1)',        shortName: 'ซ่อมบำรุง 1 (MT1)' },
  { code: 'UT',   name: 'ฝ่ายสาธารณูปโภค (Utilities : UT)',            shortName: 'สาธารณูปโภค (UT)' },
  { code: 'MT2',  name: 'ฝ่ายซ่อมบำรุง 2 (Maintenance 2 : MT2)',        shortName: 'ซ่อมบำรุง 2 (MT2)' },
  { code: 'QAQC', name: 'ฝ่ายประกันและควบคุมคุณภาพ (QA & QC)',           shortName: 'ประกันคุณภาพ (QAQC)' },
  { code: 'SCWH', name: 'ฝ่ายซัพพลายเชนและคลังสินค้า (SC & WH)',        shortName: 'คลังสินค้า (SCWH)' }
];

function getBuiltinDepartmentId(code) {
  return `dept-${String(code || '').trim().toLowerCase()}`;
}

function buildDefaultDepartmentRow(def, index) {
  const id = getBuiltinDepartmentId(def.code);
  return {
    _id: id,
    id,
    code: def.code,
    name: def.name,
    shortName: def.shortName,
    isBuiltin: true,
    sortOrder: index + 1,
    isActive: true,
    updatedBy: ''
  };
}

let pendingSeedPromise = null;

async function ensureDefaultDepartmentsSeeded() {
  if (!DB.Department || typeof DB.Department.find !== 'function') {
    return BUILTIN_DEPARTMENTS.map((def, idx) => buildDefaultDepartmentRow(def, idx));
  }

  if (pendingSeedPromise) {
    return pendingSeedPromise;
  }

  pendingSeedPromise = (async () => {
    try {
      const existing = await DB.Department.find({});
      const existingIds = new Set(existing.map(r => String(r._id || r.id || '')));
      const existingCodes = new Set(existing.map(r => String(r.code || '').trim().toUpperCase()).filter(Boolean));

      const missing = [];
      for (let i = 0; i < BUILTIN_DEPARTMENTS.length; i++) {
        const def = BUILTIN_DEPARTMENTS[i];
        const builtinId = getBuiltinDepartmentId(def.code);
        if (existingIds.has(builtinId) || existingCodes.has(def.code)) {
          continue;
        }
        missing.push(buildDefaultDepartmentRow(def, i));
      }

      if (missing.length > 0) {
        for (const row of missing) {
          try {
            await DB.Department.create(row);
          } catch (err) {
            if (err?.code !== 11000) throw err;
          }
        }
        return await DB.Department.find({});
      }

      return existing;
    } finally {
      pendingSeedPromise = null;
    }
  })();

  return pendingSeedPromise;
}

function sortDepartments(rows = []) {
  return [...rows].sort((a, b) => {
    const orderDiff = Number(a.sortOrder ?? 100) - Number(b.sortOrder ?? 100);
    if (orderDiff !== 0) return orderDiff;
    const createdDiff = String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    if (createdDiff !== 0) return createdDiff;
    return String(a.code || '').localeCompare(String(b.code || ''));
  });
}

function invalidateDepartmentCache() {
  invalidateCachedKey('catalog:departments:', DB.Department);
}

async function listDepartments({ activeOnly = false } = {}) {
  const rows = await getOrLoadCached(
    DEPT_CACHE_KEY,
    () => ensureDefaultDepartmentsSeeded(),
    { scope: DB.Department }
  );
  const filtered = activeOnly ? rows.filter(r => r && r.isActive !== false) : rows;
  return sortDepartments(filtered);
}

async function getValidDepartmentCodes() {
  const rows = await listDepartments({ activeOnly: false });
  return rows.map(r => String(r.code || '').trim().toUpperCase()).filter(Boolean);
}

function getBuiltinDepartmentDefault(id, currentCode) {
  const match = String(id || '').match(/^dept-([a-z0-9_]+)$/i);
  const codeCandidate = match ? match[1].toUpperCase() : String(currentCode || '').toUpperCase();
  const idx = BUILTIN_DEPARTMENTS.findIndex(d => d.code === codeCandidate);
  if (idx === -1) return null;
  return buildDefaultDepartmentRow(BUILTIN_DEPARTMENTS[idx], idx);
}

function parseBoolInput(val, fallback) {
  if (val === undefined || val === null) return fallback;
  if (val === true || val === 'true' || val === 1 || val === '1') return true;
  if (val === false || val === 'false' || val === 0 || val === '0') return false;
  return fallback;
}

function validateDepartmentInput(body = {}, existing = null) {
  const codeRaw = body.code !== undefined
    ? String(body.code || '').trim().toUpperCase()
    : String(existing?.code || '').trim().toUpperCase();

  if (!codeRaw) {
    return { error: 'กรุณาระบุรหัสย่อแผนก (เช่น IT, ENG, QA2)' };
  }
  if (!/^[A-Z0-9_]{2,15}$/.test(codeRaw)) {
    return {
      error: 'รหัสย่อแผนกต้องเป็นตัวอักษรภาษาอังกฤษพิมพ์ใหญ่หรือตัวเลข 2-15 ตัว (เช่น IT, ENG, QC3)'
    };
  }

  const nameRaw = body.name !== undefined
    ? String(body.name || '').trim()
    : String(existing?.name || '').trim();
  if (!nameRaw) {
    return { error: 'กรุณาระบุชื่อแผนก' };
  }
  if (nameRaw.length > 150) {
    return { error: 'ชื่อแผนกต้องไม่เกิน 150 ตัวอักษร' };
  }

  const rawShort = body.shortName !== undefined
    ? String(body.shortName || '').trim()
    : String(existing?.shortName || '').trim();
  const shortName = (rawShort || nameRaw).slice(0, 100);
  const isActive = parseBoolInput(body.isActive, existing ? existing.isActive !== false : true);

  return {
    data: {
      code: codeRaw,
      name: nameRaw,
      shortName,
      isActive
    }
  };
}

module.exports = {
  BUILTIN_DEPARTMENTS,
  getBuiltinDepartmentId,
  buildDefaultDepartmentRow,
  ensureDefaultDepartmentsSeeded,
  invalidateDepartmentCache,
  listDepartments,
  getValidDepartmentCodes,
  getBuiltinDepartmentDefault,
  validateDepartmentInput
};
