const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const { getDefaultChecklist } = require('../data/checklists');
const {
  ALL_32_EQUIPMENT_TYPES,
  getBuiltinNameById,
  buildDefaultTemplateForBuiltin,
  ensureDefaultEquipmentTypesSeeded,
  invalidateEquipmentTypeCache,
  listEquipmentTypes,
  validateAndNormalizeEquipmentTypeInput
} = require('../utils/equipmentTypeCatalog');

// GET /api/equipment-types — Authenticated users read active types; Admin can request includeInactive=true
router.get('/', protect, async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === 'true' && req.user?.role === 'admin';
    const [types, activeEquips] = await Promise.all([
      listEquipmentTypes({ activeOnly: !includeInactive }),
      DB.Equipment.find({ isActive: true })
    ]);

    const usageCounts = {};
    for (const eq of activeEquips) {
      const t = String(eq?.type || '').trim();
      if (!t) continue;
      usageCounts[t] = (usageCounts[t] || 0) + 1;
    }

    res.json({
      success: true,
      count: types.length,
      data: types,
      usageCounts
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/equipment-types/default-checklist — Helper preset items for creating new equipment types
router.get('/default-checklist', protect, authorize('admin'), (req, res) => {
  const items = getDefaultChecklist();
  res.json({ success: true, count: items.length, data: items });
});

// POST /api/equipment-types — Admin creates a new custom equipment type & checklist
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const existing = await ensureDefaultEquipmentTypesSeeded();
    const { data, error } = validateAndNormalizeEquipmentTypeInput(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const dup = existing.find(
      r => String(r.name || '').trim().toLowerCase() === data.name.toLowerCase()
    );
    if (dup) {
      return res.status(400).json({
        success: false,
        message: `ประเภทอุปกรณ์ "${data.name}" มีอยู่ในระบบแล้ว`
      });
    }

    const maxSort = existing.reduce((max, r) => Math.max(max, Number(r.sortOrder || 0)), 32);
    const created = await DB.EquipmentType.create({
      ...data,
      isBuiltin: false,
      sortOrder: maxSort + 1,
      updatedBy: req.user.name || ''
    });
    invalidateEquipmentTypeCache();

    res.status(201).json({
      success: true,
      message: `เพิ่มประเภทอุปกรณ์ "${created.name}" และเช็คลิสต์ ${created.items.length} ข้อสำเร็จ`,
      data: created
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ success: false, message: 'ชื่อประเภทอุปกรณ์นี้มีในระบบแล้ว' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/equipment-types/:id — Admin edits type name, checklist items, frequency & format
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultEquipmentTypesSeeded();
    const current = await DB.EquipmentType.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบประเภทอุปกรณ์ที่ต้องการแก้ไข' });
    }

    const { data, error } = validateAndNormalizeEquipmentTypeInput(req.body, current);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const allTypes = await DB.EquipmentType.find({});
    const currentId = String(current._id || current.id);
    const dup = allTypes.find(
      r =>
        String(r._id || r.id) !== currentId &&
        String(r.name || '').trim().toLowerCase() === data.name.toLowerCase()
    );
    if (dup) {
      return res.status(400).json({
        success: false,
        message: `ชื่อประเภทอุปกรณ์ "${data.name}" ซ้ำกับรายการที่มีอยู่แล้ว`
      });
    }

    const updated = await DB.EquipmentType.findByIdAndUpdate(
      currentId,
      {
        ...data,
        updatedBy: req.user.name || ''
      },
      { new: true }
    );

    // Propagate type rename cleanly across active/historical equipment & inspection snapshots
    let updatedEquipmentCount = 0;
    if (current.name && updated.name && current.name !== updated.name) {
      const eqRes = await DB.Equipment.updateMany(
        { type: current.name },
        { type: updated.name }
      );
      updatedEquipmentCount = eqRes?.modifiedCount || 0;
      await DB.Inspection.updateMany(
        { equipmentCategory: current.name },
        { equipmentCategory: updated.name }
      );
    }
    invalidateEquipmentTypeCache();

    res.json({
      success: true,
      message: updatedEquipmentCount > 0
        ? `อัปเดต "${updated.name}" และเปลี่ยนชื่อประเภทในทะเบียน ${updatedEquipmentCount} เครื่องเรียบร้อย`
        : `บันทึกการแก้ไขเช็คลิสต์ "${updated.name}" สำเร็จ`,
      updatedEquipmentCount,
      data: updated
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ success: false, message: 'ชื่อประเภทอุปกรณ์นี้มีในระบบแล้ว' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/equipment-types/:id/reset — Admin resets a built-in type back to SCML/JDE default template
router.post('/:id/reset', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultEquipmentTypesSeeded();
    const current = await DB.EquipmentType.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบประเภทอุปกรณ์' });
    }

    const idStr = String(current._id || current.id);
    const builtinName =
      getBuiltinNameById(idStr) ||
      (ALL_32_EQUIPMENT_TYPES.includes(current.name) ? current.name : null);

    if (!current.isBuiltin && !builtinName) {
      return res.status(400).json({
        success: false,
        message: 'เฉพาะประเภทอุปกรณ์มาตรฐาน 32 รายการเท่านั้นที่รีเซ็ตกลับเป็นค่าเริ่มต้นได้'
      });
    }

    const idx = Math.max(0, ALL_32_EQUIPMENT_TYPES.indexOf(builtinName));
    const defaults = buildDefaultTemplateForBuiltin(builtinName, idx);

    const updated = await DB.EquipmentType.findByIdAndUpdate(
      idStr,
      {
        name: defaults.name,
        frequency: defaults.frequency,
        optionStyle: defaults.optionStyle,
        allowNa: defaults.allowNa,
        requirePhoto: defaults.requirePhoto,
        description: defaults.description,
        items: defaults.items,
        itemPhotoRequired: defaults.itemPhotoRequired,
        isActive: true,
        updatedBy: req.user.name || ''
      },
      { new: true }
    );

    if (current.name && current.name !== defaults.name) {
      await DB.Equipment.updateMany({ type: current.name }, { type: defaults.name });
      await DB.Inspection.updateMany({ equipmentCategory: current.name }, { equipmentCategory: defaults.name });
    }
    invalidateEquipmentTypeCache();

    res.json({
      success: true,
      message: `รีเซ็ตเช็คลิสต์ "${updated.name}" เป็นค่ามาตรฐานเริ่มต้นเรียบร้อย`,
      data: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/equipment-types/:id — Admin deletes unused custom equipment types
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultEquipmentTypesSeeded();
    const current = await DB.EquipmentType.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบประเภทอุปกรณ์ที่ต้องการลบ' });
    }
    if (current.isBuiltin) {
      return res.status(400).json({
        success: false,
        message: 'ไม่สามารถลบประเภทอุปกรณ์มาตรฐานทั้ง 32 ประเภทได้ (สามารถปิดการใช้งานชั่วคราวหรือแก้ไขเช็คลิสต์แทนได้)'
      });
    }

    const activeEquips = await DB.Equipment.find({ type: current.name, isActive: true });
    if (activeEquips.length > 0) {
      return res.status(400).json({
        success: false,
        message: `ไม่สามารถลบประเภท "${current.name}" ได้ เนื่องจากยังมีเครื่องใช้ไฟฟ้าในทะเบียนใช้งานอยู่ ${activeEquips.length} เครื่อง`
      });
    }

    await DB.EquipmentType.deleteMany({ _id: current._id || current.id });
    invalidateEquipmentTypeCache();
    res.json({
      success: true,
      message: `ลบประเภทอุปกรณ์ "${current.name}" เรียบร้อย`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
