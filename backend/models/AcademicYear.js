/**
 * AcademicYear.js - Mongoose Schema for Academic Years
 * Supports Active, Completed, and Archived statuses.
 * Enforces unique names and date-range validation at the controller/schema level.
 */

const mongoose = require('mongoose');

const academicYearSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Academic year name is required'],
      trim: true,
    },
    normalizedName: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['Active', 'Completed', 'Archived'],
      default: 'Completed',
    },
    studyYears: {
      type: [String],
      enum: ['1', '2', '3', '4'],
      default: ['1', '2', '3', '4'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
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

academicYearSchema.pre('validate', function (next) {
  if (this.name) {
    this.normalizedName = this.name.trim().toLowerCase();
  }
  if (this.startDate && this.endDate && new Date(this.endDate) <= new Date(this.startDate)) {
    this.invalidate('endDate', 'End date must be after start date');
  }
  next();
});

academicYearSchema.index({ status: 1 });
academicYearSchema.index({ startDate: 1, endDate: 1 });

const AcademicYear = mongoose.model('AcademicYear', academicYearSchema);
module.exports = AcademicYear;
