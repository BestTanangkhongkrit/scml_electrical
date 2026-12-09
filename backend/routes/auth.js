const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const DB = require('../database');
const { protect, getJwtSecret, normalizeRole } = require('../middleware/auth');

const signToken = (id) =>
  jwt.sign({ id }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRE || '7d'
  });

// POST /api/auth/register - ลงทะเบียนผู้ใช้งาน/ผู้ตรวจความปลอดภัยใหม่
router.post('/register', async (req, res) => {
  try {
    const { name, username, password, department, responsibleArea, employeeId, phone } = req.body;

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

    // Security: Public self-registration is strictly restricted to 'representative'.
    // Admin / SHE roles can only be granted by an existing Admin via /api/users.
    const assignedRole = 'representative';

    const newUser = await DB.User.create({
      employeeId,
      name,
      username: username.toLowerCase(),
      password,
      role: assignedRole,
      department: department || 'PD',
      responsibleArea: responsibleArea || '',
      phone: phone || '',
      isActive: true
    });

    const token = signToken(newUser._id || newUser.id);

    res.status(201).json({
      success: true,
      message: 'ลงทะเบียนผู้ใช้งานสำเร็จ',
      token,
      user: {
        id: newUser._id || newUser.id,
        name: newUser.name,
        username: newUser.username,
        role: newUser.role,
        department: newUser.department,
        responsibleArea: newUser.responsibleArea,
        employeeId: newUser.employeeId,
        phone: newUser.phone
      }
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

    const user = await DB.User.findOne({ username: username.toLowerCase() }).select('+password');
    if (!user || !user.isActive)
      return res.status(401).json({ success: false, message: 'ไม่พบบัญชีผู้ใช้หรือบัญชีถูกระงับ' });

    const isMatch = await user.matchPassword(password);
    if (!isMatch)
      return res.status(401).json({ success: false, message: 'รหัสผ่านไม่ถูกต้อง' });

    const token = signToken(user._id || user.id);
    res.json({
      success: true,
      token,
      user: {
        id: user._id || user.id,
        name: user.name,
        username: user.username,
        role: normalizeRole(user.role),
        department: user.department,
        responsibleArea: user.responsibleArea || '',
        employeeId: user.employeeId,
        phone: user.phone || ''
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/auth/me
router.get('/me', protect, (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user._id || req.user.id,
      name: req.user.name,
      username: req.user.username,
      role: req.user.role,
      department: req.user.department,
      responsibleArea: req.user.responsibleArea || '',
      employeeId: req.user.employeeId,
      phone: req.user.phone || ''
    }
  });
});

// PUT /api/auth/profile - แก้ไขข้อมูลบัญชีของตนเอง
router.put('/profile', protect, async (req, res) => {
  try {
    const { name, department, responsibleArea, phone } = req.body;
    const updateData = {};
    if (name) updateData.name = name;
    if (department && req.user.role === 'admin') updateData.department = department;
    if (responsibleArea !== undefined) updateData.responsibleArea = responsibleArea;
    if (phone !== undefined) updateData.phone = phone;

    const updated = await DB.User.findByIdAndUpdate(req.user._id || req.user.id, updateData, { new: true });
    res.json({
      success: true,
      message: 'อัปเดตข้อมูลบัญชีสำเร็จ',
      user: {
        id: updated._id || updated.id,
        name: updated.name,
        username: updated.username,
        role: updated.role,
        department: updated.department,
        responsibleArea: updated.responsibleArea || '',
        employeeId: updated.employeeId,
        phone: updated.phone || ''
      }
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
