const mongoose = require('mongoose');

const checklistItemSchema = new mongoose.Schema({
  item: { type: String, required: true },     // รายการตรวจ เช่น "สภาพตัวเครื่อง"
  status: {
    type: String,
    enum: ['pass', 'fail', 'na'],
    required: true
  },
  note: { type: String, default: '' },
  photos: { type: [String], default: [] },
  photoUnavailable: { type: Boolean, default: false },
  photoUnavailableReason: { type: String, default: '' }
}, { _id: false });

const inspectionSchema = new mongoose.Schema({
  equipment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Equipment',
    required: true
  },
  department: {
    type: String,
    trim: true,
    uppercase: true,
    required: true
  },
  inspectionMonth: {
    type: String,
    required: true
    // "2024-06" format
  },
  inspectionFrequency: {
    type: String,
    enum: ['daily', 'monthly'],
    default: 'monthly'
  },
  inspectionDate: {
    type: String,
    default: ''
    // "2024-06-15" format for daily inspections
  },
  inspector: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  inspectorName: { type: String },      // snapshot ชื่อผู้ตรวจ
  inspectorDepartment: { type: String, trim: true, uppercase: true, default: '' },
  isCrossDepartment: { type: Boolean, default: false },
  crossDepartmentReason: { type: String, default: '' },

  checklist: [checklistItemSchema],

  overallResult: {
    type: String,
    enum: ['pass', 'fail'],
    required: true
  },

  // Photos
  photosBefore: [{ type: String }],     // paths ภาพก่อนตรวจ
  photosAfter: [{ type: String }],      // paths ภาพหลังตรวจ/แก้ไข

  // Defect info
  hasDefect: { type: Boolean, default: false },
  defectDescription: { type: String, default: '' },
  repairStatus: {
    type: String,
    enum: ['none', 'pending', 'repaired'],
    default: 'none'
  },
  repairedAt: { type: Date },
  repairedBy: { type: String },

  // Sticker eligibility
  stickerEligible: { type: Boolean, default: false },
  stickerIssued: { type: Boolean, default: false },
  stickerIssuedAt: { type: Date },
  stickerAffixed: { type: Boolean, default: false },
  stickerAffixedAt: { type: Date },

  submittedAt: { type: Date, default: Date.now },
  notes: { type: String },
  editHistory: [{
    editedAt: { type: Date, default: Date.now },
    editedBy: { type: String, default: '' },
    editedById: { type: String, default: '' },
    reason: { type: String, default: '' },
    changes: [{ type: String }]
  }]

}, { timestamps: true });

// Set stickerEligible based on overallResult
inspectionSchema.pre('save', function(next) {
  this.stickerEligible = this.overallResult === 'pass';
  if (this.inspector) {
    // Will be populated by route
  }
  next();
});

// Index for fast equipment monthly & daily inspection lookups
inspectionSchema.index({ equipment: 1, inspectionMonth: 1, inspectionDate: 1 });

module.exports = mongoose.model('Inspection', inspectionSchema);
