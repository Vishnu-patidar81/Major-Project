/**
 * progressController.js - Project Progress Tracking Controllers
 */
const Group = require('../models/Group');
const Meeting = require('../models/Meeting');
const ProjectProgress = require('../models/ProjectProgress');
const User = require('../models/User');
const { isGuideForGroup, isMemberOfGroup } = require('../utils/accessControl');

const defaultMilestones = [
  { milestoneId: 1, title: 'Problem Definition', status: 'Pending', remarks: '' },
  { milestoneId: 2, title: 'Requirement Analysis', status: 'Pending', remarks: '' },
  { milestoneId: 3, title: 'System Design / Architecture', status: 'Pending', remarks: '' },
  { milestoneId: 4, title: 'Development / Implementation', status: 'Pending', remarks: '' },
  { milestoneId: 5, title: 'Testing & Documentation', status: 'Pending', remarks: '' },
];

/**
 * @desc    Get progress tracking dashboard for current teacher
 * @route   GET /api/progress/dashboard
 * @access  Private (Teacher)
 */
const getProgressDashboard = async (req, res) => {
  try {
    if (!['teacher', 'guide'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied: Only assigned Guides can view the progress dashboard' });
    }

    // Strictly return only groups where this user is the assigned Guide
    const groups = await Group.find({
      guide: req.user._id,
      guideStatus: 'accepted',
    }).populate('guide', 'name');

    const groupIds = groups.map(g => g._id);
    const progressDocs = await ProjectProgress.find({ group: { $in: groupIds } });

    const responseData = groups.map(group => {
      const progressDoc = progressDocs.find(p => p.group.toString() === group._id.toString());
      return {
        groupId: group._id,
        groupName: group.groupName,
        projectTitle: group.projectDetails?.title || '',
        guideName: group.guide?.name || 'Not Assigned',
        progressPercentage: progressDoc ? progressDoc.progressPercentage : 0,
        lastUpdatedDate: progressDoc ? progressDoc.updatedAt : null,
      };
    });

    res.status(200).json({ groups: responseData });
  } catch (error) {
    console.error('Get Progress Dashboard Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get detailed progress, milestones, and meeting statistics for a specific group
 * @route   GET /api/progress/group/:groupId
 * @access  Private
 */
const getGroupProgress = async (req, res) => {
  try {
    const { groupId } = req.params;

    // Fetch group details
    const group = await Group.findById(groupId)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department phoneNumber');

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Security Check: Admin, assigned Guide, or Group member only (Class Teacher cannot access Guide progress unless assigned as Guide)
    let isAuthorized = false;
    if (req.user.role === 'admin') {
      isAuthorized = true;
    } else if (req.user.role === 'teacher' || req.user.role === 'guide') {
      isAuthorized = isGuideForGroup(req.user, group);
    } else if (req.user.role === 'student') {
      isAuthorized = isMemberOfGroup(req.user, group);
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to view this group\'s progress' });
    }

    // Fetch activity statistics
    const totalMeetings = await Meeting.countDocuments({ group: groupId });
    const completedMeetings = await Meeting.countDocuments({ group: groupId, status: 'completed' });
    const reportsSubmitted = await Meeting.countDocuments({ 
      group: groupId, 
      status: 'completed', 
      'meetingReport.isReportFilled': true 
    });

    const lastMeeting = await Meeting.findOne({ group: groupId, status: 'completed' })
      .sort({ scheduledDate: -1 })
      .select('scheduledDate');
    const lastMeetingDate = lastMeeting ? lastMeeting.scheduledDate : null;

    // Fetch progress details
    let progressDoc = await ProjectProgress.findOne({ group: groupId })
      .populate('updatedBy', 'name')
      .populate('auditHistory.updatedBy', 'name email');
    let responseProgress = null;

    if (!progressDoc) {
      // Return default milestones in memory (do not write to DB yet)
      responseProgress = {
        group: groupId,
        milestones: defaultMilestones,
        progressPercentage: 0,
        updatedBy: null,
        createdAt: null,
        updatedAt: null,
      };
    } else {
      responseProgress = progressDoc;
    }

    res.status(200).json({
      group,
      activity: {
        totalMeetings,
        completedMeetings,
        reportsSubmitted,
        lastMeetingDate,
      },
      progress: responseProgress,
    });
  } catch (error) {
    console.error('Get Group Progress Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update progress milestones and remarks for a group (Teacher only)
 * @route   PUT /api/progress/group/:groupId
 * @access  Private (Teacher)
 */
const updateGroupProgress = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { milestones, reason = '' } = req.body;

    if (!['admin', 'teacher', 'guide'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied: Only Admin or the assigned Guide can update project progress' });
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    // Non-admin teachers/guides must be the assigned Guide for this group
    if (req.user.role !== 'admin' && !isGuideForGroup(req.user, group)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned Guide can update progress for this group' });
    }

    if (!milestones || !Array.isArray(milestones)) {
      return res.status(400).json({ message: 'Milestones array is required' });
    }

    // Recalculate progress: Completed / Total * 100
    const completedCount = milestones.filter(m => m.status === 'Completed').length;
    const progressPercentage = Math.round((completedCount / (milestones.length || 5)) * 100);

    let progressDoc = await ProjectProgress.findOne({ group: groupId });
    const previousMilestones = progressDoc
      ? (progressDoc.milestones || []).map((m) => ({
          milestoneId: m.milestoneId,
          title: m.title,
          status: m.status,
          remarks: m.remarks || '',
        }))
      : defaultMilestones;
    const previousProgressPercentage = progressDoc ? progressDoc.progressPercentage : 0;

    const auditEntry = {
      updatedBy: req.user._id,
      updatedByRole: req.user.role,
      updatedAt: new Date(),
      reason: String(reason || (req.user.role === 'admin' ? 'Admin progress update' : 'Guide progress update')).trim(),
      previousProgressPercentage,
      newProgressPercentage: progressPercentage,
      previousMilestones,
      newMilestones: milestones.map((m) => ({
        milestoneId: m.milestoneId,
        title: m.title,
        status: m.status,
        remarks: m.remarks || '',
      })),
    };

    if (!progressDoc) {
      progressDoc = new ProjectProgress({
        group: groupId,
        milestones,
        progressPercentage,
        updatedBy: req.user._id,
        auditHistory: [auditEntry],
      });
    } else {
      progressDoc.milestones = milestones;
      progressDoc.progressPercentage = progressPercentage;
      progressDoc.updatedBy = req.user._id;
      progressDoc.auditHistory.push(auditEntry);
    }

    await progressDoc.save();

    const updated = await ProjectProgress.findById(progressDoc._id)
      .populate('updatedBy', 'name')
      .populate('auditHistory.updatedBy', 'name email');

    res.status(200).json({ message: 'Progress updated successfully', progress: updated });
  } catch (error) {
    console.error('Update Progress Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  getProgressDashboard,
  getGroupProgress,
  updateGroupProgress,
};
