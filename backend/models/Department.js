const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
  code: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    uppercase: true
  },
  name: {
    type: String,
    required: true,
    trim: true
  },
  shortName: {
    type: String,
    trim: true,
    default: ''
  },
  isBuiltin: {
    type: Boolean,
    default: false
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

module.exports = mongoose.model('Department', departmentSchema);
