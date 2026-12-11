/**
 * Helpers for PD sub-unit hierarchy (PD1 / PD2 + Mixing / Packing),
 * QAQC sub-unit hierarchy (QA [no split] / QC -> QC1 / QC2),
 * and daily-to-monthly inspection rollup (specifically Cranes & Hoists).
 */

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

function isDailyInspectionEquipment(eq) {
  if (!eq) return false;
  return DAILY_EQUIPMENT_TYPES.includes(String(eq.type || '').trim()) || eq.inspectionFrequency === 'daily';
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
 * toward monthly inspected/passed/failed/pending KPIs and sticker eligibility.
 */
function summarizeEquipmentsForMonth(equipments = [], monthInspections = []) {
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
    const logs = (byEquipId.get(eqId) || []).slice().sort((a, b) => {
      const dateA = resolveInspectionDate(a);
      const dateB = resolveInspectionDate(b);
      if (dateA !== dateB) return dateA < dateB ? -1 : 1;
      const subA = String(a.submittedAt || a.createdAt || '');
      const subB = String(b.submittedAt || b.createdAt || '');
      return subA < subB ? -1 : subA > subB ? 1 : 0;
    });

    const isDaily = isDailyInspectionEquipment(eq);
    const dailyByDate = {};
    for (const log of logs) {
      const dateKey = resolveInspectionDate(log);
      if (!dateKey) continue;
      const isRepaired = log.repairStatus === 'repaired';
      const dayStatus = isRepaired ? 'repaired' : (log.overallResult === 'fail' ? 'fail' : 'pass');
      const prev = dailyByDate[dateKey];
      dailyByDate[dateKey] = {
        date: dateKey,
        status: dayStatus,
        overallResult: log.overallResult,
        hasDefect: Boolean(log.hasDefect),
        repairStatus: log.repairStatus || 'none',
        count: (prev?.count || 0) + 1,
        latestInspectionId: log._id || log.id,
        inspectorName: log.inspectorName || ''
      };
    }

    const uniqueDates = Object.keys(dailyByDate).sort();
    const daysInspected = uniqueDates.length;
    daysInspectedTotal += daysInspected;

    const unresolvedDefects = logs.filter(
      l => l.overallResult === 'fail' && l.repairStatus !== 'repaired'
    ).length;

    let monthlyResult = 'pending';
    if (logs.length > 0) {
      monthlyResult = unresolvedDefects > 0 ? 'fail' : 'pass';
      inspected++;
      if (monthlyResult === 'pass') passed++;
      else failed++;
    }

    const latestDesc = logs.length > 0 ? logs[logs.length - 1] : null;
    const passLogs = logs.filter(l => l.overallResult === 'pass');
    const representativePassedInspection =
      monthlyResult === 'pass' && passLogs.length > 0 ? passLogs[passLogs.length - 1] : null;
    const unissuedPassIds =
      monthlyResult === 'pass'
        ? passLogs.filter(l => !l.stickerIssued).map(l => l._id || l.id)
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

  const nonDeletedIds = new Set(
    equipments
      .filter(eq => eq && eq.isActive !== false)
      .map(eq => String(eq._id || eq.id || ''))
      .filter(Boolean)
  );
  const activeMonthInspections = monthInspections.filter(i => nonDeletedIds.has(getEquipRefId(i)));

  const totalEquipment = active.length;
  const defects = activeMonthInspections.filter(i => Boolean(i.hasDefect)).length;
  const pendingDefects = activeMonthInspections.filter(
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

function summarizeSlice(equipments, monthInspections) {
  const eqIds = new Set(equipments.map(e => String(e._id || e.id || '')));
  const scopedInsps = monthInspections.filter(i => eqIds.has(getEquipRefId(i)));
  const res = summarizeEquipmentsForMonth(equipments, scopedInsps);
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
  const activeIds = new Set(
    activeEquipments
      .filter(e => e && e.isActive !== false)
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
function buildPdBreakdown(pdEquipments = [], pdMonthInspections = []) {
  const buildLine = (lineCode, label) => {
    const lineEqs = pdEquipments.filter(
      e => e && e.isActive !== false && normalizeSubDepartment(e.subDepartment, 'PD') === lineCode
    );
    const craneEqs = lineEqs.filter(e => isDailyInspectionEquipment(e));
    const mixingEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e) && normalizeWorkZone(e.workZone, 'PD', e.type) === 'Mixing'
    );
    const packingEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e) && normalizeWorkZone(e.workZone, 'PD', e.type) === 'Packing'
    );
    const otherEqs = lineEqs.filter(
      e => !isDailyInspectionEquipment(e) && !normalizeWorkZone(e.workZone, 'PD', e.type)
    );

    return {
      subDepartment: lineCode,
      label,
      ...summarizeSlice(lineEqs, pdMonthInspections),
      groups: {
        mixing: { label: `${lineCode} ฝั่ง Mixing`, frequency: 'monthly', ...summarizeSlice(mixingEqs, pdMonthInspections) },
        packing: { label: `${lineCode} ฝั่ง Packing`, frequency: 'monthly', ...summarizeSlice(packingEqs, pdMonthInspections) },
        crane: { label: `${lineCode} เครนและรอก (Mixing)`, frequency: 'daily', ...summarizeSlice(craneEqs, pdMonthInspections) },
        unassignedZone: { label: `${lineCode} ยังไม่ระบุฝั่ง`, frequency: 'monthly', ...summarizeSlice(otherEqs, pdMonthInspections) }
      }
    };
  };

  const unassignedEqs = pdEquipments.filter(
    e => e && e.isActive !== false && !normalizeSubDepartment(e.subDepartment, 'PD')
  );

  return {
    PD1: buildLine('PD1', 'ฝ่ายผลิต 1 (PD1)'),
    PD2: buildLine('PD2', 'ฝ่ายผลิต 2 (PD2)'),
    unassigned: summarizeSlice(unassignedEqs, pdMonthInspections)
  };
}

/**
 * Build QA / QC (QC1 / QC2) breakdown for Dashboard.
 * QA has no sub-split, whereas QC is split into QC1 and QC2.
 */
function buildQaqcBreakdown(qaqcEquipments = [], qaqcMonthInspections = []) {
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
      ...summarizeSlice(qaEqs, qaqcMonthInspections)
    },
    QC: {
      subDepartment: 'QC',
      label: 'ฝ่ายควบคุมคุณภาพ (QC)',
      ...summarizeSlice(qcEqs, qaqcMonthInspections),
      groups: {
        QC1: { label: 'QC1', frequency: 'monthly', ...summarizeSlice(qc1Eqs, qaqcMonthInspections) },
        QC2: { label: 'QC2', frequency: 'monthly', ...summarizeSlice(qc2Eqs, qaqcMonthInspections) },
        unassignedZone: { label: 'QC ยังไม่ระบุกลุ่ม (QC1 / QC2)', frequency: 'monthly', ...summarizeSlice(qcUnassignedEqs, qaqcMonthInspections) }
      }
    },
    unassigned: summarizeSlice(unassignedEqs, qaqcMonthInspections)
  };
}

/**
 * Build daily-to-monthly calendar summary rows for daily-inspected equipment (Cranes & Hoists).
 */
function buildDailyMonthlyMatrix(equipments = [], monthInspections = [], month) {
  const dailyEquipments = equipments
    .filter(e => e && e.isActive !== false && isDailyInspectionEquipment(e))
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

  const activeSummary = summarizeEquipmentsForMonth(activeDaily, monthInspections);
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
  summarizeEquipmentsForMonth,
  buildPdBreakdown,
  buildQaqcBreakdown,
  buildDailyMonthlyMatrix,
  isStickerRecordActive
};
