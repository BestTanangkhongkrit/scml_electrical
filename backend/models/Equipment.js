const mongoose = require('mongoose');
const { computeNextAvailableAssetId } = require('../utils/assetId');

const equipmentSchema = new mongoose.Schema({
  assetId: {
    type: String,
    required: true,
    unique: true,
    trim: true
    // e.g. "PD-001", "HR-002"
  },
  name: {
    type: String,
    required: [true, 'กรุณากรอกชื่อเครื่องใช้ไฟฟ้า'],
    trim: true
  },
  type: {
    type: String,
    required: true,
    trim: true
    // e.g. "คอมพิวเตอร์", "เครื่องปรับอากาศ", "ตู้เย็น"
  },
  department: {
    type: String,
    enum: ['PD', 'HR', 'MT1', 'UT', 'MT2', 'QAQC', 'SCWH'],
    required: true
  },
  subDepartment: {
    type: String,
    enum: ['', 'PD1', 'PD2', 'QA', 'QC'],
    default: ''
  },
  workZone: {
    type: String,
    enum: ['', 'Mixing', 'Packing', 'QC1', 'QC2'],
    default: ''
  },
  location: {
    type: String,
    trim: true
    // specific installation location
  },
  responsibleArea: { type: String, trim: true },
  responsiblePerson: { type: String, trim: true },
  responsiblePosition: { type: String, trim: true },
  brand: { type: String, trim: true },
  model: { type: String, trim: true },
  serialNumber: { type: String, trim: true },
  purchaseYear: { type: Number },
  isActive: {
    type: Boolean,
    default: true
  },
  isSuspended: {
    type: Boolean,
    default: false
  },
  suspendedReason: {
    type: String,
    trim: true,
    default: ''
  },
  currentStickerMonth: {
    type: String,
    default: null
    // "2024-06" format
  },
  lastInspectedAt: {
    type: Date,
    default: null
  },
  notes: { type: String },
  photos: { type: [String], default: [] }
}, { timestamps: true });

// Auto-generate assetId (reusing lowest missing number) if not provided
equipmentSchema.pre('validate', async function(next) {
  if (!this.assetId && this.department) {
    const deptDocs = await mongoose.model('Equipment').find({ department: this.department, isActive: { $ne: false } }).select('assetId department isActive');
    this.assetId = computeNextAvailableAssetId(deptDocs, this.department).nextAssetId;
  }
  next();
});

module.exports = mongoose.model('Equipment', equipmentSchema);
