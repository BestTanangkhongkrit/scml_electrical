/**
 * Helpers for PD sub-unit hierarchy (PD1 / PD2 + Mixing / Packing),
 * QAQC sub-unit hierarchy (QA [no split] / QC -> QC1 / QC2),
 * and daily-to-monthly inspection rollup (specifically Cranes & Hoists).
 */

const { equipmentMatchesStickerUnit, normalizeSubUnit } = require('./stickerUnits');

const VALID_PD_SUB_DEPARTMENTS = ['PD1', 'PD2'];
const VALID_WORK_ZONES = ['Mixing', 'Packing'];
const VALID_QAQC_SUB_DEPARTMENTS = ['QA', 'QC'];
const VALID_QC_WORK_ZONES = ['QC1', 'QC2'];
const DAILY_EQUIPMENT_TYPES = ['เครนและรอก'];

function normalizeSubDepartment(value, department) {
  const dept = String(department || '').trim().toUpperCase();
  const norm = String(value || '').trim().toUpperCase();
  if (dept === 'PD') {
    return VALID_PD_SUB_DEPARTMENTS.includes(norm) ? norm : '';
  }
  if (dept === 'QAQC') {
    return VALID_QAQC_SUB_DEPARTMENTS.includes(norm) ? norm : '';
  }
  return '';
}

function normalizeWorkZone(value, department, type, subDepartment) {
  const dept = String(department || '').trim().toUpperCase();
  if (dept === 'PD') {
    // Cranes & Hoists in PD belong to Mixing zone per factory layout
    if (isDailyInspectionEquipment({ type })) return 'Mixing';
    const raw = String(value || '').trim().toLowerCase();
    if (raw === 'mixing') return 'Mixing';
    if (raw === 'packing') return 'Packing';
    return '';
  }
  if (dept === 'QAQC') {
    // QA has no sub-split; only QC splits into QC1 / QC2
    if (subDepartment !== undefined && normalizeSubDepartment(subDepartment, 'QAQC') !== 'QC') {
      return '';
    }
    const norm = String(value || '').trim().toUpperCase();
    return VALID_QC_WORK_ZONES.includes(norm) ? norm : '';
  }
  return '';
}

function normalizePdFields({ department, type, subDepartment, workZone } = {}) {
  const sub = normalizeSubDepartment(subDepartment, department);
  return {
    subDepartment: sub,
    workZone: normalizeWorkZone(workZone, department, type, sub)
  };
}

function resolveDailyTypeSet(dailyTypes) {
  if (!dailyTypes) return null;
  if (dailyTypes instanceof Set) return dailyTypes;
  if (Array.isArray(dailyTypes)) {
    return new Set(dailyTypes.map(t => String(t || '').trim()).filter(Boolean));
  }
  return null;
}

function isDailyInspectionEquipment(eq, dailyTypes = null) {
  if (!eq) return false;
  const type = String(eq.type || eq.equipmentCategory || '').trim();
  const customSet = resolveDailyTypeSet(dailyTypes);
  if (customSet) {
    return customSet.has(type) || eq.inspectionFrequency === 'daily';
  }
  return DAILY_EQUIPMENT_TYPES.includes(type) || eq.inspectionFrequency === 'daily';
}

