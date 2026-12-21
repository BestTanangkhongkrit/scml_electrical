const express = require('express');
const router = express.Router();
const DB = require('../database');
const azureStorage = require('../middleware/azureStorage');
const { protect } = require('../middleware/auth');
const {
  summarizeEquipmentsForMonth,
  buildPdBreakdown,
  buildQaqcBreakdown,
  getBangkokDateString,
  isStickerRecordActive,
  resolveUnitStickerStatus,
  compareInspectionActivity,
  pickLatestInspectionsByEquipment
} = require('../utils/inspectionSummary');
const { getDailyTypeSet } = require('../utils/equipmentTypeCatalog');
const { listDepartments } = require('../utils/departmentCatalog');
const {
  getDepartmentStickerUnits,
  equipmentMatchesStickerUnit,
  buildStickerKey,
  normalizeSubUnit
} = require('../utils/stickerUnits');

function resolveQueryMonth(rawMonth) {
  const trimmed = String(rawMonth || '').trim();
  return /^\d{4}-\d{2}$/.test(trimmed) ? trimmed : getBangkokDateString().slice(0, 7);
}

function extractEquipmentId(insp) {
  if (!insp || !insp.equipment) return '';
  if (typeof insp.equipment === 'object') {
    return String(insp.equipment._id || insp.equipment.id || '');
  }
  return String(insp.equipment);
}

