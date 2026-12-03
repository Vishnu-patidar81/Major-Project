const mongoose = require('mongoose');

const presentationScheduleSchema = new mongoose.Schema(
  {
    academicYearRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      required: [true, 'Academic year is required'],
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Schedule title is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
    },
    version: {
      type: Number,
      default: 1,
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
    config: {
      startDate: { type: String, required: true }, // YYYY-MM-DD
      endDate: { type: String, required: true },   // YYYY-MM-DD
      dailyStartTime: { type: String, required: true }, // HH:mm
      dailyEndTime: { type: String, required: true },   // HH:mm
      durationMinutes: { type: Number, required: true, min: 1 },
      bufferMinutes: { type: Number, default: 0, min: 0 },
      breakWindows: [
        {
          startTime: { type: String, required: true },
          endTime: { type: String, required: true },
          label: { type: String, trim: true, default: 'Break' },
        },
      ],
      rooms: [{ type: String, trim: true }],
      panels: [
        {
          name: { type: String, required: true, trim: true },
          facultyIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        },
      ],
      facultyAvailability: [
        {
          facultyId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          availableDates: [{ type: String }],
          blockedWindows: [
            {
              date: { type: String, required: true },
              startTime: { type: String, required: true },
              endTime: { type: String, required: true },
            },
          ],
        },
      ],
    },
    slots: [
      {
        group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group', required: true },
        panelName: { type: String, required: true },
        facultyIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        room: { type: String, required: true },
        date: { type: String, required: true },
        startTime: { type: String, required: true },
        endTime: { type: String, required: true },
      },
    ],
    unscheduledGroups: [
      {
        group: { type: mongoose.Schema.Types.ObjectId, ref: 'Group' },
        groupName: { type: String },
        reason: { type: String },
      },
    ],
    conflicts: [
      {
        type: { type: String },
        message: { type: String },
        slotIndex: { type: Number },
      },
    ],
    notifiedVersions: [
      {
        version: { type: Number, required: true },
        recipientIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
        notifiedAt: { type: Date, default: Date.now },
      },
    ],
    history: [
      {
        version: { type: Number },
        action: { type: String },
        actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        timestamp: { type: Date, default: Date.now },
        config: { type: mongoose.Schema.Types.Mixed },
        slots: { type: mongoose.Schema.Types.Mixed },
        unscheduledGroups: { type: mongoose.Schema.Types.Mixed },
      },
    ],
  },
  { timestamps: true }
);

const PresentationSchedule = mongoose.model('PresentationSchedule', presentationScheduleSchema);
module.exports = PresentationSchedule;