function getBangkokDateString(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function normalizeInspectionDate(input, fallbackTimestamp = new Date()) {
  const trimmed = String(input || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return getBangkokDateString(fallbackTimestamp);
}

function resolveInspectionDate(insp) {
  if (!insp) return '';
  const explicit = String(insp.inspectionDate || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(explicit)) return explicit;
  return getBangkokDateString(insp.submittedAt || insp.createdAt);
}

function getEquipRefId(insp) {
  if (!insp || !insp.equipment) return '';
  if (typeof insp.equipment === 'object') {
    return String(insp.equipment._id || insp.equipment.id || '');
  }
  return String(insp.equipment);
}

function parseTimestampMs(value) {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? 0 : ms;
}

/**
 * Latest activity timestamp for an inspection:
 * reflects original submission, latest Admin edit, or latest repair completion.
 */
function getInspectionActivityTimestamp(insp) {
  if (!insp) return 0;
  let maxMs = Math.max(
    parseTimestampMs(insp.submittedAt),
    parseTimestampMs(insp.createdAt),
    parseTimestampMs(insp.repairedAt)
  );
  if (Array.isArray(insp.editHistory)) {
    for (const entry of insp.editHistory) {
      const editMs = parseTimestampMs(entry?.editedAt);
      if (editMs > maxMs) maxMs = editMs;
    }
  }
  return maxMs;
}

function compareInspectionActivity(a, b) {
  const actA = getInspectionActivityTimestamp(a);
  const actB = getInspectionActivityTimestamp(b);
  if (actA !== actB) return actA < actB ? -1 : 1;

  const dateA = resolveInspectionDate(a);
  const dateB = resolveInspectionDate(b);
  if (dateA !== dateB) return dateA < dateB ? -1 : 1;

  const subA = String(a?.submittedAt || a?.createdAt || '');
  const subB = String(b?.submittedAt || b?.createdAt || '');
  if (subA !== subB) return subA < subB ? -1 : 1;

  const idA = String(a?._id || a?.id || '');
  const idB = String(b?._id || b?.id || '');
  return idA < idB ? -1 : idA > idB ? 1 : 0;
}

function getDaysInMonth(month) {
  const match = String(month || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return 31;
  const year = Number(match[1]);
  const mon = Number(match[2]);
  return new Date(Date.UTC(year, mon, 0)).getUTCDate();
}

/**
 * Summarize equipment inspection completion & pass/fail rollup for a month.
 * Ensures each active machine (including daily-inspected cranes) counts once
 * using its latest inspection or latest Admin edit/repair in that month.
 */
function summarizeEquipmentsForMonth(equipments = [], monthInspections = [], dailyTypes = null) {
  const active = equipments.filter(eq => eq && eq.isActive !== false && !eq.isSuspended);
  const suspended = equipments.filter(eq => eq && eq.isActive !== false && Boolean(eq.isSuspended));

  const byEquipId = new Map();
  for (const insp of monthInspections) {
    const eqId = getEquipRefId(insp);
    if (!eqId) continue;
    if (!byEquipId.has(eqId)) byEquipId.set(eqId, []);
    byEquipId.get(eqId).push(insp);
  }

  let inspected = 0;
  let passed = 0;
  let failed = 0;
  let daysInspectedTotal = 0;
  const perEquipment = [];

  for (const eq of active) {
    const eqId = String(eq._id || eq.id || '');
    const logs = (byEquipId.get(eqId) || []).slice().sort(compareInspectionActivity);

    // Group daily entries by dateKey using chronological + activity order within each day
    const logsByDate = new Map();
    for (const log of logs) {
      const dateKey = resolveInspectionDate(log);
      if (!dateKey) continue;
      if (!logsByDate.has(dateKey)) logsByDate.set(dateKey, []);
      logsByDate.get(dateKey).push(log);
    }

    const dailyByDate = {};
    for (const dateKey of [...logsByDate.keys()].sort()) {
      const dayLogs = logsByDate.get(dateKey).slice().sort(compareInspectionActivity);
      const latestDayLog = dayLogs[dayLogs.length - 1];
      const isRepaired = latestDayLog.repairStatus === 'repaired';
      const dayStatus = isRepaired ? 'repaired' : (latestDayLog.overallResult === 'fail' ? 'fail' : 'pass');
      dailyByDate[dateKey] = {
        date: dateKey,
        status: dayStatus,
        overallResult: latestDayLog.overallResult,
        hasDefect: Boolean(latestDayLog.hasDefect),
        repairStatus: latestDayLog.repairStatus || 'none',
        count: dayLogs.length,
        latestInspectionId: latestDayLog._id || latestDayLog.id,
        inspectorName: latestDayLog.inspectorName || ''
      };
    }

    const isDaily = isDailyInspectionEquipment(eq, dailyTypes);
    const daysInspected = Object.keys(dailyByDate).length;
    daysInspectedTotal += daysInspected;

    const latestDesc = logs.length > 0 ? logs[logs.length - 1] : null;
    let monthlyResult = 'pending';
    let unresolvedDefects = 0;
    if (latestDesc) {
      monthlyResult = latestDesc.overallResult === 'fail' ? 'fail' : 'pass';
      if (latestDesc.overallResult === 'fail' && latestDesc.repairStatus !== 'repaired') {
        unresolvedDefects = 1;
      }
      inspected++;
      if (monthlyResult === 'pass') passed++;
      else failed++;
    }

    const alreadyStickerIssued = logs.some(l => Boolean(l.stickerIssued));
    const representativePassedInspection =
      monthlyResult === 'pass' ? latestDesc : null;
    const unissuedPassIds =
      monthlyResult === 'pass' && latestDesc && !alreadyStickerIssued
        ? [latestDesc._id || latestDesc.id]
        : [];

    perEquipment.push({
      equipment: eq,
      equipmentId: eqId,
      isDaily,
      logsCount: logs.length,
      daysInspected,
      dailyPassCount: Object.values(dailyByDate).filter(d => d.status === 'pass' || d.status === 'repaired').length,
      dailyFailCount: Object.values(dailyByDate).filter(d => d.status === 'fail').length,
      unresolvedDefects,
      monthlyResult,
      latestInspection: latestDesc,
      dailyByDate,
      representativePassedInspection,
      unissuedPassIds
    });
  }

  // Reflect latest inspection / latest edit per active (non-deleted) equipment for Dashboard defects
  const latestByNonDeleted = [];
  const activeIdSet = new Set(active.map(e => String(e._id || e.id || '')));
  for (const p of perEquipment) {
    if (p.latestInspection) latestByNonDeleted.push(p.latestInspection);
  }
  for (const eq of suspended) {
    const eqId = String(eq._id || eq.id || '');
    if (!eqId || activeIdSet.has(eqId)) continue;
    const eqLogs = (byEquipId.get(eqId) || []).slice().sort(compareInspectionActivity);
    if (eqLogs.length > 0) latestByNonDeleted.push(eqLogs[eqLogs.length - 1]);
  }

  const totalEquipment = active.length;
  const defects = latestByNonDeleted.filter(i => Boolean(i.hasDefect)).length;
  const pendingDefects = latestByNonDeleted.filter(
    i => Boolean(i.hasDefect) && i.repairStatus !== 'repaired'
  ).length;

  return {
    totalEquipment,
    suspendedCount: suspended.length,
    inspected,
    passed,
    failed,
    pending: Math.max(0, totalEquipment - inspected),
    defects,
    pendingDefects,
    daysInspectedTotal,
    completionRate: totalEquipment > 0 ? Math.round((inspected / totalEquipment) * 100) : 0,
    perEquipment
  };
}

/**
 * Return the latest inspection (or latest edited/repaired inspection) per equipment ID.
 */
function pickLatestInspectionsByEquipment(inspections = []) {
  const byEq = new Map();
  for (const insp of inspections) {
    const eqId = getEquipRefId(insp);
    if (!eqId) continue;
    const prev = byEq.get(eqId);
    if (!prev || compareInspectionActivity(prev, insp) < 0) {
      byEq.set(eqId, insp);
    }
  }
  return [...byEq.values()].sort((a, b) => compareInspectionActivity(b, a));
}

function summarizeSlice(equipments, monthInspections, dailyTypes = null) {
  const eqIds = new Set(equipments.map(e => String(e._id || e.id || '')));
  const scopedInsps = monthInspections.filter(i => eqIds.has(getEquipRefId(i)));
  const res = summarizeEquipmentsForMonth(equipments, scopedInsps, dailyTypes);
  return {
    totalEquipment: res.totalEquipment,
    suspendedCount: res.suspendedCount,
    inspected: res.inspected,
    passed: res.passed,
    failed: res.failed,
    pending: res.pending,
    defects: res.defects,
    pendingDefects: res.pendingDefects,
    daysInspectedTotal: res.daysInspectedTotal,
    completionRate: res.completionRate
  };
}

/**
 * Determine whether a StickerRecord still corresponds to at least one active
 * (non-deleted) equipment inspection in that month.
 */
function isStickerRecordActive(record, activeEquipments = [], monthInspections = []) {
  if (!record) return false;
  const recSubUnit = normalizeSubUnit(record.subUnit);
  const activeIds = new Set(
    activeEquipments
      .filter(e => {
        if (!e || e.isActive === false) return false;
        if (recSubUnit) {
          return equipmentMatchesStickerUnit(e, record.department, recSubUnit);
        }
        return true;
      })
      .map(e => String(e._id || e.id || ''))
      .filter(Boolean)
  );
  if (activeIds.size === 0) return false;

  const activeInspIds = new Set(
    monthInspections
      .filter(i => activeIds.has(getEquipRefId(i)))
      .map(i => String(i._id || i.id || ''))
      .filter(Boolean)
  );

  const refs = Array.isArray(record.inspections) ? record.inspections.map(id => String(id)) : [];
  if (refs.length > 0) {
    return refs.some(id => activeInspIds.has(id));
  }
  return activeInspIds.size > 0;
}

/**
 * Build PD1 / PD2 x (Mixing / Packing / Crane) breakdown for Dashboard.
 */
function buildPdBreakdown(pdEquipments = [], pdMonthInspections = [], dailyTypes = null) {
  const buildLine = (lineCode, label) => {
    const lineEqs = pdEquipments.filter(
      e => e && e.isActive !== false && normalizeSubDepartment(e.subDepartment, 'PD') === lineCode
    );
    const craneEqs = lineEqs.filter(e => isDailyInspectionEquipment(e, dailyTypes));
    const mixingEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e, dailyTypes) && normalizeWorkZone(e.workZone, 'PD', e.type) === 'Mixing'
    );
    const packingEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e, dailyTypes) && normalizeWorkZone(e.workZone, 'PD', e.type) === 'Packing'
    );
    const otherEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e, dailyTypes) && !normalizeWorkZone(e.workZone, 'PD', e.type)
    );

    return {
      subDepartment: lineCode,
      label,
      ...summarizeSlice(lineEqs, pdMonthInspections, dailyTypes),
      groups: {
        mixing: { label: `${lineCode} ฝั่ง Mixing`, frequency: 'monthly', ...summarizeSlice(mixingEqs, pdMonthInspections, dailyTypes) },
        packing: { label: `${lineCode} ฝั่ง Packing`, frequency: 'monthly', ...summarizeSlice(packingEqs, pdMonthInspections, dailyTypes) },
        crane: { label: `${lineCode} เครนและรอก (Mixing)`, frequency: 'daily', ...summarizeSlice(craneEqs, pdMonthInspections, dailyTypes) },
        unassignedZone: { label: `${lineCode} ยังไม่ระบุฝั่ง`, frequency: 'monthly', ...summarizeSlice(otherEqs, pdMonthInspections, dailyTypes) }
      }
    };
  };

  const unassignedEqs = pdEquipments.filter(
    e => e && e.isActive !== false && !normalizeSubDepartment(e.subDepartment, 'PD')
  );

  return {
    PD1: buildLine('PD1', 'ฝ่ายผลิต 1 (PD1)'),
    PD2: buildLine('PD2', 'ฝ่ายผลิต 2 (PD2)'),
    unassigned: summarizeSlice(unassignedEqs, pdMonthInspections, dailyTypes)
  };
}

