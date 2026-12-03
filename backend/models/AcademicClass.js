/**
 * AcademicClass.js - Mongoose Schema for Classes & Sections under an Academic Year
 * Prevents duplicate class/section combinations within the same academic year,
 * while allowing identical class names across different academic years.
 */

const mongoose = require('mongoose');

const academicClassSchema = new mongoose.Schema(
  {
    academicYear: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: [true, 'Academic year reference is required'],
    },
    name: {
      type: String,
      required: [true, 'Class name is required'],
      trim: true,
    },
    normalizedName: {
      type: String,
      lowercase: true,
      trim: true,
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    normalizedDepartment: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
    },
    year: {
      type: String,
      trim: true,
      default: '',
    },
    section: {
      type: String,
      trim: true,
      default: '',
    },
    normalizedSection: {
      type: String,
      lowercase: true,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    classTeacher: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

academicClassSchema.pre('validate', function (next) {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  this.normalizedDepartment = (this.department || this.name || '').trim().toLowerCase();
  this.normalizedSection = (this.section || '').trim().toLowerCase();
  if (this.year !== undefined && this.year !== null) {
    this.year = String(this.year).trim();
  }
  next();
});

academicClassSchema.index(
  { academicYear: 1, normalizedDepartment: 1, year: 1, normalizedSection: 1 },
  { unique: true }
);
academicClassSchema.index({ academicYear: 1, isActive: 1 });
academicClassSchema.index({ classTeacher: 1 });

const AcademicClass = mongoose.model('AcademicClass', academicClassSchema);
module.exports = AcademicClass;
