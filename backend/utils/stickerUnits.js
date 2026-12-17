/**
 * Sub-unit mapping helpers for sticker requests & dashboard tracking.
 * - PD splits into PD1 and PD2
 * - QAQC splits into QA, QC1, and QC2
 * - Other departments stay as single unit ('')
 */

function normalizeSubUnit(subUnit) {
  return String(subUnit || '').trim().toUpperCase();
}

function normalizeDeptCode(dept) {
  return String(dept || '').trim().toUpperCase();
}

function isSubUnitRequiredDepartment(department) {
  const dept = normalizeDeptCode(department);
  return dept === 'PD' || dept === 'QAQC';
}

function resolveEquipmentStickerSubUnit(eq) {
  if (!eq) return '';
  const dept = normalizeDeptCode(eq.department);
  const subDept = normalizeSubUnit(eq.subDepartment);
  const zone = normalizeSubUnit(eq.workZone);

  if (dept === 'PD') {
    if (subDept === 'PD1' || subDept === 'PD2') return subDept;
    return 'PD_OTHER';
  }
  if (dept === 'QAQC') {
    if (subDept === 'QA') return 'QA';
    if (subDept === 'QC' && (zone === 'QC1' || zone === 'QC2')) return zone;
    if (subDept === 'QC1' || subDept === 'QC2') return subDept;
    return 'QAQC_OTHER';
  }
  return '';
}

function equipmentMatchesStickerUnit(eq, department, subUnit = '') {
  if (!eq) return false;
  const targetDept = normalizeDeptCode(department);
  const eqDept = normalizeDeptCode(eq.department);
  if (eqDept !== targetDept) return false;

  const targetUnit = normalizeSubUnit(subUnit);
  if (!isSubUnitRequiredDepartment(targetDept)) {
    return targetUnit === '' || resolveEquipmentStickerSubUnit(eq) === targetUnit;
  }
  if (!targetUnit) return true;
  return resolveEquipmentStickerSubUnit(eq) === targetUnit;
}

function getDepartmentStickerUnits(department, deptEquipments = [], deptShortName = '') {
  const dept = normalizeDeptCode(department);
  const active = (deptEquipments || []).filter(e => e && e.isActive !== false);

  if (dept === 'PD') {
    const units = [
      { department: 'PD', subUnit: 'PD1', label: 'PD1', fullLabel: 'ฝ่ายผลิต 1 (PD1)' },
      { department: 'PD', subUnit: 'PD2', label: 'PD2', fullLabel: 'ฝ่ายผลิต 2 (PD2)' }
    ];
    if (active.some(e => resolveEquipmentStickerSubUnit(e) === 'PD_OTHER')) {
      units.push({
        department: 'PD',
        subUnit: 'PD_OTHER',
        label: 'PD (ยังไม่ระบุกลุ่ม)',
        fullLabel: 'PD (ยังไม่ระบุ PD1 / PD2)'
      });
    }
    return units;
  }

  if (dept === 'QAQC') {
    const units = [
      { department: 'QAQC', subUnit: 'QA', label: 'QA', fullLabel: 'ประกันคุณภาพ (QA)' },
      { department: 'QAQC', subUnit: 'QC1', label: 'QC1', fullLabel: 'ควบคุมคุณภาพ 1 (QC1)' },
      { department: 'QAQC', subUnit: 'QC2', label: 'QC2', fullLabel: 'ควบคุมคุณภาพ 2 (QC2)' }
    ];
    if (active.some(e => resolveEquipmentStickerSubUnit(e) === 'QAQC_OTHER')) {
      units.push({
        department: 'QAQC',
        subUnit: 'QAQC_OTHER',
        label: 'QAQC (ยังไม่ระบุกลุ่ม)',
        fullLabel: 'QAQC (ยังไม่ระบุ QA / QC1 / QC2)'
      });
    }
    return units;
  }

  return [
    {
      department: dept,
      subUnit: '',
      label: dept,
      fullLabel: deptShortName || dept
    }
  ];
}

function getAllowedSubUnitsForDepartment(department) {
  const dept = normalizeDeptCode(department);
  if (dept === 'PD') return ['PD1', 'PD2', 'PD_OTHER'];
  if (dept === 'QAQC') return ['QA', 'QC1', 'QC2', 'QAQC_OTHER'];
  return [''];
}

function formatStickerUnitDisplay(department, subUnit = '') {
  const dept = normalizeDeptCode(department);
  const unit = normalizeSubUnit(subUnit);
  if (!unit) return dept;
  if (unit === 'PD_OTHER') return `${dept} (ยังไม่ระบุกลุ่ม)`;
  if (unit === 'QAQC_OTHER') return `${dept} (ยังไม่ระบุกลุ่ม)`;
  return `${dept} · ${unit}`;
}

function buildStickerKey(department, subUnit = '') {
  return `${normalizeDeptCode(department)}::${normalizeSubUnit(subUnit)}`;
}

module.exports = {
  normalizeSubUnit,
  isSubUnitRequiredDepartment,
  resolveEquipmentStickerSubUnit,
  equipmentMatchesStickerUnit,
  getDepartmentStickerUnits,
  getAllowedSubUnitsForDepartment,
  formatStickerUnitDisplay,
  buildStickerKey
};
