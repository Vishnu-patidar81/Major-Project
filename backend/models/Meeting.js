/**
 * Meeting.js - Mongoose Schema for Group-Guide Meetings
 * Covers scheduling (by Group Leader), meeting logs (by Guide),
 * and digital consent/OTP-signed reports
 */

const mongoose = require('mongoose');

const meetingSchema = new mongoose.Schema(
  {
    // Which group this meeting belongs to
    group: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Group',
      required: true,
    },
    // Which guide is assigned to this meeting (nullable if group has no guide yet)
    guide: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      default: null,
    },
    // Scheduled by the Group Leader
    scheduledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdByRole: {
      type: String,
      enum: ['student', 'guide', 'admin'],
      required: true,
    },
    // Structured Meeting Log fields (consolidated meeting history)
    topic: {
      type: String,
      trim: true,
    },
    nextTask: {
      type: String,
      trim: true,
      default: '',
    },
    completedDate: {
      type: Date,
    },
    // Meeting schedule details (optional for direct meeting log entries)
    scheduledDate: {
      type: Date,
      required: false,
    },
    scheduledTime: {
      type: String, // "10:30 AM" format
      required: false,
    },
    mode: {
      type: String,
      enum: ['Online', 'Offline', 'Log'],
      required: false,
      default: 'Log',
    },
    // Online meeting link if mode is Online
    meetingLink: {
      type: String,
      trim: true,
    },
    // Offline meeting details
    building: { type: String },
    roomNumber: { type: String },
    venue: { type: String },
    // Meeting agenda (filled at booking time or mirrored from topic)
    agenda: {
      type: String,
      required: false,
      trim: true,
    },
    // Audit trail for controlled Admin edits
    editHistory: [
      {
        editedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        editedByRole: { type: String },
        editedAt: { type: Date, default: Date.now },
        reason: { type: String, trim: true, default: '' },
        previousValues: {
          topic: { type: String },
          nextTask: { type: String },
          completedDate: { type: Date },
        },
        newValues: {
          topic: { type: String },
          nextTask: { type: String },
          completedDate: { type: Date },
        },
      },
    ],
    // Meeting number in the sequence (1st, 2nd, 3rd...)
    meetingNumber: {
      type: Number,
      default: 1,
    },
    // Status of the meeting
    status: {
      type: String,
      enum: ['pending', 'accepted', 'rejected', 'completed', 'cancelled'],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    rescheduleHistory: [
      {
        oldDate: Date,
        newDate: Date,
        reason: String,
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
      }
    ],
    // Meeting log / report filled by the Guide AFTER the meeting
    meetingReport: {
      membersPresent: [
        {
          type: String,
        },
      ],
      discussion: { type: String, trim: true },
      outcomes: { type: String, trim: true },
      actionItems: { type: String, trim: true },
      nextMeetingDate: { type: Date },
      // Guide's digital signature simulation via OTP string
      guideSignatureOtp: { type: String },
      // Guide Verification Code for robust digital signature
      verificationCode: { type: String },
      // Timestamp when the report was submitted
      reportSubmittedAt: { type: Date },
      // Whether the guide has filled the report
      isReportFilled: { type: Boolean, default: false },
    },
    // Whether a PDF has been generated for this meeting
    pdfGenerated: {
      type: Boolean,
      default: false,
    },
    // Base64 encoded PDF data stored in DB for simple retrieval
    pdfData: {
      type: String, // base64 string
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const Meeting = mongoose.model('Meeting', meetingSchema);
module.exports = Meeting;
