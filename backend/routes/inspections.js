const express = require('express');
const router = express.Router();
const DB = require('../database');
const upload = require('../middleware/upload');
const azureStorage = require('../middleware/azureStorage');
const { protect, authorize } = require('../middleware/auth');
const {
  EQUIPMENT_CHECKLISTS,
  ALL_32_EQUIPMENT_TYPES,
  getChecklistForType,
  getDefaultChecklist
} = require('../data/checklists');
const {
  isDailyInspectionEquipment,
  getBangkokDateString,
  normalizeInspectionDate,
  resolveInspectionDate,
  buildDailyMonthlyMatrix
} = require('../utils/inspectionSummary');

const DEFAULT_CHECKLIST = getDefaultChecklist();

// GET /api/inspections
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    if (req.query.equipmentId) {
      const targetEquip = await DB.Equipment.findById(req.query.equipmentId);
      if (!targetEquip) {
        return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });
      }
      if (req.user.role === 'representative' && targetEquip.department !== req.user.department) {
        return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์เข้าถึงข้อมูลการตรวจของแผนกอื่น' });
      }
      filter.equipment = req.query.equipmentId;
    } else {
      if (req.user.role === 'representative') filter.department = req.user.department;
      else if (req.query.department) filter.department = req.query.department;
    }
    if (req.query.month) filter.inspectionMonth = req.query.month;
    if (req.query.result) filter.overallResult = req.query.result;

    const inspections = await DB.Inspection.find(filter)
      .populate('equipment', 'assetId name type location brand model department subDepartment workZone photos')
      .populate('inspector', 'name employeeId department responsibleArea')
      .sort({ submittedAt: -1 });

    const filteredInspections = inspections.filter(i => {
      const freq = i.inspectionFrequency || (isDailyInspectionEquipment({ type: i.equipmentCategory || i.equipment?.type }) ? 'daily' : 'monthly');
      if (req.query.frequency && freq !== req.query.frequency) return false;
      if (req.query.subDepartment && i.equipment?.subDepartment !== req.query.subDepartment) return false;
      if (req.query.workZone && i.equipment?.workZone !== req.query.workZone) return false;
      return true;
    });

    const signedInspections = filteredInspections.map(i => {
      const signed = azureStorage.signInspectionPhotos(i);
      return {
        ...signed,
        inspectionFrequency: signed.inspectionFrequency || (isDailyInspectionEquipment({ type: signed.equipmentCategory || signed.equipment?.type }) ? 'daily' : 'monthly'),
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
    const equipFilter = { isActive: true };
    const inspFilter = { inspectionMonth: month };

    if (req.user.role === 'representative') {
      equipFilter.department = req.user.department;
      inspFilter.department = req.user.department;
    } else if (req.query.department) {
      equipFilter.department = req.query.department;
      inspFilter.department = req.query.department;
    }

    const [equipments, monthInspections] = await Promise.all([
      DB.Equipment.find(equipFilter).sort({ department: 1, assetId: 1 }),
      DB.Inspection.find(inspFilter).sort({ submittedAt: 1 })
    ]);

    const scopedEquipments = req.query.subDepartment
      ? equipments.filter(e => e.subDepartment === req.query.subDepartment)
      : equipments;

    const matrix = buildDailyMonthlyMatrix(scopedEquipments, monthInspections, month);
    res.json({ success: true, ...matrix });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/inspections/checklist-template
router.get('/checklist-template', protect, (req, res) => {
  const type = req.query.type;
  if (type) {
    const list = getChecklistForType(type);
    return res.json({ success: true, equipmentType: type, count: list.length, data: list });
  }
  res.json({ success: true, count: DEFAULT_CHECKLIST.length, data: DEFAULT_CHECKLIST, allTypes: ALL_32_EQUIPMENT_TYPES });
});

// GET /api/inspections/checklist/:equipmentId — get checklist specific to an equipment
router.get('/checklist/:equipmentId', protect, async (req, res) => {
  try {
    const eq = await DB.Equipment.findById(req.params.equipmentId);
    if (!eq) return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลเครื่องใช้ไฟฟ้า' });

    const list = getChecklistForType(eq.type, eq.name);
    res.json({
      success: true,
      equipmentId: eq._id || eq.id,
      equipmentAssetId: eq.assetId,
      equipmentName: eq.name,
      equipmentType: eq.type,
      count: list.length,
      data: list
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
    if (
      req.user.role === 'representative' &&
      inspection.department !== req.user.department &&
      inspection.equipment?.department !== req.user.department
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
            defectDescription, notes, inspectionMonth, inspectionDate, responsibleArea } = req.body;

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

    if (req.user.role === 'representative' && equipment.department !== req.user.department) {
      return res.status(403).json({ success: false, message: 'ไม่มีสิทธิ์ตรวจเครื่องของแผนกอื่น' });
    }

    const submittedAt = new Date().toISOString();
    const frequency = isDailyInspectionEquipment(equipment) ? 'daily' : 'monthly';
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
    if (req.user.role === 'representative' && inspection.department !== req.user.department) {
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

module.exports = router;
