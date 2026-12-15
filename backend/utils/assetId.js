/**
 * Equipment Asset ID Validation, Formatting & Gap-Filling Helpers
 * Format: <DEPT>-<NUMBER> (e.g. HR-001, PD-012, QAQC-001)
 * When creating a new equipment for a department, missing sequential numbers
 * from deleted equipments (e.g. HR-008 deleted while HR-032 exists) are reused
 * from lowest to highest before allocating a new higher number.
 */

const VALID_DEPARTMENTS = ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'];

function normalizeDepartment(department) {
  return String(department || '').trim().toUpperCase();
}

function normalizeAssetId(assetId) {
  return String(assetId || '').trim().toUpperCase();
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDepartmentAssetNumber(assetId, department) {
  const dept = normalizeDepartment(department);
  const normId = normalizeAssetId(assetId);
  if (!dept || !normId) return null;

  const match = normId.match(new RegExp(`^${escapeRegExp(dept)}-(\\d+)$`));
  if (!match || match[1].length < 3) return null;

  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num >= 1 ? num : null;
}

function resolveValidDepartments(validDepartments) {
  if (Array.isArray(validDepartments) && validDepartments.length > 0) {
    return validDepartments.map(normalizeDepartment).filter(Boolean);
  }
  return VALID_DEPARTMENTS;
}

function validateAssetIdFormat(assetId, department, validDepartments = VALID_DEPARTMENTS) {
  const dept = normalizeDepartment(department);
  const normId = normalizeAssetId(assetId);
  const allowedDepts = resolveValidDepartments(validDepartments);

  if (!allowedDepts.includes(dept)) {
    return {
      valid: false,
      normalizedAssetId: normId,
      message: `แผนกไม่ถูกต้อง กรุณาเลือกแผนกในระบบ (${allowedDepts.join(', ')})`
    };
  }

  if (!normId) {
    return {
      valid: false,
      normalizedAssetId: '',
      message: `กรุณาระบุรหัสอุปกรณ์ เช่น ${dept}-001`
    };
  }

  const match = normId.match(new RegExp(`^${escapeRegExp(dept)}-(\\d+)$`));
  if (!match) {
    return {
      valid: false,
      normalizedAssetId: normId,
      message: `รหัสอุปกรณ์ต้องขึ้นต้นด้วยชื่อย่อแผนก "${dept}-" ตามด้วยตัวเลข เช่น ${dept}-001`
    };
  }

  if (match[1].length < 3) {
    return {
      valid: false,
      normalizedAssetId: normId,
      message: `ตัวเลขหลัง "${dept}-" ต้องมีอย่างน้อย 3 หลัก เช่น ${dept}-001`
    };
  }

  const num = parseInt(match[1], 10);
  if (!Number.isFinite(num) || num < 1) {
    return {
      valid: false,
      normalizedAssetId: normId,
      message: `หมายเลขรหัสอุปกรณ์ต้องเริ่มตั้งแต่ ${dept}-001 ขึ้นไป`
    };
  }

  return {
    valid: true,
    normalizedAssetId: `${dept}-${match[1]}`,
    number: num,
    message: 'รูปแบบรหัสอุปกรณ์ถูกต้อง'
  };
}

function computeNextAvailableAssetId(equipments = [], department, excludeId = null) {
  const dept = normalizeDepartment(department);
  const usedNumbers = new Set();
  let maxNumber = 0;

  for (const eq of equipments) {
    if (!eq || eq.isActive === false) continue;
    if (excludeId && String(eq._id || eq.id) === String(excludeId)) continue;
    if (normalizeDepartment(eq.department) !== dept) continue;
    const num = parseDepartmentAssetNumber(eq.assetId, dept);
    if (num !== null) {
      usedNumbers.add(num);
      if (num > maxNumber) maxNumber = num;
    }
  }

  let nextNumber = 1;
  while (usedNumbers.has(nextNumber)) {
    nextNumber++;
  }

  const missingNumbers = [];
  for (let i = 1; i <= maxNumber; i++) {
    if (!usedNumbers.has(i)) missingNumbers.push(i);
  }

  const nextAssetId = `${dept}-${String(nextNumber).padStart(3, '0')}`;
  return {
    nextAssetId,
    nextNumber,
    maxNumber,
    hasGap: missingNumbers.length > 0,
    missingAssetIds: missingNumbers.map(n => `${dept}-${String(n).padStart(3, '0')}`)
  };
}

/**
 * Evaluate whether a candidate assetId can be used for a department,
 * returning format check, availability, gap-fill suggestion, and user-facing message.
 */
function checkEquipmentAssetId(equipments = [], { department, assetId, excludeId = null, validDepartments = null } = {}) {
  const dept = normalizeDepartment(department);
  const allowedDepts = resolveValidDepartments(validDepartments);
  if (!allowedDepts.includes(dept)) {
    return {
      department: dept,
      assetId: normalizeAssetId(assetId),
      suggestedAssetId: '',
      validFormat: false,
      available: false,
      canCreate: false,
      isDuplicate: false,
      hasGap: false,
      hasEarlierGap: false,
      missingAssetIds: [],
      message: `แผนกไม่ถูกต้อง กรุณาเลือกแผนกในระบบ (${allowedDepts.join(', ')})`
    };
  }

  const { nextAssetId, nextNumber, hasGap, missingAssetIds } = computeNextAvailableAssetId(equipments, dept, excludeId);
  const rawInput = normalizeAssetId(assetId);

  if (!rawInput) {
    return {
      department: dept,
      assetId: nextAssetId,
      suggestedAssetId: nextAssetId,
      validFormat: true,
      available: true,
      canCreate: true,
      isDuplicate: false,
      hasGap,
      hasEarlierGap: false,
      missingAssetIds,
      message: hasGap
        ? `แนะนำรหัส ${nextAssetId} เพื่อแทนรหัสอุปกรณ์ที่ขาดหายจากลำดับ`
        : `แนะนำรหัสอุปกรณ์ถัดไป: ${nextAssetId}`
    };
  }

  const formatCheck = validateAssetIdFormat(rawInput, dept, allowedDepts);
  if (!formatCheck.valid) {
    return {
      department: dept,
      assetId: formatCheck.normalizedAssetId,
      suggestedAssetId: nextAssetId,
      validFormat: false,
      available: false,
      canCreate: false,
      isDuplicate: false,
      hasGap,
      hasEarlierGap: false,
      missingAssetIds,
      message: formatCheck.message
    };
  }

  const normId = formatCheck.normalizedAssetId;
  const activeDuplicate = equipments.some(
    eq =>
      eq &&
      eq.isActive !== false &&
      (!excludeId || String(eq._id || eq.id) !== String(excludeId)) &&
      normalizeAssetId(eq.assetId) === normId
  );

  if (activeDuplicate) {
    return {
      department: dept,
      assetId: normId,
      suggestedAssetId: nextAssetId,
      validFormat: true,
      available: false,
      canCreate: false,
      isDuplicate: true,
      hasGap,
      hasEarlierGap: false,
      missingAssetIds,
      message: `รหัสอุปกรณ์ ${normId} มีในระบบแล้ว (รหัสว่างที่แนะนำ: ${nextAssetId})`
    };
  }

  if (formatCheck.number > nextNumber) {
    return {
      department: dept,
      assetId: normId,
      suggestedAssetId: nextAssetId,
      validFormat: true,
      available: true,
      canCreate: false,
      isDuplicate: false,
      hasGap: true,
      hasEarlierGap: true,
      missingAssetIds,
      message: `พบรหัสอุปกรณ์ที่ขาดหายก่อนหน้าคือ ${nextAssetId} ต้องใช้รหัส ${nextAssetId} แทนตัวที่ขาดหายก่อน`
    };
  }

  return {
    department: dept,
    assetId: normId,
    suggestedAssetId: nextAssetId,
    validFormat: true,
    available: true,
    canCreate: true,
    isDuplicate: false,
    hasGap,
    hasEarlierGap: false,
    missingAssetIds,
    message: hasGap
      ? `รหัส ${normId} สามารถใช้งานได้ (แทนรหัสที่ขาดหายจากลำดับ)`
      : `รหัส ${normId} สามารถใช้งานได้`
  };
}

function buildArchivedAssetId(assetId, id) {
  const cleanId = String(id || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || String(Date.now()).slice(-8);
  const suffix = `__del_${cleanId}`;
  const base = String(assetId || 'DEL').slice(0, 50 - suffix.length);
  return `${base}${suffix}`;
}

module.exports = {
  VALID_DEPARTMENTS,
  normalizeDepartment,
  normalizeAssetId,
  parseDepartmentAssetNumber,
  validateAssetIdFormat,
  computeNextAvailableAssetId,
  checkEquipmentAssetId,
  buildArchivedAssetId
};