/**
 * Build QA / QC (QC1 / QC2) breakdown for Dashboard.
 * QA has no sub-split, whereas QC is split into QC1 and QC2.
 */
function buildQaqcBreakdown(qaqcEquipments = [], qaqcMonthInspections = [], dailyTypes = null) {
  const activeEqs = qaqcEquipments.filter(e => e && e.isActive !== false);
  const qaEqs = activeEqs.filter(e => normalizeSubDepartment(e.subDepartment, 'QAQC') === 'QA');
  const qcEqs = activeEqs.filter(e => normalizeSubDepartment(e.subDepartment, 'QAQC') === 'QC');
  const qc1Eqs = qcEqs.filter(e => normalizeWorkZone(e.workZone, 'QAQC', e.type, 'QC') === 'QC1');
  const qc2Eqs = qcEqs.filter(e => normalizeWorkZone(e.workZone, 'QAQC', e.type, 'QC') === 'QC2');
  const qcUnassignedEqs = qcEqs.filter(e => !normalizeWorkZone(e.workZone, 'QAQC', e.type, 'QC'));
  const unassignedEqs = activeEqs.filter(e => !normalizeSubDepartment(e.subDepartment, 'QAQC'));

  return {
    QA: {
      subDepartment: 'QA',
      label: 'ฝ่ายประกันคุณภาพ (QA)',
      ...summarizeSlice(qaEqs, qaqcMonthInspections, dailyTypes)
    },
    QC: {
      subDepartment: 'QC',
      label: 'ฝ่ายควบคุมคุณภาพ (QC)',
      ...summarizeSlice(qcEqs, qaqcMonthInspections, dailyTypes),
      groups: {
        QC1: { label: 'QC1', frequency: 'monthly', ...summarizeSlice(qc1Eqs, qaqcMonthInspections, dailyTypes) },
        QC2: { label: 'QC2', frequency: 'monthly', ...summarizeSlice(qc2Eqs, qaqcMonthInspections, dailyTypes) },
        unassignedZone: { label: 'QC ยังไม่ระบุกลุ่ม (QC1 / QC2)', frequency: 'monthly', ...summarizeSlice(qcUnassignedEqs, qaqcMonthInspections, dailyTypes) }
      }
    },
    unassigned: summarizeSlice(unassignedEqs, qaqcMonthInspections, dailyTypes)
  };
}

