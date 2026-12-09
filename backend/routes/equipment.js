const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');

// GET /api/equipment
router.get('/', protect, async (req, res) => {
  try {
    const filter = { isActive: true };
    if (req.user.role === 'representative') {
      filter.department = req.user.department;
    } else if (req.query.department) {
      filter.department = req.query.department;
    }
    const equipment = await DB.Equipment.find(filter).sort({ department: 1, assetId: 1 });
    res.json({ success: true, count: equipment.length, data: equipment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/equipment/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || !eq.isActive)
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    res.json({ success: true, data: eq });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/equipment — Admin/SHE only
router.post('/', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const eq = await DB.Equipment.create(req.body);
    res.status(201).json({ success: true, data: eq });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/equipment/:id — Admin/SHE only
router.put('/:id', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findByIdAndUpdate(req.params.id, req.body, {
      new: true, runValidators: true
    });
    if (!eq) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    res.json({ success: true, data: eq });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/equipment/:id — Admin only (soft delete)
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await DB.Equipment.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'ลบข้อมูลเครื่องใช้ไฟฟ้าสำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
