const express = require('express');
const router = express.Router();
const DB = require('../database');
const azureStorage = require('../middleware/azureStorage');
const { protect } = require('../middleware/auth');
const {
  requireEquipmentPermission,
  canUserCrossDepartmentInspect,
  isDepartmentScopedRole
} = require('../utils/permissions');
const { equipmentMatchesStickerUnit } = require('../utils/stickerUnits');
const {
  cleanupTempFiles,
  mergeRetainedAndUploadedPhotos,
  buildUploadArrayMiddleware
} = require('../utils/photoHelpers');
const {
  normalizeDepartment,
  normalizeAssetId,
  validateAssetIdFormat,
  checkEquipmentAssetId,
  buildArchivedAssetId
} = require('../utils/assetId');
const { normalizePdFields, isStickerRecordActive } = require('../utils/inspectionSummary');
const { getValidDepartmentCodes } = require('../utils/departmentCatalog');

const handleEquipmentUpload = buildUploadArrayMiddleware('photos', 5);
const EQUIPMENT_TEXT_FIELDS = [
  'name',
  'type',
  'location',
  'responsibleArea',
  'responsiblePerson',
  'responsiblePosition',
  'brand',
  'model',
  'serialNumber',
  'suspendedReason'
];

function parseOptionalBoolean(val) {
  if (val === true || val === 'true' || val === '1' || val === 1) return true;
  if (val === false || val === 'false' || val === '0' || val === 0) return false;
  return undefined;
}

