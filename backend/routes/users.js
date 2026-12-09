const express = require('express');
const router = express.Router();
const DB = require('../database');
const bcrypt = require('bcryptjs');
const { protect, authorize } = require('../middleware/auth');

// GET /api/users — Admin/SHE only
router.get('/', protect, authorize('admin', 'she'), async (req, res) => {
  try {
    const users = await DB.User.find().select('-password').sort({ createdAt: -1 });
    res.json({ success: true, count: users.length, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/users — Admin only
router.post('/', protect, authorize('admin'), async (req, res) => {
  try {
    const { employeeId, name, username, password, role, department, responsibleArea, phone, isActive } = req.body;
    
    // Check duplicate
    const existing = await DB.User.findOne({ username: username.toLowerCase() });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Username นี้ถูกใช้งานแล้ว' });
    }

    const user = await DB.User.create({
      employeeId,
      name,
      username: username.toLowerCase(),
      password,
      role: role || 'representative',
      department: department || null,
      responsibleArea: responsibleArea || '',
      phone: phone || '',
      isActive: isActive !== undefined ? isActive : true
    });

    res.status(201).json({ success: true, message: 'สร้างบัญชีผู้ใช้สำเร็จ', data: user });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT /api/users/:id — Admin only
router.put('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const { password, ...updateData } = req.body;

    // If new password provided
    if (password && password.trim().length >= 6) {
      const salt = await bcrypt.genSalt(10);
      updateData.password = await bcrypt.hash(password.trim(), salt);
    }

    const user = await DB.User.findByIdAndUpdate(req.params.id, updateData, { new: true });
    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    res.json({ success: true, message: 'อัปเดตข้อมูลบัญชีสำเร็จ', data: user });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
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

// DELETE /api/users/:id — Admin only (toggle active or deactivate)
router.delete('/:id', protect, authorize('admin'), async (req, res) => {
  try {
    const user = await DB.User.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!user) return res.status(404).json({ success: false, message: 'ไม่พบผู้ใช้งาน' });
    res.json({ success: true, message: 'ระงับบัญชีผู้ใช้สำเร็จ' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