/**
 * Build daily-to-monthly calendar summary rows for daily-inspected equipment (Cranes & Hoists or Admin-configured daily types).
 */
function buildDailyMonthlyMatrix(equipments = [], monthInspections = [], month, dailyTypes = null) {
  const dailyEquipments = equipments
    .filter(e => e && e.isActive !== false && isDailyInspectionEquipment(e, dailyTypes))
    .slice()
    .sort((a, b) => {
      const cmpDept = String(a.department || '').localeCompare(String(b.department || ''));
      if (cmpDept !== 0) return cmpDept;
      const cmpSub = String(a.subDepartment || 'ZZZ').localeCompare(String(b.subDepartment || 'ZZZ'));
      if (cmpSub !== 0) return cmpSub;
      return String(a.assetId || '').localeCompare(String(b.assetId || ''));
    });

  const activeDaily = dailyEquipments.filter(e => !e.isSuspended);
  const suspendedDaily = dailyEquipments.filter(e => Boolean(e.isSuspended));

  const activeSummary = summarizeEquipmentsForMonth(activeDaily, monthInspections, dailyTypes);
  const daysInMonth = getDaysInMonth(month);

  const activeRows = activeSummary.perEquipment.map(item => {
    const eq = item.equipment;
    return {
      equipmentId: item.equipmentId,
      assetId: eq.assetId,
      name: eq.name,
      type: eq.type,
      department: eq.department,
      subDepartment: eq.subDepartment || '',
      workZone: eq.workZone || (eq.department === 'PD' ? 'Mixing' : ''),
      location: eq.location || '',
      responsibleArea: eq.responsibleArea || '',
      responsiblePerson: eq.responsiblePerson || '',
      isSuspended: false,
      daysInspected: item.daysInspected,
      dailyPassCount: item.dailyPassCount,
      dailyFailCount: item.dailyFailCount,
      unresolvedDefects: item.unresolvedDefects,
      monthlyStatus: item.monthlyResult,
      latestDate: item.latestInspection ? resolveInspectionDate(item.latestInspection) : '',
      latestSubmittedAt: item.latestInspection?.submittedAt || '',
      dailyByDate: item.dailyByDate
    };
  });

  const suspendedRows = suspendedDaily.map(eq => ({
    equipmentId: String(eq._id || eq.id || ''),
    assetId: eq.assetId,
    name: eq.name,
    type: eq.type,
    department: eq.department,
    subDepartment: eq.subDepartment || '',
    workZone: eq.workZone || (eq.department === 'PD' ? 'Mixing' : ''),
    location: eq.location || '',
    responsibleArea: eq.responsibleArea || '',
    responsiblePerson: eq.responsiblePerson || '',
    isSuspended: true,
    suspendedReason: eq.suspendedReason || '',
    daysInspected: 0,
    dailyPassCount: 0,
    dailyFailCount: 0,
    unresolvedDefects: 0,
    monthlyStatus: 'suspended',
    latestDate: '',
    latestSubmittedAt: '',
    dailyByDate: {}
  }));

  return {
    month,
    daysInMonth,
    summary: {
      totalEquipment: activeSummary.totalEquipment,
      suspendedCount: suspendedDaily.length,
      inspected: activeSummary.inspected,
      passed: activeSummary.passed,
      failed: activeSummary.failed,
      pending: activeSummary.pending,
      completionRate: activeSummary.completionRate,
      daysInspectedTotal: activeSummary.daysInspectedTotal
    },
    items: [...activeRows, ...suspendedRows]
  };
}

