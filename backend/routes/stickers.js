const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const {
  canUserCrossDepartmentInspect,
  isDepartmentScopedRole
} = require('../utils/permissions');
const {
  summarizeEquipmentsForMonth,
  getBangkokDateString,
  isStickerRecordActive,
  countPassedNoDefect,
  resolveUnitStickerStatus
} = require('../utils/inspectionSummary');
const { getDailyTypeSet } = require('../utils/equipmentTypeCatalog');
const { listDepartments } = require('../utils/departmentCatalog');
const {
  normalizeSubUnit,
  isSubUnitRequiredDepartment,
  equipmentMatchesStickerUnit,
  getDepartmentStickerUnits,
  getAllowedSubUnitsForDepartment,
  formatStickerUnitDisplay,
  buildStickerKey
} = require('../utils/stickerUnits');

function getEquipRefId(insp) {
  if (!insp || !insp.equipment) return '';
  if (typeof insp.equipment === 'object') {
    return String(insp.equipment._id || insp.equipment.id || '');
  }
  return String(insp.equipment);
}

// GET /api/stickers — list sticker records (strictly own dept unless admin or cross-dept enabled)
router.get('/', protect, async (req, res) => {
  try {
    const filter = {};
    const allowCrossDept = canUserCrossDepartmentInspect(req.user);
    const userDept = req.user.department ? String(req.user.department).trim().toUpperCase() : '';
    const isRestrictedToOwnDept = req.user.role !== 'admin' && Boolean(userDept) && !allowCrossDept;

    if (isRestrictedToOwnDept) {
      if (req.query.department && String(req.query.department).trim().toUpperCase() !== userDept) {
        return res.json({ success: true, count: 0, data: [] });
      }
      filter.department = userDept;
    } else if (req.query.department) {
      filter.department = String(req.query.department).trim().toUpperCase();
    }
    if (req.query.subUnit !== undefined && req.query.subUnit !== '') {
      filter.subUnit = normalizeSubUnit(req.query.subUnit);
    }
    if (req.query.month) filter.month = req.query.month;
    if (req.query.status) filter.status = req.query.status;

    const [records, activeEquipments] = await Promise.all([
      DB.StickerRecord.find(filter)
        .populate('requestedBy', 'name')
        .populate('approvedBy', 'name')
        .sort({ createdAt: -1 }),
      DB.Equipment.find({ isActive: true })
    ]);

    const months = [...new Set(records.map(r => r.month).filter(Boolean))];
    const inspsByMonth = new Map();
    await Promise.all(months.map(async (m) => {
      inspsByMonth.set(m, await DB.Inspection.find({ inspectionMonth: m }));
    }));

    const activeRecords = records.filter((rec) => {
      const unitEquips = activeEquipments.filter(
        e => e && e.isActive !== false && equipmentMatchesStickerUnit(e, rec.department, rec.subUnit)
      );
      const monthInsps = inspsByMonth.get(rec.month) || [];
      return isStickerRecordActive(rec, unitEquips, monthInsps);
    });

    res.json({ success: true, count: activeRecords.length, data: activeRecords });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/stickers/readiness?month=2026-12 — per-unit 100% completion readiness & review list
router.get('/readiness', protect, async (req, res) => {
  try {
    const targetMonth = req.query.month || getBangkokDateString().slice(0, 7);
    const allowCrossDept = canUserCrossDepartmentInspect(req.user);
    const userDept = req.user.department ? String(req.user.department).trim().toUpperCase() : '';
    const isRestrictedToOwnDept = req.user.role !== 'admin' && Boolean(userDept) && !allowCrossDept;

    const equipFilter = { isActive: true };
    const inspFilter = { inspectionMonth: targetMonth };
    const stickerFilter = { month: targetMonth };

    if (isRestrictedToOwnDept) {
      if (req.query.department && String(req.query.department).trim().toUpperCase() !== userDept) {
        return res.json({ success: true, month: targetMonth, units: [] });
      }
      equipFilter.department = userDept;
      inspFilter.department = userDept;
      stickerFilter.department = userDept;
    } else if (req.query.department) {
      const reqDept = String(req.query.department).trim().toUpperCase();
      equipFilter.department = reqDept;
      inspFilter.department = reqDept;
      stickerFilter.department = reqDept;
    }

    const [equipments, monthInspections, stickerRecords, dailyTypes, catalogDepts] = await Promise.all([
      DB.Equipment.find(equipFilter).sort({ department: 1, assetId: 1 }),
      DB.Inspection.find(inspFilter),
      DB.StickerRecord.find(stickerFilter)
        .populate('requestedBy', 'name')
        .populate('approvedBy', 'name')
        .sort({ createdAt: -1 }),
      getDailyTypeSet(),
      listDepartments({ activeOnly: false })
    ]);

    const deptMetaMap = new Map(catalogDepts.filter(d => d?.code).map(d => [d.code, d]));
    const equipsByDept = new Map();
    for (const eq of equipments) {
      if (!eq || eq.isActive === false) continue;
      const dCode = String(eq.department || '').trim().toUpperCase();
      if (!dCode) continue;
      if (!equipsByDept.has(dCode)) equipsByDept.set(dCode, []);
      equipsByDept.get(dCode).push(eq);
    }

    let targetDepts;
    if (isRestrictedToOwnDept) {
      targetDepts = [userDept];
    } else if (req.query.department) {
      targetDepts = [String(req.query.department).trim().toUpperCase()];
    } else {
      const seen = new Set();
      targetDepts = [];
      for (const d of catalogDepts) {
        if (!d?.code) continue;
        if (d.isActive === false && !(equipsByDept.get(d.code)?.length > 0)) continue;
        if (!seen.has(d.code)) {
          seen.add(d.code);
          targetDepts.push(d.code);
        }
      }
      for (const dCode of equipsByDept.keys()) {
        if (!seen.has(dCode)) {
          seen.add(dCode);
          targetDepts.push(dCode);
        }
      }
    }

    const stickerByKey = new Map();
    for (const sr of stickerRecords) {
      const key = buildStickerKey(sr.department, sr.subUnit);
      if (!stickerByKey.has(key)) stickerByKey.set(key, sr);
    }

    const units = [];
    for (const dept of targetDepts) {
      const deptEquips = equipsByDept.get(dept) || [];
      const deptMeta = deptMetaMap.get(dept);
      const unitDefs = getDepartmentStickerUnits(dept, deptEquips, deptMeta?.shortName || dept);

      for (const u of unitDefs) {
        const uAllEquips = deptEquips.filter(e => equipmentMatchesStickerUnit(e, dept, u.subUnit));
        const uEquipIds = new Set(uAllEquips.map(e => String(e._id || e.id || '')));
        const uInsps = monthInspections.filter(i => uEquipIds.has(getEquipRefId(i)));
        const rollup = summarizeEquipmentsForMonth(uAllEquips, uInsps, dailyTypes);

        const rec =
          stickerByKey.get(buildStickerKey(dept, u.subUnit)) ||
          (!u.subUnit ? stickerByKey.get(buildStickerKey(dept, '')) : null) ||
          null;
        const activeRecord = rec && isStickerRecordActive(rec, uAllEquips, uInsps) ? rec : null;

        const allPassed100 =
          rollup.totalEquipment > 0 &&
          rollup.passed === rollup.totalEquipment &&
          rollup.failed === 0 &&
          rollup.pending === 0;
        const passedNoDefectCount = countPassedNoDefect(rollup.perEquipment);
        const unissuedCount = rollup.perEquipment.filter(
          item => item.monthlyResult === 'pass' && item.unissuedPassIds.length > 0
        ).length;
        const effectiveStickerStatus = resolveUnitStickerStatus(activeRecord, rollup);

        const workflowStage = activeRecord
          ? (effectiveStickerStatus === 'partial_affixed' && allPassed100 && unissuedCount > 0
              ? 'ready_for_rep'
              : effectiveStickerStatus)
          : rollup.totalEquipment === 0
            ? 'no_equipment'
            : allPassed100
              ? 'ready_for_rep'
              : rollup.failed > 0
                ? 'has_defects'
                : 'inspecting';

        const machines = rollup.perEquipment.map((item) => {
          const latest = item.latestInspection;
          const checklistItems = Array.isArray(latest?.checklist) ? latest.checklist : [];
          const photoCount =
            (Array.isArray(latest?.photosAfter) ? latest.photosAfter.length : 0) +
            checklistItems.reduce((sum, ci) => sum + (Array.isArray(ci?.photos) ? ci.photos.length : 0), 0);
          return {
            equipmentId: item.equipmentId,
            assetId: item.equipment?.assetId || '',
            name: item.equipment?.name || '',
            location: item.equipment?.location || '',
            subDepartment: item.equipment?.subDepartment || '',
            workZone: item.equipment?.workZone || '',
            isDaily: item.isDaily,
            monthlyResult: item.monthlyResult,
            hasDefect: Boolean(latest?.hasDefect),
            repairStatus: latest?.repairStatus || 'none',
            inspectorName: latest?.inspectorName || '',
            lastInspectedAt: latest?.submittedAt || null,
            checklistCount: checklistItems.length,
            photoCount
          };
        });

        units.push({
          key: buildStickerKey(dept, u.subUnit),
          department: dept,
          subUnit: u.subUnit,
          label: u.label,
          fullLabel: u.fullLabel,
          displayName: formatStickerUnitDisplay(dept, u.subUnit),
          totalEquipment: rollup.totalEquipment,
          suspendedCount: rollup.suspendedCount,
          inspected: rollup.inspected,
          passed: rollup.passed,
          passedNoDefectCount,
          failed: rollup.failed,
          pending: rollup.pending,
          completionRate: rollup.completionRate,
          allPassed100,
          unissuedCount,
          effectiveStickerStatus,
          workflowStage,
          record: activeRecord,
          machines
        });
      }
    }

    res.json({ success: true, month: targetMonth, units });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/stickers/request — strictly 'representative' submits sticker request after 100% pass
router.post('/request', protect, async (req, res) => {
  try {
    if (req.user.role !== 'representative') {
      return res.status(403).json({
        success: false,
        message: 'เฉพาะสิทธิ์ "ตัวแทนแผนก" เท่านั้นที่สามารถตรวจสอบความเรียบร้อยและส่งคำขอเบิกสติกเกอร์ได้'
      });
    }

    const allowCrossDept = canUserCrossDepartmentInspect(req.user);
    const userDept = req.user.department ? String(req.user.department).trim().toUpperCase() : '';
    const requestedDept = req.body.department ? String(req.body.department).trim().toUpperCase() : '';
    const dept = userDept
      ? (allowCrossDept && requestedDept ? requestedDept : userDept)
      : requestedDept;

    if (!dept) {
      return res.status(400).json({ success: false, message: 'กรุณาระบุแผนก' });
    }
    if (userDept && dept !== userDept && !allowCrossDept) {
      return res.status(403).json({
        success: false,
        message: 'ไม่มีสิทธิ์ขอเบิกสติกเกอร์ข้ามแผนก กรุณาติดต่อ Admin เพื่อเปิดสิทธิ์'
      });
    }

    const subUnit = normalizeSubUnit(req.body.subUnit);
    if (isSubUnitRequiredDepartment(dept)) {
      const allowedUnits = getAllowedSubUnitsForDepartment(dept);
      if (!subUnit || !allowedUnits.includes(subUnit)) {
        const hint = dept === 'PD' ? 'PD1 หรือ PD2' : 'QA, QC1 หรือ QC2';
        return res.status(400).json({
          success: false,
          message: `กรุณาระบุกลุ่มย่อย (${hint}) สำหรับการขอเบิกสติกเกอร์แผนก ${dept} แยกกัน`
        });
      }
    }

    const targetMonth = req.body.month || getBangkokDateString().slice(0, 7);
    const targetSubUnit = isSubUnitRequiredDepartment(dept) ? subUnit : '';

    const [existingRecords, deptEquipments, deptInspections, dailyTypes] = await Promise.all([
      DB.StickerRecord.find({ department: dept, month: targetMonth }),
      DB.Equipment.find({ department: dept, isActive: true }),
      DB.Inspection.find({ department: dept, inspectionMonth: targetMonth }),
      getDailyTypeSet()
    ]);

    const unitEquips = deptEquipments.filter(
      e => e && e.isActive !== false && equipmentMatchesStickerUnit(e, dept, targetSubUnit)
    );
    const unitEquipIds = new Set(unitEquips.map(e => String(e._id || e.id || '')));
    const unitInspections = deptInspections.filter(i => unitEquipIds.has(getEquipRefId(i)));

    const rollup = summarizeEquipmentsForMonth(unitEquips, unitInspections, dailyTypes);
    if (rollup.totalEquipment === 0) {
      return res.status(400).json({
        success: false,
        message: `ไม่มีเครื่องใช้ไฟฟ้าที่ใช้งานปกติใน ${formatStickerUnitDisplay(dept, targetSubUnit)} สำหรับขอเบิกสติกเกอร์`
      });
    }

    // Enforce 100% completion across all active non-suspended equipment in the dept/sub-unit
    if (rollup.passed < rollup.totalEquipment || rollup.failed > 0 || rollup.pending > 0) {
      return res.status(400).json({
        success: false,
        message:
          `ยังไม่สามารถขอเบิกสติกเกอร์ได้ ต้องตรวจผ่านครบทั้ง ${rollup.totalEquipment}/${rollup.totalEquipment} เครื่องก่อน ` +
          `(ผ่านแล้ว ${rollup.passed} เครื่อง` +
          `${rollup.failed > 0 ? `, ไม่ผ่าน ${rollup.failed} เครื่อง` : ''}` +
          `${rollup.pending > 0 ? `, ยังไม่ตรวจ ${rollup.pending} เครื่อง` : ''})`
      });
    }

    const passedMachines = rollup.perEquipment.filter(
      item => item.monthlyResult === 'pass' && item.unissuedPassIds.length > 0
    );

    const existingRecord = existingRecords.find(
      r => normalizeSubUnit(r.subUnit) === targetSubUnit
    );
    if (existingRecord) {
      const activeExisting = isStickerRecordActive(existingRecord, unitEquips, unitInspections);
      const effectiveExisting = activeExisting ? resolveUnitStickerStatus(existingRecord, rollup) : 'inactive';
      const canReplacePartial =
        effectiveExisting === 'partial_affixed' && passedMachines.length > 0;
      if (activeExisting && !canReplacePartial) {
        return res.status(400).json({
          success: false,
          message: `มีการเบิกสติกเกอร์ของ ${formatStickerUnitDisplay(dept, targetSubUnit)} ประจำเดือนนี้แล้ว`
        });
      }
      await DB.StickerRecord.deleteMany({ _id: existingRecord._id || existingRecord.id });
    }

    if (passedMachines.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'ไม่มีรายการตรวจที่ผ่านและยังไม่ได้เบิกสติกเกอร์'
      });
    }

    const record = await DB.StickerRecord.create({
      department: dept,
      subUnit: targetSubUnit,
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
    if (err.code === 11000) {
      return res.status(400).json({ success: false, message: 'มีการเบิกสติกเกอร์ของแผนก/กลุ่ม และเดือนนี้แล้ว' });
    }
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/stickers/:id/approve — SHE/Admin approves pending request
// Supports approvalMode: 'all' | 'passed_no_defect' | 'custom'
router.patch('/:id/approve', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const record = await DB.StickerRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'ไม่พบรายการ' });
    if (record.status !== 'pending') {
      return res.status(400).json({ success: false, message: 'รายการนี้ไม่ได้อยู่ในสถานะรออนุมัติ' });
    }

    const approvalMode = String(req.body?.approvalMode || 'all').trim();
    const VALID_MODES = ['all', 'passed_no_defect', 'custom'];
    if (!VALID_MODES.includes(approvalMode)) {
      return res.status(400).json({ success: false, message: 'รูปแบบการอนุมัติไม่ถูกต้อง' });
    }

    const recordSubUnit = normalizeSubUnit(record.subUnit);
    const [deptEquipments, deptInspections, dailyTypes] = await Promise.all([
      DB.Equipment.find({ department: record.department, isActive: true }),
      DB.Inspection.find({ department: record.department, inspectionMonth: record.month }),
      getDailyTypeSet()
    ]);

    const unitEquips = deptEquipments.filter(
      e => e && e.isActive !== false && equipmentMatchesStickerUnit(e, record.department, recordSubUnit)
    );
    const unitEquipIds = new Set(unitEquips.map(e => String(e._id || e.id || '')));
    const unitInspections = deptInspections.filter(i => unitEquipIds.has(getEquipRefId(i)));
    const rollup = summarizeEquipmentsForMonth(unitEquips, unitInspections, dailyTypes);

    const recordInspIds = Array.isArray(record.inspections) ? record.inspections.map(id => String(id)) : [];
    const recordInspSet = new Set(recordInspIds);

    let approvedQty = Number(record.quantityRequested || 0);
    let issuedInspIds = [...recordInspIds];
    let modeNote = `อนุมัติจำนวนทั้งหมด (${approvedQty} ดวง)`;

    if (approvalMode === 'passed_no_defect') {
      const cleanPassedMachines = rollup.perEquipment.filter(
        item => item.monthlyResult === 'pass' && !item.latestInspection?.hasDefect
      );
      if (cleanPassedMachines.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'ไม่พบเครื่องใช้ไฟฟ้าที่ผ่านเกณฑ์และไม่มีข้อบกพร่องสำหรับอนุมัติในรายการนี้'
        });
      }
      const cleanInspIds = cleanPassedMachines
        .map(item => String(item.latestInspection?._id || item.latestInspection?.id || ''))
        .filter(Boolean);
      const intersectingIds = recordInspIds.length > 0
        ? cleanInspIds.filter(id => recordInspSet.has(id))
        : cleanInspIds;
      issuedInspIds = intersectingIds.length > 0 ? intersectingIds : cleanInspIds;
      approvedQty = cleanPassedMachines.length;
      modeNote = `อนุมัติเฉพาะตัวที่ผ่าน/ไม่มีข้อบกพร่อง (${approvedQty} ดวง)`;
    } else if (approvalMode === 'custom') {
      const rawCustom = req.body?.quantityApproved;
      const customQty = Number(rawCustom);
      if (
        rawCustom === undefined ||
        rawCustom === null ||
        String(rawCustom).trim() === '' ||
        !Number.isInteger(customQty) ||
        customQty < 1 ||
        customQty > 9999
      ) {
        return res.status(400).json({
          success: false,
          message: 'กรุณาระบุจำนวนสติกเกอร์ที่อนุมัติเป็นตัวเลขจำนวนเต็มตั้งแต่ 1 ดวงขึ้นไป'
        });
      }
      approvedQty = customQty;
      issuedInspIds = recordInspIds.slice(0, Math.min(recordInspIds.length, approvedQty));
      modeNote = `ระบุจำนวนสติกเกอร์เอง (${approvedQty} ดวง)`;
    }

    const updated = await DB.StickerRecord.findByIdAndUpdate(req.params.id, {
      status: 'approved',
      quantityApproved: approvedQty,
      inspections: issuedInspIds,
      approvedBy: req.user._id || req.user.id,
      approvedByName: req.user.name,
      approvedAt: new Date().toISOString(),
      notes: modeNote
    }, { new: true });

    if (issuedInspIds.length > 0) {
      await DB.Inspection.updateMany(
        { _id: { $in: issuedInspIds } },
        { stickerIssued: true, stickerIssuedAt: new Date().toISOString() }
      );
    }

    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/stickers/:id/affixed — representative, inspector, SHE, or Admin confirms stickers affixed on equipment
router.patch('/:id/affixed', protect, async (req, res) => {
  try {
    const record = await DB.StickerRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'ไม่พบรายการ' });
    if (!['admin', 'she', 'representative', 'inspector'].includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: 'เฉพาะผู้ดูแลระบบ จป. (SHE) ตัวแทนแผนก หรือผู้ตรวจเท่านั้นที่สามารถยืนยันการติดสติกเกอร์ได้'
      });
    }

    const allowCrossDept = canUserCrossDepartmentInspect(req.user);
    if (
      isDepartmentScopedRole(req.user.role) &&
      req.user.department &&
      record.department !== req.user.department &&
      !allowCrossDept
    ) {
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

    if (Array.isArray(record.inspections) && record.inspections.length > 0) {
      await DB.Inspection.updateMany(
        { _id: { $in: record.inspections } },
        { stickerAffixed: true, stickerAffixedAt: new Date().toISOString() }
      );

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

// DELETE /api/stickers/:id — Admin/SHE resets a sticker request or stale partial record for re-request
router.delete('/:id', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const record = await DB.StickerRecord.findById(req.params.id);
    if (!record) return res.status(404).json({ success: false, message: 'ไม่พบรายการ' });

    const recSubUnit = normalizeSubUnit(record.subUnit);
    const [deptEquipments, monthInspections] = await Promise.all([
      DB.Equipment.find({ department: record.department, isActive: true }),
      DB.Inspection.find({ department: record.department, inspectionMonth: record.month })
    ]);
    const unitEquipIds = new Set(
      deptEquipments
        .filter(e => e && e.isActive !== false && equipmentMatchesStickerUnit(e, record.department, recSubUnit))
        .map(e => String(e._id || e.id || ''))
        .filter(Boolean)
    );
    const idsToReset = new Set(
      (Array.isArray(record.inspections) ? record.inspections : []).map(id => String(id)).filter(Boolean)
    );
    for (const insp of monthInspections) {
      if (unitEquipIds.has(getEquipRefId(insp))) {
        const iid = String(insp._id || insp.id || '');
        if (iid) idsToReset.add(iid);
      }
    }

    if (idsToReset.size > 0) {
      await DB.Inspection.updateMany(
        { _id: { $in: [...idsToReset] } },
        {
          stickerIssued: false,
          stickerIssuedAt: null,
          stickerAffixed: false,
          stickerAffixedAt: null
        }
      );
    }

    await DB.StickerRecord.deleteMany({ _id: record._id || record.id });
    res.json({ success: true, message: 'ล้างสถานะคำขอสติกเกอร์เรียบร้อยแล้ว' });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

module.exports = router;
