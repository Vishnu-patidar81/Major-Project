/**
 * meetingController.js - Meeting Scheduling and Report Management
 * Group Leader schedules meetings; Guide fills post-meeting reports
 * Reports are OTP-signed and compiled into downloadable PDFs
 */

const Meeting = require('../models/Meeting');
const Group = require('../models/Group');
const User = require('../models/User');
const crypto = require('crypto');
const { createNotification } = require('../utils/notificationHelper');
const { generateConsolidatedMeetingPDF } = require('../utils/pdfGenerator');
const { isGuideForGroup, isMemberOfGroup, canAccessGroup } = require('../utils/accessControl');

const bumpConsolidatedSeq = async (groupId) => {
  if (!groupId) return;
  await Group.findByIdAndUpdate(groupId, {
    $inc: { 'consolidatedMeetingReport.requestedSeq': 1 },
    $set: { 'consolidatedMeetingReport.reportKey': `consolidated_meeting_${groupId}` },
  });
};

/**
 * DB-backed atomic consolidated meeting PDF regeneration with fencing-token lease ownership.
 * - Uses unique generationOwnerToken so only the current lease owner may save, renew, or release.
 * - Renews lease during long PDF generations (unless autoRenew: false for expiry testing).
 * - Loops up to MAX_PASSES (5) if requestedSeq advances mid-flight; preserves mismatch if > 5 updates.
 * - Preserves last valid pdfData/generatedSeq/version if rendering fails or ownership is lost.
 */
const regenerateConsolidatedMeetingPDF = async (
  groupId,
  { generatorFn = generateConsolidatedMeetingPDF, leaseMs = 30000, autoRenew = true } = {}
) => {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + leaseMs);
  const leaseToken = crypto.randomUUID
    ? crypto.randomUUID()
    : crypto.randomBytes(16).toString('hex');

  const leasedGroup = await Group.findOneAndUpdate(
    {
      _id: groupId,
      $or: [
        { 'consolidatedMeetingReport.generationInProgress': { $ne: true } },
        { 'consolidatedMeetingReport.generationLeaseExpiresAt': { $lt: now } },
      ],
    },
    {
      $set: {
        'consolidatedMeetingReport.generationInProgress': true,
        'consolidatedMeetingReport.generationLeaseExpiresAt': leaseUntil,
        'consolidatedMeetingReport.generationOwnerToken': leaseToken,
        'consolidatedMeetingReport.lastAttemptAt': now,
        'consolidatedMeetingReport.reportKey': `consolidated_meeting_${groupId}`,
      },
    },
    { new: true }
  )
    .populate('members', 'name enrollmentNumber')
    .populate('guide', 'name email')
    .populate('academicYearRef', 'name')
    .populate('academicClassRef', 'name section');

  if (!leasedGroup) {
    return { acquired: false, inProgress: true };
  }

  let renewTimer = null;
  if (autoRenew && leaseMs >= 30) {
    const intervalMs = Math.max(10, Math.floor(leaseMs / 3));
    renewTimer = setInterval(async () => {
      try {
        await Group.findOneAndUpdate(
          {
            _id: groupId,
            'consolidatedMeetingReport.generationInProgress': true,
            'consolidatedMeetingReport.generationOwnerToken': leaseToken,
          },
          {
            $set: {
              'consolidatedMeetingReport.generationLeaseExpiresAt': new Date(Date.now() + leaseMs),
            },
          }
        );
      } catch {
        // Ignore transient renewal errors; ownership check on save still protects consistency
      }
    }, intervalMs);
    if (renewTimer.unref) renewTimer.unref();
  }

  try {
    let currentGroup = leasedGroup;
    let passes = 0;
    const MAX_PASSES = 5;

    while (passes < MAX_PASSES) {
      passes += 1;

      // Renew lease at the start of each pass if autoRenew is enabled
      if (autoRenew) {
        const renewed = await Group.findOneAndUpdate(
          {
            _id: groupId,
            'consolidatedMeetingReport.generationInProgress': true,
            'consolidatedMeetingReport.generationOwnerToken': leaseToken,
          },
          {
            $set: {
              'consolidatedMeetingReport.generationLeaseExpiresAt': new Date(Date.now() + leaseMs),
            },
          },
          { new: true }
        )
          .populate('members', 'name enrollmentNumber')
          .populate('guide', 'name email')
          .populate('academicYearRef', 'name')
          .populate('academicClassRef', 'name section');

        if (!renewed) {
          return { acquired: true, success: false, lostOwnership: true };
        }
        currentGroup = renewed;
      }

      const targetSeq = currentGroup.consolidatedMeetingReport?.requestedSeq || 0;

      const meetings = await Meeting.find({ group: groupId })
        .populate('guide', 'name email')
        .populate('createdBy', 'name email role')
        .sort({ meetingNumber: 1, completedDate: 1, scheduledDate: 1, createdAt: 1 });

      let classTeachers = [];
      const classId = currentGroup.academicClassRef?._id || currentGroup.academicClassRef;
      if (classId) {
        classTeachers = await User.find({
          role: 'teacher',
          isActive: true,
          $or: [{ assignedClasses: classId }, { academicClassRef: classId }],
        }).select('name');
      }

      const pdfBase64 = await generatorFn({ group: currentGroup, meetings, classTeachers });

      // Atomic ownership-checked save: only current lease owner can persist PDF
      const saved = await Group.findOneAndUpdate(
        {
          _id: groupId,
          'consolidatedMeetingReport.generationInProgress': true,
          'consolidatedMeetingReport.generationOwnerToken': leaseToken,
        },
        {
          $set: {
            'consolidatedMeetingReport.pdfData': pdfBase64,
            'consolidatedMeetingReport.generatedSeq': targetSeq,
            'consolidatedMeetingReport.generatedAt': new Date(),
            'consolidatedMeetingReport.meetingCount': meetings.length,
            'consolidatedMeetingReport.lastError': null,
          },
          $inc: { 'consolidatedMeetingReport.version': 1 },
        },
        { new: true }
      )
        .populate('members', 'name enrollmentNumber')
        .populate('guide', 'name email')
        .populate('academicYearRef', 'name')
        .populate('academicClassRef', 'name section');

      if (!saved) {
        return { acquired: true, success: false, lostOwnership: true };
      }

      const latestRequestedSeq = saved.consolidatedMeetingReport?.requestedSeq || 0;
      if (latestRequestedSeq <= targetSeq) {
        return {
          acquired: true,
          success: true,
          version: saved.consolidatedMeetingReport.version,
          generatedSeq: targetSeq,
          requestedSeq: latestRequestedSeq,
          meetingCount: meetings.length,
        };
      }

      currentGroup = saved;
    }

    // Reached MAX_PASSES (5) while requestedSeq is still ahead of generatedSeq:
    // Preserve the mismatch so the PDF is not represented as current and next trigger can catch up.
    return {
      acquired: true,
      success: true,
      partialCatchUp: true,
      version: currentGroup.consolidatedMeetingReport?.version,
      generatedSeq: currentGroup.consolidatedMeetingReport?.generatedSeq || 0,
      requestedSeq: currentGroup.consolidatedMeetingReport?.requestedSeq || 0,
    };
  } catch (error) {
    await Group.findOneAndUpdate(
      {
        _id: groupId,
        'consolidatedMeetingReport.generationOwnerToken': leaseToken,
      },
      {
        $set: {
          'consolidatedMeetingReport.lastError': error.message || 'PDF generation failed',
          'consolidatedMeetingReport.lastAttemptAt': new Date(),
        },
      }
    );
    return { acquired: true, success: false, error: error.message };
  } finally {
    if (renewTimer) clearInterval(renewTimer);
    // Atomic ownership-checked release: expired worker cannot release another worker's lease
    await Group.findOneAndUpdate(
      {
        _id: groupId,
        'consolidatedMeetingReport.generationOwnerToken': leaseToken,
      },
      {
        $set: {
          'consolidatedMeetingReport.generationInProgress': false,
          'consolidatedMeetingReport.generationLeaseExpiresAt': null,
          'consolidatedMeetingReport.generationOwnerToken': null,
        },
      }
    );
  }
};

