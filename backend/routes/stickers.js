const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');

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
    const { month } = req.body;
    const dept = req.user.role === 'representative' ? req.user.department : req.body.department;
    if (!dept) return res.status(400).json({ success: false, message: 'กรุณาระบุแผนก' });

    // Count passed inspections for this dept+month
    const passedInspections = await DB.Inspection.find({
      department: dept,
      inspectionMonth: month || new Date().toISOString().slice(0, 7),
      overallResult: 'pass',
      stickerIssued: false
    });

    if (passedInspections.length === 0)
      return res.status(400).json({ success: false, message: 'ไม่มีรายการตรวจที่ผ่านและยังไม่ได้เบิกสติกเกอร์' });

    const record = await DB.StickerRecord.create({
      department: dept,
      month: month || new Date().toISOString().slice(0, 7),
      requestedBy: req.user._id,
      requestedByName: req.user.name,
      quantityRequested: passedInspections.length,
      inspections: passedInspections.map(i => i._id),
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

    const updated = await DB.StickerRecord.findByIdAndUpdate(req.params.id, {
      status: 'approved',
      quantityApproved: record.quantityRequested,
      approvedBy: req.user._id,
      approvedByName: req.user.name,
      approvedAt: new Date().toISOString()
    }, { new: true });

    // Mark inspections as stickerIssued
    await DB.Inspection.updateMany(
      { _id: { $in: record.inspections || [] } },
      { stickerIssued: true, stickerIssuedAt: new Date().toISOString() }
    );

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

    const updated = await DB.StickerRecord.findByIdAndUpdate(req.params.id, {
      status: 'affixed',
      affixedAt: new Date().toISOString(),
      affixedConfirmedBy: req.user.name
    }, { new: true });

    // Mark inspections as stickerAffixed
    await DB.Inspection.updateMany(
      { _id: { $in: record.inspections || [] } },
      { stickerAffixed: true, stickerAffixedAt: new Date().toISOString() }
    );

    // Update equipments' currentStickerMonth
    const insps = await DB.Inspection.find({ _id: { $in: record.inspections || [] } });
    for (const insp of insps) {
      if (insp.equipment) {
        await DB.Equipment.findByIdAndUpdate(insp.equipment, {
          currentStickerMonth: record.month
        });
      }
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;
