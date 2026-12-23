const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const {
  ensureDefaultDepartmentsSeeded,
  invalidateDepartmentCache,
  listDepartments,
  getBuiltinDepartmentDefault,
  validateDepartmentInput
} = require('../utils/departmentCatalog');

// GET /api/departments — Public catalog of active departments (used by Register form & UI dropdowns)
router.get('/', async (req, res) => {
  try {
    const depts = await listDepartments({ activeOnly: true });
    res.json({
      success: true,
      count: depts.length,
      data: depts.map(d => ({
        id: d._id || d.id,
        code: d.code,
        name: d.name,
        shortName: d.shortName || d.name,
        isBuiltin: Boolean(d.isBuiltin),
        sortOrder: d.sortOrder ?? 100,
        isActive: d.isActive !== false
      }))
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/departments/manage — Admin view with all departments & user/equipment usage counts
router.get('/manage', protect, authorize('admin'), async (req, res) => {
  try {
    const [depts, users, equips] = await Promise.all([
      listDepartments({ activeOnly: false }),
      DB.User.find({}),
      DB.Equipment.find({ isActive: true })
    ]);

    const userCounts = {};
    for (const u of users) {
      const code = String(u?.department || '').trim().toUpperCase();
      if (!code) continue;
      userCounts[code] = (userCounts[code] || 0) + 1;
    }

    const equipmentCounts = {};
    for (const eq of equips) {
      const code = String(eq?.department || '').trim().toUpperCase();
      if (!code) continue;
      equipmentCounts[code] = (equipmentCounts[code] || 0) + 1;
    }

    res.json({
      success: true,
      count: depts.length,
      data: depts,
      userCounts,
      equipmentCounts
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/departments — Admin adds a new department
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const existing = await ensureDefaultDepartmentsSeeded();
    const { data, error } = validateDepartmentInput(req.body);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const dupCode = existing.find(
      d => String(d.code || '').trim().toUpperCase() === data.code
    );
    if (dupCode) {
      return res.status(400).json({
        success: false,
        message: `รหัสย่อแผนก "${data.code}" มีอยู่ในระบบแล้ว`
      });
    }

    const maxSort = existing.reduce((max, d) => Math.max(max, Number(d.sortOrder || 0)), 7);
    const created = await DB.Department.create({
      ...data,
      isBuiltin: false,
      sortOrder: maxSort + 1,
      updatedBy: req.user.name || ''
    });
    invalidateDepartmentCache();

    res.status(201).json({
      success: true,
      message: `เพิ่มแผนก "${created.code} — ${created.name}" สำเร็จ`,
      data: created
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ success: false, message: 'รหัสย่อแผนกนี้มีในระบบแล้ว' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/departments/:id — Admin edits department name, shortName, active status, or unused custom code
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultDepartmentsSeeded();
    const current = await DB.Department.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลแผนกที่ต้องการแก้ไข' });
    }

    const { data, error } = validateDepartmentInput(req.body, current);
    if (error) {
      return res.status(400).json({ success: false, message: error });
    }

    const currentId = String(current._id || current.id);
    const currentCode = String(current.code || '').trim().toUpperCase();
    const codeChanged = data.code !== currentCode;

    if (codeChanged) {
      if (current.isBuiltin) {
        return res.status(400).json({
          success: false,
          message: `ไม่สามารถเปลี่ยนรหัสย่อแผนกมาตรฐาน "${currentCode}" ได้ (สามารถแก้ไขชื่อแผนกได้ตามต้องการ)`
        });
      }
      const existingEquips = await DB.Equipment.find({ department: currentCode });
      if (existingEquips.length > 0) {
        return res.status(400).json({
          success: false,
          message: `ไม่สามารถเปลี่ยนรหัสย่อ "${currentCode}" ได้ เนื่องจากมีเครื่องใช้ไฟฟ้าใช้รหัสขึ้นต้นด้วย ${currentCode}- อยู่แล้ว ${existingEquips.length} เครื่อง`
        });
      }
      const allDepts = await DB.Department.find({});
      const dup = allDepts.find(
        d => String(d._id || d.id) !== currentId && String(d.code || '').trim().toUpperCase() === data.code
      );
      if (dup) {
        return res.status(400).json({
          success: false,
          message: `รหัสย่อแผนก "${data.code}" ซ้ำกับแผนกที่มีอยู่แล้ว`
        });
      }
    }

    const updated = await DB.Department.findByIdAndUpdate(
      currentId,
      {
        ...data,
        updatedBy: req.user.name || ''
      },
      { new: true }
    );

    if (codeChanged) {
      await DB.User.updateMany({ department: currentCode }, { department: updated.code });
    }
    invalidateDepartmentCache();

    res.json({
      success: true,
      message: `บันทึกข้อมูลแผนก "${updated.code} — ${updated.name}" สำเร็จ`,
      data: updated
    });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(400).json({ success: false, message: 'รหัสย่อแผนกนี้มีในระบบแล้ว' });
    }
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/departments/:id/reset — Reset a built-in department back to standard default name
router.post('/:id/reset', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultDepartmentsSeeded();
    const current = await DB.Department.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลแผนก' });
    }

    const idStr = String(current._id || current.id);
    const defaults = getBuiltinDepartmentDefault(idStr, current.code);
    if (!current.isBuiltin || !defaults) {
      return res.status(400).json({
        success: false,
        message: 'เฉพาะแผนกมาตรฐาน 7 แผนกเริ่มต้นเท่านั้นที่รีเซ็ตได้'
      });
    }

    const updated = await DB.Department.findByIdAndUpdate(
      idStr,
      {
        code: defaults.code,
        name: defaults.name,
        shortName: defaults.shortName,
        isActive: true,
        updatedBy: req.user.name || ''
      },
      { new: true }
    );
    invalidateDepartmentCache();

    res.json({
      success: true,
      message: `รีเซ็ตชื่อแผนก "${updated.code}" เป็นค่ามาตรฐานเริ่มต้นเรียบร้อย`,
      data: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/departments/:id — Admin deletes an unused custom department
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    await ensureDefaultDepartmentsSeeded();
    const current = await DB.Department.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบข้อมูลแผนกที่ต้องการลบ' });
    }
    if (current.isBuiltin) {
      return res.status(400).json({
        success: false,
        message: 'ไม่สามารถลบแผนกมาตรฐานทั้ง 7 แผนกได้ (สามารถแก้ไขชื่อหรือซ่อนจากตัวเลือกได้)'
      });
    }

    const code = String(current.code || '').trim().toUpperCase();
    const [activeEquips, deptUsers] = await Promise.all([
      DB.Equipment.find({ department: code, isActive: true }),
      DB.User.find({ department: code })
    ]);

    if (activeEquips.length > 0 || deptUsers.length > 0) {
      return res.status(400).json({
        success: false,
        message: `ไม่สามารถลบแผนก "${code}" ได้ เนื่องจากยังมีผู้ใช้งาน (${deptUsers.length} คน) หรือเครื่องใช้ไฟฟ้า (${activeEquips.length} เครื่อง) อยู่ในแผนกนี้`
      });
    }

    await DB.Department.deleteMany({ _id: current._id || current.id });
    invalidateDepartmentCache();
    res.json({
      success: true,
      message: `ลบแผนก "${code} — ${current.name}" เรียบร้อย`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
