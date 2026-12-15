const express = require('express');
const fs = require('fs');
const router = express.Router();
const DB = require('../database');
const upload = require('../middleware/upload');
const azureStorage = require('../middleware/azureStorage');
const { protect, authorize } = require('../middleware/auth');
const {
  normalizeDepartment,
  normalizeAssetId,
  validateAssetIdFormat,
  checkEquipmentAssetId,
  buildArchivedAssetId
} = require('../utils/assetId');
const { normalizePdFields, isStickerRecordActive } = require('../utils/inspectionSummary');

const MAX_EQUIPMENT_PHOTOS = 5;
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

function cleanupTempFiles(files = []) {
  if (!Array.isArray(files)) return;
  for (const file of files) {
    if (file?.path && fs.existsSync(file.path)) {
      fs.unlink(file.path, () => {});
    }
  }
}

function handleEquipmentUpload(req, res, next) {
  upload.array('photos', MAX_EQUIPMENT_PHOTOS)(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? 'ขนาดไฟล์รูปภาพต้องไม่เกิน 15MB ต่อไฟล์'
      : (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT')
      ? `แนบรูปภาพได้สูงสุด ${MAX_EQUIPMENT_PHOTOS} ภาพต่อเครื่อง`
      : (err.message || 'ไม่สามารถอัปโหลดรูปภาพได้');
    return res.status(400).json({ success: false, message });
  });
}

function parseExistingPhotosParam(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

async function uploadEquipmentFiles(files = [], { department, uploader, assetId }) {
  if (!Array.isArray(files) || files.length === 0) return [];
  const uploadedUrls = [];
  for (const file of files) {
    const uploadResult = await azureStorage.uploadFile(file, {
      department,
      month: 'equipment',
      uploader,
      entityId: assetId
    });
    uploadedUrls.push(uploadResult.url);
  }
  return uploadedUrls;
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
    res.json({ success: true, data: azureStorage.signEquipmentPhotos(eq) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/equipment — Admin/SHE only (supports JSON or multipart/form-data with optional photos)
router.post('/', protect, authorize('admin', 'she'), handleEquipmentUpload, async (req, res) => {
  try {
    const department = normalizeDepartment(req.body.department);
    const deptEquips = await DB.Equipment.find({ department });
    const check = checkEquipmentAssetId(deptEquips, {
      department,
      assetId: req.body.assetId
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

    const photos = await uploadEquipmentFiles(req.files, {
      department,
      uploader: req.user.name,
      assetId: check.assetId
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

// PUT /api/equipment/:id — Admin/SHE only (supports JSON or multipart/form-data, moving departments & re-indexing assetId)
router.put('/:id', protect, authorize('admin', 'she'), handleEquipmentUpload, async (req, res) => {
  try {
    const current = await DB.Equipment.findById(req.params.id);
    if (!current || current.isActive === false) {
      cleanupTempFiles(req.files);
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }

    const updateData = extractSanitizedEquipmentInput(req.body);
    const currentDepartment = normalizeDepartment(current.department);
    const nextDepartment = req.body.department
      ? normalizeDepartment(req.body.department)
      : currentDepartment;
    updateData.department = nextDepartment;

    const isMovingDepartment = nextDepartment !== currentDepartment;
    const requestedAssetId = normalizeAssetId(req.body.assetId);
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
        const formatCheck = validateAssetIdFormat(requestedAssetId, nextDepartment);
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
      const allowedCanonical = new Set(
        (Array.isArray(current.photos) ? current.photos : [])
          .map(u => azureStorage.stripBlobSasUrl(u))
          .filter(Boolean)
      );

      let keptUrls = [...allowedCanonical];
      if (req.body.existingPhotos !== undefined) {
        const requestedExisting = parseExistingPhotosParam(req.body.existingPhotos) || [];
        const seen = new Set();
        keptUrls = [];
        for (const rawUrl of requestedExisting) {
          const canonical = azureStorage.stripBlobSasUrl(rawUrl);
          if (canonical && allowedCanonical.has(canonical) && !seen.has(canonical)) {
            seen.add(canonical);
            keptUrls.push(canonical);
          }
        }
      }

      const incomingCount = req.files?.length || 0;
      if (keptUrls.length + incomingCount > MAX_EQUIPMENT_PHOTOS) {
        cleanupTempFiles(req.files);
        return res.status(400).json({
          success: false,
          message: `แนบรูปภาพได้สูงสุด ${MAX_EQUIPMENT_PHOTOS} ภาพต่อเครื่อง (คงเหลือได้อีก ${Math.max(0, MAX_EQUIPMENT_PHOTOS - keptUrls.length)} ภาพ)`
        });
      }

      const uploadedUrls = await uploadEquipmentFiles(req.files, {
        department: nextDepartment,
        uploader: req.user.name,
        assetId: updateData.assetId || current.assetId
      });
      updateData.photos = [...keptUrls, ...uploadedUrls];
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

// PATCH /api/equipment/:id/status — Admin/SHE only (toggle / set temporary suspension)
router.patch('/:id/status', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.id);
    if (!eq || eq.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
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
