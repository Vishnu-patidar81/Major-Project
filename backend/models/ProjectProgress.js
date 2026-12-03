/**
 * ProjectProgress.js - Mongoose Schema for Tracking Group Project Milestones
 */
const mongoose = require('mongoose');

const projectProgressSchema = new mongoose.Schema(
  {
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
      unique: true,
    },
    milestones: [
      {
        milestoneId: {
          type: Number,
          required: true,
        },
        title: {
          type: String,
          required: true,
        },
        status: {
          type: String,
          enum: ['Pending', 'In Progress', 'Completed'],
          default: 'Pending',
        },
        remarks: {
          type: String,
          default: '',
        },
      },
    ],
    progressPercentage: {
      type: Number,
      default: 0,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    auditHistory: [
      {
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        updatedByRole: { type: String },
        updatedAt: { type: Date, default: Date.now },
        reason: { type: String, trim: true, default: '' },
        previousProgressPercentage: { type: Number },
        newProgressPercentage: { type: Number },
        previousMilestones: [
          {
            milestoneId: { type: Number },
            title: { type: String },
            status: { type: String },
            remarks: { type: String },
          },
        ],
        newMilestones: [
          {
            milestoneId: { type: Number },
            title: { type: String },
            status: { type: String },
            remarks: { type: String },
          },
        ],
      },
    ],
  },
  {
    timestamps: true,
  }
);

const ProjectProgress = mongoose.model('ProjectProgress', projectProgressSchema);
module.exports = ProjectProgress;
