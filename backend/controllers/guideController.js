/**
 * guideController.js - Smart Guide Assignment, Capacity Guards, Preview & Consent Management
 * - Enforces configurable maxGroupCapacity on both manual and automatic assignment
 * - Serializes concurrent guide assignments via per-guide async lock + atomic Group updates
 * - Preserves guide consent workflow and records guideAssignmentHistory
 */

const crypto = require('crypto');
const Group = require('../models/Group');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');
const GuideAllocationReport = require('../models/GuideAllocationReport');
const { generateGuideAllocationPDF } = require('../utils/pdfGenerator');
const { createNotification } = require('../utils/notificationHelper');
const { isTeacherForGroup } = require('../utils/accessControl');
const { normalizeDepartment } = require('../utils/normalizers');

// Per-guide in-process async mutex to prevent concurrent capacity overflow
const guideLocks = new Map();
const withGuideLock = async (guideId, fn) => {
  const key = guideId.toString();
  const prev = guideLocks.get(key) || Promise.resolve();
  let release;
  const next = new Promise((resolve) => {
    release = resolve;
  });
  guideLocks.set(key, prev.then(() => next));
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (guideLocks.get(key) === next) {
      guideLocks.delete(key);
    }
  }
};

const countReservedWorkload = async (guideId) => {
  return Group.countDocuments({
    guide: guideId,
    guideStatus: { $in: ['accepted', 'pending_consent'] },
  });
};

const isTeacherOfOwnClass = (guide, group) => {
  if (guide.role !== 'teacher') return false;
  return isTeacherForGroup(guide, group);
};

/**
 * Score a guide for a group based on expertise, techStack, department, and normalized workload.
 * Returns null if ineligible or at/above maxGroupCapacity.
 */
const scoreGuideForGroup = (guide, group, currentWorkload) => {
  if (!guide.isActive) return null;
  if (isTeacherOfOwnClass(guide, group)) return null;
  if (guide.maxGroupCapacity != null && currentWorkload >= guide.maxGroupCapacity) {
    return null;
  }

  const projectDomain = (group.projectDetails?.domain || '').trim().toLowerCase();
  const techStack = (group.projectDetails?.techStack || []).map((t) => String(t).trim().toLowerCase());
  const guideDomains = (guide.expertiseDomains || []).map((d) => String(d).trim().toLowerCase());

  const domainMatch = Boolean(projectDomain && guideDomains.includes(projectDomain));
  const techMatches = techStack.filter((t) => guideDomains.some((gd) => gd.includes(t) || t.includes(gd)));

  const groupDept = normalizeDepartment(group.className || '');
  const guideDept = normalizeDepartment(guide.department || '');
  const deptMatch = Boolean(groupDept && guideDept && groupDept === guideDept);

  const expertiseScore = (domainMatch ? 30 : 0) + techMatches.length * 10;
  const deptScore = deptMatch ? 15 : 0;

  // Normalized workload penalty for fair distribution across guides with different capacities
  const cap = guide.maxGroupCapacity || 100;
  const workloadRatio = currentWorkload / cap;

  const reasons = [];
  if (domainMatch) reasons.push(`Domain match (${group.projectDetails.domain})`);
  if (techMatches.length > 0) reasons.push(`Tech match (${techMatches.join(', ')})`);
  if (deptMatch) reasons.push(`Dept match (${guideDept})`);
  if (reasons.length === 0) reasons.push('Lowest workload fallback');
  reasons.push(`Workload ${currentWorkload}/${guide.maxGroupCapacity ?? '∞'}`);

  return {
    guide,
    expertiseMatch: domainMatch || techMatches.length > 0,
    deptMatch,
    score: expertiseScore + deptScore - workloadRatio * 20 - currentWorkload * 0.5,
    currentWorkload,
    reason: reasons.join(' · '),
  };
};

const notifyGuideAndGroup = async (group, guide, actor, methodLabel) => {
  const formattedDate = new Date().toLocaleString();
  await createNotification({
    recipient: guide._id,
    sender: actor._id,
    title: 'Guide Assigned',
    message: `[Guide Assigned] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${actor.name}" | Date: ${formattedDate} | Method: ${methodLabel}`,
    type: 'guide_assigned',
    link: '/guide/dashboard',
    relatedEntity: group._id,
    entityModel: 'Group',
  });

  // If the group already has a submitted Project Idea awaiting review, notify the newly assigned Guide directly
  if (group.projectStatus === 'pending' && group.projectDetails?.title) {
    const Notification = require('../models/Notification');
    const submittedAfter = group.projectDetails.submittedAt ? new Date(group.projectDetails.submittedAt) : new Date(0);
    const alreadyNotified = await Notification.exists({
      recipient: guide._id,
      relatedEntity: group._id,
      title: 'Project Idea Awaiting Review',
      createdAt: { $gte: submittedAfter },
    });
    if (!alreadyNotified) {
      await createNotification({
        recipient: guide._id,
        sender: actor._id,
        title: 'Project Idea Awaiting Review',
        message: `[Project Idea Review] Group: "${group.groupName}" | Problem Statement: "${group.projectDetails.title}" | Date: ${formattedDate}`,
        type: 'general',
        link: '/guide/approvals',
        relatedEntity: group._id,
        entityModel: 'Group',
      });
    }
  }

  for (const member of group.members || []) {
    const memberId = member._id || member;
    await createNotification({
      recipient: memberId,
      sender: actor._id,
      title: 'Guide Assigned',
      message: `[Guide Assigned] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${actor.name}" | Date: ${formattedDate} | Guide Assigned: "${guide.name}"`,
      type: 'guide_assigned',
      link: '/student/group',
    });
  }
};

