/**
 * Submission.js - Mongoose Schema for Student File Submissions
 * Tracks submissions made by students to teachers or guides, including
 * versions history, status, and reviews with attachments.
 */

const mongoose = require('mongoose');

const fileMetadataSchema = new mongoose.Schema({
  fileName: {
    type: String,
    required: true,
  },
  fileUrl: {
    type: String,
    required: true,
  },
  imageKitFileId: {
    type: String,
    required: true,
  },
  fileSize: {
    type: Number,
    required: true,
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
});

const submissionVersionSchema = new mongoose.Schema({
  versionNumber: {
    type: Number,
    required: true,
  },
  fileName: {
    type: String,
    required: true,
  },
  fileUrl: {
    type: String,
    required: true,
  },
  imageKitFileId: {
    type: String,
    required: true,
  },
  fileSize: {
    type: Number,
    required: true,
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
  // Review details for this specific version
  status: {
    type: String,
    enum: ['Pending Review', 'Reviewed', 'Needs Changes', 'Approved'],
    default: 'Pending Review',
  },
  review: {
    type: String,
    default: '',
  },
  comments: {
    type: String,
    default: '',
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
  },
  reviewedAt: {
    type: Date,
  },
  reviewAttachment: {
    fileName: String,
    fileUrl: String,
    imageKitFileId: String,
    fileSize: Number,
  },
});

const submissionSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Submission title is required'],
      trim: true,
    },
    description: {
      type: String,
      required: [true, 'Submission description is required'],
      trim: true,
    },
    // Latest version details
    fileName: {
      type: String,
      required: true,
    },
    fileUrl: {
      type: String,
      required: true,
    },
    imageKitFileId: {
      type: String,
      required: true,
    },
    fileSize: {
      type: Number,
      required: true,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    submittedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    submissionType: {
      type: String,
      enum: ['teacher', 'guide'],
      required: true,
    },
    status: {
      type: String,
      enum: ['Pending Review', 'Reviewed', 'Needs Changes', 'Approved'],
      default: 'Pending Review',
    },
    review: {
      type: String,
      default: '',
    },
    comments: {
      type: String,
      default: '',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: {
      type: Date,
    },
    reviewAttachment: {
      fileName: String,
      fileUrl: String,
      imageKitFileId: String,
      fileSize: Number,
    },
    // For fast indexing/security checks
    className: {
      type: String,
      required: true,
    },
    section: {
      type: String,
      required: true,
    },
    // Full versions history
    versions: [submissionVersionSchema],
  },
  {
    timestamps: true,
  }
);

submissionSchema.index({ submittedBy: 1 });
submissionSchema.index({ submittedTo: 1 });
submissionSchema.index({ className: 1, section: 1 });

const Submission = mongoose.model('Submission', submissionSchema);
module.exports = Submission;