// GET /api/dashboard/summary?month=2024-06 — Returns all active factory departments dynamically
router.get('/summary', protect, async (req, res) => {
  try {
    const month = resolveQueryMonth(req.query.month);
    let pdBreakdown = null;
    let qaqcBreakdown = null;

    // Fetch active equipment, month inspections, sticker records, daily types, and departments in parallel
    const [allActiveEquipments, allMonthInspections, allStickerRecords, dailyTypes, catalogDepts] = await Promise.all([
      DB.Equipment.find({ isActive: true }),
      DB.Inspection.find({ inspectionMonth: month }),
      DB.StickerRecord.find({ month }),
      getDailyTypeSet(),
      listDepartments({ activeOnly: false })
    ]);

    const deptMetaMap = new Map();
    for (const deptObj of catalogDepts) {
      if (deptObj && deptObj.code) {
        deptMetaMap.set(deptObj.code, deptObj);
      }
    }

    const equipDeptMap = new Map();
    const equipsByDept = new Map();
    for (const eq of allActiveEquipments) {
      if (!eq || eq.isActive === false) continue;
      const eqId = String(eq._id || eq.id || '');
      const deptCode = String(eq.department || '').trim().toUpperCase();
      if (eqId) equipDeptMap.set(eqId, deptCode);
      if (!deptCode) continue;
      if (!equipsByDept.has(deptCode)) {
        equipsByDept.set(deptCode, []);
      }
      equipsByDept.get(deptCode).push(eq);
    }

    const activeDeptCodes = [];
    const seenCodes = new Set();
    for (const deptObj of catalogDepts) {
      if (!deptObj || !deptObj.code) continue;
      const hasEquip = (equipsByDept.get(deptObj.code) || []).length > 0;
      if (deptObj.isActive === false && !hasEquip) continue;
      if (!seenCodes.has(deptObj.code)) {
        seenCodes.add(deptObj.code);
        activeDeptCodes.push(deptObj.code);
      }
    }
    for (const deptCode of equipsByDept.keys()) {
      if (!seenCodes.has(deptCode)) {
        seenCodes.add(deptCode);
        activeDeptCodes.push(deptCode);
      }
    }

    // Group inspections strictly under their current active equipment's department
    const inspsByDept = new Map(activeDeptCodes.map(d => [d, []]));
    for (const insp of allMonthInspections) {
      const activeDept = equipDeptMap.get(extractEquipmentId(insp));
      if (!activeDept || !inspsByDept.has(activeDept)) continue;
      inspsByDept.get(activeDept).push(insp);
    }

    const stickerByKey = new Map();
    for (const sr of allStickerRecords) {
      if (sr && sr.department) {
        const key = buildStickerKey(sr.department, sr.subUnit);
        if (!stickerByKey.has(key)) {
          stickerByKey.set(key, sr);
        }
      }
    }

    // Calculate rollup for all active departments dynamically
    const summary = activeDeptCodes.map((dept) => {
      const deptEquipments = equipsByDept.get(dept) || [];
      const deptInspections = inspsByDept.get(dept) || [];
      const deptMeta = deptMetaMap.get(dept);

      const rollup = summarizeEquipmentsForMonth(deptEquipments, deptInspections, dailyTypes);
      if (dept === 'PD') {
        pdBreakdown = buildPdBreakdown(deptEquipments, deptInspections, dailyTypes);
      } else if (dept === 'QAQC') {
        qaqcBreakdown = buildQaqcBreakdown(deptEquipments, deptInspections, dailyTypes);
      }

      const unitDefs = getDepartmentStickerUnits(dept, deptEquipments, deptMeta?.shortName || dept);
      const stickerUnits = unitDefs.map((u) => {
        const uEquips = deptEquipments.filter(e => equipmentMatchesStickerUnit(e, dept, u.subUnit));
        const uEquipIds = new Set(uEquips.map(e => String(e._id || e.id || '')));
        const uInsps = deptInspections.filter(i => uEquipIds.has(extractEquipmentId(i)));
        const uRollup = summarizeEquipmentsForMonth(uEquips, uInsps, dailyTypes);
        const rec =
          stickerByKey.get(buildStickerKey(dept, u.subUnit)) ||
          (!u.subUnit ? stickerByKey.get(buildStickerKey(dept, '')) : null) ||
          null;
        const activeRec = rec && isStickerRecordActive(rec, uEquips, uInsps) ? rec : null;
        const effectiveStickerStatus = resolveUnitStickerStatus(activeRec, uRollup);
        return {
          department: dept,
          subUnit: u.subUnit,
          label: u.label,
          fullLabel: u.fullLabel,
          totalEquipment: uRollup.totalEquipment,
          inspected: uRollup.inspected,
          passed: uRollup.passed,
          failed: uRollup.failed,
          allPassed100:
            uRollup.totalEquipment > 0 &&
            uRollup.passed === uRollup.totalEquipment &&
            uRollup.failed === 0 &&
            uRollup.pending === 0,
          stickerStatus: effectiveStickerStatus,
          quantityRequested: activeRec?.quantityRequested || 0,
          quantityApproved: activeRec?.quantityApproved || 0
        };
      });

      const activeUnits = stickerUnits.filter(u => u.totalEquipment > 0);
      const activeUnitStatuses = activeUnits.map(u => u.stickerStatus);
      const deptAllPassed100 =
        rollup.totalEquipment > 0 &&
        rollup.passed === rollup.totalEquipment &&
        rollup.failed === 0 &&
        rollup.pending === 0;
      let rolledStickerStatus = 'not_requested';
      if (activeUnitStatuses.length > 0) {
        if (deptAllPassed100 && activeUnitStatuses.every(s => s === 'affixed')) {
          rolledStickerStatus = 'affixed';
        } else if (activeUnitStatuses.some(s => s === 'pending')) {
          rolledStickerStatus = 'pending';
        } else if (activeUnitStatuses.some(s => s === 'approved')) {
          rolledStickerStatus = 'approved';
        } else if (activeUnitStatuses.some(s => s === 'partial_affixed' || s === 'affixed')) {
          rolledStickerStatus = 'partial_affixed';
        }
      }
      const deptQuantityRequested = activeUnits.reduce((s, u) => s + Number(u.quantityRequested || 0), 0);
      const deptQuantityApproved = activeUnits.reduce((s, u) => s + Number(u.quantityApproved || 0), 0);

      return {
        department: dept,
        departmentName: (deptMeta && deptMeta.name) || dept,
        departmentShortName: (deptMeta && deptMeta.shortName) || dept,
        totalEquipment: rollup.totalEquipment,
        suspendedCount: rollup.suspendedCount,
        inspected: rollup.inspected,
        pending: rollup.pending,
        passed: rollup.passed,
        failed: rollup.failed,
        defects: rollup.defects,
        pendingDefects: rollup.pendingDefects,
        completionRate: rollup.completionRate,
        stickerStatus: rolledStickerStatus,
        quantityRequested: deptQuantityRequested,
        quantityApproved: deptQuantityApproved,
        stickerUnits,
        ...(dept === 'PD' ? { pdBreakdown } : {}),
        ...(dept === 'QAQC' ? { qaqcBreakdown } : {})
      };
    });

    // Overall stats across all active departments
    const overall = {
      totalEquipment: summary.reduce((s, d) => s + d.totalEquipment, 0),
      suspendedCount: summary.reduce((s, d) => s + d.suspendedCount, 0),
      inspected: summary.reduce((s, d) => s + d.inspected, 0),
      passed: summary.reduce((s, d) => s + d.passed, 0),
      failed: summary.reduce((s, d) => s + d.failed, 0),
      defects: summary.reduce((s, d) => s + d.defects, 0),
      pendingDefects: summary.reduce((s, d) => s + d.pendingDefects, 0),
    };
    overall.completionRate = overall.totalEquipment > 0
      ? Math.round((overall.inspected / overall.totalEquipment) * 100) : 0;

    res.json({
      success: true,
      month,
      userDepartment: req.user.department,
      overall,
      departments: summary,
      pdBreakdown,
      qaqcBreakdown
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/dashboard/defects?month=2024-06
router.get('/defects', protect, async (req, res) => {
  try {
    const month = resolveQueryMonth(req.query.month);

    const monthInspections = await DB.Inspection.find({ inspectionMonth: month })
      .populate('equipment', 'assetId name type location department subDepartment workZone isActive isSuspended')
      .populate('inspector', 'name');

    // Exclude inspections belonging to soft-deleted equipment and evaluate using each machine's latest inspection/edit
    const activeMonthInspections = monthInspections
      .filter(d => d.equipment && d.equipment.isActive !== false);

    const activeDefects = pickLatestInspectionsByEquipment(activeMonthInspections)
      .filter(d => Boolean(d.hasDefect))
      .filter(d => !req.query.department || (d.equipment.department || d.department) === req.query.department)
      .map(d => {
        const signed = azureStorage.signInspectionPhotos(d);
        return {
          ...signed,
          department: d.equipment.department || d.department
        };
      });

    res.json({ success: true, count: activeDefects.length, data: activeDefects });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/dashboard/recent
router.get('/recent', protect, async (req, res) => {
  try {
    const recent = await DB.Inspection.find({})
      .populate('equipment', 'assetId name department subDepartment workZone isActive')
      .populate('inspector', 'name');

    const activeRecent = recent
      .filter(r => r.equipment && r.equipment.isActive !== false)
      .filter(r => !req.query.department || (r.equipment.department || r.department) === req.query.department)
      .sort((a, b) => compareInspectionActivity(b, a))
      .slice(0, 20)
      .map(r => {
        const signed = azureStorage.signInspectionPhotos(r);
        return {
          ...signed,
          department: r.equipment.department || r.department
        };
      });

    res.json({ success: true, data: activeRecent });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
