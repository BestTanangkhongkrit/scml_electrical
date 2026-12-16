const express = require('express');
const router = express.Router();
const DB = require('../database');
const upload = require('../middleware/upload');
const azureStorage = require('../middleware/azureStorage');
const { protect, authorize } = require('../middleware/auth');
const {
  cleanupTempFiles,
  mergeRetainedAndUploadedPhotos,
  buildUploadFieldsMiddleware
} = require('../utils/photoHelpers');
const { getDefaultChecklist } = require('../data/checklists');
const {
  isDailyInspectionEquipment,
  getBangkokDateString,
  normalizeInspectionDate,
  resolveInspectionDate,
  buildDailyMonthlyMatrix
} = require('../utils/inspectionSummary');
const {
  getDailyTypeSet,
  listEquipmentTypes,
  resolveChecklistTemplate
} = require('../utils/equipmentTypeCatalog');

const DEFAULT_CHECKLIST = getDefaultChecklist();
const handleInspectionEditUpload = buildUploadFieldsMiddleware([{ name: 'photosAfter', maxCount: 5 }], 5);

const CHECKLIST_STATUS_LABELS = { pass: 'ผ่าน', fail: 'ไม่ผ่าน', na: 'N/A' };
const REPAIR_STATUS_LABELS = { none: 'ไม่มีข้อบกพร่อง', pending: 'รอการซ่อม', repaired: 'ซ่อมแซมแล้ว' };
const RESULT_LABELS = { pass: 'ผ่านเกณฑ์', fail: 'ไม่ผ่านเกณฑ์' };

