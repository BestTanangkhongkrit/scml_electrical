const express = require('express');
const router = express.Router();
const DB = require('../database');
const { protect, authorize } = require('../middleware/auth');
const {
  normalizeUserRole,
  buildAuthUserPayload,
  extractPermissionOverridesFromBody,
  syncExpiredUserPermissions,
  sortUsersForHierarchy
} = require('../utils/permissions');
const { getValidDepartmentCodes } = require('../utils/departmentCatalog');
const { decryptUserPassword, prepareUserPasswordWrite } = require('../utils/passwordVault');
const {
  listPasswordResetRequests,
  updatePasswordResetRequestStatus,
  resolvePendingRequestsForUser
} = require('../utils/passwordResetRequests');

// GET /api/users — Admin/SHE only
router.get('/', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const isAdminRequester = normalizeUserRole(req.user?.role) === 'admin';
    const users = await DB.User.find()
      .select(isAdminRequester ? '-password +encryptedPassword' : '-password')
      .sort({ createdAt: -1 });

    const viewablePasswordMap = new Map();
    if (isAdminRequester) {
      for (const u of users) {
        viewablePasswordMap.set(
          String(u._id || u.id),
          Boolean(decryptUserPassword(u.encryptedPassword))
        );
      }
    }

    const syncedUsers = await Promise.all(users.map(u => syncExpiredUserPermissions(DB, u)));
    const payloads = sortUsersForHierarchy(
      syncedUsers.map(u => {
        const payload = buildAuthUserPayload(u);
        if (isAdminRequester) {
          payload.hasViewablePassword = Boolean(viewablePasswordMap.get(String(u._id || u.id)));
        }
        return payload;
      })
    );
    res.json({ success: true, count: payloads.length, data: payloads });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/users/password-reset-requests — Admin only
router.get('/password-reset-requests', protect, authorize('admin'), async (req, res) => {
  try {
    const items = await listPasswordResetRequests();
    const pendingCount = items.filter(it => it.status === 'pending').length;
    res.json({
      success: true,
      pendingCount,
      count: items.length,
      data: items
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users/password-reset-requests/:id/resolve — Admin 1-click reset (defaults to "0000")
router.post('/password-reset-requests/:id/resolve', protect, authorize('admin'), async (req, res) => {
  try {
    const all = await listPasswordResetRequests();
    const targetReq = all.find(it => it.id === String(req.params.id));
    if (!targetReq) {
      return res.status(404).json({ success: false, message: 'ไม่พบคำขอรีเซ็ตรหัสผ่าน' });
    }

    const nextPlain =
      req.body?.newPassword !== undefined && String(req.body.newPassword).trim() !== ''
        ? String(req.body.newPassword).trim()
        : '0000';
    if (nextPlain.length < 4) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านที่รีเซ็ตต้องมีความยาวอย่างน้อย 4 ตัวอักษร' });
    }

    const targetUser =
      (targetReq.userId && await DB.User.findById(targetReq.userId)) ||
      await DB.User.findOne({ username: String(targetReq.username || '').toLowerCase() });
    if (!targetUser) {
      await updatePasswordResetRequestStatus(targetReq.id, 'dismissed', req.user?.name || 'Admin');
      return res.status(404).json({ success: false, message: 'ไม่พบบัญชีผู้ใช้งานนี้ในระบบแล้ว' });
    }

    const userId = targetUser._id || targetUser.id;
    const prepared = await prepareUserPasswordWrite(nextPlain);
    await DB.User.findByIdAndUpdate(userId, prepared, { new: true });

    const adminName = req.user?.name || 'Admin';
    const updatedReq = await updatePasswordResetRequestStatus(targetReq.id, 'resolved', adminName);
    await resolvePendingRequestsForUser(userId, adminName);

    res.json({
      success: true,
      message: `รีเซ็ตรหัสผ่านของ "${targetUser.name}" เป็น "${nextPlain}" เรียบร้อยแล้ว`,
      data: updatedReq,
      resetPassword: nextPlain
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users/password-reset-requests/:id/dismiss — Admin dismisses notification
router.post('/password-reset-requests/:id/dismiss', protect, authorize('admin'), async (req, res) => {
  try {
    const updated = await updatePasswordResetRequestStatus(req.params.id, 'dismissed', req.user?.name || 'Admin');
    if (!updated) {
      return res.status(404).json({ success: false, message: 'ไม่พบคำขอรีเซ็ตรหัสผ่าน' });
    }
    res.json({
      success: true,
      message: 'ปิดการแจ้งเตือนคำขอรีเซ็ตรหัสผ่านแล้ว',
      data: updated
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/users/:id/password — Admin only (inspect decrypted stored password)
router.get('/:id/password', protect, authorize('admin'), async (req, res) => {
  try {
    const targetUser = await DB.User.findById(req.params.id).select('-password +encryptedPassword');
    if (!targetUser) {
      return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    }
    const plainPassword = decryptUserPassword(targetUser.encryptedPassword);
    res.json({
      success: true,
      data: {
        id: targetUser._id || targetUser.id,
        username: targetUser.username,
        hasPassword: plainPassword !== null,
        password: plainPassword
      }
    });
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

    const createdPayload = buildAuthUserPayload(user);
    createdPayload.hasViewablePassword = true;

    res.status(201).json({
      success: true,
      message: 'สร้างบัญชีผู้ใช้สำเร็จ',
      data: createdPayload
    });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/users/:id — Admin only
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const current = await DB.User.findById(req.params.id).select('-password +encryptedPassword');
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

    let passwordUpdated = false;
    if (req.body.password && String(req.body.password).trim().length > 0) {
      const nextPlain = String(req.body.password).trim();
      if (nextPlain.length < 4) {
        return res.status(400).json({ success: false, message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 4 ตัวอักษร' });
      }
      Object.assign(updateData, await prepareUserPasswordWrite(nextPlain));
      passwordUpdated = true;
    }

    const permOverrides = extractPermissionOverridesFromBody(req.body, nextRole, current);
    Object.assign(updateData, permOverrides);

    const user = await DB.User.findByIdAndUpdate(req.params.id, updateData, { new: true });
    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });

    if (passwordUpdated) {
      await resolvePendingRequestsForUser(req.params.id, req.user?.name || 'Admin');
    }

    const updatedPayload = buildAuthUserPayload(user);
    updatedPayload.hasViewablePassword = passwordUpdated || Boolean(decryptUserPassword(current.encryptedPassword));

    res.json({
      success: true,
      message: 'อัปเดตข้อมูลบัญชีสำเร็จ',
      data: updatedPayload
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
    const trimmed = String(newPassword || '').trim();
    if (!trimmed || trimmed.length < 4) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 4 ตัวอักษร' });
    }

    const prepared = await prepareUserPasswordWrite(trimmed);
    const user = await DB.User.findByIdAndUpdate(req.params.id, prepared, { new: true });

    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    await resolvePendingRequestsForUser(req.params.id, req.user?.name || 'Admin');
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
    await resolvePendingRequestsForUser(targetId, req.user?.name || 'Admin');
    res.json({
      success: true,
      message: `ลบบัญชีผู้ใช้งาน "${current.name}" เรียบร้อยแล้ว`
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
