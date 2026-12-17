const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const DB = require('../database');
const { protect, getJwtSecret } = require('../middleware/auth');
const { buildAuthUserPayload, syncExpiredUserPermissions } = require('../utils/permissions');
const { getValidDepartmentCodes } = require('../utils/departmentCatalog');
const { encryptUserPassword, decryptUserPassword } = require('../utils/passwordVault');

const signToken = (id) =>
  jwt.sign({ id }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });

// POST /api/auth/register - ลงทะเบียนผู้ใช้งาน/ผู้ตรวจความปลอดภัยใหม่
router.post('/register', async (req, res) => {
  try {
    const { name, username, password, department, position, responsibleArea, employeeId, phone } = req.body;

    if (!name || !username || !password || !employeeId) {
      return res.status(400).json({
        success: false,
        message: 'กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน (ชื่อผู้ตรวจ, รหัสพนักงาน, Username, รหัสผ่าน)'
      });
    }

    if (String(password).length < 6) {
      return res.status(400).json({
        success: false,
        message: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร'
      });
    }

    // Check duplicate username or employeeId
    const existingUser = await DB.User.findOne({ username: username.toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ success: false, message: 'Username นี้ถูกใช้งานแล้ว' });
    }

    const existingEmp = await DB.User.findOne({ employeeId });
    if (existingEmp) {
      return res.status(400).json({ success: false, message: 'รหัสพนักงานนี้มีในระบบแล้ว' });
    }

    // Security: Public self-registration is strictly restricted to 'inspector'.
    // Admin / SHE / Representative roles can only be granted by an existing Admin via /api/users.
    const assignedRole = 'inspector';
    let assignedDept = null;
    if (department !== undefined && department !== null && String(department).trim() !== '') {
      const requestedDept = String(department).trim().toUpperCase();
      const validDepts = await getValidDepartmentCodes();
      if (!validDepts.includes(requestedDept)) {
        return res.status(400).json({ success: false, message: `ไม่พบแผนก "${requestedDept}" ในระบบ` });
      }
      assignedDept = requestedDept;
    }

    const newUser = await DB.User.create({
      employeeId,
      name,
      username: username.toLowerCase(),
      password,
      role: assignedRole,
      department: assignedDept,
      position: String(position || '').trim(),
      responsibleArea: responsibleArea || '',
      phone: phone || '',
      isActive: true
    });

    const token = signToken(newUser._id || newUser.id);

    res.status(201).json({
      success: true,
      message: 'ลงทะเบียนผู้ใช้งานสำเร็จ',
      token,
      user: buildAuthUserPayload(newUser)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    if (!username || !password)
      return res.status(400).json({ success: false, message: 'กรุณากรอก Username และรหัสผ่าน' });

    const user = await DB.User.findOne({ username: username.toLowerCase() }).select('+password +encryptedPassword');
    if (!user || !user.isActive)
      return res.status(401).json({ success: false, message: 'ไม่พบบัญชีผู้ใช้หรือบัญชีถูกระงับ' });

    const isMatch = await user.matchPassword(password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'รหัสผ่านไม่ถูกต้อง' });

    if (decryptUserPassword(user.encryptedPassword) !== password) {
      try {
        const encryptedPassword = encryptUserPassword(password);
        if (encryptedPassword) {
          await DB.User.findByIdAndUpdate(user._id || user.id, { encryptedPassword });
        }
      } catch {
        // Non-fatal vault backfill during login
      }
    }

    const syncedUser = await syncExpiredUserPermissions(DB, user);
    const token = signToken(syncedUser._id || syncedUser.id);
    res.json({
      success: true,
      token,
      user: buildAuthUserPayload(syncedUser)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({
    success: true,
    user: buildAuthUserPayload(req.user)
  });
});

// PUT /api/auth/profile - แก้ไขข้อมูลบัญชีของตนเอง
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, department, position, responsibleArea, phone } = req.body;
    const updateData = {};
    if (name) updateData.name = name;
    if (department !== undefined && req.user.role === 'admin') {
      if (department === null || String(department).trim() === '') {
        updateData.department = null;
      } else {
        const requestedDept = String(department).trim().toUpperCase();
        const validDepts = await getValidDepartmentCodes();
        if (!validDepts.includes(requestedDept)) {
          return res.status(400).json({ success: false, message: `ไม่พบแผนก "${requestedDept}" ในระบบ` });
        }
        updateData.department = requestedDept;
      }
    }
    if (position !== undefined) updateData.position = String(position || '').trim();
    if (responsibleArea !== undefined) updateData.responsibleArea = responsibleArea;
    if (phone !== undefined) updateData.phone = phone;

    const updated = await DB.User.findByIdAndUpdate(req.user._id || req.user.id, updateData, { new: true });
    res.json({
      success: true,
      message: 'อัปเดตข้อมูลบัญชีสำเร็จ',
      user: buildAuthUserPayload(updated)
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/auth/change-password
router.post('/change-password', protect, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'กรุณากรอกรหัสผ่านปัจจุบันและรหัสผ่านใหม่' });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
    }

    const user = await DB.User.findById(req.user._id || req.user.id).select('+password');
    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch)
      return res.status(400).json({ success: false, message: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });

    await DB.User.findByIdAndUpdate(req.user._id || req.user.id, { password: newPassword });
    res.json({ success: true, message: 'เปลี่ยนรหัสผ่านสำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