const triggerConsolidatedRegen = async (groupId) => {
  await bumpConsolidatedSeq(groupId);
  await regenerateConsolidatedMeetingPDF(groupId);
};

/**
 * @desc    Append a structured meeting entry to a group's meeting history
 *          (Authorized student group member for own group, assigned Guide for assigned group, or Admin for any group)
 * @route   POST /api/meetings  |  POST /api/meetings/entry
 * @access  Private (Student, Guide, Teacher-as-Guide, Admin)
 */
const addMeetingEntry = async (req, res) => {
  try {
    const { groupId, topic, nextTask = '', completedDate } = req.body;

    if (!topic || !String(topic).trim()) {
      return res.status(400).json({ message: 'Meeting topic is required' });
    }

    let group = null;
    let createdByRole = req.user.role;

    if (req.user.role === 'student') {
      const myGroup = await Group.findOne({
        $or: [{ leader: req.user._id }, { members: req.user._id }],
      }).populate('members leader');

      if (!myGroup) {
        return res.status(403).json({ message: 'Access denied: You must belong to a group to add a meeting entry' });
      }
      if (groupId && groupId.toString() !== myGroup._id.toString()) {
        return res.status(403).json({ message: 'Access denied: You can only add meeting entries for your own group' });
      }
      group = myGroup;
      createdByRole = 'student';
    } else if (req.user.role === 'guide' || req.user.role === 'teacher') {
      if (!groupId) {
        return res.status(400).json({ message: 'groupId is required' });
      }
      group = await Group.findById(groupId).populate('members leader');
      if (!group) {
        return res.status(404).json({ message: 'Group not found' });
      }
      if (!isGuideForGroup(req.user, group)) {
        return res.status(403).json({ message: 'Access denied: Only the assigned Guide can add meetings for this group' });
      }
      createdByRole = 'guide';
    } else if (req.user.role === 'admin') {
      if (!groupId) {
        return res.status(400).json({ message: 'groupId is required' });
      }
      group = await Group.findById(groupId).populate('members leader');
      if (!group) {
        return res.status(404).json({ message: 'Group not found' });
      }
      createdByRole = 'admin';
    } else {
      return res.status(403).json({ message: 'Access denied' });
    }

    const latestMeeting = await Meeting.findOne({ group: group._id })
      .sort({ meetingNumber: -1 })
      .select('meetingNumber');
    const nextMeetingNumber = (latestMeeting?.meetingNumber || 0) + 1;
    const resolvedCompletedDate = completedDate ? new Date(completedDate) : new Date();
    if (Number.isNaN(resolvedCompletedDate.getTime())) {
      return res.status(400).json({ message: 'Invalid completedDate' });
    }

    const meeting = await Meeting.create({
      group: group._id,
      guide: group.guide || null,
      scheduledBy: req.user._id,
      createdBy: req.user._id,
      createdByRole,
      topic: String(topic).trim(),
      nextTask: String(nextTask || '').trim(),
      completedDate: resolvedCompletedDate,
      scheduledDate: resolvedCompletedDate,
      mode: 'Log',
      agenda: String(topic).trim(),
      meetingNumber: nextMeetingNumber,
      status: 'completed',
      pdfGenerated: false,
      pdfData: null,
    });

    await triggerConsolidatedRegen(group._id);

    const populated = await Meeting.findById(meeting._id)
      .populate('group', 'groupName projectDetails')
      .populate('guide', 'name email')
      .populate('createdBy', 'name email role')
      .populate('editHistory.editedBy', 'name email');

    res.status(201).json({
      message: `Meeting #${nextMeetingNumber} added to consolidated history`,
      meeting: populated,
    });
  } catch (error) {
    console.error('Add Meeting Entry Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Controlled Admin edit of an existing meeting entry with audit trail & consolidated PDF regen
 * @route   PUT /api/meetings/:meetingId
 * @access  Private (Admin only)
 */
const editMeetingEntry = async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: Only Admin can edit existing meeting records' });
    }

    const { meetingId } = req.params;
    const { topic, nextTask, completedDate, reason = 'Admin correction' } = req.body;

    const meeting = await Meeting.findById(meetingId);
    if (!meeting) {
      return res.status(404).json({ message: 'Meeting not found' });
    }

    const previousValues = {
      topic: meeting.topic || meeting.agenda || '',
      nextTask: meeting.nextTask || meeting.meetingReport?.actionItems || '',
      completedDate: meeting.completedDate || meeting.scheduledDate || null,
    };

    const nextTopic = topic !== undefined ? String(topic).trim() : previousValues.topic;
    if (!nextTopic) {
      return res.status(400).json({ message: 'Meeting topic cannot be empty' });
    }
    const nextTaskVal = nextTask !== undefined ? String(nextTask).trim() : previousValues.nextTask;
    const nextDateVal = completedDate ? new Date(completedDate) : previousValues.completedDate;
    if (nextDateVal && Number.isNaN(nextDateVal.getTime())) {
      return res.status(400).json({ message: 'Invalid completedDate' });
    }

    meeting.editHistory.push({
      editedBy: req.user._id,
      editedByRole: req.user.role,
      editedAt: new Date(),
      reason: String(reason || 'Admin correction').trim(),
      previousValues,
      newValues: {
        topic: nextTopic,
        nextTask: nextTaskVal,
        completedDate: nextDateVal,
      },
    });

    meeting.topic = nextTopic;
    meeting.agenda = nextTopic;
    meeting.nextTask = nextTaskVal;
    if (nextDateVal) {
      meeting.completedDate = nextDateVal;
      meeting.scheduledDate = nextDateVal;
    }

    await meeting.save();
    await triggerConsolidatedRegen(meeting.group);

    const populated = await Meeting.findById(meeting._id)
      .populate('group', 'groupName projectDetails')
      .populate('guide', 'name email')
      .populate('createdBy', 'name email role')
      .populate('editHistory.editedBy', 'name email');

    res.status(200).json({
      message: 'Meeting updated with audit trail and consolidated report regenerated',
      meeting: populated,
    });
  } catch (error) {
    console.error('Edit Meeting Entry Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Schedule a new meeting (Student Leader or Guide)
 * @route   POST /api/meetings/schedule
 * @access  Private
 */
const scheduleMeeting = async (req, res) => {
  try {
    const { scheduledDate, scheduledTime, mode, meetingLink, building, roomNumber, venue, agenda, groupId } = req.body;

    if (!scheduledDate || !scheduledTime || !mode || !agenda) {
      return res.status(400).json({ message: 'Date, time, mode, and agenda are required' });
    }

    if (mode === 'Offline' && (!building || !roomNumber || !venue)) {
      return res.status(400).json({ message: 'Building, room number, and venue are required for offline meetings' });
    }

    if (mode === 'Online' && !meetingLink) {
      return res.status(400).json({ message: 'Meeting link is required for online meetings' });
    }

    let group;
    let createdByRole = req.user.role;

    if (req.user.role === 'guide' || (req.user.role === 'teacher' && groupId)) {
      if (!groupId) {
        return res.status(400).json({ message: 'Group ID is required when guide schedules a meeting' });
      }
      group = await Group.findOne({ _id: groupId, guide: req.user._id, guideStatus: 'accepted' }).populate('members leader');
      if (!group) {
        return res.status(403).json({ message: 'Unauthorized. You must be the assigned guide for this group.' });
      }
      createdByRole = 'guide';
    } else {
      group = await Group.findOne({ leader: req.user._id, guideStatus: 'accepted' }).populate('members leader');
      if (!group) {
        return res.status(403).json({ message: 'No active group found. Guide must accept assignment before scheduling meetings.' });
      }
      createdByRole = 'student';
    }

    const meetingCount = await Meeting.countDocuments({ group: group._id });

    const meeting = await Meeting.create({
      group: group._id,
      guide: group.guide,
      scheduledBy: req.user._id,
      createdBy: req.user._id,
      createdByRole,
      scheduledDate: new Date(scheduledDate),
      scheduledTime,
      mode,
      meetingLink: mode === 'Online' ? meetingLink : undefined,
      building: mode === 'Offline' ? building : undefined,
      roomNumber: mode === 'Offline' ? roomNumber : undefined,
      venue: mode === 'Offline' ? venue : undefined,
      agenda,
      meetingNumber: meetingCount + 1,
      status: 'pending', // All meetings start as pending
    });

    const populated = await Meeting.findById(meeting._id)
      .populate('group', 'groupName')
      .populate('guide', 'name email')
      .populate('scheduledBy', 'name email');

    if (createdByRole === 'guide') {
      const formattedDate = new Date().toLocaleString();
      const notifMsg = `[Meeting Scheduled] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Scheduled: ${new Date(scheduledDate).toDateString()} at ${scheduledTime}`;
      for (const member of group.members) {
        await createNotification({
          recipient: member._id,
          sender: req.user._id,
          title: 'Meeting Scheduled',
          message: notifMsg,
          type: 'meeting_scheduled',
          link: '/student/meetings',
          relatedEntity: meeting._id,
          entityModel: 'Meeting',
        });
      }
      if (global.ioEmit) {
        global.ioEmit(group._id.toString(), 'meeting:created', populated);
      }
    } else {
      const formattedDate = new Date().toLocaleString();
      const notifMsg = `[Meeting Scheduled] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Scheduled: ${new Date(scheduledDate).toDateString()} at ${scheduledTime}`;
      await createNotification({
        recipient: group.guide,
        sender: req.user._id,
        title: 'Meeting Scheduled',
        message: notifMsg,
        type: 'meeting_scheduled',
        link: '/guide/meetings',
        relatedEntity: meeting._id,
        entityModel: 'Meeting',
      });
      if (global.ioEmit) {
        global.ioEmit(group.guide.toString(), 'meeting:created', populated);
      }
    }

    await triggerConsolidatedRegen(group._id);

    res.status(201).json({ message: 'Meeting request created successfully', meeting: populated });
  } catch (error) {
    console.error('Schedule Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all meetings for the current user's group (Student)
 * @route   GET /api/meetings/my-meetings
 * @access  Private (Student)
 */
const getMyMeetings = async (req, res) => {
  try {
    const group = await Group.findOne({
      $or: [{ leader: req.user._id }, { members: req.user._id }],
    });

    if (!group) {
      return res.status(404).json({ message: 'No group found' });
    }

    const meetings = await Meeting.find({ group: group._id })
      .populate({
        path: 'group',
        select: 'groupName projectDetails leader members',
        populate: {
          path: 'members',
          select: 'name email enrollmentNumber'
        }
      })
      .populate('guide', 'name email')
      .populate('scheduledBy', 'name email')
      .populate('createdBy', 'name email role')
      .populate('editHistory.editedBy', 'name email')
      .sort({ meetingNumber: 1, completedDate: 1, createdAt: 1 });

    const meetingsWithDetails = meetings.map(m => {
      const meetingObj = m.toObject();
      if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled && meetingObj.meetingReport.membersPresent) {
        meetingObj.meetingReport.membersPresentDetails = meetingObj.meetingReport.membersPresent.map(enrollment => {
          const matched = meetingObj.group?.members?.find(mem => mem.enrollmentNumber === enrollment);
          return {
            enrollmentNumber: enrollment,
            name: matched ? matched.name : 'Unknown'
          };
        });
      }
      return meetingObj;
    });

    res.status(200).json({ meetings: meetingsWithDetails, total: meetingsWithDetails.length });
  } catch (error) {
    console.error('Get My Meetings Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all meetings assigned to a guide
 * @route   GET /api/meetings/guide-meetings
 * @access  Private (Guide)
 */
const getGuideMeetings = async (req, res) => {
  try {
    const meetings = await Meeting.find({ guide: req.user._id })
      .populate({
        path: 'group',
        select: 'groupName projectDetails leader members',
        populate: {
          path: 'members',
          select: 'name email enrollmentNumber'
        }
      })
      .populate('guide', 'name email facultyId')
      .populate('scheduledBy', 'name email enrollmentNumber')
      .populate('createdBy', 'name email role')
      .populate('editHistory.editedBy', 'name email')
      .sort({ meetingNumber: 1, completedDate: 1, scheduledDate: 1 });

    const secret = process.env.REPORT_VERIFICATION_SECRET || process.env.JWT_SECRET;
    const meetingsWithStatus = meetings.map(m => {
      const meetingObj = m.toObject();
      if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled && meetingObj.meetingReport.verificationCode) {
        const timestampStr = new Date(meetingObj.meetingReport.reportSubmittedAt).toISOString().slice(0, 10).replace(/-/g, '');
        const facultyId = meetingObj.guide?.facultyId || 'UNKNOWN';
        const hashHex = crypto.createHash('sha256')
          .update(facultyId + meetingObj._id.toString() + timestampStr + secret)
          .digest('hex').substring(0, 6).toUpperCase();
        const expectedCode = `GVC-${facultyId}-${meetingObj._id.toString().slice(-6).toUpperCase()}-${timestampStr}-${hashHex}`;
        meetingObj.verificationStatus = (meetingObj.meetingReport.verificationCode === expectedCode) ? 'Verified' : 'Verification Failed';
      } else if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled) {
         meetingObj.verificationStatus = 'Legacy Report';
      } else {
         meetingObj.verificationStatus = 'Pending';
      }

      if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled && meetingObj.meetingReport.membersPresent) {
        meetingObj.meetingReport.membersPresentDetails = meetingObj.meetingReport.membersPresent.map(enrollment => {
          const matched = meetingObj.group?.members?.find(mem => mem.enrollmentNumber === enrollment);
          return {
            enrollmentNumber: enrollment,
            name: matched ? matched.name : 'Unknown'
          };
        });
      }
      return meetingObj;
    });

    res.status(200).json({ meetings: meetingsWithStatus, total: meetingsWithStatus.length });
  } catch (error) {
    console.error('Get Guide Meetings Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Submit meeting report with OTP digital signature (Guide only)
 * @route   PUT /api/meetings/:meetingId/report
 * @access  Private (Guide)
 */
const submitMeetingReport = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { membersPresent, discussion, outcomes, actionItems, nextMeetingDate } = req.body;

    const meeting = await Meeting.findOne({ _id: meetingId, guide: req.user._id });
    if (!meeting) {
      return res.status(404).json({ message: 'Meeting not found or unauthorized' });
    }

    if (meeting.status !== 'completed') {
      return res.status(400).json({ message: 'Meeting must be marked completed before submitting report' });
    }

    if (meeting.meetingReport.isReportFilled) {
      return res.status(400).json({ message: 'Report already submitted for this meeting' });
    }

    const signatureOtp = `SIG-${Date.now()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;

    const timestampStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const secret = process.env.REPORT_VERIFICATION_SECRET || process.env.JWT_SECRET;
    const meetingIdStr = meeting._id.toString();
    const hashHex = crypto.createHash('sha256')
      .update(req.user.facultyId + meetingIdStr + timestampStr + secret)
      .digest('hex').substring(0, 6).toUpperCase();
    const verificationCode = `GVC-${req.user.facultyId}-${meetingIdStr.slice(-6).toUpperCase()}-${timestampStr}-${hashHex}`;

    const group = await Group.findById(meeting.group)
      .populate('leader', 'name enrollmentNumber')
      .populate('members', 'name enrollmentNumber');
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Validate enrollment numbers against group members
    const groupEnrollments = group.members.map(m => m.enrollmentNumber).filter(Boolean);
    if (!membersPresent || !Array.isArray(membersPresent) || membersPresent.length === 0) {
      return res.status(400).json({ message: 'Members present is required' });
    }

    for (const enrollment of membersPresent) {
      if (!groupEnrollments.includes(enrollment)) {
        return res.status(400).json({ message: `Enrollment number ${enrollment} is not a member of this group.` });
      }
    }

    meeting.meetingReport = {
      membersPresent: membersPresent || [],
      discussion,
      outcomes,
      actionItems,
      nextMeetingDate: nextMeetingDate ? new Date(nextMeetingDate) : undefined,
      guideSignatureOtp: signatureOtp,
      verificationCode,
      reportSubmittedAt: new Date(),
      isReportFilled: true,
    };

    meeting.pdfData = null;
    meeting.pdfGenerated = false;

    await meeting.save();

    const formattedDate = new Date().toLocaleString();
    const notifMsg = `[Meeting Completed] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Meeting: #${meeting.meetingNumber}`;
    await createNotification({
      recipient: group.leader._id,
      sender: req.user._id,
      title: 'Meeting Completed',
      message: notifMsg,
      type: 'meeting_report',
      link: '/student/meetings',
      relatedEntity: meeting._id,
      entityModel: 'Meeting',
    });

    if (global.ioEmit) {
      global.ioEmit(group._id.toString(), 'meeting:report-ready', meeting);
    }

    await triggerConsolidatedRegen(group._id);

    res.status(200).json({
      message: 'Meeting report submitted and PDF generated',
      signatureOtp,
      meeting,
    });
  } catch (error) {
    console.error('Submit Meeting Report Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Download meeting PDF (base64)
 * @route   GET /api/meetings/:meetingId/pdf
 * @access  Private
 */
const downloadMeetingPDF = async (req, res) => {
  try {
    const { meetingId } = req.params;

    const meeting = await Meeting.findById(meetingId)
      .populate('group', 'groupName projectDetails leader members guide guideStatus className section academicClassRef')
      .populate('guide', 'name');

    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    if (!canAccessGroup(req.user, meeting.group)) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to download this meeting PDF' });
    }

    if (!meeting.pdfGenerated || !meeting.pdfData) {
      return res.status(404).json({ message: 'PDF not yet generated for this meeting' });
    }

    res.status(200).json({
      pdfBase64: meeting.pdfData,
      filename: `Meeting_${meeting.meetingNumber}_${meeting.group.groupName}.pdf`,
    });
  } catch (error) {
    console.error('Download PDF Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all meetings (Admin)
 * @route   GET /api/meetings/all
 * @access  Private (Admin)
 */
const getAllMeetings = async (req, res) => {
  try {
    const filter = {};
    if (req.query.groupId) filter.group = req.query.groupId;
    
    if (req.user.role === 'teacher') {
      const groups = await Group.find({ guide: req.user._id, guideStatus: 'accepted' }).select('_id');
      const groupIds = groups.map(g => g._id);
      if (req.query.groupId && !groupIds.some(id => id.toString() === req.query.groupId)) {
         return res.status(403).json({ message: 'Unauthorized group' });
      }
      filter.group = req.query.groupId ? req.query.groupId : { $in: groupIds };
    } else if (req.user.role === 'admin' && req.query.academicYearId && !req.query.groupId) {
      const yearGroups = await Group.find({ academicYearRef: req.query.academicYearId }).select('_id');
      filter.group = { $in: yearGroups.map(g => g._id) };
    }

    const meetings = await Meeting.find(filter)
      .populate({
        path: 'group',
        select: 'groupName projectDetails leader members',
        populate: {
          path: 'members',
          select: 'name email enrollmentNumber'
        }
      })
      .populate('guide', 'name email facultyId')
      .populate('scheduledBy', 'name email')
      .populate('createdBy', 'name email role')
      .populate('editHistory.editedBy', 'name email')
      .sort({ meetingNumber: 1, completedDate: 1, scheduledDate: 1 });

    const secret = process.env.REPORT_VERIFICATION_SECRET || process.env.JWT_SECRET;
    const meetingsWithStatus = meetings.map(m => {
      const meetingObj = m.toObject();
      if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled && meetingObj.meetingReport.verificationCode) {
        const timestampStr = new Date(meetingObj.meetingReport.reportSubmittedAt).toISOString().slice(0, 10).replace(/-/g, '');
        const facultyId = meetingObj.guide?.facultyId || 'UNKNOWN';
        const hashHex = crypto.createHash('sha256')
          .update(facultyId + meetingObj._id.toString() + timestampStr + secret)
          .digest('hex').substring(0, 6).toUpperCase();
        const expectedCode = `GVC-${facultyId}-${meetingObj._id.toString().slice(-6).toUpperCase()}-${timestampStr}-${hashHex}`;
        meetingObj.verificationStatus = (meetingObj.meetingReport.verificationCode === expectedCode) ? 'Verified' : 'Verification Failed';
      } else if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled) {
         meetingObj.verificationStatus = 'Legacy Report';
      } else {
         meetingObj.verificationStatus = 'Pending';
      }

      if (meetingObj.meetingReport && meetingObj.meetingReport.isReportFilled && meetingObj.meetingReport.membersPresent) {
        meetingObj.meetingReport.membersPresentDetails = meetingObj.meetingReport.membersPresent.map(enrollment => {
          const matched = meetingObj.group?.members?.find(mem => mem.enrollmentNumber === enrollment);
          return {
            enrollmentNumber: enrollment,
            name: matched ? matched.name : 'Unknown'
          };
        });
      }
      return meetingObj;
    });

    res.status(200).json({ meetings: meetingsWithStatus, total: meetingsWithStatus.length });
  } catch (error) {
    console.error('Get All Meetings Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Cancel a meeting
 * @route   PUT /api/meetings/:meetingId/cancel
 * @access  Private
 */
const cancelMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const meeting = await Meeting.findById(meetingId).populate('group');
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    const isLeader = meeting.group.leader.toString() === req.user._id.toString();
    const isGuide = meeting.guide.toString() === req.user._id.toString();

    if (!isLeader && !isGuide) {
      return res.status(403).json({ message: 'Unauthorized to cancel this meeting' });
    }

    meeting.status = 'cancelled';
    await meeting.save();

    if (global.ioEmit) {
      global.ioEmit(meeting.group._id.toString(), 'meeting:cancelled', meeting);
      global.ioEmit(meeting.guide.toString(), 'meeting:cancelled', meeting);
    }

    await triggerConsolidatedRegen(meeting.group._id);

    res.status(200).json({ message: 'Meeting cancelled successfully' });
  } catch (error) {
    console.error('Cancel Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Accept a meeting request
 * @route   PUT /api/meetings/:meetingId/accept
 * @access  Private (Guide or Leader)
 */
const acceptMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const meeting = await Meeting.findById(meetingId).populate('group');
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    const isLeader = meeting.group.leader.toString() === req.user._id.toString();
    const isGuide = meeting.guide.toString() === req.user._id.toString();

    if (meeting.createdByRole === 'student' && !isGuide) {
      return res.status(403).json({ message: 'Only the guide can accept student-created meetings' });
    }
    if (meeting.createdByRole === 'guide' && !isLeader) {
      return res.status(403).json({ message: 'Only the leader can accept guide-created meetings' });
    }

    meeting.status = 'accepted';
    await meeting.save();

    const recipient = isGuide ? meeting.group.leader : meeting.guide;
    const formattedDate = new Date().toLocaleString();
    const notifMsg = `[Meeting Accepted] Group: "${meeting.group.groupName}" | Project: "${meeting.group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Scheduled: ${new Date(meeting.scheduledDate).toDateString()} at ${meeting.scheduledTime}`;
    await createNotification({
      recipient: recipient,
      sender: req.user._id,
      title: 'Meeting Accepted',
      message: notifMsg,
      type: 'meeting_accepted',
      link: isGuide ? '/student/meetings' : '/guide/meetings',
      relatedEntity: meeting._id,
      entityModel: 'Meeting',
    });

    if (global.ioEmit) {
      global.ioEmit(meeting.group._id.toString(), 'meeting:accepted', meeting);
      global.ioEmit(meeting.guide.toString(), 'meeting:accepted', meeting);
    }

    await triggerConsolidatedRegen(meeting.group._id);

    res.status(200).json({ message: 'Meeting accepted successfully', meeting });
  } catch (error) {
    console.error('Accept Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Reject a meeting request
 * @route   PUT /api/meetings/:meetingId/reject
 * @access  Private (Guide or Leader)
 */
const rejectMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { reason } = req.body;
    
    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Rejection reason is required' });
    }

    const meeting = await Meeting.findById(meetingId).populate('group');
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    const isLeader = meeting.group.leader.toString() === req.user._id.toString();
    const isGuide = meeting.guide.toString() === req.user._id.toString();

    if (meeting.createdByRole === 'student' && !isGuide) {
      return res.status(403).json({ message: 'Only the guide can reject student-created meetings' });
    }
    if (meeting.createdByRole === 'guide' && !isLeader) {
      return res.status(403).json({ message: 'Only the leader can reject guide-created meetings' });
    }

    meeting.status = 'rejected';
    meeting.rejectionReason = reason;
    await meeting.save();

    const recipient = isGuide ? meeting.createdBy : meeting.guide;
    const formattedDate = new Date().toLocaleString();
    const notifMsg = `[Meeting Rejected] Group: "${meeting.group.groupName}" | Project: "${meeting.group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Reason: ${reason} | Scheduled: ${new Date(meeting.scheduledDate).toDateString()} at ${meeting.scheduledTime}`;
    await createNotification({
      recipient: recipient,
      sender: req.user._id,
      title: 'Meeting Rejected',
      message: notifMsg,
      reason: reason,
      type: 'meeting_rejected',
      link: isGuide ? '/student/meetings' : '/guide/meetings',
      relatedEntity: meeting._id,
      entityModel: 'Meeting',
    });

    if (global.ioEmit) {
      global.ioEmit(meeting.group._id.toString(), 'meeting:rejected', meeting);
      global.ioEmit(meeting.guide.toString(), 'meeting:rejected', meeting);
    }

    await triggerConsolidatedRegen(meeting.group._id);

    res.status(200).json({ message: 'Meeting rejected successfully', meeting });
  } catch (error) {
    console.error('Reject Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Mark a meeting as completed
 * @route   PUT /api/meetings/:meetingId/complete
 * @access  Private (Guide only)
 */
const completeMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const meeting = await Meeting.findById(meetingId).populate('group');
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    if (meeting.guide.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the guide can mark meetings as completed' });
    }

    if (meeting.status !== 'accepted') {
      return res.status(400).json({ message: 'Only accepted meetings can be marked completed' });
    }

    // Check if current date is >= scheduledDate
    const meetingDateObj = new Date(meeting.scheduledDate);
    // Rough time check: setting hours to 0 to compare dates easily
    const today = new Date();
    today.setHours(0,0,0,0);
    meetingDateObj.setHours(0,0,0,0);

    if (today < meetingDateObj) {
      return res.status(400).json({ message: 'Cannot complete meeting before the scheduled date' });
    }

    meeting.status = 'completed';
    await meeting.save();

    if (global.ioEmit) {
      global.ioEmit(meeting.group._id.toString(), 'meeting:completed', meeting);
      global.ioEmit(meeting.guide.toString(), 'meeting:completed', meeting);
    }

    await triggerConsolidatedRegen(meeting.group._id);

    res.status(200).json({ message: 'Meeting marked as completed', meeting });
  } catch (error) {
    console.error('Complete Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Reschedule an accepted meeting
 * @route   PUT /api/meetings/:meetingId/reschedule
 * @access  Private (Student or Guide)
 */
const rescheduleMeeting = async (req, res) => {
  try {
    const { meetingId } = req.params;
    const { scheduledDate, scheduledTime, reason } = req.body;

    if (!reason) {
      return res.status(400).json({ message: 'Reschedule reason is required' });
    }

    const meeting = await Meeting.findById(meetingId).populate('group');
    if (!meeting) return res.status(404).json({ message: 'Meeting not found' });

    const isLeader = meeting.group.leader.toString() === req.user._id.toString();
    const isGuide = meeting.guide.toString() === req.user._id.toString();
    if (!isLeader && !isGuide) {
      return res.status(403).json({ message: 'Unauthorized to reschedule this meeting' });
    }

    // Push history
    meeting.rescheduleHistory.push({
      oldDate: meeting.scheduledDate,
      newDate: new Date(scheduledDate || meeting.scheduledDate),
      reason,
      changedBy: req.user._id,
      changedAt: new Date()
    });

    if (scheduledDate) meeting.scheduledDate = new Date(scheduledDate);
    if (scheduledTime) meeting.scheduledTime = scheduledTime;
    
    // Status remains accepted as per user request
    await meeting.save();

    if (global.ioEmit) {
      global.ioEmit(meeting.group._id.toString(), 'meeting:rescheduled', meeting);
      global.ioEmit(meeting.guide.toString(), 'meeting:rescheduled', meeting);
    }

    await triggerConsolidatedRegen(meeting.group._id);

    res.status(200).json({ message: 'Meeting rescheduled successfully', meeting });
  } catch (error) {
    console.error('Reschedule Meeting Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Download consolidated meeting PDF for a group (Admin, assigned Guide, authorized class Teacher)
 * @route   GET /api/meetings/group/:groupId/consolidated-pdf
 * @access  Private (Admin, Guide, Teacher)
 */
const downloadConsolidatedMeetingPDF = async (req, res) => {
  try {
    const { groupId } = req.params;
    let group = await Group.findById(groupId).select('+consolidatedMeetingReport.pdfData');
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    let isAuthorized = false;
    if (req.user.role === 'admin') {
      isAuthorized = true;
    } else if (req.user.role === 'student') {
      isAuthorized = isMemberOfGroup(req.user, group);
    } else if (req.user.role === 'guide' || req.user.role === 'teacher') {
      isAuthorized = isGuideForGroup(req.user, group);
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to access this group consolidated report' });
    }

    // Always regenerate from the latest database meeting history so no stale/old-layout cached PDF is served
    await regenerateConsolidatedMeetingPDF(group._id);
    group = await Group.findById(groupId).select('+consolidatedMeetingReport.pdfData');

    const finalReport = group?.consolidatedMeetingReport || {};
    if (!finalReport.pdfData) {
      return res.status(500).json({
        message: 'Failed to generate consolidated meeting PDF',
        error: finalReport.lastError || 'Unknown generation error',
      });
    }

    res.status(200).json({
      pdfBase64: finalReport.pdfData,
      filename: `Consolidated_Meetings_${(group.groupName || 'Group').replace(/\s+/g, '_')}.pdf`,
      reportKey: finalReport.reportKey || `consolidated_meeting_${group._id}`,
      version: finalReport.version || 1,
      generatedSeq: finalReport.generatedSeq || 0,
      requestedSeq: finalReport.requestedSeq || 0,
      generatedAt: finalReport.generatedAt,
      meetingCount: finalReport.meetingCount || 0,
      isStale: Boolean((finalReport.requestedSeq || 0) > (finalReport.generatedSeq || 0)),
    });
  } catch (error) {
    console.error('Download Consolidated Meeting PDF Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  addMeetingEntry,
  editMeetingEntry,
  scheduleMeeting,
  getMyMeetings,
  getGuideMeetings,
  submitMeetingReport,
  downloadMeetingPDF,
  downloadConsolidatedMeetingPDF,
  regenerateConsolidatedMeetingPDF,
  getAllMeetings,
  cancelMeeting,
  acceptMeeting,
  rejectMeeting,
  completeMeeting,
  rescheduleMeeting,
};
