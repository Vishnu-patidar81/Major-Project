/**
 * projectController.js - Project Registration and Admin Approval Pipeline
 * Only Group Leader can submit/edit project details
 * Admin approves/rejects; approved projects advance to guide assignment
 */

const XLSX = require('xlsx');
const Group = require('../models/Group');
const ProjectIdea = require('../models/ProjectIdea');
const { createNotification } = require('../utils/notificationHelper');
const User = require('../models/User');
const { buildTeacherClassFilter, isGuideForGroup } = require('../utils/accessControl');

/**
 * @desc    Submit project registration (Group Leader only)
 * @route   POST /api/projects/submit
 * @access  Private (Student - Leader)
 */
const submitProject = async (req, res) => {
  try {
    const { title, problemStatement, description, domain, category, techStack, selectedIdeaId } = req.body;

    let resolvedIdeaId = null;
    let ideaDoc = null;
    if (selectedIdeaId) {
      ideaDoc = await ProjectIdea.findById(selectedIdeaId);
      if (!ideaDoc || !ideaDoc.isActive) {
        return res.status(404).json({ message: 'Selected project idea not found or inactive' });
      }
      resolvedIdeaId = ideaDoc._id;
    }

    const finalTitle = String(title || problemStatement || ideaDoc?.problemStatement || '').trim();
    const finalDescription = String(description || ideaDoc?.description || '').trim();
    const finalDomain = domain || 'Other';
    const finalCategory = category || 'Development';

    if (!finalTitle || !finalDescription) {
      return res.status(400).json({ message: 'Problem Statement / title and description are required' });
    }

    // Find group where this student is the leader
    const group = await Group.findOne({ leader: req.user._id });
    if (!group) {
      return res.status(403).json({ message: 'Only group leaders can submit projects' });
    }

    // Cannot resubmit if already approved
    if (group.projectStatus === 'approved') {
      return res.status(400).json({ message: 'Project is already approved and cannot be resubmitted' });
    }

    // Update project details (multiple groups may select the same ProjectIdea)
    group.projectDetails = {
      selectedIdeaId: resolvedIdeaId,
      title: finalTitle,
      description: finalDescription,
      domain: finalDomain,
      category: finalCategory,
      techStack: techStack || [],
      submittedAt: new Date(),
    };
    group.projectStatus = 'pending';
    group.phase = 'registration';
    group.adminRemarks = '';
    await group.save();

    const formattedDate = new Date().toLocaleString();

    // Notify ONLY the group's currently assigned Guide (never Class Teachers or Admin)
    if (group.guide && group.guideStatus === 'accepted') {
      await createNotification({
        recipient: group.guide,
        sender: req.user._id,
        title: 'Project Idea Submitted for Review',
        message: `[Project Idea Review] Group: "${group.groupName}" | Problem Statement: "${finalTitle}" | Submitted By: "${req.user.name}" | Date: ${formattedDate}`,
        type: 'general',
        link: '/guide/approvals',
        relatedEntity: group._id,
        entityModel: 'Group',
      });
    }

    res.status(200).json({ message: 'Project submitted for review', group });
  } catch (error) {
    console.error('Submit Project Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all pending projects for admin review
 * @route   GET /api/projects/pending
 * @access  Private (Admin)
 */
const getPendingProjects = async (req, res) => {
  try {
    let filter = { projectStatus: 'pending' };
    if (req.user.role === 'teacher' && req.query.mode !== 'guide') {
      return res.status(403).json({
        message: 'Project approvals are restricted to the assigned Guide in Guide View.',
      });
    }
    if (req.user.role === 'guide' || (req.user.role === 'teacher' && req.query.mode === 'guide')) {
      filter.guide = req.user._id;
      filter.guideStatus = 'accepted';
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter.academicYearRef = req.query.academicYearId;
    }

    const groups = await Group.find(filter)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .sort({ 'projectDetails.submittedAt': -1 });

    res.status(200).json({ groups, total: groups.length });
  } catch (error) {
    console.error('Get Pending Projects Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Approve a project (Admin only)
 * @route   PUT /api/projects/:groupId/approve
 * @access  Private (Admin)
 */
const approveProject = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { remarks } = req.body;

    const group = await Group.findById(groupId).populate('members', '_id');
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (!['teacher', 'guide'].includes(req.user.role) || !isGuideForGroup(req.user, group)) {
      return res.status(403).json({ message: 'Only the assigned Guide for this group can approve its project idea' });
    }

    if (group.projectStatus !== 'pending') {
      return res.status(400).json({ message: 'Project is not in pending state' });
    }

    group.projectStatus = 'approved';
    group.adminRemarks = remarks || 'Project approved';
    group.phase = group.guide && group.guideStatus === 'accepted' ? 'active' : 'guide_assignment';
    await group.save();

    // Notify group members
    const formattedDate = new Date().toLocaleString();
    for (const member of group.members) {
      await createNotification({
        recipient: member._id,
        sender: req.user._id,
        title: 'Project Approved',
        message: `[Project Approved] Group: "${group.groupName}" | Project: "${group.projectDetails.title}" | User: "${req.user.name}" | Date: ${formattedDate} | Remarks: ${remarks || 'Approved'}`,
        type: 'project_approved',
        link: '/student/group',
        relatedEntity: group._id,
        entityModel: 'Group',
      });
    }

    if (global.ioEmit) {
      global.ioEmit(group._id.toString(), 'project:approved', group);
    }

    res.status(200).json({ message: 'Project approved successfully', group });
  } catch (error) {
    console.error('Approve Project Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Reject a project with remarks (Admin only)
 * @route   PUT /api/projects/:groupId/reject
 * @access  Private (Admin)
 */
const rejectProject = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { remarks } = req.body;

    if (!remarks) {
      return res.status(400).json({ message: 'Rejection remarks are required' });
    }

    const group = await Group.findById(groupId).populate('members', '_id');
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (!['teacher', 'guide'].includes(req.user.role) || !isGuideForGroup(req.user, group)) {
      return res.status(403).json({ message: 'Only the assigned Guide for this group can reject its project idea' });
    }

    group.projectStatus = 'rejected';
    group.adminRemarks = remarks;
    await group.save();

    // Notify group members about rejection
    const formattedDate = new Date().toLocaleString();
    for (const member of group.members) {
      await createNotification({
        recipient: member._id,
        sender: req.user._id,
        title: 'Project Rejected',
        message: `[Project Rejected] Group: "${group.groupName}" | Project: "${group.projectDetails.title}" | User: "${req.user.name}" | Date: ${formattedDate} | Remarks: ${remarks}`,
        reason: remarks,
        type: 'project_rejected',
        link: '/student/group',
        relatedEntity: group._id,
        entityModel: 'Group',
      });
    }

    if (global.ioEmit) {
      global.ioEmit(group._id.toString(), 'project:rejected', group);
    }

    res.status(200).json({ message: 'Project rejected', group });
  } catch (error) {
    console.error('Reject Project Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all projects with filters (Admin)
 * @route   GET /api/projects/all
 * @access  Private (Admin)
 */
const getAllProjects = async (req, res) => {
  try {
    const { status } = req.query;
    const filter = {};

    if (status) filter.projectStatus = status;
    else {
      // Exclude groups with no project submitted
      filter.projectStatus = { $ne: 'not_submitted' };
    }

    if (req.user.role === 'teacher' && req.query.mode !== 'guide') {
      return res.status(403).json({
        message: 'Project approvals are restricted to the assigned Guide in Guide View.',
      });
    }
    if (req.user.role === 'guide' || (req.user.role === 'teacher' && req.query.mode === 'guide')) {
      filter.guide = req.user._id;
      filter.guideStatus = 'accepted';
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter.academicYearRef = req.query.academicYearId;
    }

    const groups = await Group.find(filter)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email')
      .populate('guide', 'name email facultyId')
      .populate('guideAssignmentHistory.previousGuide', 'name')
      .populate('guideAssignmentHistory.newGuide', 'name')
      .populate('guideAssignmentHistory.assignedBy', 'name')
      .sort({ createdAt: -1 });

    res.status(200).json({ groups, total: groups.length });
  } catch (error) {
    console.error('Get All Projects Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List project ideas (Admin sees all; Students see active ideas)
 * @route   GET /api/projects/ideas
 * @access  Private
 */
const getProjectIdeas = async (req, res) => {
  try {
    const filter = req.user.role === 'student' ? { isActive: true } : {};
    if (req.user.role === 'admin' && req.query.includeInactive !== 'true') {
      filter.isActive = true;
    }
    const rawIdeas = await ProjectIdea.find(filter)
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    const ideas = rawIdeas.map((item) => ({
      _id: item._id,
      problemStatement: item.problemStatement || item.title || '',
      description: item.description || '',
      isActive: item.isActive,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    }));

    res.status(200).json({ ideas, total: ideas.length });
  } catch (error) {
    console.error('Get Project Ideas Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Download Excel (.xlsx) template with exact 2 columns (Problem Statement, Description)
 * @route   GET /api/projects/ideas/template
 * @access  Private (Admin)
 */
const downloadProjectIdeaTemplate = async (req, res) => {
  try {
    const rows = [
      {
        'Problem Statement': 'Smart Campus Parking & Slot Detection',
        Description: 'Real-time parking slot detection and booking web/mobile app. Suggested tech stack: React, Node.js, Express, MongoDB, TensorFlow/OpenCV.',
      },
    ];
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 42 }, { wch: 70 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Project Ideas');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="CollabX_Project_Ideas_Template.xlsx"');
    res.status(200).send(buffer);
  } catch (error) {
    console.error('Download Project Idea Template Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const extractIdeaRowFields = (rawRow) => {
  const norm = {};
  for (const [k, v] of Object.entries(rawRow || {})) {
    norm[String(k).trim().toLowerCase().replace(/\s+/g, ' ')] = v;
  }
  const problemStatement = String(norm['problem statement'] ?? norm['title'] ?? '').trim();
  const description = String(norm['description'] ?? '').trim();
  return { problemStatement, description };
};

const validateProjectIdeaRows = async (rawRows) => {
  const existing = await ProjectIdea.find({ isActive: true }).select('problemStatement').lean();
  const existingSet = new Set(existing.map((i) => String(i.problemStatement || '').trim().toLowerCase()));
  const seenInFile = new Set();

  const validRows = [];
  const duplicateRows = [];
  const invalidRows = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const { problemStatement, description } = extractIdeaRowFields(raw);
    const errors = [];
    if (!problemStatement) errors.push('Missing Problem Statement');
    if (!description) errors.push('Missing Description');

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, problemStatement, description, reason: errors.join('; ') });
      return;
    }

    const key = problemStatement.toLowerCase();
    if (seenInFile.has(key)) {
      duplicateRows.push({ rowNumber, problemStatement, description, reason: 'Duplicate Problem Statement in file' });
      return;
    }
    if (existingSet.has(key)) {
      duplicateRows.push({ rowNumber, problemStatement, description, reason: 'Problem Statement already exists' });
      return;
    }

    seenInFile.add(key);
    validRows.push({ rowNumber, problemStatement, description });
  });

  return {
    validRows,
    duplicateRows,
    invalidRows,
    summary: {
      totalRows: rawRows.length,
      validCount: validRows.length,
      duplicateCount: duplicateRows.length,
      invalidCount: invalidRows.length,
    },
  };
};

/**
 * @desc    Preview Excel/CSV upload of Project Ideas
 * @route   POST /api/projects/ideas/import/preview
 * @access  Private (Admin)
 */
const previewProjectIdeaImport = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an .xlsx or .csv file' });
    }
    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheet = wb.SheetNames[0];
    if (!firstSheet) {
      return res.status(400).json({ message: 'Uploaded file contains no sheets' });
    }
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
    if (rawRows.length === 0) {
      return res.status(400).json({ message: 'Uploaded file has no data rows' });
    }

    const result = await validateProjectIdeaRows(rawRows);
    res.status(200).json(result);
  } catch (error) {
    console.error('Preview Project Idea Import Error:', error);
    res.status(500).json({ message: 'Failed to parse uploaded file', error: error.message });
  }
};

/**
 * @desc    Confirm Excel/CSV import of validated Project Ideas
 * @route   POST /api/projects/ideas/import/confirm
 * @access  Private (Admin)
 */
const confirmProjectIdeaImport = async (req, res) => {
  try {
    const { rows } = req.body;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'No rows provided for import' });
    }

    const revalidated = await validateProjectIdeaRows(
      rows.map((r) => ({ 'Problem Statement': r.problemStatement, Description: r.description }))
    );

    const createdIdeas = [];
    for (const row of revalidated.validRows) {
      const doc = await ProjectIdea.create({
        problemStatement: row.problemStatement,
        description: row.description,
        isActive: true,
        createdBy: req.user._id,
      });
      createdIdeas.push(doc);
    }

    res.status(201).json({
      message: `Import complete: ${createdIdeas.length} project idea(s) imported`,
      summary: {
        importedCount: createdIdeas.length,
        duplicateCount: revalidated.duplicateRows.length,
        invalidCount: revalidated.invalidRows.length,
      },
      ideas: createdIdeas,
      duplicateRows: revalidated.duplicateRows,
      invalidRows: revalidated.invalidRows,
    });
  } catch (error) {
    console.error('Confirm Project Idea Import Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin creates a simplified Project Idea (Problem Statement + Description)
 * @route   POST /api/projects/ideas
 * @access  Private (Admin)
 */
const createProjectIdea = async (req, res) => {
  try {
    const { problemStatement, title, description } = req.body;
    const cleanPS = String(problemStatement || title || '').trim();
    const cleanDesc = String(description || '').trim();

    if (!cleanPS || !cleanDesc) {
      return res.status(400).json({ message: 'Problem Statement and Description are required' });
    }

    const doc = await ProjectIdea.create({
      problemStatement: cleanPS,
      description: cleanDesc,
      isActive: true,
      createdBy: req.user._id,
    });

    res.status(201).json({ message: 'Project idea added successfully', idea: doc });
  } catch (error) {
    console.error('Create Project Idea Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin updates a Project Idea (Problem Statement + Description)
 * @route   PUT /api/projects/ideas/:ideaId
 * @access  Private (Admin)
 */
const updateProjectIdea = async (req, res) => {
  try {
    const idea = await ProjectIdea.findById(req.params.ideaId);
    if (!idea) return res.status(404).json({ message: 'Project idea not found' });

    const { problemStatement, title, description, isActive } = req.body;
    const nextPS = problemStatement !== undefined ? problemStatement : title;
    if (nextPS !== undefined) {
      const cleanPS = String(nextPS).trim();
      if (!cleanPS) return res.status(400).json({ message: 'Problem Statement cannot be empty' });
      idea.problemStatement = cleanPS;
    }
    if (description !== undefined) {
      const cleanDesc = String(description).trim();
      if (!cleanDesc) return res.status(400).json({ message: 'Description cannot be empty' });
      idea.description = cleanDesc;
    }
    if (isActive !== undefined) idea.isActive = Boolean(isActive);

    await idea.save();
    res.status(200).json({ message: 'Project idea updated', idea });
  } catch (error) {
    console.error('Update Project Idea Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin safely deletes a Project Idea (archives/deactivates if linked to existing groups)
 * @route   DELETE /api/projects/ideas/:ideaId
 * @access  Private (Admin)
 */
const deleteProjectIdea = async (req, res) => {
  try {
    const idea = await ProjectIdea.findById(req.params.ideaId);
    if (!idea) return res.status(404).json({ message: 'Project idea not found' });

    const linkedGroupsCount = await Group.countDocuments({
      $or: [
        { 'projectDetails.selectedIdeaId': idea._id },
        { 'ideaChangeRequests.requestedIdea.selectedIdeaId': idea._id },
      ],
    });

    if (linkedGroupsCount > 0) {
      idea.isActive = false;
      await idea.save();
      return res.status(200).json({
        message: `Idea is linked to ${linkedGroupsCount} existing group(s). Deactivated safely without breaking group records or project history.`,
        softDeleted: true,
        linkedGroupsCount,
        idea,
      });
    }

    await ProjectIdea.findByIdAndDelete(idea._id);
    res.status(200).json({ message: 'Project idea deleted', softDeleted: false });
  } catch (error) {
    console.error('Delete Project Idea Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Group Leader requests a Project Idea change after Guide acceptance
 * @route   POST /api/projects/:groupId/idea-change-request
 * @access  Private (Student - Group Leader)
 */
const requestIdeaChange = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { title, description, domain, category, techStack, selectedIdeaId, reason } = req.body;

    if (!title || !description || !domain || !category || !reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'New idea details (title, description, domain, category) and a reason are required' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });
    if (group.leader.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Only the group leader can request an idea change' });
    }
    if (!group.guide || group.guideStatus !== 'accepted') {
      return res.status(400).json({ message: 'Idea change requests require an assigned and accepted Guide' });
    }

    const hasPending = (group.ideaChangeRequests || []).some((r) => r.status === 'pending');
    if (hasPending) {
      return res.status(409).json({ message: 'Your group already has a pending idea change request awaiting Guide review' });
    }

    const previousIdea = {
      selectedIdeaId: group.projectDetails?.selectedIdeaId || null,
      title: group.projectDetails?.title || '',
      description: group.projectDetails?.description || '',
      domain: group.projectDetails?.domain || '',
      category: group.projectDetails?.category || '',
      techStack: group.projectDetails?.techStack || [],
    };

    const requestedIdea = {
      selectedIdeaId: selectedIdeaId || null,
      title: String(title).trim(),
      description: String(description).trim(),
      domain,
      category,
      techStack: Array.isArray(techStack)
        ? techStack
        : typeof techStack === 'string'
          ? techStack.split(',').map((s) => s.trim()).filter(Boolean)
          : [],
    };

    group.ideaChangeRequests.push({
      requestedIdea,
      previousIdea,
      reason: String(reason).trim(),
      requestedBy: req.user._id,
      requestedAt: new Date(),
      status: 'pending',
    });

    await group.save();
    const createdReq = group.ideaChangeRequests[group.ideaChangeRequests.length - 1];

    await createNotification({
      recipient: group.guide,
      sender: req.user._id,
      title: 'Project Idea Change Requested',
      message: `Group "${group.groupName}" requested to change project idea to "${requestedIdea.title}". Reason: ${createdReq.reason}`,
      type: 'general',
      link: '/guide/dashboard',
      relatedEntity: group._id,
      entityModel: 'Group',
    });

    res.status(201).json({
      message: 'Idea change request submitted for Guide review. Current project idea remains unchanged until approved.',
      request: createdReq,
      group,
    });
  } catch (error) {
    console.error('Request Idea Change Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Assigned Guide approves or rejects a Group's Idea Change Request
 * @route   PUT /api/projects/:groupId/idea-change-request/:requestId/review
 * @access  Private (Assigned Guide Only)
 */
const reviewIdeaChangeRequest = async (req, res) => {
  try {
    const { groupId, requestId } = req.params;
    const { decision, remarks } = req.body;

    if (!['approved', 'rejected'].includes(decision)) {
      return res.status(400).json({ message: 'Decision must be "approved" or "rejected"' });
    }
    if (decision === 'rejected' && (!remarks || !String(remarks).trim())) {
      return res.status(400).json({ message: 'A rejection reason/remarks is required' });
    }

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ message: 'Group not found' });

    // Strictly only the assigned & accepted Guide may review
    if (!group.guide || group.guide.toString() !== req.user._id.toString() || group.guideStatus !== 'accepted') {
      return res.status(403).json({ message: 'Only the assigned accepted Guide for this group can review idea change requests' });
    }

    const reqItem = group.ideaChangeRequests.id(requestId);
    if (!reqItem) return res.status(404).json({ message: 'Idea change request not found' });
    if (reqItem.status !== 'pending') {
      return res.status(400).json({ message: `This request has already been ${reqItem.status}` });
    }

    reqItem.status = decision;
    reqItem.reviewedBy = req.user._id;
    reqItem.reviewedAt = new Date();
    reqItem.decisionRemarks = remarks ? String(remarks).trim() : '';

    if (decision === 'approved') {
      group.projectDetails = {
        selectedIdeaId: reqItem.requestedIdea.selectedIdeaId || null,
        title: reqItem.requestedIdea.title,
        description: reqItem.requestedIdea.description,
        domain: reqItem.requestedIdea.domain,
        category: reqItem.requestedIdea.category,
        techStack: reqItem.requestedIdea.techStack || [],
        submittedAt: group.projectDetails?.submittedAt || new Date(),
      };
    }

    await group.save();

    for (const memberId of group.members) {
      await createNotification({
        recipient: memberId,
        sender: req.user._id,
        title: decision === 'approved' ? 'Project Idea Change Approved' : 'Project Idea Change Rejected',
        message:
          decision === 'approved'
            ? `Your Guide (${req.user.name}) approved changing your project idea to "${reqItem.requestedIdea.title}".`
            : `Your Guide (${req.user.name}) rejected the idea change request. Reason: ${reqItem.decisionRemarks}`,
        type: 'general',
        link: '/student/group',
        relatedEntity: group._id,
        entityModel: 'Group',
      });
    }

    res.status(200).json({
      message: `Idea change request ${decision}`,
      request: reqItem,
      group,
    });
  } catch (error) {
    console.error('Review Idea Change Request Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List Idea Change Requests (Admin: all; Guide: assigned groups only; Student: own group)
 * @route   GET /api/projects/idea-change-requests
 * @access  Private
 */
const getIdeaChangeRequests = async (req, res) => {
  try {
    const filter = { 'ideaChangeRequests.0': { $exists: true } };

    if (req.user.role === 'student') {
      filter.$or = [{ leader: req.user._id }, { members: req.user._id }];
    } else if (req.user.role === 'guide' || req.user.role === 'teacher') {
      filter.guide = req.user._id;
      filter.guideStatus = 'accepted';
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter.academicYearRef = req.query.academicYearId;
    }

    const groups = await Group.find(filter)
      .select('groupName projectDetails guide guideStatus academicYearRef academicClassRef ideaChangeRequests')
      .populate('guide', 'name email')
      .populate('academicYearRef', 'name')
      .populate('academicClassRef', 'name department year section')
      .populate('ideaChangeRequests.requestedBy', 'name enrollmentNumber')
      .populate('ideaChangeRequests.reviewedBy', 'name email')
      .sort({ updatedAt: -1 });

    const requests = [];
    for (const g of groups) {
      for (const r of g.ideaChangeRequests) {
        if (req.query.status && r.status !== req.query.status) continue;
        requests.push({
          groupId: g._id,
          groupName: g.groupName,
          currentIdea: g.projectDetails,
          academicYear: g.academicYearRef,
          academicClass: g.academicClassRef,
          guide: g.guide,
          ...r.toObject(),
        });
      }
    }

    res.status(200).json({ requests, total: requests.length });
  } catch (error) {
    console.error('Get Idea Change Requests Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  submitProject,
  getPendingProjects,
  approveProject,
  rejectProject,
  getAllProjects,
  getProjectIdeas,
  downloadProjectIdeaTemplate,
  previewProjectIdeaImport,
  confirmProjectIdeaImport,
  createProjectIdea,
  updateProjectIdea,
  deleteProjectIdea,
  requestIdeaChange,
  reviewIdeaChangeRequest,
  getIdeaChangeRequests,
};
