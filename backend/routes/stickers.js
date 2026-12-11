const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const { summarizeEquipmentsForMonth, getBangkokDateString } = require('../utils/inspectionSummary');

// GET /api/stickers — list all sticker records across all 7 departments
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.department) filter.department = req.query.department;
    if (req.query.month) filter.month = req.query.month;
    if (req.query.status) filter.status = req.query.status;

    const records = await DB.StickerRecord.find(filter)
      .populate('requestedBy', 'name')
      .populate('approvedBy', 'name')
      .sort({ createdAt: -1 });

    res.json({ success: true, count: records.length, data: records });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/stickers/request — representative requests stickers for dept+month
router.post('/request', protect, async (req, res) => {
  try {
    const targetMonth = req.body.month || getBangkokDateString().slice(0, 7);
    const dept = req.user.role === 'representative' ? req.user.department : req.body.department;
    if (!dept) return res.status(400).json({ success: false, message: 'กรุณาระบุแผนก' });

    const existingRecord = await DB.StickerRecord.findOne({ department: dept, month: targetMonth });
    if (existingRecord) {
      return res.status(400).json({ success: false, message: 'มีการเบิกสติกเกอร์ของแผนกและเดือนนี้แล้ว' });
    }

    // Roll up per unique active equipment (prevents daily cranes from counting multiple times)
    const [deptEquipments, deptInspections] = await Promise.all([
      DB.Equipment.find({ department: dept, isActive: true }),
      DB.Inspection.find({ department: dept, inspectionMonth: targetMonth })
    ]);

    const rollup = summarizeEquipmentsForMonth(deptEquipments, deptInspections);
    const passedMachines = rollup.perEquipment.filter(
      item => item.monthlyResult === 'pass' && item.unissuedPassIds.length > 0
    );

    if (passedMachines.length === 0)
      return res.status(400).json({ success: false, message: 'ไม่มีรายการตรวจที่ผ่านและยังไม่ได้เบิกสติกเกอร์' });

    const record = await DB.StickerRecord.create({
      department: dept,
      month: targetMonth,
      requestedBy: req.user._id || req.user.id,
      requestedByName: req.user.name,
      quantityRequested: passedMachines.length,
      quantityApproved: 0,
      inspections: passedMachines.flatMap(item => item.unissuedPassIds),
      status: 'pending'
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'มีการเบิกสติกเกอร์ของแผนกและเดือนนี้แล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/stickers/:id/approve — SHE/Admin approves
router.patch('/:id/approve', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const record = await DB.StickerRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'ไม่พบรายการ' });
    if (record.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'รายการนี้ไม่ได้อยู่ในสถานะรออนุมัติ' });
    }

    const updated = await DB.StickerRecord.findByIdAndUpdate(req.params.id, {
      status: 'approved',
      quantityApproved: record.quantityRequested,
      approvedBy: req.user._id || req.user.id,
      approvedByName: req.user.name,
      approvedAt: new Date().toISOString()
    }, { new: true });

    // Mark inspections as stickerIssued
    if (Array.isArray(record.inspections) && record.inspections.length > 0) {
      await DB.Inspection.updateMany(
        { _id: { $in: record.inspections } },
        { stickerIssued: true, stickerIssuedAt: new Date().toISOString() }
      );
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/stickers/:id/affixed — representative confirms stickers are on equipment
router.patch('/:id/affixed', protect, async (req, res) => {
  try {
    const record = await DB.StickerRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'ไม่พบรายการ' });
    if (req.user.role === 'representative' && record.department !== req.user.department) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์ยืนยันการติดสติกเกอร์ของแผนกอื่น' });
    }
    if (record.status !== 'approved') {
      return res.status(400).json({ success: false, message: 'รายการนี้ยังไม่ได้รับการอนุมัติจาก จป. (SHE)' });
    }

    const updated = await DB.StickerRecord.findByIdAndUpdate(req.params.id, {
      status: 'affixed',
      affixedAt: new Date().toISOString(),
      affixedConfirmedBy: req.user.name
    }, { new: true });

    // Mark inspections as stickerAffixed
    if (Array.isArray(record.inspections) && record.inspections.length > 0) {
      await DB.Inspection.updateMany(
        { _id: { $in: record.inspections } },
        { stickerAffixed: true, stickerAffixedAt: new Date().toISOString() }
      );

      // Update equipments' currentStickerMonth
      const insps = await DB.Inspection.find({ _id: { $in: record.inspections } });
      for (const insp of insps) {
        if (insp.equipment) {
          await DB.Equipment.findByIdAndUpdate(insp.equipment, {
            currentStickerMonth: record.month
          });
        }
      }
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;
