/**
 * Notification.js - Mongoose Schema for in-app notifications
 * Used to power the real-time notification sidebar panel
 * Notifications are created server-side and polled/fetched by the frontend
 */

const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    // Recipient user
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Sender / origin (optional, could be system-generated)
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Notification title
    title: {
      type: String,
      trim: true,
    },
    // Notification message content
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
    },
    // Reason for rejection or action
    reason: {
      type: String,
      trim: true,
    },
    // Type for icon/color differentiation on frontend
    type: {
      type: String,
      enum: [
        'group_invite',
        'project_approved',
        'project_rejected',
        'guide_assigned',
        'guide_accepted',
        'guide_rejected',
        'meeting_scheduled',
        'meeting_accepted',
        'meeting_rejected',
        'meeting_report',
        'presentation_scheduled',
        'marks_updated',
        'general',
        'announcement',
      ],
      default: 'general',
    },
    // Whether the user has read this notification
    isRead: {
      type: Boolean,
      default: false,
    },
    // Optional reference link for navigation on click
    link: {
      type: String,
      trim: true,
    },
    // Optional reference to the related entity (group, meeting, etc.)
    relatedEntity: {
      type: mongoose.Schema.Types.ObjectId,
      refPath: 'entityModel',
    },
    entityModel: {
      type: String,
      enum: ['Group', 'Meeting', 'User', 'PresentationSchedule', 'GuideAllocationReport'],
    },
  },
  {
    timestamps: true,
  }
);

// Index for efficient querying of unread notifications per user
notificationSchema.index({ recipient: 1, isRead: 1 });

const Notification = mongoose.model('Notification', notificationSchema);
module.exports = Notification;
