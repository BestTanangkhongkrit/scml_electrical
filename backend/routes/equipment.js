const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const {
  normalizeDepartment,
  normalizeAssetId,
  validateAssetIdFormat,
  checkEquipmentAssetId,
  buildArchivedAssetId
} = require('../utils/assetId');

async function releaseInactiveAssetIdCollision(targetAssetId) {
  const existing = await DB.Equipment.findOne({ assetId: targetAssetId });
  if (!existing) return null;
  if (existing.isActive !== false) return existing;

  const existingId = existing._id || existing.id;
  const inspCount = await DB.Inspection.countDocuments({ equipment: existingId });
  if (inspCount === 0) {
    await DB.Equipment.deleteMany({ id: existingId });
  } else {
    await DB.Equipment.findByIdAndUpdate(existingId, {
      assetId: buildArchivedAssetId(existing.assetId, existingId)
    });
  }
  return null;
}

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

// GET /api/equipment/check-asset-id?department=HR&assetId=HR-001
router.get('/check-asset-id', protect, async (req, res) => {
  try {
    const department = normalizeDepartment(
      req.user.role === 'representative' && req.user.department
        ? req.user.department
        : (req.query.department || 'PD')
    );
    const deptEquips = await DB.Equipment.find({ department });
    const result = checkEquipmentAssetId(deptEquips, {
      department,
      assetId: req.query.assetId
    });
    res.json({ success: true, data: result });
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
    const department = normalizeDepartment(req.body.department);
    const deptEquips = await DB.Equipment.find({ department });
    const check = checkEquipmentAssetId(deptEquips, {
      department,
      assetId: req.body.assetId
    });

    if (!check.canCreate) {
      return res.status(400).json({
        success: false,
        message: check.message,
        suggestedAssetId: check.suggestedAssetId,
        check
      });
    }

    const activeConflict = await releaseInactiveAssetIdCollision(check.assetId);
    if (activeConflict) {
      return res.status(400).json({
        success: false,
        message: `รหัสอุปกรณ์ ${check.assetId} มีในระบบแล้ว (รหัสว่างที่แนะนำ: ${check.suggestedAssetId})`,
        suggestedAssetId: check.suggestedAssetId
      });
    }

    const eq = await DB.Equipment.create({
      ...req.body,
      department,
      assetId: check.assetId
    });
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
    const current = await DB.Equipment.findById(req.params.id);
    if (!current || current.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const updateData = { ...req.body };
    const nextDepartment = updateData.department
      ? normalizeDepartment(updateData.department)
      : normalizeDepartment(current.department);
    updateData.department = nextDepartment;

    if (updateData.assetId !== undefined) {
      const normalized = normalizeAssetId(updateData.assetId);
      if (normalized && normalized !== normalizeAssetId(current.assetId)) {
        const formatCheck = validateAssetIdFormat(normalized, nextDepartment);
        if (!formatCheck.valid) {
          return res.status(400).json({ success: false, message: formatCheck.message });
        }
        const activeConflict = await releaseInactiveAssetIdCollision(formatCheck.normalizedAssetId);
        if (activeConflict && String(activeConflict._id || activeConflict.id) !== String(req.params.id)) {
          return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
        }
        updateData.assetId = formatCheck.normalizedAssetId;
      } else {
        updateData.assetId = current.assetId;
      }
    }

    const eq = await DB.Equipment.findByIdAndUpdate(req.params.id, updateData, {
      new: true, runValidators: true
    });
    if (!eq) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    res.json({ success: true, data: eq });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/equipment/:id — Admin only
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || eq.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const id = eq._id || eq.id;
    const inspCount = await DB.Inspection.countDocuments({ equipment: id });
    if (inspCount === 0) {
      await DB.Equipment.deleteMany({ id });
    } else {
      await DB.Equipment.findByIdAndUpdate(id, {
        isActive: false,
        assetId: buildArchivedAssetId(eq.assetId, id)
      });
    }

    res.json({ success: true, message: 'ลบข้อมูลเครื่องใช้ไฟฟ้าสำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
