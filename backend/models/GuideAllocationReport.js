/**
 * GuideAllocationReport.js - Consolidated Guide Allocation PDF Report
 * Exactly ONE consolidated report per (Academic Session, Study Year), versioned on allocation updates.
 */
const mongoose = require('mongoose');

const guideAllocationReportSchema = new mongoose.Schema(
  {
    academicYear: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: true,
    },
    studyYear: {
      type: String,
      enum: ['1', '2', '3', '4'],
      required: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    allocationHash: {
      type: String,
      required: true,
    },
    isFinalized: {
      type: Boolean,
      default: true,
    },
    pdfData: {
      type: String,
      required: true,
      select: false,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    groupCount: {
      type: Number,
      default: 0,
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    lastUpdatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

guideAllocationReportSchema.index({ academicYear: 1, studyYear: 1 }, { unique: true });

const GuideAllocationReport = mongoose.model('GuideAllocationReport', guideAllocationReportSchema);
module.exports = GuideAllocationReport;
