const express = require('express');
const router = express.Router();
const { protect, authorize } = require('../middleware/auth');
const {
  validateEquipmentDisplayInput,
  getEquipmentDisplaySettings,
  saveEquipmentDisplaySettings
} = require('../utils/equipmentDisplaySettings');

// GET /api/settings/equipment-display — Authenticated users fetch Admin display visibility config
router.get('/equipment-display', protect, async (req, res) => {
  try {
    const data = await getEquipmentDisplaySettings();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/settings/equipment-display — Admin updates which equipment fields are hidden or shown
router.put('/equipment-display', protect, authorize('admin'), async (req, res) => {
  try {
    const { hiddenFields, error } = validateEquipmentDisplayInput(req.body || {});
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }
    const data = await saveEquipmentDisplaySettings(hiddenFields, req.user?.name || '');
    res.json({
      success: true,
      message: 'บันทึกการตั้งค่าการแสดงผลข้อมูลอุปกรณ์สำเร็จ',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/settings/equipment-display/reset — Admin resets to show all equipment fields
router.post('/equipment-display/reset', protect, authorize('admin'), async (req, res) => {
  try {
    const data = await saveEquipmentDisplaySettings([], req.user?.name || '');
    res.json({
      success: true,
      message: 'คืนค่าการแสดงข้อมูลอุปกรณ์ทั้งหมดเรียบร้อยแล้ว',
      data
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
