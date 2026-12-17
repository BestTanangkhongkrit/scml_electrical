const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const DEPARTMENTS = ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'];
const ROLES = ['admin', 'she', 'representative', 'inspector'];

const userSchema = new mongoose.Schema({
  employeeId: {
    type: String,
    required: [true, 'กรุณากรอกรหัสพนักงาน'],
    unique: true,
    trim: true
  },
  name: {
    type: String,
    required: [true, 'กรุณากรอกชื่อ-นามสกุล'],
    trim: true
  },
  username: {
    type: String,
    required: [true, 'กรุณากรอก Username'],
    unique: true,
    trim: true,
    lowercase: true
  },
  password: {
    type: String,
    required: [true, 'กรุณากรอกรหัสผ่าน'],
    minlength: 6,
    select: false
  },
  encryptedPassword: {
    type: String,
    default: '',
    select: false
  },
  role: {
    type: String,
    enum: ROLES,
    default: 'inspector'
  },
  department: {
    type: String,
    trim: true,
    uppercase: true,
    default: null
  },
  position: {
    type: String,
    trim: true,
    default: ''
  },
  isActive: {
    type: Boolean,
    default: true
  },
  canAddEquipment: {
    type: Boolean,
    default: null
  },
  canEditEquipment: {
    type: Boolean,
    default: null
  },
  canDeleteEquipment: {
    type: Boolean,
    default: null
  },
  canCrossDepartmentInspect: {
    type: Boolean,
    default: null
  },
  permissionExpiries: {
    type: mongoose.Schema?.Types?.Mixed || Object,
    default: {}
  },
  isPinned: {
    type: Boolean,
    default: false
  },
  pinnedAt: {
    type: Date,
    default: null
  }
}, { timestamps: true });

// Hash password before save
userSchema.pre('save', async function(next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

// Compare password
userSchema.methods.matchPassword = async function(enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
