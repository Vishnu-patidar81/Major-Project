/**
 * Announcement.js - Mongoose Schema for Class/Group Announcements
 * Supports text, file attachments metadata, read tracking, and optional expiry dates.
 */

const mongoose = require('mongoose');

const announcementSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
    },
    topic: {
      type: String,
      trim: true,
      default: 'General Notice',
    },
    message: {
      type: String,
      required: [true, 'Message is required'],
      trim: true,
    },
    attachments: [
      {
        fileName: { type: String, required: true },
        originalName: { type: String, required: true },
        mimeType: { type: String, required: true },
        filePath: { type: String, required: true },
        fileSize: { type: Number, required: true }
      }
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    creatorRole: {
      type: String,
      enum: ['teacher', 'guide', 'admin'],
      required: true,
    },
    targetType: {
      type: String,
      enum: ['class', 'groups', 'year'],
      required: true,
    },
    // For Admin announcements (sent to an academic year)
    targetAcademicYear: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      default: null,
    },
    // For Teacher or Admin announcements (sent to a class)
    targetClassRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicClass',
      default: null,
    },
    targetClass: {
      type: String,
    },
    targetSection: {
      type: String,
    },
    // For Guide announcements (sent to selected groups)
    targetGroups: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
      }
    ],
    // Read/unread status tracked per student
    readBy: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      }
    ],
    publishDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'published', 'expired'],
      default: 'published',
    },
    // Optional expiry date - auto archivable
    expiryDate: {
      type: Date,
    }
  },
  {
    timestamps: true,
  }
);

const Announcement = mongoose.model('Announcement', announcementSchema);
module.exports = Announcement;
