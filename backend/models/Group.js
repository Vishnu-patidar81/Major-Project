/**
 * Group.js - Mongoose Schema for Student Project Groups
 * Tracks group membership, leader, project details, guide assignment,
 * and the full project lifecycle status
 */

const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema(
  {
    // Group name / identifier
    groupName: {
      type: String,
      required: [true, 'Group name is required'],
      trim: true,
    },
    // Legacy/unique index mapping to prevent name: null dup key errors
    name: {
      type: String,
      trim: true,
    },
    // The student who created the group is the Leader
    leader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Array of student members (includes leader)
    members: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    // Project details (filled by Group Leader during registration)
    projectDetails: {
      selectedIdeaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null },
      title: { type: String, trim: true },
      description: { type: String, trim: true },
      domain: {
        type: String,
        enum: [
          'Web Development',
          'Mobile Development',
          'Machine Learning',
          'Data Science',
          'IoT',
          'Cybersecurity',
          'Cloud Computing',
          'Blockchain',
          'AR/VR',
          'Other',
        ],
      },
      category: {
        type: String,
        enum: ['Research', 'Development', 'Design', 'Analysis', 'Other'],
      },
      techStack: [{ type: String }],
      submittedAt: { type: Date },
    },
    // Guide-controlled project idea change requests & decision history
    ideaChangeRequests: [
      {
        requestedIdea: {
          selectedIdeaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null },
          title: { type: String, required: true, trim: true },
          description: { type: String, required: true, trim: true },
          domain: { type: String, required: true },
          category: { type: String, required: true },
          techStack: [{ type: String }],
        },
        previousIdea: {
          selectedIdeaId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProjectIdea', default: null },
          title: { type: String, trim: true },
          description: { type: String, trim: true },
          domain: { type: String },
          category: { type: String },
          techStack: [{ type: String }],
        },
        reason: { type: String, required: true, trim: true },
        requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        requestedAt: { type: Date, default: Date.now },
        status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
        reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        reviewedAt: { type: Date, default: null },
        decisionRemarks: { type: String, trim: true, default: '' },
      },
    ],
    // Project approval pipeline status
    projectStatus: {
      type: String,
      enum: ['not_submitted', 'pending', 'approved', 'rejected'],
      default: 'not_submitted',
    },
    // Admin feedback on approval/rejection
    adminRemarks: {
      type: String,
      trim: true,
    },
    // Assigned guide reference
    guide: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Guide assignment and consent status
    guideStatus: {
      type: String,
      enum: ['not_assigned', 'pending_consent', 'accepted', 'rejected'],
      default: 'not_assigned',
    },
    // Backward-compatible guide assignment history
    guideAssignmentHistory: [
      {
        previousGuide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        newGuide: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        method: {
          type: String,
          enum: ['manual', 'automatic', 'consent_accepted', 'consent_rejected'],
          default: 'manual',
        },
        assignedAt: { type: Date, default: Date.now },
        remarks: { type: String, trim: true, default: '' },
        status: { type: String, default: 'pending_consent' },
      },
    ],
    // Academic year / batch for grouping
    academicYear: {
      type: String,
      trim: true,
    },
    // Class and Section for routing to class teacher
    className: {
      type: String,
      trim: true,
    },
    section: {
      type: String,
      trim: true,
    },
    year: {
      type: String,
      trim: true,
    },
    // Structured references to AcademicYear and AcademicClass (backward-compatible)
    academicYearRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      default: null,
    },
    academicClassRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicClass',
      default: null,
    },
    // Overall group/project phase in the system lifecycle
    phase: {
      type: String,
      enum: ['formation', 'registration', 'guide_assignment', 'active', 'completed'],
      default: 'formation',
    },
    // Consolidated meeting report (DB-coordinated, base64 excluded from default queries)
    consolidatedMeetingReport: {
      reportKey: { type: String, trim: true },
      pdfData: { type: String, default: null, select: false },
      requestedSeq: { type: Number, default: 0 },
      generatedSeq: { type: Number, default: 0 },
      version: { type: Number, default: 0 },
      generationInProgress: { type: Boolean, default: false },
      generationLeaseExpiresAt: { type: Date, default: null },
      generationOwnerToken: { type: String, default: null },
      generatedAt: { type: Date, default: null },
      meetingCount: { type: Number, default: 0 },
      lastError: { type: String, default: null },
      lastAttemptAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

groupSchema.index({ groupName: 1 });
groupSchema.index({ leader: 1 });
groupSchema.index({ guide: 1 });
groupSchema.index({ 'projectDetails.title': 1 });

// Ensure the legacy `name` field is always populated to prevent dup key on { name: null }
groupSchema.pre('save', function (next) {
  if (this.groupName && !this.name) {
    this.name = this.groupName;
  }
  next();
});

const Group = mongoose.model('Group', groupSchema);
module.exports = Group;