function extractSanitizedEquipmentInput(body = {}) {
  const out = {};
  for (const field of EQUIPMENT_TEXT_FIELDS) {
    if (body[field] !== undefined) {
      out[field] = String(body[field] ?? '').trim();
    }
  }
  if (body.notes !== undefined) {
    out.notes = String(body.notes ?? '');
  }
  if (body.purchaseYear !== undefined) {
    if (body.purchaseYear === '' || body.purchaseYear === null) {
      out.purchaseYear = null;
    } else {
      const year = Number(body.purchaseYear);
      if (Number.isFinite(year)) out.purchaseYear = Math.trunc(year);
    }
  }
  const suspended = parseOptionalBoolean(body.isSuspended);
  if (suspended !== undefined) {
    out.isSuspended = suspended;
  }
  return out;
}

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
    const srEquips = sr.subUnit
      ? remainingEquips.filter(e => equipmentMatchesStickerUnit(e, sr.department, sr.subUnit))
      : remainingEquips;
    const mInsps = inspsByMonth.get(sr.month) || [];
    if (!isStickerRecordActive(sr, srEquips, mInsps)) {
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
    const requestedForInspection = req.query.forInspection === '1' || req.query.forInspection === 'true';
    const allowCrossDept = canUserCrossDepartmentInspect(req.user);
    const canUseForInspection = requestedForInspection && allowCrossDept;
    const userDept = req.user.department ? String(req.user.department).trim().toUpperCase() : '';
    const isRestrictedToOwnDept =
      req.user.role !== 'admin' &&
      Boolean(userDept) &&
      !canUseForInspection &&
      (isDepartmentScopedRole(req.user.role) || !allowCrossDept);

    if (isRestrictedToOwnDept) {
      if (req.query.department && String(req.query.department).trim().toUpperCase() !== userDept) {
        return res.json({ success: true, count: 0, data: [] });
      }
      filter.department = userDept;
    } else if (req.query.department) {
      filter.department = String(req.query.department).trim().toUpperCase();
    }
    if (req.query.subDepartment) filter.subDepartment = req.query.subDepartment;
    if (req.query.workZone) filter.workZone = req.query.workZone;
    const equipment = await DB.Equipment.find(filter).sort({ department: 1, assetId: 1 });
    const signed = equipment.map(eq => azureStorage.signEquipmentPhotos(eq));
    res.json({ success: true, count: signed.length, data: signed });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/equipment/check-asset-id?department=HR&assetId=HR-001
router.get('/check-asset-id', protect, async (req, res) => {
  try {
    const department = normalizeDepartment(
      isDepartmentScopedRole(req.user.role) && req.user.department
        ? req.user.department
        : (req.query.department || 'PD')
    );
    const [deptEquips, validDepartments] = await Promise.all([
      DB.Equipment.find({ department }),
      getValidDepartmentCodes()
    ]);
    const result = checkEquipmentAssetId(deptEquips, {
      department,
      assetId: req.query.assetId,
      excludeId: req.query.excludeId || null,
      validDepartments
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
    res.json({ success: true, data: azureStorage.signEquipmentPhotos(eq) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/equipment — Users granted canAddEquipment (Admin/SHE default, or Admin-delegated representative)
router.post('/', protect, requireEquipmentPermission('add'), handleEquipmentUpload, async (req, res) => {
  try {
    const userDept = req.user.department ? normalizeDepartment(req.user.department) : '';
    const requestedDept = req.body.department ? normalizeDepartment(req.body.department) : userDept;
    if (isDepartmentScopedRole(req.user.role) && userDept && requestedDept && requestedDept !== userDept) {
      cleanupTempFiles(req.files);
      return res.status(403).json({
        success: false,
        message: 'ผู้ใช้งานประจำแผนกสามารถเพิ่มเครื่องใช้ไฟฟ้าได้เฉพาะในแผนกของตนเองเท่านั้น'
      });
    }
    const department = isDepartmentScopedRole(req.user.role) && userDept ? userDept : normalizeDepartment(req.body.department);
    const [deptEquips, validDepartments] = await Promise.all([
      DB.Equipment.find({ department }),
      getValidDepartmentCodes()
    ]);
    const check = checkEquipmentAssetId(deptEquips, {
      department,
      assetId: req.body.assetId,
      validDepartments
    });

    if (!check.canCreate) {
      cleanupTempFiles(req.files);
      return res.status(400).json({
        success: false,
        message: check.message,
        suggestedAssetId: check.suggestedAssetId,
        check
      });
    }

    const activeConflict = await releaseInactiveAssetIdCollision(check.assetId);
    if (activeConflict) {
      cleanupTempFiles(req.files);
      return res.status(400).json({
        success: false,
        message: `รหัสอุปกรณ์ ${check.assetId} มีในระบบแล้ว (รหัสว่างที่แนะนำ: ${check.suggestedAssetId})`,
        suggestedAssetId: check.suggestedAssetId
      });
    }

    const inputData = extractSanitizedEquipmentInput(req.body);
    if (inputData.isSuspended === false) {
      inputData.suspendedReason = '';
    }

    const pdFields = normalizePdFields({
      department,
      type: inputData.type,
      subDepartment: req.body.subDepartment,
      workZone: req.body.workZone
    });

    const photos = await mergeRetainedAndUploadedPhotos({
      currentPhotos: [],
      newFiles: req.files,
      department,
      month: 'equipment',
      uploader: req.user.name,
      entityId: check.assetId
    });

    const eq = await DB.Equipment.create({
      ...inputData,
      department,
      ...pdFields,
      assetId: check.assetId,
      photos
    });
    res.status(201).json({ success: true, data: azureStorage.signEquipmentPhotos(eq) });
  } catch (err) {
    cleanupTempFiles(req.files);
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/equipment/:id — Users granted canEditEquipment (supports JSON or multipart/form-data, moving departments & re-indexing assetId)
router.put('/:id', protect, requireEquipmentPermission('edit'), handleEquipmentUpload, async (req, res) => {
  try {
    const current = await DB.Equipment.findById(req.params.id);
    if (!current || current.isActive === false) {
      cleanupTempFiles(req.files);
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const updateData = extractSanitizedEquipmentInput(req.body);
    const currentDepartment = normalizeDepartment(current.department);
    const userDept = req.user.department ? normalizeDepartment(req.user.department) : '';
    if (isDepartmentScopedRole(req.user.role) && userDept && currentDepartment !== userDept) {
      cleanupTempFiles(req.files);
      return res.status(403).json({
        success: false,
        message: 'ผู้ใช้งานประจำแผนกสามารถแก้ไขอุปกรณ์ได้เฉพาะในแผนกของตนเองเท่านั้น'
      });
    }

    const nextDepartment = req.body.department
      ? normalizeDepartment(req.body.department)
      : currentDepartment;
    if (isDepartmentScopedRole(req.user.role) && userDept && nextDepartment !== currentDepartment) {
      cleanupTempFiles(req.files);
      return res.status(403).json({
        success: false,
        message: 'ผู้ใช้งานประจำแผนกไม่สามารถย้ายอุปกรณ์ข้ามแผนกได้'
      });
    }
    updateData.department = nextDepartment;

    const isMovingDepartment = nextDepartment !== currentDepartment;
    const requestedAssetId = normalizeAssetId(req.body.assetId);
    const currentAssetIdNorm = normalizeAssetId(current.assetId);

    if (isMovingDepartment) {
      const [targetDeptEquips, validDepartments] = await Promise.all([
        DB.Equipment.find({ department: nextDepartment }),
        getValidDepartmentCodes()
      ]);
      // If caller didn't send a new target-dept assetId (or sent the old one), auto-assign next/gap-filled ID
      const candidateAssetId =
        !requestedAssetId || requestedAssetId === currentAssetIdNorm ? '' : requestedAssetId;

      const check = checkEquipmentAssetId(targetDeptEquips, {
        department: nextDepartment,
        assetId: candidateAssetId,
        excludeId: req.params.id,
        validDepartments
      });

      if (!check.canCreate) {
        cleanupTempFiles(req.files);
        return res.status(400).json({
          success: false,
          message: check.message,
          suggestedAssetId: check.suggestedAssetId,
          check
        });
      }

      const activeConflict = await releaseInactiveAssetIdCollision(check.assetId);
      if (activeConflict && String(activeConflict._id || activeConflict.id) !== String(req.params.id)) {
        cleanupTempFiles(req.files);
        return res.status(400).json({
          success: false,
          message: `รหัสอุปกรณ์ ${check.assetId} มีในระบบแล้ว (รหัสว่างที่แนะนำ: ${check.suggestedAssetId})`,
          suggestedAssetId: check.suggestedAssetId
        });
      }

      updateData.assetId = check.assetId;
    } else if (req.body.assetId !== undefined) {
      if (requestedAssetId && requestedAssetId !== currentAssetIdNorm) {
        const validDepartments = await getValidDepartmentCodes();
        const formatCheck = validateAssetIdFormat(requestedAssetId, nextDepartment, validDepartments);
        if (!formatCheck.valid) {
          cleanupTempFiles(req.files);
          return res.status(400).json({ success: false, message: formatCheck.message });
        }
        const activeConflict = await releaseInactiveAssetIdCollision(formatCheck.normalizedAssetId);
        if (activeConflict && String(activeConflict._id || activeConflict.id) !== String(req.params.id)) {
          cleanupTempFiles(req.files);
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
      subDepartment: req.body.subDepartment !== undefined ? req.body.subDepartment : current.subDepartment,
      workZone: req.body.workZone !== undefined ? req.body.workZone : current.workZone
    });
    updateData.subDepartment = pdFields.subDepartment;
    updateData.workZone = pdFields.workZone;

    const hasPhotosUpdate =
      (req.files && req.files.length > 0) ||
      req.body.photosUpdated === 'true' ||
      req.body.photosUpdated === true ||
      req.body.existingPhotos !== undefined;

    if (hasPhotosUpdate) {
      updateData.photos = await mergeRetainedAndUploadedPhotos({
        currentPhotos: current.photos,
        existingParam: req.body.existingPhotos,
        newFiles: req.files,
        department: nextDepartment,
        month: 'equipment',
        uploader: req.user.name,
        entityId: updateData.assetId || current.assetId
      });
    }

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
      data: azureStorage.signEquipmentPhotos(eq)
    });
  } catch (err) {
    cleanupTempFiles(req.files);
    if (err.code === 11000)
      return res.status(400).json({ success: false, message: 'รหัสอุปกรณ์นี้มีในระบบแล้ว' });
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/equipment/:id/status — Users granted canEditEquipment (toggle / set temporary suspension)
router.patch('/:id/status', protect, requireEquipmentPermission('edit'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || eq.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }
    const userDept = req.user.department ? normalizeDepartment(req.user.department) : '';
    if (isDepartmentScopedRole(req.user.role) && userDept && normalizeDepartment(eq.department) !== userDept) {
      return res.status(403).json({
        success: false,
        message: 'ผู้ใช้งานประจำแผนกสามารถเปลี่ยนสถานะอุปกรณ์ได้เฉพาะในแผนกของตนเองเท่านั้น'
      });
    }

    const parsedSuspended = parseOptionalBoolean(req.body.isSuspended);
    const nextSuspended =
      parsedSuspended !== undefined ? parsedSuspended : !Boolean(eq.isSuspended);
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
      data: azureStorage.signEquipmentPhotos(updated)
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/equipment/:id — Users granted canDeleteEquipment
router.delete('/:id', protect, requireEquipmentPermission('delete'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || eq.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }
    const userDept = req.user.department ? normalizeDepartment(req.user.department) : '';
    if (isDepartmentScopedRole(req.user.role) && userDept && normalizeDepartment(eq.department) !== userDept) {
      return res.status(403).json({
        success: false,
        message: 'ผู้ใช้งานประจำแผนกสามารถลบอุปกรณ์ได้เฉพาะในแผนกของตนเองเท่านั้น'
      });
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
