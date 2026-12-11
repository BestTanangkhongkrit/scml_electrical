const express = require('express');
const router = express.Router();
const DB = require('../database');
const azureStorage = require('../middleware/azureStorage');
const { protect } = require('../middleware/auth');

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
    const month = req.query.month || new Date().toISOString().slice(0, 7);

    // Always calculate for all 7 departments so users can see full factory progress
    const summary = await Promise.all(DEPARTMENTS.map(async (dept) => {
      const totalEquipment = await DB.Equipment.countDocuments({ department: dept, isActive: true, isSuspended: false });
      const suspendedCount = await DB.Equipment.countDocuments({ department: dept, isActive: true, isSuspended: true });
      const inspected = await DB.Inspection.countDocuments({ department: dept, inspectionMonth: month });
      const passed = await DB.Inspection.countDocuments({ department: dept, inspectionMonth: month, overallResult: 'pass' });
      const failed = await DB.Inspection.countDocuments({ department: dept, inspectionMonth: month, overallResult: 'fail' });
      const defects = await DB.Inspection.countDocuments({ department: dept, inspectionMonth: month, hasDefect: true });
      const stickerRecord = await DB.StickerRecord.findOne({ department: dept, month });

      return {
        department: dept,
        departmentName: DEPT_NAMES[dept],
        totalEquipment,
        suspendedCount,
        inspected,
        pending: Math.max(0, totalEquipment - inspected),
        passed,
        failed,
        defects,
        completionRate: totalEquipment > 0 ? Math.round((inspected / totalEquipment) * 100) : 0,
        stickerStatus: stickerRecord?.status || 'not_requested'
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
      departments: summary
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/dashboard/defects?month=2024-06
router.get('/defects', protect, async (req, res) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const filter = { inspectionMonth: month, hasDefect: true };
    if (req.query.department) filter.department = req.query.department;

    const defects = await DB.Inspection.find(filter)
      .populate('equipment', 'assetId name type location department')
      .populate('inspector', 'name')
      .select('department defectDescription repairStatus repairedAt submittedAt photosAfter')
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
      .populate('equipment', 'assetId name department')
      .populate('inspector', 'name')
      .sort({ submittedAt: -1 })
      .limit(20);
    res.json({ success: true, data: recent.map(r => azureStorage.signInspectionPhotos(r)) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