function normalizeChecklistInput(rawChecklist) {
  let parsed = rawChecklist;
  if (typeof rawChecklist === 'string') {
    parsed = JSON.parse(rawChecklist);
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;

  const validStatuses = new Set(['pass', 'fail', 'na']);
  const normalized = [];
  for (const entry of parsed) {
    const itemText = String(entry?.item || '').trim();
    const status = String(entry?.status || '').trim();
    if (!itemText || !validStatuses.has(status)) return null;
    normalized.push({
      item: itemText,
      status,
      note: String(entry?.note ?? '').trim()
    });
  }
  return normalized;
}

function buildInspectionEditChanges(current, next, nextPhotosCanonical, currentPhotosCanonical, isDaily) {
  const changes = [];
  if (current.overallResult !== next.overallResult) {
    changes.push(
      `ผลการตรวจรวม: ${RESULT_LABELS[current.overallResult] || current.overallResult} → ${RESULT_LABELS[next.overallResult] || next.overallResult}`
    );
  }

  const prevChecklist = Array.isArray(current.checklist) ? current.checklist : [];
  const nextChecklist = Array.isArray(next.checklist) ? next.checklist : [];
  const maxLen = Math.max(prevChecklist.length, nextChecklist.length);
  const itemChanges = [];
  for (let i = 0; i < maxLen; i++) {
    const oldItem = prevChecklist[i];
    const newItem = nextChecklist[i];
    if (!oldItem && newItem) {
      itemChanges.push(`เพิ่มข้อ ${i + 1}`);
      continue;
    }
    if (oldItem && !newItem) {
      itemChanges.push(`ลบข้อ ${i + 1}`);
      continue;
    }
    if (oldItem.status !== newItem.status) {
      itemChanges.push(
        `ข้อ ${i + 1} (${CHECKLIST_STATUS_LABELS[oldItem.status] || oldItem.status} → ${CHECKLIST_STATUS_LABELS[newItem.status] || newItem.status})`
      );
    } else if (String(oldItem.note || '').trim() !== String(newItem.note || '').trim()) {
      itemChanges.push(`หมายเหตุข้อ ${i + 1}`);
    }
  }
  if (itemChanges.length > 0) {
    const shown = itemChanges.slice(0, 4).join(', ');
    changes.push(
      `รายการตรวจเช็ค: ${shown}${itemChanges.length > 4 ? ` (+อีก ${itemChanges.length - 4} ข้อ)` : ''}`
    );
  }

  if ((current.repairStatus || 'none') !== next.repairStatus) {
    changes.push(
      `สถานะการซ่อม: ${REPAIR_STATUS_LABELS[current.repairStatus || 'none']} → ${REPAIR_STATUS_LABELS[next.repairStatus]}`
    );
  }
  if (String(current.defectDescription || '').trim() !== String(next.defectDescription || '').trim()) {
    changes.push('แก้ไขรายละเอียดข้อบกพร่อง');
  }
  if (String(current.responsibleArea || '').trim() !== String(next.responsibleArea || '').trim()) {
    changes.push(`พื้นที่รับผิดชอบ: "${current.responsibleArea || '-'}" → "${next.responsibleArea || '-'}"`);
  }
  if (isDaily && (current.inspectionDate || '') !== (next.inspectionDate || '')) {
    changes.push(`วันที่ตรวจ: ${current.inspectionDate || '-'} → ${next.inspectionDate || '-'}`);
  } else if (current.inspectionMonth !== next.inspectionMonth) {
    changes.push(`รอบเดือน: ${current.inspectionMonth} → ${next.inspectionMonth}`);
  }
  if (JSON.stringify(currentPhotosCanonical) !== JSON.stringify(nextPhotosCanonical)) {
    changes.push(`ภาพหลักฐาน: ${currentPhotosCanonical.length} ภาพ → ${nextPhotosCanonical.length} ภาพ`);
  }
  if (String(current.notes || '').trim() !== String(next.notes || '').trim()) {
    changes.push('แก้ไขหมายเหตุเพิ่มเติม');
  }

  return changes;
}

async function reconcileAfterInspectionMutation({
  equipmentId,
  department,
  affectedMonths = []
}) {
  const uniqueMonths = [...new Set(affectedMonths.filter(Boolean))];
  const removedStickerMonths = new Set();

  if (department && uniqueMonths.length > 0) {
    const activeEquips = await DB.Equipment.find({ department, isActive: true });
    const activeEquipIds = new Set(activeEquips.map(e => String(e._id || e.id)));

    for (const month of uniqueMonths) {
      const record = await DB.StickerRecord.findOne({ department, month });
      if (!record) continue;

      const monthInsps = await DB.Inspection.find({ department, inspectionMonth: month });
      const passInspMap = new Map();
      for (const insp of monthInsps) {
        const inspId = String(insp._id || insp.id || '');
        const eqRef = String(insp.equipment?._id || insp.equipment?.id || insp.equipment || '');
        if (inspId && activeEquipIds.has(eqRef) && insp.overallResult === 'pass') {
          passInspMap.set(inspId, eqRef);
        }
      }

      const origRefs = Array.isArray(record.inspections) ? record.inspections.map(id => String(id)) : [];
      const keptRefs = origRefs.filter(id => passInspMap.has(id));

      if (keptRefs.length === 0) {
        await DB.StickerRecord.deleteMany({ _id: record._id || record.id });
        removedStickerMonths.add(month);
      } else if (keptRefs.length !== origRefs.length) {
        const uniqueMachines = new Set(keptRefs.map(id => passInspMap.get(id))).size;
        const srUpdate = { inspections: keptRefs };
        if (record.status === 'pending') {
          srUpdate.quantityRequested = uniqueMachines;
        } else if (record.status === 'approved') {
          srUpdate.quantityApproved = Math.min(Number(record.quantityApproved || uniqueMachines), uniqueMachines);
        }
        await DB.StickerRecord.findByIdAndUpdate(record._id || record.id, srUpdate);
      }
    }
  }

  if (equipmentId) {
    const eq = await DB.Equipment.findById(equipmentId);
    if (eq) {
      const remaining = await DB.Inspection.find({ equipment: equipmentId }).sort({ submittedAt: -1 }).limit(1);
      const latestInsp = Array.isArray(remaining) ? remaining[0] : remaining;
      const eqPatch = {
        lastInspectedAt: latestInsp ? latestInsp.submittedAt : null
      };

      if (eq.currentStickerMonth && removedStickerMonths.has(eq.currentStickerMonth)) {
        const affixedRecords = await DB.StickerRecord.find({ department: eq.department, status: 'affixed' });
        const latestAffixedMonth = affixedRecords
          .map(r => r.month)
          .filter(Boolean)
          .sort()
          .pop() || null;
        eqPatch.currentStickerMonth = latestAffixedMonth;
      }

      await DB.Equipment.findByIdAndUpdate(equipmentId, eqPatch);
    }
  }
}

// GET /api/inspections
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    const forInspection = req.query.forInspection === '1' || req.query.forInspection === 'true';
    const currentUserId = String(req.user._id || req.user.id || '');
    const restrictToOwnDeptOrSelf =
      !req.query.equipmentId &&
      !forInspection &&
      req.user.role === 'representative' &&
      Boolean(req.user.department);

    if (req.query.equipmentId) {
      const targetEquip = await DB.Equipment.findById(req.query.equipmentId);
      if (!targetEquip) {
        return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
      }
      filter.equipment = req.query.equipmentId;
    } else if (!restrictToOwnDeptOrSelf && req.query.department) {
      filter.department = req.query.department;
    }
    if (req.query.month) filter.inspectionMonth = req.query.month;
    if (req.query.result) filter.overallResult = req.query.result;

    const [inspections, dailyTypes] = await Promise.all([
      DB.Inspection.find(filter)
        .populate('equipment', 'assetId name type location brand model department subDepartment workZone photos')
        .populate('inspector', 'name employeeId department responsibleArea')
        .sort({ submittedAt: -1 }),
      getDailyTypeSet()
    ]);

    const filteredInspections = inspections.filter(i => {
      if (restrictToOwnDeptOrSelf) {
        const inspUserId = String(i.inspector?._id || i.inspector?.id || i.inspector || '');
        const sameDept =
          i.department === req.user.department ||
          i.equipment?.department === req.user.department;
        if (!sameDept && inspUserId !== currentUserId) return false;
      }
      const freq = i.inspectionFrequency || (isDailyInspectionEquipment({ type: i.equipmentCategory || i.equipment?.type }, dailyTypes) ? 'daily' : 'monthly');
      if (req.query.frequency && freq !== req.query.frequency) return false;
      if (req.query.subDepartment && i.equipment?.subDepartment !== req.query.subDepartment) return false;
      if (req.query.workZone && i.equipment?.workZone !== req.query.workZone) return false;
      return true;
    });

    const signedInspections = filteredInspections.map(i => {
      const signed = azureStorage.signInspectionPhotos(i);
      return {
        ...signed,
        inspectionFrequency: signed.inspectionFrequency || (isDailyInspectionEquipment({ type: signed.equipmentCategory || signed.equipment?.type }, dailyTypes) ? 'daily' : 'monthly'),
        inspectionDate: resolveInspectionDate(signed)
      };
    });

    res.json({
      success: true,
      count: signedInspections.length,
      storageStatus: azureStorage.getStatus(),
      data: signedInspections
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inspections/daily-monthly-summary?month=2026-12&department=PD&subDepartment=PD1
router.get('/daily-monthly-summary', protect, async (req, res) => {
  try {
    const month = req.query.month || getBangkokDateString().slice(0, 7);
    const forInspection = req.query.forInspection === '1' || req.query.forInspection === 'true';
    const equipFilter = { isActive: true };
    const inspFilter = { inspectionMonth: month };

    if (req.user.role === 'representative' && req.user.department && !forInspection) {
      equipFilter.department = req.user.department;
      inspFilter.department = req.user.department;
    } else if (req.query.department) {
      equipFilter.department = req.query.department;
      inspFilter.department = req.query.department;
    }

    const [equipments, monthInspections, dailyTypes] = await Promise.all([
      DB.Equipment.find(equipFilter).sort({ department: 1, assetId: 1 }),
      DB.Inspection.find(inspFilter).sort({ submittedAt: 1 }),
      getDailyTypeSet()
    ]);

    const scopedEquipments = req.query.subDepartment
      ? equipments.filter(e => e.subDepartment === req.query.subDepartment)
      : equipments;

    const matrix = buildDailyMonthlyMatrix(scopedEquipments, monthInspections, month, dailyTypes);
    res.json({ success: true, ...matrix });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inspections/checklist-template
router.get('/checklist-template', protect, async (req, res) => {
  try {
    const type = req.query.type;
    if (type) {
      const template = await resolveChecklistTemplate(type);
      return res.json({
        success: true,
        equipmentType: type,
        count: template.items.length,
        data: template.items,
        template
      });
    }
    const types = await listEquipmentTypes({ activeOnly: false });
    res.json({
      success: true,
      count: DEFAULT_CHECKLIST.length,
      data: DEFAULT_CHECKLIST,
      allTypes: types.map(t => t.name),
      types
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inspections/checklist/:equipmentId — get checklist specific to an equipment
router.get('/checklist/:equipmentId', protect, async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.equipmentId);
    if (!eq) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });

    const template = await resolveChecklistTemplate(eq.type, eq.name);
    res.json({
      success: true,
      equipmentId: eq._id || eq.id,
      equipmentAssetId: eq.assetId,
      equipmentName: eq.name,
      equipmentType: eq.type,
      count: template.items.length,
      data: template.items,
      template
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inspections/:id
router.get('/:id', protect, async (req, res) => {
  try {
    const inspection = await DB.Inspection.findById(req.params.id)
      .populate('equipment')
      .populate('inspector', 'name employeeId department responsibleArea');
    if (!inspection) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลการตรวจ' });
    const currentUserId = String(req.user._id || req.user.id || '');
    const inspUserId = String(inspection.inspector?._id || inspection.inspector?.id || inspection.inspector || '');
    if (
      req.user.role === 'representative' &&
      req.user.department &&
      inspection.department !== req.user.department &&
      inspection.equipment?.department !== req.user.department &&
      inspUserId !== currentUserId
    ) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูลการตรวจของแผนกอื่น' });
    }
    res.json({ success: true, data: azureStorage.signInspectionPhotos(inspection) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/inspections — submit inspection with Azure photos
router.post('/', protect, upload.fields([
  { name: 'photosBefore', maxCount: 5 },
  { name: 'photosAfter', maxCount: 5 }
]), async (req, res) => {
  try {
    const { equipmentId, checklist, overallResult, hasDefect,
            defectDescription, notes, inspectionMonth, inspectionDate, responsibleArea,
            crossDepartmentConfirmed, crossDepartmentReason } = req.body;

    const equipment = await DB.Equipment.findById(equipmentId);
    if (!equipment || equipment.isActive === false) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
    }
    if (equipment.isSuspended) {
      return res.status(400).json({
        success: false,
        message: 'อุปกรณ์นี้อยู่ระหว่างงดใช้งานชั่วคราว ไม่สามารถบันทึกผลการตรวจเช็คได้'
      });
    }

    const userDept = req.user.department ? String(req.user.department).trim().toUpperCase() : '';
    const equipDept = String(equipment.department || '').trim().toUpperCase();
    const isCrossDepartment = Boolean(userDept && equipDept && userDept !== equipDept);
    const isCrossConfirmed =
      crossDepartmentConfirmed === true ||
      crossDepartmentConfirmed === 'true' ||
      crossDepartmentConfirmed === '1' ||
      crossDepartmentConfirmed === 1;

    if (req.user.role === 'representative' && isCrossDepartment && !isCrossConfirmed) {
      return res.status(403).json({
        success: false,
        code: 'CROSS_DEPARTMENT_CONFIRM_REQUIRED',
        message: `คุณอยู่แผนก ${userDept} หากจำเป็นต้องตรวจเช็คอุปกรณ์ของแผนก ${equipDept} กรุณายืนยันการตรวจแทนแผนกอื่นก่อนบันทึก`
      });
    }

    const dailyTypes = await getDailyTypeSet();
    const submittedAt = new Date().toISOString();
    const frequency = isDailyInspectionEquipment(equipment, dailyTypes) ? 'daily' : 'monthly';
    const resolvedDate = normalizeInspectionDate(inspectionDate, submittedAt);
    const month = inspectionMonth || (resolvedDate ? resolvedDate.slice(0, 7) : getBangkokDateString().slice(0, 7));

    // Process photo uploads through Microsoft Azure Blob Storage Service
    const photosBefore = [];
    if (req.files?.photosBefore) {
      for (const file of req.files.photosBefore) {
        const uploadResult = await azureStorage.uploadFile(file, {
          department: equipment.department,
          month,
          uploader: req.user.name,
          entityId: equipment.assetId
        });
        photosBefore.push(uploadResult.url);
      }
    }

    const photosAfter = [];
    if (req.files?.photosAfter) {
      for (const file of req.files.photosAfter) {
        const uploadResult = await azureStorage.uploadFile(file, {
          department: equipment.department,
          month,
          uploader: req.user.name,
          entityId: equipment.assetId
        });
        photosAfter.push(uploadResult.url);
      }
    }

    // Parse checklist
    let parsedChecklist;
    try {
      parsedChecklist = typeof checklist === 'string' ? JSON.parse(checklist) : checklist;
    } catch {
      parsedChecklist = DEFAULT_CHECKLIST.map(item => ({ item, status: 'pass', note: '' }));
    }

    const isDefective = hasDefect === 'true' || hasDefect === true || overallResult === 'fail';
    const area = responsibleArea || req.user.responsibleArea || equipment.location || '';

    // Create inspection record with all 5 main variables explicitly tracked
    const inspection = await DB.Inspection.create({
      equipment: equipmentId,
      equipmentAssetId: equipment.assetId,                     // รหัสอุปกรณ์เครื่องใช้ไฟฟ้า
      equipmentName: equipment.name,                           // ชื่ออุปกรณ์เครื่องใช้ไฟฟ้า
      equipmentCategory: equipment.type,                       // ประเภทของอุปกรณ์เครื่องใช้ไฟฟ้า
      department: equipment.department,                         // แผนก
      responsibleArea: area,                                    // พื้นที่รับผิดชอบ
      inspector: req.user._id || req.user.id,
      inspectorName: req.user.name,                            // ชื่อผู้ตรวจ
      inspectorDepartment: userDept,
      isCrossDepartment,
      crossDepartmentReason: isCrossDepartment ? String(crossDepartmentReason || '').trim() : '',
      inspectionMonth: month,
      inspectionFrequency: frequency,
      inspectionDate: resolvedDate,
      checklist: parsedChecklist,
      overallResult,
      photosBefore,                                             // Azure Blob URLs
      photosAfter,                                              // Azure Blob URLs
      hasDefect: isDefective,
      defectDescription: defectDescription || '',
      repairStatus: isDefective ? 'pending' : 'none',
      notes: notes || '',
      submittedAt
    });

    // Update equipment's last inspected info
    await DB.Equipment.findByIdAndUpdate(equipmentId, {
      lastInspectedAt: new Date().toISOString()
    });

    res.status(201).json({
      success: true,
      message: 'บันทึกผลการตรวจเช็คเครื่องมืออุปกรณ์สำเร็จ',
      azureStorageStatus: azureStorage.getStatus(),
      data: azureStorage.signInspectionPhotos(inspection)
    });
  } catch (err) {
    console.error('Inspection submit error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/inspections/:id/repair — record repair
router.put('/:id/repair', protect, async (req, res) => {
  try {
    const { repairedBy, notes } = req.body;
    const inspection = await DB.Inspection.findById(req.params.id);
    if (!inspection) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลการตรวจ' });
    const currentUserId = String(req.user._id || req.user.id || '');
    const inspUserId = String(inspection.inspector?._id || inspection.inspector?.id || inspection.inspector || '');
    if (
      req.user.role === 'representative' &&
      req.user.department &&
      inspection.department !== req.user.department &&
      inspUserId !== currentUserId
    ) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์บันทึกการซ่อมของแผนกอื่น' });
    }

    const updated = await DB.Inspection.findByIdAndUpdate(req.params.id, {
      repairStatus: 'repaired',
      repairedAt: new Date().toISOString(),
      repairedBy: repairedBy || req.user.name,
      overallResult: 'pass',
      stickerEligible: true,
      notes: notes ? `${inspection.notes || ''}\n[การซ่อม: ${notes}]` : inspection.notes
    }, { new: true });

    res.json({
      success: true,
      message: 'บันทึกการซ่อมบำรุงสำเร็จ อุปกรณ์ได้รับสิทธิ์สติกเกอร์แล้ว',
      data: azureStorage.signInspectionPhotos(updated)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/inspections/:id — Admin only (edit inspection & record edit history)
router.put('/:id', protect, authorize('admin'), handleInspectionEditUpload, async (req, res) => {
  try {
    const current = await DB.Inspection.findById(req.params.id);
    if (!current) {
      cleanupTempFiles(req.files);
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลการตรวจ' });
    }

    const inspId = String(current._id || current.id);
    const equipmentId = String(current.equipment?._id || current.equipment?.id || current.equipment || '');
    const equipment = equipmentId ? await DB.Equipment.findById(equipmentId) : null;
    const department = equipment?.department || current.department;
    const dailyTypes = await getDailyTypeSet();
    const isDaily = Boolean(
      current.inspectionFrequency === 'daily' ||
      (equipment && isDailyInspectionEquipment(equipment, dailyTypes))
    );

    let nextChecklist = Array.isArray(current.checklist) ? current.checklist : [];
    if (req.body.checklist !== undefined) {
      try {
        nextChecklist = normalizeChecklistInput(req.body.checklist);
      } catch {
        nextChecklist = null;
      }
      if (!nextChecklist) {
        cleanupTempFiles(req.files);
        return res.status(400).json({ success: false, message: 'ข้อมูลรายการตรวจเช็คไม่ถูกต้อง' });
      }
    }

    const hasAnyFail = nextChecklist.some(c => c.status === 'fail');
    const rawRepair = req.body.repairStatus !== undefined
      ? String(req.body.repairStatus || '').trim()
      : (current.repairStatus || 'none');

    let nextHasDefect = false;
    let nextRepairStatus = 'none';
    let nextOverallResult = 'pass';
    let nextDefectDescription = '';
    let nextRepairedAt = null;
    let nextRepairedBy = null;

    if (hasAnyFail) {
      nextHasDefect = true;
      nextRepairStatus = rawRepair === 'repaired' ? 'repaired' : 'pending';
      nextOverallResult = nextRepairStatus === 'repaired' ? 'pass' : 'fail';
      nextDefectDescription = req.body.defectDescription !== undefined
        ? String(req.body.defectDescription ?? '').trim()
        : String(current.defectDescription || '').trim();
      if (!nextDefectDescription) {
        cleanupTempFiles(req.files);
        return res.status(400).json({ success: false, message: 'กรุณาระบุรายละเอียดข้อบกพร่องที่พบ' });
      }
      nextRepairedAt = nextRepairStatus === 'repaired'
        ? (current.repairedAt || new Date().toISOString())
        : null;
      nextRepairedBy = nextRepairStatus === 'repaired'
        ? (current.repairedBy || req.user.name)
        : null;
    }

    const nextResponsibleArea = req.body.responsibleArea !== undefined
      ? String(req.body.responsibleArea ?? '').trim()
      : String(current.responsibleArea || '').trim();
    const nextNotes = req.body.notes !== undefined
      ? String(req.body.notes ?? '')
      : String(current.notes || '');

    const nextInspectionDate = req.body.inspectionDate !== undefined
      ? normalizeInspectionDate(req.body.inspectionDate, current.submittedAt)
      : (current.inspectionDate || '');

    let nextInspectionMonth = current.inspectionMonth;
    if (req.body.inspectionMonth !== undefined) {
      const m = String(req.body.inspectionMonth || '').trim();
      if (/^\d{4}-\d{2}$/.test(m)) {
        nextInspectionMonth = m;
      } else {
        cleanupTempFiles(req.files);
        return res.status(400).json({ success: false, message: 'รูปแบบเดือนที่ตรวจเช็คไม่ถูกต้อง (YYYY-MM)' });
      }
    } else if (isDaily && /^\d{4}-\d{2}-\d{2}$/.test(nextInspectionDate)) {
      nextInspectionMonth = nextInspectionDate.slice(0, 7);
    }

    const uploadedFiles = req.files?.photosAfter || [];
    const hasPhotosUpdate =
      uploadedFiles.length > 0 ||
      req.body.photosUpdated === 'true' ||
      req.body.photosUpdated === true ||
      req.body.existingPhotosAfter !== undefined;

    const currentPhotosCanonical = (Array.isArray(current.photosAfter) ? current.photosAfter : [])
      .map(u => azureStorage.stripBlobSasUrl(u))
      .filter(Boolean);

    let nextPhotosAfter = [...currentPhotosCanonical];
    if (hasPhotosUpdate) {
      nextPhotosAfter = await mergeRetainedAndUploadedPhotos({
        currentPhotos: current.photosAfter,
        existingParam: req.body.existingPhotosAfter,
        newFiles: uploadedFiles,
        department,
        month: nextInspectionMonth,
        uploader: req.user.name,
        entityId: equipment?.assetId || current.equipmentAssetId
      });
    }

    const editReason = String(req.body.editReason ?? '').trim();
    const nextSnapshot = {
      checklist: nextChecklist,
      overallResult: nextOverallResult,
      hasDefect: nextHasDefect,
      defectDescription: nextDefectDescription,
      repairStatus: nextRepairStatus,
      responsibleArea: nextResponsibleArea,
      inspectionDate: nextInspectionDate,
      inspectionMonth: nextInspectionMonth,
      notes: nextNotes
    };

    const changes = buildInspectionEditChanges(
      current,
      nextSnapshot,
      nextPhotosAfter,
      currentPhotosCanonical,
      isDaily
    );

    if (changes.length === 0 && !editReason) {
      cleanupTempFiles(req.files);
      return res.status(400).json({ success: false, message: 'ยังไม่มีข้อมูลที่เปลี่ยนแปลง' });
    }

    const historyEntry = {
      editedAt: new Date().toISOString(),
      editedBy: req.user.name || 'Admin',
      editedById: String(req.user._id || req.user.id || ''),
      reason: editReason,
      changes: changes.length > 0 ? changes : ['บันทึกหมายเหตุการแก้ไข']
    };
    const nextEditHistory = [
      ...(Array.isArray(current.editHistory) ? current.editHistory : []),
      historyEntry
    ];

    const updated = await DB.Inspection.findByIdAndUpdate(inspId, {
      ...nextSnapshot,
      repairedAt: nextRepairedAt,
      repairedBy: nextRepairedBy,
      stickerEligible: nextOverallResult === 'pass',
      photosAfter: nextPhotosAfter,
      editHistory: nextEditHistory
    }, { new: true });

    await reconcileAfterInspectionMutation({
      equipmentId,
      department,
      affectedMonths: [current.inspectionMonth, nextInspectionMonth]
    });

    const populated = await DB.Inspection.findById(inspId)
      .populate('equipment', 'assetId name type location brand model department subDepartment workZone photos')
      .populate('inspector', 'name employeeId department responsibleArea');
    const signed = azureStorage.signInspectionPhotos(populated || updated);

    res.json({
      success: true,
      message: 'แก้ไขผลการตรวจเช็คสำเร็จ',
      data: {
        ...signed,
        inspectionFrequency: signed.inspectionFrequency || (isDaily ? 'daily' : 'monthly'),
        inspectionDate: resolveInspectionDate(signed)
      }
    });
  } catch (err) {
    cleanupTempFiles(req.files);
    res.status(err.statusCode || 500).json({ success: false, message: err.message });
  }
});

// DELETE /api/inspections/:id — Admin only (delete specific inspection record)
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const current = await DB.Inspection.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลการตรวจ' });
    }

    const inspId = String(current._id || current.id);
    const equipmentId = String(current.equipment?._id || current.equipment?.id || current.equipment || '');
    const equipment = equipmentId ? await DB.Equipment.findById(equipmentId) : null;
    const department = equipment?.department || current.department;

    await DB.Inspection.deleteMany({ _id: inspId });
    await reconcileAfterInspectionMutation({
      equipmentId,
      department,
      affectedMonths: [current.inspectionMonth]
    });

    res.json({
      success: true,
      message: 'ลบผลการตรวจเช็คสำเร็จ'
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
