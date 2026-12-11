const express = require('express');
const router = express.Router();
const DB = require('../database');
const azureStorage = require('../middleware/azureStorage');
const { protect } = require('../middleware/auth');
const {
  summarizeEquipmentsForMonth,
  buildPdBreakdown,
  getBangkokDateString
} = require('../utils/inspectionSummary');

const DEPARTMENTS = ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'];
const DEPT_NAMES = {
  PD: 'ฝ่ายผลิต (Production)',
  HR: 'ฝ่ายบุคคลและสวัสดิการ (HR & Facility)',
  MT1: 'ฝ่ายซ่อมบำรุง 1 (Maintenance 1)',
  UT: 'ฝ่ายสาธารณูปโภค (Utilities)',
  MT2: 'ฝ่ายซ่อมบำรุง 2 (Maintenance 2)',
  QAQC: 'ฝ่ายประกันและควบคุมคุณภาพ (QA & QC)',
  SCWH: 'ฝ่ายซัพพลายเชนและคลังสินค้า (Supply Chain & Warehouse)'
};

// GET /api/dashboard/summary?month=2024-06 — Always returns all 7 departments
router.get('/summary', protect, async (req, res) => {
  try {
    const month = req.query.month || getBangkokDateString().slice(0, 7);
    let pdBreakdown = null;

    // Always calculate for all 7 departments so users can see full factory progress
    const summary = await Promise.all(DEPARTMENTS.map(async (dept) => {
      const [deptEquipments, deptInspections, stickerRecord] = await Promise.all([
        DB.Equipment.find({ department: dept, isActive: true }),
        DB.Inspection.find({ department: dept, inspectionMonth: month }),
        DB.StickerRecord.findOne({ department: dept, month })
      ]);

      const rollup = summarizeEquipmentsForMonth(deptEquipments, deptInspections);
      if (dept === 'PD') {
        pdBreakdown = buildPdBreakdown(deptEquipments, deptInspections);
      }

      return {
        department: dept,
        departmentName: DEPT_NAMES[dept],
        totalEquipment: rollup.totalEquipment,
        suspendedCount: rollup.suspendedCount,
        inspected: rollup.inspected,
        pending: rollup.pending,
        passed: rollup.passed,
        failed: rollup.failed,
        defects: rollup.defects,
        completionRate: rollup.completionRate,
        stickerStatus: stickerRecord?.status || 'not_requested',
        ...(dept === 'PD' ? { pdBreakdown } : {})
      };
    }));

    // Overall stats across all 7 departments
    const overall = {
      totalEquipment: summary.reduce((s, d) => s + d.totalEquipment, 0),
      suspendedCount: summary.reduce((s, d) => s + d.suspendedCount, 0),
      inspected: summary.reduce((s, d) => s + d.inspected, 0),
      passed: summary.reduce((s, d) => s + d.passed, 0),
      failed: summary.reduce((s, d) => s + d.failed, 0),
      defects: summary.reduce((s, d) => s + d.defects, 0),
    };
    overall.completionRate = overall.totalEquipment > 0
      ? Math.round((overall.inspected / overall.totalEquipment) * 100) : 0;

    res.json({
      success: true,
      month,
      userDepartment: req.user.department,
      overall,
      departments: summary,
      pdBreakdown
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/dashboard/defects?month=2024-06
router.get('/defects', protect, async (req, res) => {
  try {
    const month = req.query.month || getBangkokDateString().slice(0, 7);
    const filter = { inspectionMonth: month, hasDefect: true };
    if (req.query.department) filter.department = req.query.department;

    const defects = await DB.Inspection.find(filter)
      .populate('equipment', 'assetId name type location department subDepartment workZone')
      .populate('inspector', 'name')
      .select('department defectDescription repairStatus repairedAt submittedAt inspectionDate inspectionFrequency photosAfter')
      .sort({ submittedAt: -1 });

    const signedDefects = defects.map(d => azureStorage.signInspectionPhotos(d));
    res.json({ success: true, count: signedDefects.length, data: signedDefects });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/dashboard/recent
router.get('/recent', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.department) filter.department = req.query.department;
    const recent = await DB.Inspection.find(filter)
      .populate('equipment', 'assetId name department subDepartment workZone')
      .populate('inspector', 'name')
      .sort({ submittedAt: -1 })
      .limit(20);
    res.json({ success: true, data: recent.map(r => azureStorage.signInspectionPhotos(r)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
