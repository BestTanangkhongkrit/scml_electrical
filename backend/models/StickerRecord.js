const mongoose = require('mongoose');

const stickerRecordSchema = new mongoose.Schema({
  department: {
    type: String,
    trim: true,
    uppercase: true,
    required: true
  },
  subUnit: {
    type: String,
    trim: true,
    uppercase: true,
    default: ''
  },
  month: {
    type: String,
    required: true  // "2024-06"
  },
  requestedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  requestedByName: { type: String },
  requestedAt: { type: Date, default: Date.now },

  quantityRequested: { type: Number, required: true },   // จำนวนเบิก (= เครื่องที่ผ่าน)
  quantityApproved: { type: Number, default: 0 },

  approvedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  approvedByName: { type: String },
  approvedAt: { type: Date },

  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected', 'affixed'],
    default: 'pending'
  },

  affixedAt: { type: Date },
  affixedConfirmedBy: { type: String },

  // Link inspections included in this sticker batch
  inspections: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Inspection'
  }],

  notes: { type: String }
}, { timestamps: true });

// One sticker record per department/sub-unit per month
stickerRecordSchema.index({ department: 1, subUnit: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('StickerRecord', stickerRecordSchema);
