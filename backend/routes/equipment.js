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
const { normalizePdFields, isStickerRecordActive } = require('../utils/inspectionSummary');

async function cleanupDepartmentOrphanedStickers(department) {
  if (!department) return;
  const deptStickers = await DB.StickerRecord.find({ department });
  if (deptStickers.length === 0) return;

  const remainingEquips = await DB.Equipment.find({ department, isActive: true });
  const months = [...new Set(deptStickers.map(s => s.month).filter(Boolean))];
  const inspsByMonth = new Map();
  await Promise.all(months.map(async (m) => {
    inspsByMonth.set(m, await DB.Inspection.find({ department, inspectionMonth: m }));
  }));

  for (const sr of deptStickers) {
    const mInsps = inspsByMonth.get(sr.month) || [];
    if (!isStickerRecordActive(sr, remainingEquips, mInsps)) {
      await DB.StickerRecord.deleteMany({ _id: sr._id || sr.id });
    }
  }
}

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
    if (req.query.subDepartment) filter.subDepartment = req.query.subDepartment;
    if (req.query.workZone) filter.workZone = req.query.workZone;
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
      assetId: req.query.assetId,
      excludeId: req.query.excludeId || null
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

    const pdFields = normalizePdFields({
      department,
      type: req.body.type,
      subDepartment: req.body.subDepartment,
      workZone: req.body.workZone
    });

    const eq = await DB.Equipment.create({
      ...req.body,
      department,
      ...pdFields,
      assetId: check.assetId
    });
    res.status(201).json({ success: true, data: eq });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/equipment/:id — Admin/SHE only (supports moving departments & re-indexing assetId while preserving inspection history)
router.put('/:id', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const current = await DB.Equipment.findById(req.params.id);
    if (!current || current.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const updateData = { ...req.body };
    delete updateData._id;
    delete updateData.id;

    const currentDepartment = normalizeDepartment(current.department);
    const nextDepartment = updateData.department
      ? normalizeDepartment(updateData.department)
      : currentDepartment;
    updateData.department = nextDepartment;

    const isMovingDepartment = nextDepartment !== currentDepartment;
    const requestedAssetId = normalizeAssetId(updateData.assetId);
    const currentAssetIdNorm = normalizeAssetId(current.assetId);

    if (isMovingDepartment) {
      const targetDeptEquips = await DB.Equipment.find({ department: nextDepartment });
      // If caller didn't send a new target-dept assetId (or sent the old one), auto-assign next/gap-filled ID
      const candidateAssetId =
        !requestedAssetId || requestedAssetId === currentAssetIdNorm ? '' : requestedAssetId;

      const check = checkEquipmentAssetId(targetDeptEquips, {
        department: nextDepartment,
        assetId: candidateAssetId,
        excludeId: req.params.id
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
      if (activeConflict && String(activeConflict._id || activeConflict.id) !== String(req.params.id)) {
        return res.status(400).json({
          success: false,
          message: `รหัสอุปกรณ์ ${check.assetId} มีในระบบแล้ว (รหัสว่างที่แนะนำ: ${check.suggestedAssetId})`,
          suggestedAssetId: check.suggestedAssetId
        });
      }

      updateData.assetId = check.assetId;
    } else if (updateData.assetId !== undefined) {
      if (requestedAssetId && requestedAssetId !== currentAssetIdNorm) {
        const formatCheck = validateAssetIdFormat(requestedAssetId, nextDepartment);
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

    if (updateData.isSuspended === false) {
      updateData.suspendedReason = '';
    }

    const pdFields = normalizePdFields({
      department: nextDepartment,
      type: updateData.type !== undefined ? updateData.type : current.type,
      subDepartment: updateData.subDepartment !== undefined ? updateData.subDepartment : current.subDepartment,
      workZone: updateData.workZone !== undefined ? updateData.workZone : current.workZone
    });
    updateData.subDepartment = pdFields.subDepartment;
    updateData.workZone = pdFields.workZone;

    const eq = await DB.Equipment.findByIdAndUpdate(req.params.id, updateData, {
      new: true, runValidators: true
    });
    if (!eq) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });

    const identityChanged =
      isMovingDepartment ||
      eq.assetId !== current.assetId ||
      eq.name !== current.name ||
      eq.type !== current.type;

    if (identityChanged) {
      await DB.Inspection.updateMany(
        { equipment: String(eq._id || eq.id) },
        {
          department: eq.department,
          equipmentAssetId: eq.assetId,
          equipmentName: eq.name,
          equipmentCategory: eq.type
        }
      );
      if (isMovingDepartment) {
        await cleanupDepartmentOrphanedStickers(currentDepartment);
      }
    }

    res.json({
      success: true,
      movedDepartment: isMovingDepartment,
      previousAssetId: current.assetId,
      previousDepartment: current.department,
      data: eq
    });
  } catch (err) {
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/equipment/:id/status — Admin/SHE only (toggle / set temporary suspension)
router.patch('/:id/status', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || eq.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const nextSuspended =
      req.body.isSuspended !== undefined ? Boolean(req.body.isSuspended) : !Boolean(eq.isSuspended);
    const nextReason = nextSuspended
      ? (req.body.suspendedReason !== undefined ? String(req.body.suspendedReason).trim() : (eq.suspendedReason || ''))
      : '';

    const updated = await DB.Equipment.findByIdAndUpdate(
      eq._id || eq.id,
      { isSuspended: nextSuspended, suspendedReason: nextReason },
      { new: true }
    );

    res.json({
      success: true,
      message: nextSuspended
        ? `งดใช้งานชั่วคราวอุปกรณ์ ${updated.assetId} เรียบร้อย`
        : `เปิดใช้งานอุปกรณ์ ${updated.assetId} เรียบร้อย`,
      data: updated
    });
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
      await DB.Equipment.deleteMany({ _id: id });
    } else {
      await DB.Equipment.findByIdAndUpdate(id, {
        isActive: false,
        assetId: buildArchivedAssetId(eq.assetId, id)
      });
    }

    await cleanupDepartmentOrphanedStickers(eq.department);

    res.json({ success: true, message: 'ลบข้อมูลเครื่องใช้ไฟฟ้าสำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
