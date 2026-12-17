const mongoose = require('mongoose');

const equipmentTypeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  isBuiltin: {
    type: Boolean,
    default: false
  },
  frequency: {
    type: String,
    enum: ['monthly', 'daily'],
    default: 'monthly'
  },
  optionStyle: {
    type: String,
    enum: ['pass_fail', 'normal_abnormal'],
    default: 'pass_fail'
  },
  allowNa: {
    type: Boolean,
    default: true
  },
  requirePhoto: {
    type: Boolean,
    default: true
  },
  description: {
    type: String,
    trim: true,
    default: ''
  },
  items: {
    type: [String],
    default: []
  },
  itemPhotoRequired: {
    type: [Boolean],
    default: []
  },
  sortOrder: {
    type: Number,
    default: 100
  },
  isActive: {
    type: Boolean,
    default: true
  },
  updatedBy: {
    type: String,
    trim: true,
    default: ''
  }
}, { timestamps: true });

module.exports = mongoose.model('EquipmentType', equipmentTypeSchema);
