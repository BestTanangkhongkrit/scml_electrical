const express = require('express');
const router = express.Router();
const DB = require('../database');
const bcrypt = require('bcryptjs');
const { protect, authorize } = require('../middleware/auth');
const {
  normalizeUserRole,
  buildAuthUserPayload,
  extractPermissionOverridesFromBody,
  syncExpiredUserPermissions,
  sortUsersForHierarchy
} = require('../utils/permissions');
const { getValidDepartmentCodes } = require('../utils/departmentCatalog');

// GET /api/users — Admin/SHE only
router.get('/', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const users = await DB.User.find().select('-password').sort({ createdAt: -1 });
    const syncedUsers = await Promise.all(users.map(u => syncExpiredUserPermissions(DB, u)));
    const payloads = sortUsersForHierarchy(syncedUsers.map(u => buildAuthUserPayload(u)));
    res.json({ success: true, count: payloads.length, data: payloads });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users — Admin only
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const {
      employeeId,
      name,
      username,
      password,
      role,
      department,
      position,
      responsibleArea,
      phone,
      isActive
    } = req.body;

    if (!employeeId || !name || !username || !password) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (ชื่อ-นามสกุล, รหัสพนักงาน, Username, รหัสผ่าน)'
      });
    }

    const normalizedUsername = String(username).trim().toLowerCase();
    const existing = await DB.User.findOne({ username: normalizedUsername });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Username นี้ถูกใช้งานแล้ว' });
    }

    const existingEmp = await DB.User.findOne({ employeeId: String(employeeId).trim() });
    if (existingEmp) {
      return res.status(400).json({ success: false, message: 'รหัสพนักงานนี้มีในระบบแล้ว' });
    }

    const assignedRole = normalizeUserRole(role || 'inspector');
    const permOverrides = extractPermissionOverridesFromBody(req.body, assignedRole);

    let normalizedDept = null;
    if (department) {
      normalizedDept = String(department).trim().toUpperCase();
      const validDepts = await getValidDepartmentCodes();
      if (!validDepts.includes(normalizedDept)) {
        return res.status(400).json({ success: false, message: `ไม่พบแผนก "${normalizedDept}" ในระบบ` });
      }
    }

    const user = await DB.User.create({
      employeeId: String(employeeId).trim(),
      name: String(name).trim(),
      username: normalizedUsername,
      password,
      role: assignedRole,
      department: normalizedDept,
      position: String(position || '').trim(),
      responsibleArea: responsibleArea || '',
      phone: phone || '',
      isActive: isActive !== undefined ? Boolean(isActive) : true,
      ...permOverrides
    });

    res.status(201).json({
      success: true,
      message: 'สร้างบัญชีผู้ใช้สำเร็จ',
      data: buildAuthUserPayload(user)
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/users/:id — Admin only
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const current = await DB.User.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    }

    const updateData = {};
    if (req.body.employeeId !== undefined) updateData.employeeId = String(req.body.employeeId).trim();
    if (req.body.name !== undefined) updateData.name = String(req.body.name).trim();
    if (req.body.department !== undefined) {
      if (req.body.department) {
        const requestedDept = String(req.body.department).trim().toUpperCase();
        const validDepts = await getValidDepartmentCodes();
        if (!validDepts.includes(requestedDept)) {
          return res.status(400).json({ success: false, message: `ไม่พบแผนก "${requestedDept}" ในระบบ` });
        }
        updateData.department = requestedDept;
      } else {
        updateData.department = null;
      }
    }
    if (req.body.position !== undefined) updateData.position = String(req.body.position || '').trim();
    if (req.body.responsibleArea !== undefined) updateData.responsibleArea = String(req.body.responsibleArea || '');
    if (req.body.phone !== undefined) updateData.phone = String(req.body.phone || '');
    if (req.body.isActive !== undefined) updateData.isActive = Boolean(req.body.isActive);
    if (req.body.isPinned !== undefined) {
      const nextPinned = Boolean(req.body.isPinned);
      updateData.isPinned = nextPinned;
      updateData.pinnedAt = nextPinned ? new Date().toISOString() : null;
    }

    const nextRole = req.body.role !== undefined
      ? normalizeUserRole(req.body.role)
      : normalizeUserRole(current.role);
    if (req.body.role !== undefined) {
      updateData.role = nextRole;
    }

    if (req.body.password && String(req.body.password).trim().length > 0) {
      if (String(req.body.password).trim().length < 6) {
        return res.status(400).json({ success: false, message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
      }
      const salt = await bcrypt.genSalt(10);
      updateData.password = await bcrypt.hash(String(req.body.password).trim(), salt);
    }

    const permOverrides = extractPermissionOverridesFromBody(req.body, nextRole, current);
    Object.assign(updateData, permOverrides);

    const user = await DB.User.findByIdAndUpdate(req.params.id, updateData, { new: true });
    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });

    res.json({
      success: true,
      message: 'อัปเดตข้อมูลบัญชีสำเร็จ',
      data: buildAuthUserPayload(user)
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PATCH /api/users/:id/pin — Admin only (pin/unpin user account to top of list)
router.patch('/:id/pin', protect, authorize('admin'), async (req, res) => {
  try {
    const current = await DB.User.findById(req.params.id);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    }
    const nextPinned = req.body?.isPinned !== undefined
      ? Boolean(req.body.isPinned)
      : !Boolean(current.isPinned);

    const user = await DB.User.findByIdAndUpdate(
      req.params.id,
      {
        isPinned: nextPinned,
        pinnedAt: nextPinned ? new Date().toISOString() : null
      },
      { new: true }
    );

    res.json({
      success: true,
      message: nextPinned ? 'ปักหมุดบัญชีผู้ใช้งานสำเร็จ' : 'ถอนการปักหมุดบัญชีผู้ใช้งานสำเร็จ',
      data: buildAuthUserPayload(user)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users/:id/reset-password — Admin only
router.post('/:id/reset-password', protect, authorize('admin'), async (req, res) => {
  try {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    const user = await DB.User.findByIdAndUpdate(req.params.id, { password: hashedPassword }, { new: true });

    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    res.json({ success: true, message: 'รีเซ็ตรหัสผ่านสำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/users/:id — Admin only (permanently remove user account while preserving historical audit snapshots)
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const targetId = String(req.params.id || '');
    const currentUserId = String(req.user?._id || req.user?.id || '');
    if (targetId && currentUserId && targetId === currentUserId) {
      return res.status(400).json({
        success: false,
        message: 'ไม่สามารถลบบัญชีของตัวเองที่กำลังใช้งานอยู่ได้'
      });
    }

    const current = await DB.User.findById(targetId);
    if (!current) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    }

    if (normalizeUserRole(current.role) === 'admin') {
      const allUsers = await DB.User.find();
      const remainingActiveAdmins = allUsers.filter(
        u =>
          String(u._id || u.id) !== targetId &&
          normalizeUserRole(u.role) === 'admin' &&
          u.isActive !== false
      );
      if (remainingActiveAdmins.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'ไม่สามารถลบบัญชีผู้ดูแลระบบ (Admin) คนสุดท้ายในระบบได้'
        });
      }
    }

    await DB.User.deleteMany({ _id: targetId });
    res.json({
      success: true,
      message: `ลบบัญชีผู้ใช้งาน "${current.name}" เรียบร้อยแล้ว`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