function countPassedNoDefect(perEquipment = []) {
  return (Array.isArray(perEquipment) ? perEquipment : []).filter(
    item => item.monthlyResult === 'pass' && !item.latestInspection?.hasDefect
  ).length;
}

/**
 * Determine true sticker status for a unit:
 * Returns 'affixed' only when 100% of active non-suspended equipment in the unit passed
 * AND the approved/affixed sticker batch covers either totalEquipment or all remaining unissued equipment.
 * Otherwise downgrades stale/partial 'affixed' records to 'partial_affixed'.
 */
function resolveUnitStickerStatus(record, rollup) {
  if (!record) return 'not_requested';
  const status = String(record.status || '').trim();
  const totalEquip = Number(rollup?.totalEquipment || 0);
  const allPassed100 =
    totalEquip > 0 &&
    Number(rollup?.passed || 0) === totalEquip &&
    Number(rollup?.failed || 0) === 0 &&
    Number(rollup?.pending || 0) === 0;
  const approvedQty = Number(record.quantityApproved || 0);
  const requestedQty = Number(record.quantityRequested || 0);
  const effectiveQty = approvedQty > 0 ? approvedQty : requestedQty;
  const unissuedCount = Array.isArray(rollup?.perEquipment)
    ? rollup.perEquipment.filter(item => item.monthlyResult === 'pass' && item.unissuedPassIds.length > 0).length
    : Math.max(0, totalEquip - effectiveQty);
  const recordLinkedCount = Array.isArray(record.inspections) ? record.inspections.length : 0;

  if (status === 'affixed') {
    const coversAllByCount = allPassed100 && effectiveQty >= totalEquip;
    const coversRemainderComplete =
      allPassed100 &&
      recordLinkedCount > 0 &&
      requestedQty > 0 &&
      effectiveQty >= requestedQty &&
      unissuedCount === 0;
    if (coversAllByCount || coversRemainderComplete) {
      return 'affixed';
    }
    return 'partial_affixed';
  }
  return status || 'not_requested';
}

module.exports = {
  VALID_PD_SUB_DEPARTMENTS,
  VALID_WORK_ZONES,
  VALID_QAQC_SUB_DEPARTMENTS,
  VALID_QC_WORK_ZONES,
  DAILY_EQUIPMENT_TYPES,
  normalizeSubDepartment,
  normalizeWorkZone,
  normalizePdFields,
  isDailyInspectionEquipment,
  getBangkokDateString,
  normalizeInspectionDate,
  resolveInspectionDate,
  getDaysInMonth,
  getInspectionActivityTimestamp,
  compareInspectionActivity,
  pickLatestInspectionsByEquipment,
  summarizeEquipmentsForMonth,
  buildPdBreakdown,
  buildQaqcBreakdown,
  buildDailyMonthlyMatrix,
  isStickerRecordActive,
  countPassedNoDefect,
  resolveUnitStickerStatus
};
