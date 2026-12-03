/**
 * Evaluation.js - Mongoose Schema for milestone-based project marks
 * Admin/Teacher can score student groups across multiple review milestones
 */

const mongoose = require('mongoose');

// Sub-schema for individual student marks within an evaluation
const studentMarkSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  marks: {
    type: Number,
    min: 0,
    max: 100,
    default: 0,
  },
  remarks: {
    type: String,
    trim: true,
  },
});

const evaluationSchema = new mongoose.Schema(
  {
    // Which group is being evaluated
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    // Milestone name (e.g., "Mid-Term Review", "Final Presentation")
    milestone: {
      type: String,
      required: [true, 'Milestone name is required'],
      trim: true,
    },
    // Type of milestone
    milestoneType: {
      type: String,
      enum: [
        'Progress Review 1',
        'Progress Review 2',
        'Mid-Term',
        'Pre-Final',
        'Final Presentation',
        'Viva',
        'Report Submission',
        'Custom',
      ],
      default: 'Custom',
    },
    // Maximum marks for this evaluation
    maxMarks: {
      type: Number,
      required: true,
      default: 100,
    },
    // Entry mode used when submitting marks
    entryMode: {
      type: String,
      enum: ['group', 'individual'],
      default: 'individual',
    },
    // Individual marks for each student in the group
    studentMarks: [studentMarkSchema],
    // Evaluator (admin/teacher who entered marks)
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Date of the evaluation
    evaluationDate: {
      type: Date,
      default: Date.now,
    },
    // Overall comments from the evaluator
    overallComments: {
      type: String,
      trim: true,
    },
    // Whether marks are finalized (locked from further edits)
    isFinalized: {
      type: Boolean,
      default: false,
    },
    // Result publishing & locked grade snapshot (so future GradeConfig changes never mutate published grades)
    isPublished: {
      type: Boolean,
      default: false,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    publishedGradeConfigVersion: {
      type: Number,
      default: null,
    },
    publishedGrades: [
      {
        student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        percentage: { type: Number },
        grade: { type: String },
      },
    ],
    // Immutable snapshot of original teacher/evaluator submission before any Admin override
    originalSubmission: {
      studentMarks: [
        {
          student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          marks: { type: Number },
          remarks: { type: String },
        },
      ],
      maxMarks: { type: Number },
      evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      evaluationDate: { type: Date },
      overallComments: { type: String },
      recordedAt: { type: Date },
    },
    // Backward-compatible audit history for Admin corrections
    auditHistory: [
      {
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        updatedAt: { type: Date, default: Date.now },
        reason: { type: String, required: true, trim: true },
        previousMarks: [
          {
            student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            marks: { type: Number },
            remarks: { type: String },
          },
        ],
        newMarks: [
          {
            student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            marks: { type: Number },
            remarks: { type: String },
          },
        ],
        previousFinalized: { type: Boolean },
        newFinalized: { type: Boolean },
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Evaluation = mongoose.model('Evaluation', evaluationSchema);
module.exports = Evaluation;