/**
 * @desc    Get all available guides (with workload and capacity info)
 * @route   GET /api/guides/available
 * @access  Private (Admin, Teacher)
 */
const getAvailableGuides = async (req, res) => {
  try {
    const guides = await User.find({
      $or: [{ role: 'guide' }, { role: 'teacher' }],
      isActive: true,
    }).select('name email facultyId department expertiseDomains role className section academicClassRef assignedClasses maxGroupCapacity');

    const guidesWithWorkload = await Promise.all(
      guides.map(async (guide) => {
        const reservedWorkload = await countReservedWorkload(guide._id);
        const acceptedWorkload = await Group.countDocuments({
          guide: guide._id,
          guideStatus: 'accepted',
        });

        const remainingCapacity =
          guide.maxGroupCapacity != null
            ? Math.max(0, guide.maxGroupCapacity - reservedWorkload)
            : null;

        return {
          ...guide.toObject(),
          currentWorkload: reservedWorkload,
          acceptedWorkload,
          remainingCapacity,
        };
      })
    );

    res.status(200).json({ guides: guidesWithWorkload });
  } catch (error) {
    console.error('Get Available Guides Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Manually assign or reassign a guide to a group (Capacity & concurrency guarded)
 * @route   PUT /api/guides/assign
 * @access  Private (Admin, Teacher)
 */
const assignGuide = async (req, res) => {
  try {
    const { groupId, guideId, remarks = '' } = req.body;

    if (!groupId || !guideId) {
      return res.status(400).json({ message: 'Group ID and Guide ID are required' });
    }

    const existingGroup = await Group.findById(groupId).populate('members', '_id name');
    if (!existingGroup) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (req.user.role === 'teacher' && !isTeacherForGroup(req.user, existingGroup)) {
      return res.status(403).json({ message: 'You are not authorized to assign guides for this class' });
    }

    const guide = await User.findOne({ _id: guideId, $or: [{ role: 'guide' }, { role: 'teacher' }] });
    if (!guide) {
      return res.status(404).json({ message: 'Guide not found' });
    }
    if (!guide.isActive) {
      return res.status(400).json({ message: `Guide '${guide.name}' is currently inactive` });
    }
    if (isTeacherOfOwnClass(guide, existingGroup)) {
      return res.status(400).json({ message: 'A teacher cannot be assigned as a guide for their own class' });
    }

    // Prevent duplicate assignment to the exact same guide when already assigned
    if (
      existingGroup.guide &&
      existingGroup.guide.toString() === guideId.toString() &&
      existingGroup.guideStatus === 'accepted'
    ) {
      return res.status(409).json({ message: `Guide '${guide.name}' is already assigned to this group` });
    }

    const result = await withGuideLock(guide._id, async () => {
      const currentWorkload = await countReservedWorkload(guide._id);
      if (guide.maxGroupCapacity != null && currentWorkload >= guide.maxGroupCapacity) {
        return {
          ok: false,
          status: 409,
          message: `Capacity full: ${guide.name} has reached maximum capacity (${currentWorkload}/${guide.maxGroupCapacity})`,
        };
      }

      const previousGuide = existingGroup.guide || null;
      const nextPhase = existingGroup.projectStatus === 'approved' ? 'active' : existingGroup.phase;
      const updated = await Group.findOneAndUpdate(
        { _id: groupId },
        {
          $set: {
            guide: guide._id,
            guideStatus: 'accepted',
            phase: nextPhase,
          },
          $push: {
            guideAssignmentHistory: {
              previousGuide,
              newGuide: guide._id,
              assignedBy: req.user._id,
              method: 'manual',
              assignedAt: new Date(),
              remarks: remarks.trim() || (previousGuide ? 'Manual reassignment' : 'Manual assignment'),
              status: 'accepted',
            },
          },
        },
        { new: true }
      ).populate('members', '_id name');

      if (!updated) {
        return { ok: false, status: 400, message: 'Group is no longer eligible for guide assignment' };
      }
      return { ok: true, group: updated };
    });

    if (!result.ok) {
      return res.status(result.status).json({ message: result.message });
    }

    await notifyGuideAndGroup(result.group, guide, req.user, 'Manual Assignment');
    await handlePostAllocationMutation(result.group, req.user);

    res.status(200).json({ message: `Guide ${guide.name} assigned successfully`, group: result.group });
  } catch (error) {
    console.error('Assign Guide Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * Compute proposed automatic assignments for a list of groups without writing to DB.
 */
const buildAllocationProposals = async (groups) => {
  const guides = await User.find({
    $or: [{ role: 'guide' }, { role: 'teacher' }],
    isActive: true,
  }).select('name email facultyId department expertiseDomains role className section academicClassRef assignedClasses maxGroupCapacity isActive');

  const workloadMap = new Map();
  for (const g of guides) {
    workloadMap.set(g._id.toString(), await countReservedWorkload(g._id));
  }

  const proposals = [];
  const unassigned = [];

  for (const group of groups) {
    const scored = [];
    for (const guide of guides) {
      const wl = workloadMap.get(guide._id.toString()) || 0;
      const candidate = scoreGuideForGroup(guide, group, wl);
      if (candidate) scored.push(candidate);
    }

    scored.sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      unassigned.push({
        groupId: group._id,
        groupName: group.groupName,
        projectTitle: group.projectDetails?.title || 'Untitled',
        domain: group.projectDetails?.domain || 'N/A',
        reason: guides.length === 0
          ? 'No active faculty guides available'
          : 'No eligible faculty with remaining capacity (all full or teaching this class)',
      });
      continue;
    }

    const best = scored[0];
    const wl = workloadMap.get(best.guide._id.toString()) || 0;
    const cap = best.guide.maxGroupCapacity;

    proposals.push({
      groupId: group._id,
      groupName: group.groupName,
      projectTitle: group.projectDetails?.title || 'Untitled',
      domain: group.projectDetails?.domain || 'N/A',
      guideId: best.guide._id,
      guideName: best.guide.name,
      guideDepartment: best.guide.department || '—',
      expertiseMatch: best.expertiseMatch,
      deptMatch: best.deptMatch,
      currentWorkload: wl,
      maxGroupCapacity: cap,
      remainingCapacityAfter: cap != null ? Math.max(0, cap - (wl + 1)) : null,
      reason: best.reason,
    });

    workloadMap.set(best.guide._id.toString(), wl + 1);
  }

  return { proposals, unassigned };
};

/**
 * @desc    Preview automatic guide allocation without saving
 * @route   POST /api/guides/auto-assign-preview
 * @access  Private (Admin, Teacher)
 */
const autoAssignPreview = async (req, res) => {
  try {
    const { academicYearId } = req.body;
    const groupFilter = {
      projectStatus: 'approved',
      $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: 'rejected' }],
    };

    if (req.user.role === 'teacher') {
      const { buildTeacherClassFilter } = require('../utils/accessControl');
      Object.assign(groupFilter, buildTeacherClassFilter(req.user));
    } else if (req.user.role === 'admin' && academicYearId) {
      groupFilter.academicYearRef = academicYearId;
    }

    const groups = await Group.find(groupFilter).sort({ createdAt: 1 });
    const { proposals, unassigned } = await buildAllocationProposals(groups);

    res.status(200).json({
      proposals,
      unassigned,
      summary: {
        eligibleGroups: groups.length,
        proposedCount: proposals.length,
        unassignedCount: unassigned.length,
      },
    });
  } catch (error) {
    console.error('Auto Assign Preview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Confirm and apply previewed automatic guide allocations (revalidating capacity & eligibility)
 * @route   POST /api/guides/auto-assign-confirm
 * @access  Private (Admin, Teacher)
 */
const autoAssignConfirm = async (req, res) => {
  try {
    const { proposals } = req.body;
    if (!Array.isArray(proposals) || proposals.length === 0) {
      return res.status(400).json({ message: 'No assignment proposals provided' });
    }

    const assigned = [];
    const skipped = [];

    for (const item of proposals) {
      const { groupId, guideId, reason = 'Smart Auto-Allocation' } = item;
      if (!groupId || !guideId) {
        skipped.push({ groupId, reason: 'Missing groupId or guideId' });
        continue;
      }

      const guide = await User.findOne({ _id: guideId, $or: [{ role: 'guide' }, { role: 'teacher' }], isActive: true });
      if (!guide) {
        skipped.push({ groupId, guideId, reason: 'Guide no longer active or not found' });
        continue;
      }

      const outcome = await withGuideLock(guide._id, async () => {
        const currentWorkload = await countReservedWorkload(guide._id);
        if (guide.maxGroupCapacity != null && currentWorkload >= guide.maxGroupCapacity) {
          return { ok: false, reason: `Capacity full (${currentWorkload}/${guide.maxGroupCapacity})` };
        }

        const existingGroup = await Group.findById(groupId);
        if (!existingGroup) return { ok: false, reason: 'Group not found' };
        if (existingGroup.projectStatus !== 'approved') return { ok: false, reason: 'Project is not approved' };
        if (req.user.role === 'teacher' && !isTeacherForGroup(req.user, existingGroup)) {
          return { ok: false, reason: 'Unauthorized class' };
        }
        if (isTeacherOfOwnClass(guide, existingGroup)) {
          return { ok: false, reason: 'Teacher cannot guide own class' };
        }

        // Atomic check: only assign if still unassigned or rejected
        const updated = await Group.findOneAndUpdate(
          {
            _id: groupId,
            projectStatus: 'approved',
            $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: 'rejected' }],
          },
          {
            $set: { guide: guide._id, guideStatus: 'accepted', phase: 'active' },
            $push: {
              guideAssignmentHistory: {
                previousGuide: existingGroup.guide || null,
                newGuide: guide._id,
                assignedBy: req.user._id,
                method: 'automatic',
                assignedAt: new Date(),
                remarks: reason,
                status: 'accepted',
              },
            },
          },
          { new: true }
        ).populate('members', '_id name');

        if (!updated) {
          return { ok: false, reason: 'Group was already assigned concurrently' };
        }

        return { ok: true, group: updated };
      });

      if (!outcome.ok) {
        skipped.push({ groupId, guideId, reason: outcome.reason });
      } else {
        assigned.push({ groupId: outcome.group._id, groupName: outcome.group.groupName, guideName: guide.name });
        await notifyGuideAndGroup(outcome.group, guide, req.user, 'Smart Auto-Allocation');
      }
    }

    res.status(200).json({
      message: `Auto-allocation confirmed: ${assigned.length} assigned, ${skipped.length} skipped`,
      assigned,
      skipped,
      summary: {
        processed: proposals.length,
        assigned: assigned.length,
        skipped: skipped.length,
      },
    });
  } catch (error) {
    console.error('Auto Assign Confirm Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Auto-allocate guide for a single group (backward-compatible endpoint)
 * @route   POST /api/guides/auto-assign/:groupId
 * @access  Private (Admin, Teacher)
 */
const autoAssignGuide = async (req, res) => {
  try {
    const { groupId } = req.params;
    const group = await Group.findById(groupId).populate('members', '_id');
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.projectStatus !== 'approved') return res.status(400).json({ message: 'Project must be approved first' });
    if (req.user.role === 'teacher' && !isTeacherForGroup(req.user, group)) {
      return res.status(403).json({ message: 'You are not authorized to assign guides for this class' });
    }

    const { proposals, unassigned } = await buildAllocationProposals([group]);
    if (proposals.length === 0) {
      return res.status(409).json({ message: unassigned[0]?.reason || 'No eligible guide with capacity found' });
    }

    const prop = proposals[0];
    const guide = await User.findById(prop.guideId);
    const result = await withGuideLock(guide._id, async () => {
      const wl = await countReservedWorkload(guide._id);
      if (guide.maxGroupCapacity != null && wl >= guide.maxGroupCapacity) {
        return { ok: false, message: 'Selected guide reached capacity concurrently' };
      }
      const updated = await Group.findOneAndUpdate(
        {
          _id: groupId,
          projectStatus: 'approved',
          $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: 'rejected' }],
        },
        {
          $set: { guide: guide._id, guideStatus: 'pending_consent' },
          $push: {
            guideAssignmentHistory: {
              previousGuide: group.guide || null,
              newGuide: guide._id,
              assignedBy: req.user._id,
              method: 'automatic',
              assignedAt: new Date(),
              remarks: prop.reason,
              status: 'pending_consent',
            },
          },
        },
        { new: true }
      ).populate('members', '_id');
      return updated ? { ok: true, group: updated } : { ok: false, message: 'Group already assigned' };
    });

    if (!result.ok) return res.status(409).json({ message: result.message });
    await notifyGuideAndGroup(result.group, guide, req.user, 'Auto-Assignment');

    res.status(200).json({ message: `Auto-allocated guide: ${guide.name}`, guide, group: result.group });
  } catch (error) {
    console.error('Auto Assign Guide Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Auto-allocate guides to all unassigned approved projects (backward-compatible)
 * @route   POST /api/guides/auto-assign-all
 * @access  Private (Admin, Teacher)
 */
const autoAssignAllGuides = async (req, res) => {
  try {
    const groupFilter = {
      projectStatus: 'approved',
      $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: 'rejected' }],
    };
    if (req.user.role === 'teacher') {
      const { buildTeacherClassFilter } = require('../utils/accessControl');
      Object.assign(groupFilter, buildTeacherClassFilter(req.user));
    } else if (req.user.role === 'admin' && req.body?.academicYearId) {
      groupFilter.academicYearRef = req.body.academicYearId;
    }

    const groups = await Group.find(groupFilter).sort({ createdAt: 1 });
    const { proposals, unassigned } = await buildAllocationProposals(groups);

    let assignedCount = 0;
    let failedCount = unassigned.length;

    for (const prop of proposals) {
      const guide = await User.findById(prop.guideId);
      if (!guide) { failedCount++; continue; }

      const outcome = await withGuideLock(guide._id, async () => {
        const wl = await countReservedWorkload(guide._id);
        if (guide.maxGroupCapacity != null && wl >= guide.maxGroupCapacity) return null;
        return Group.findOneAndUpdate(
          {
            _id: prop.groupId,
            projectStatus: 'approved',
            $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: 'rejected' }],
          },
          {
            $set: { guide: guide._id, guideStatus: 'accepted', phase: 'active' },
            $push: {
              guideAssignmentHistory: {
                previousGuide: null,
                newGuide: guide._id,
                assignedBy: req.user._id,
                method: 'automatic',
                assignedAt: new Date(),
                remarks: prop.reason,
                status: 'accepted',
              },
            },
          },
          { new: true }
        ).populate('members', '_id');
      });

      if (outcome) {
        assignedCount++;
        await notifyGuideAndGroup(outcome, guide, req.user, 'Auto-Assignment');
      } else {
        failedCount++;
      }
    }

    res.status(200).json({
      message: 'Auto Assignment Complete',
      summary: {
        processed: groups.length,
        assigned: assignedCount,
        failed: failedCount,
      },
    });
  } catch (error) {
    console.error('Auto Assign All Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Guide accepts assignment (preserves existing consent workflow)
 * @route   PUT /api/guides/accept/:groupId
 * @access  Private (Guide, Teacher)
 */
const acceptAssignment = async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findOne({
      _id: groupId,
      guide: req.user._id,
      guideStatus: 'pending_consent',
    }).populate('members', '_id name');

    if (!group) {
      return res.status(404).json({ message: 'Assignment not found or already processed' });
    }

    group.guideStatus = 'accepted';
    group.phase = 'active';
    group.guideAssignmentHistory.push({
      previousGuide: req.user._id,
      newGuide: req.user._id,
      assignedBy: req.user._id,
      method: 'consent_accepted',
      assignedAt: new Date(),
      remarks: 'Guide accepted assignment',
      status: 'accepted',
    });
    await group.save();

    const formattedDate = new Date().toLocaleString();
    for (const member of group.members) {
      await createNotification({
        recipient: member._id,
        sender: req.user._id,
        title: 'Guide Approved',
        message: `[Guide Approved] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate}`,
        type: 'guide_accepted',
        link: '/student/group',
      });
    }

    await handlePostAllocationMutation(group, req.user);

    res.status(200).json({ message: 'Assignment accepted successfully', group });
  } catch (error) {
    console.error('Accept Assignment Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Guide rejects assignment (preserves existing consent workflow)
 * @route   PUT /api/guides/reject/:groupId
 * @access  Private (Guide, Teacher)
 */
const rejectAssignment = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { reason } = req.body;

    const group = await Group.findOne({
      _id: groupId,
      guide: req.user._id,
      guideStatus: 'pending_consent',
    }).populate('members', '_id');

    if (!group) {
      return res.status(404).json({ message: 'Assignment not found or already processed' });
    }

    group.guideStatus = 'rejected';
    group.guide = null;
    group.adminRemarks = reason || 'Guide rejected the assignment';
    group.guideAssignmentHistory.push({
      previousGuide: req.user._id,
      newGuide: null,
      assignedBy: req.user._id,
      method: 'consent_rejected',
      assignedAt: new Date(),
      remarks: reason || 'Guide rejected the assignment',
      status: 'rejected',
    });
    await group.save();

    const admins = await User.find({ role: 'admin' });
    const formattedDate = new Date().toLocaleString();
    for (const admin of admins) {
      await createNotification({
        recipient: admin._id,
        sender: req.user._id,
        title: 'Guide Rejected Assignment',
        message: `[Guide Rejected Assignment] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Reason: ${reason || 'Guide rejected the assignment'}`,
        reason,
        type: 'guide_rejected',
        link: '/admin/guide-assign',
      });
    }

    for (const member of group.members) {
      await createNotification({
        recipient: member._id,
        sender: req.user._id,
        title: 'Guide Rejected Assignment',
        message: `[Guide Rejected Assignment] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate} | Reason: ${reason || 'Guide rejected the assignment'}`,
        reason,
        type: 'guide_rejected',
        link: '/student/group',
      });
    }

    await handlePostAllocationMutation(group, req.user);

    res.status(200).json({ message: 'Assignment rejected', group });
  } catch (error) {
    console.error('Reject Assignment Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get pending consent requests for a guide
 * @route   GET /api/guides/pending-consents
 * @access  Private (Guide, Teacher)
 */
const getPendingConsents = async (req, res) => {
  try {
    const groups = await Group.find({
      guide: req.user._id,
      guideStatus: 'pending_consent',
    })
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber');

    res.status(200).json({ groups, total: groups.length });
  } catch (error) {
    console.error('Get Pending Consents Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// =========================================================================
// CONSOLIDATED GUIDE ALLOCATION PDF GENERATION & SCOPED DISTRIBUTION
// =========================================================================

const loadSessionStudyYearGroups = async (academicYearId, studyYearStr) => {
  const classes = await AcademicClass.find({
    academicYear: academicYearId,
    year: String(studyYearStr).trim(),
  }).lean();
  const classIds = classes.map((c) => c._id);

  const groups = await Group.find({
    academicYearRef: academicYearId,
    projectStatus: 'approved',
    $or: [
      { year: String(studyYearStr).trim() },
      ...(classIds.length > 0 ? [{ academicClassRef: { $in: classIds } }] : []),
    ],
  })
    .populate('leader', 'name enrollmentNumber')
    .populate('members', 'name enrollmentNumber')
    .populate('guide', 'name facultyId department email')
    .populate('academicClassRef', 'name department year section')
    .sort({ department: 1, className: 1, section: 1, groupName: 1 })
    .lean();

  return { classes, classIds, groups };
};

const computeAllocationHash = (groups) => {
  const canonical = groups
    .map((g) => ({
      id: g._id.toString(),
      groupName: g.groupName,
      guide: g.guide?._id?.toString() || null,
      guideStatus: g.guideStatus,
      title: g.projectDetails?.title || '',
      members: (g.members || []).map((m) => m._id.toString()).sort(),
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
};

const buildPdfSectionsFromGroups = (groups, studyYearStr) => {
  const sectionMap = new Map();
  for (const g of groups) {
    const dept = g.academicClassRef?.department || g.department || g.className || 'General';
    const sec = g.academicClassRef?.section || g.section || '—';
    const label = `${dept} — Study Year ${studyYearStr} — Section ${sec}`;
    if (!sectionMap.has(label)) sectionMap.set(label, []);

    const leaderIdStr = g.leader?._id?.toString() || '';
    const members = (g.members || []).map((m) => ({
      name: m.name,
      enrollmentNumber: m.enrollmentNumber || 'N/A',
      isLeader: m._id.toString() === leaderIdStr,
    }));

    sectionMap.get(label).push({
      groupName: g.groupName,
      problemStatement: g.projectDetails?.title || 'N/A',
      guideName: g.guide?.name || 'N/A',
      guideFacultyId: g.guide?.facultyId || 'N/A',
      members,
    });
  }
  return Array.from(sectionMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, grps]) => ({ label, groups: grps }));
};

const notifyScopedAllocationRecipients = async ({
  academicYearDoc,
  studyYearStr,
  classIds,
  groups,
  report,
  senderId,
  isUpdate,
}) => {
  const [students, teachers] = await Promise.all([
    User.find({
      role: 'student',
      isActive: true,
      academicYearRef: academicYearDoc._id,
      $or: [
        { year: studyYearStr },
        ...(classIds.length > 0 ? [{ academicClassRef: { $in: classIds } }] : []),
      ],
    })
      .select('_id role')
      .lean(),
    User.find({
      role: 'teacher',
      isActive: true,
      $or: [
        { academicYearRef: academicYearDoc._id, year: studyYearStr },
        ...(classIds.length > 0 ? [{ academicClassRef: { $in: classIds } }, { assignedClasses: { $in: classIds } }] : []),
      ],
    })
      .select('_id role')
      .lean(),
  ]);

  const notifiedMap = new Map();
  students.forEach((s) => notifiedMap.set(s._id.toString(), '/student/dashboard'));
  teachers.forEach((t) => notifiedMap.set(t._id.toString(), '/teacher/dashboard'));
  // Also include accepted Guides for these groups if not already in class teacher list
  for (const g of groups) {
    if (g.guide?._id && g.guideStatus === 'accepted') {
      const gid = g.guide._id.toString();
      if (!notifiedMap.has(gid)) {
        notifiedMap.set(gid, '/teacher/dashboard');
      }
    }
  }

  const title = isUpdate
    ? `Guide Allocation PDF Updated (v${report.version})`
    : 'Guide Allocation PDF Available';
  const message = isUpdate
    ? `The consolidated Guide Allocation PDF for ${academicYearDoc.name} (Study Year ${studyYearStr}) has been updated to v${report.version} and is ready to download.`
    : `Finalized Guide Allocation PDF for ${academicYearDoc.name} (Study Year ${studyYearStr}) is now available to download on your dashboard.`;

  for (const [uid, link] of notifiedMap.entries()) {
    await createNotification({
      recipient: uid,
      sender: senderId,
      title,
      message,
      type: 'general',
      link,
      relatedEntity: report._id,
      entityModel: 'GuideAllocationReport',
    });
  }
  return notifiedMap.size;
};

const generateAndSaveAllocationReport = async ({ academicYearDoc, studyYearStr, actorId }) => {
  const { classIds, groups } = await loadSessionStudyYearGroups(academicYearDoc._id, studyYearStr);
  if (groups.length === 0) {
    return {
      ok: false,
      status: 400,
      message: `No approved groups found for ${academicYearDoc.name} Study Year ${studyYearStr}.`,
    };
  }

  const unassignedGroups = groups.filter((g) => !g.guide || g.guideStatus === 'rejected');
  if (unassignedGroups.length > 0) {
    return {
      ok: false,
      status: 409,
      message: 'Cannot finalize Guide Allocation while approved groups remain unassigned.',
      pendingConsentCount: 0,
      unassignedCount: unassignedGroups.length,
    };
  }

  const allocationHash = computeAllocationHash(groups);
  const existing = await GuideAllocationReport.findOne({
    academicYear: academicYearDoc._id,
    studyYear: studyYearStr,
  });

  if (existing && existing.isFinalized && existing.allocationHash === allocationHash) {
    return {
      ok: true,
      alreadyUpToDate: true,
      report: existing,
      notifiedCount: 0,
    };
  }

  const nextVersion = existing ? existing.version + 1 : 1;
  const now = new Date();
  const sections = buildPdfSectionsFromGroups(groups, studyYearStr);
  const pdfBase64 = await generateGuideAllocationPDF({
    academicSessionName: academicYearDoc.name,
    studyYear: studyYearStr,
    version: nextVersion,
    generatedAt: now,
    sections,
  });

  const fileName = `Guide_Allocation_${academicYearDoc.name}_Year_${studyYearStr}_v${nextVersion}.pdf`;
  let report;
  const isUpdate = Boolean(existing);
  if (existing) {
    existing.version = nextVersion;
    existing.allocationHash = allocationHash;
    existing.isFinalized = true;
    existing.pdfData = pdfBase64;
    existing.fileName = fileName;
    existing.groupCount = groups.length;
    existing.generatedBy = actorId;
    existing.lastUpdatedAt = now;
    await existing.save();
    report = existing;
  } else {
    report = await GuideAllocationReport.create({
      academicYear: academicYearDoc._id,
      studyYear: studyYearStr,
      version: 1,
      allocationHash,
      isFinalized: true,
      pdfData: pdfBase64,
      fileName,
      groupCount: groups.length,
      generatedBy: actorId,
      generatedAt: now,
      lastUpdatedAt: now,
    });
  }

  const notifiedCount = await notifyScopedAllocationRecipients({
    academicYearDoc,
    studyYearStr,
    classIds,
    groups,
    report,
    senderId: actorId,
    isUpdate,
  });

  const safeReport = report.toObject();
  delete safeReport.pdfData;

  return {
    ok: true,
    alreadyUpToDate: false,
    isUpdate,
    notifiedCount,
    report: safeReport,
  };
};

// Keep finalized PDF synchronized when guide allocation changes post-finalization
const handlePostAllocationMutation = async (groupDoc, actorUser) => {
  try {
    if (!groupDoc?.academicYearRef) return;
    let studyYearStr = groupDoc.year ? String(groupDoc.year).trim() : '';
    if (!studyYearStr && groupDoc.academicClassRef) {
      const cls = await AcademicClass.findById(groupDoc.academicClassRef).select('year').lean();
      if (cls?.year) studyYearStr = String(cls.year).trim();
    }
    if (!['1', '2', '3', '4'].includes(studyYearStr)) return;

    const existing = await GuideAllocationReport.findOne({
      academicYear: groupDoc.academicYearRef,
      studyYear: studyYearStr,
    });
    if (!existing) return;

    if (!groupDoc.guide || groupDoc.guideStatus === 'rejected') {
      if (existing.isFinalized) {
        existing.isFinalized = false;
        await existing.save();
      }
      return;
    }

    const ay = await AcademicYear.findById(groupDoc.academicYearRef);
    if (!ay) return;
    await generateAndSaveAllocationReport({
      academicYearDoc: ay,
      studyYearStr,
      actorId: actorUser._id,
    });
  } catch (err) {
    console.error('Post-Allocation PDF Sync Error:', err);
  }
};

/**
 * @desc    Check readiness and current consolidated PDF status for an Academic Session & Study Year
 * @route   GET /api/guides/allocation-report/status
 * @access  Private (Admin)
 */
const getAllocationReportStatus = async (req, res) => {
  try {
    const { academicYearId, studyYear } = req.query;
    if (!academicYearId || !['1', '2', '3', '4'].includes(String(studyYear || '').trim())) {
      return res.status(400).json({ message: 'Valid academicYearId and studyYear (1-4) are required' });
    }
    const studyYearStr = String(studyYear).trim();
    const { groups } = await loadSessionStudyYearGroups(academicYearId, studyYearStr);

    const assignedCount = groups.filter((g) => g.guide && g.guideStatus !== 'rejected').length;
    const unassignedCount = groups.length - assignedCount;

    const report = await GuideAllocationReport.findOne({
      academicYear: academicYearId,
      studyYear: studyYearStr,
    }).populate('academicYear', 'name status');

    res.status(200).json({
      totalApprovedGroups: groups.length,
      acceptedCount: assignedCount,
      pendingConsentCount: 0,
      unassignedCount,
      canFinalize: groups.length > 0 && unassignedCount === 0,
      report: report || null,
    });
  } catch (error) {
    console.error('Get Allocation Report Status Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin finalizes Guide Allocation for a Session + Study Year, generates ONE consolidated PDF, and distributes it
 * @route   POST /api/guides/allocation-report/finalize
 * @access  Private (Admin)
 */
const finalizeAllocationReport = async (req, res) => {
  try {
    const { academicYearId, studyYear } = req.body;
    if (!academicYearId || !['1', '2', '3', '4'].includes(String(studyYear || '').trim())) {
      return res.status(400).json({ message: 'Valid academicYearId and studyYear (1-4) are required' });
    }
    const ay = await AcademicYear.findById(academicYearId);
    if (!ay) return res.status(404).json({ message: 'Academic Session not found' });

    const studyYearStr = String(studyYear).trim();
    const result = await generateAndSaveAllocationReport({
      academicYearDoc: ay,
      studyYearStr,
      actorId: req.user._id,
    });

    if (!result.ok) {
      return res.status(result.status).json({
        message: result.message,
        pendingConsentCount: result.pendingConsentCount || 0,
        unassignedCount: result.unassignedCount || 0,
      });
    }

    res.status(200).json({
      message: result.alreadyUpToDate
        ? `Guide Allocation PDF v${result.report.version} is already up to date.`
        : result.isUpdate
          ? `Updated Guide Allocation PDF (v${result.report.version}) generated and distributed to ${result.notifiedCount} user(s).`
          : `Guide Allocation PDF (v${result.report.version}) generated and distributed to ${result.notifiedCount} user(s).`,
      ...result,
    });
  } catch (error) {
    console.error('Finalize Allocation Report Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const getAuthorizedScopesForUser = async (user) => {
  if (user.role === 'admin') return { isAdmin: true, scopes: [] };

  if (user.role === 'student') {
    const yrId = user.academicYearRef?.toString();
    let sy = user.year !== undefined && user.year !== null ? String(user.year).trim() : '';
    if ((!yrId || !sy) && user.academicClassRef) {
      const cls = await AcademicClass.findById(user.academicClassRef).select('academicYear year').lean();
      if (cls) sy = sy || String(cls.year || '').trim();
    }
    return {
      isAdmin: false,
      scopes: yrId && sy ? [{ academicYear: yrId, studyYear: sy }] : [],
    };
  }

  // Teacher / Guide scopes
  const scopeSet = new Map();
  const classIds = new Set();
  if (user.academicClassRef) classIds.add(user.academicClassRef.toString());
  if (Array.isArray(user.assignedClasses)) {
    user.assignedClasses.forEach((id) => id && classIds.add(id.toString()));
  }

  if (classIds.size > 0) {
    const classes = await AcademicClass.find({ _id: { $in: Array.from(classIds) } }).select('academicYear year').lean();
    for (const c of classes) {
      if (c.academicYear && c.year) {
        scopeSet.set(`${c.academicYear.toString()}|${String(c.year).trim()}`, {
          academicYear: c.academicYear.toString(),
          studyYear: String(c.year).trim(),
        });
      }
    }
  }
  if (user.academicYearRef && user.year) {
    const key = `${user.academicYearRef.toString()}|${String(user.year).trim()}`;
    scopeSet.set(key, {
      academicYear: user.academicYearRef.toString(),
      studyYear: String(user.year).trim(),
    });
  }

  const guidedGroups = await Group.find({ guide: user._id, guideStatus: 'accepted' })
    .select('academicYearRef year')
    .lean();
  for (const g of guidedGroups) {
    if (g.academicYearRef && g.year) {
      const key = `${g.academicYearRef.toString()}|${String(g.year).trim()}`;
      scopeSet.set(key, {
        academicYear: g.academicYearRef.toString(),
        studyYear: String(g.year).trim(),
      });
    }
  }

  return { isAdmin: false, scopes: Array.from(scopeSet.values()) };
};

/**
 * @desc    List finalized Guide Allocation PDFs available to the logged-in user (strictly scoped)
 * @route   GET /api/guides/allocation-reports
 * @access  Private
 */
const getAvailableAllocationReports = async (req, res) => {
  try {
    const { academicYearId, studyYear } = req.query;
    const { isAdmin, scopes } = await getAuthorizedScopesForUser(req.user);

    const filter = { isFinalized: true };
    if (isAdmin) {
      if (academicYearId) filter.academicYear = academicYearId;
      if (studyYear) filter.studyYear = String(studyYear).trim();
    } else {
      if (scopes.length === 0) {
        return res.status(200).json({ reports: [] });
      }
      filter.$or = scopes.map((s) => ({ academicYear: s.academicYear, studyYear: s.studyYear }));
    }

    const reports = await GuideAllocationReport.find(filter)
      .populate('academicYear', 'name status')
      .sort({ lastUpdatedAt: -1 });

    res.status(200).json({ reports });
  } catch (error) {
    console.error('Get Available Allocation Reports Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Download a finalized Guide Allocation PDF (enforces strict Session + Study Year authorization)
 * @route   GET /api/guides/allocation-reports/:reportId/pdf
 * @access  Private
 */
const downloadAllocationReportPDF = async (req, res) => {
  try {
    const report = await GuideAllocationReport.findById(req.params.reportId)
      .select('+pdfData')
      .populate('academicYear', 'name');
    if (!report || !report.isFinalized) {
      return res.status(404).json({ message: 'Finalized Guide Allocation PDF not found' });
    }

    const { isAdmin, scopes } = await getAuthorizedScopesForUser(req.user);
    if (!isAdmin) {
      const allowed = scopes.some(
        (s) =>
          s.academicYear === report.academicYear._id.toString() &&
          s.studyYear === String(report.studyYear)
      );
      if (!allowed) {
        return res.status(403).json({
          message: 'Access denied: This Guide Allocation PDF belongs to another Academic Session or Study Year',
        });
      }
    }

    res.status(200).json({
      pdfBase64: report.pdfData,
      fileName: report.fileName,
      version: report.version,
      academicYear: report.academicYear.name,
      studyYear: report.studyYear,
    });
  } catch (error) {
    console.error('Download Allocation Report PDF Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  getAvailableGuides,
  assignGuide,
  autoAssignGuide,
  autoAssignAllGuides,
  autoAssignPreview,
  autoAssignConfirm,
  acceptAssignment,
  rejectAssignment,
  getPendingConsents,
  getAllocationReportStatus,
  finalizeAllocationReport,
  getAvailableAllocationReports,
  downloadAllocationReportPDF,
};
