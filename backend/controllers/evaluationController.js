/**
 * evaluationController.js - Marks Entry and Export
 * Admin/Teacher scores groups across milestones
 * Supports CSV and PDF export of compiled grade sheets
 */

const Evaluation = require('../models/Evaluation');
const GradeConfig = require('../models/GradeConfig');
const Group = require('../models/Group');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const {
  generateEvaluationPDF,
  generateStudentResultPDF,
  generateGroupResultPDF,
  generateClassGradeSheetPDF,
  generateAcademicYearReportPDF,
} = require('../utils/pdfGenerator');
const { createNotification } = require('../utils/notificationHelper');
const { isGuideForGroup, canAccessGroup } = require('../utils/accessControl');
const { normalizeDepartment, validateAndNormalizeSection, validateAndNormalizeStudentYear } = require('../utils/normalizers');

const sendEvaluationNotification = async (evaluation, group, evaluator) => {
  const formattedDate = new Date().toLocaleString();
  const notifMsg = `[Evaluation Published] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${evaluator.name}" | Date: ${formattedDate} | Milestone: "${evaluation.milestone}"`;
  
  for (const memberId of group.members) {
    await createNotification({
      recipient: memberId,
      sender: evaluator._id,
      title: 'Evaluation Published',
      message: notifMsg,
      type: 'marks_updated',
      link: '/student/marks',
      relatedEntity: group._id,
      entityModel: 'Group',
    });
  }
};

/**
 * @desc    Create or update evaluation marks for a group milestone
 * @route   POST /api/evaluations
 * @access  Private (Admin)
 */
const createEvaluation = async (req, res) => {
  try {
    const {
      groupId,
      milestone,
      milestoneType,
      maxMarks,
      entryMode = 'individual',
      groupMarks,
      studentMarks: rawStudentMarks,
      overallComments,
      evaluationDate,
    } = req.body;

    if (!groupId || !milestone) {
      return res.status(400).json({ message: 'Group and milestone are required' });
    }

    if (!['teacher', 'guide'].includes(req.user.role)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned Guide can submit evaluation marks' });
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (!isGuideForGroup(req.user, group)) {
      return res.status(403).json({ message: 'Access denied: Only the assigned Guide can evaluate this group' });
    }

    const activeConfig = await GradeConfig.findOne({ key: 'default', isActive: true }).lean();
    const resolvedMax = Number(maxMarks || activeConfig?.maxMarks || 100);
    if (!Number.isFinite(resolvedMax) || resolvedMax <= 0) {
      return res.status(400).json({ message: 'maxMarks must be a positive number' });
    }

    const normalizedMode = entryMode === 'group' ? 'group' : 'individual';
    let studentMarks = rawStudentMarks;

    if (normalizedMode === 'group') {
      if (groupMarks !== undefined && groupMarks !== null && groupMarks !== '') {
        const gm = Number(groupMarks);
        if (!Number.isFinite(gm) || gm < 0 || gm > resolvedMax) {
          return res.status(400).json({ message: `Marks must be between 0 and ${resolvedMax}` });
        }
        const memberIds = Array.from(
          new Set([
            ...(group.leader ? [group.leader.toString()] : []),
            ...(group.members || []).map((m) => m.toString()),
          ])
        );
        studentMarks = memberIds.map((id) => ({
          student: id,
          marks: gm,
          remarks: Array.isArray(rawStudentMarks)
            ? (rawStudentMarks.find((x) => x.student?.toString() === id)?.remarks || '')
            : '',
        }));
      }
    }

    if (!Array.isArray(studentMarks) || studentMarks.length === 0) {
      return res.status(400).json({ message: 'Student marks are required' });
    }

    for (const sm of studentMarks) {
      const m = Number(sm.marks);
      if (!Number.isFinite(m) || m < 0 || m > resolvedMax) {
        return res.status(400).json({ message: `Marks must be between 0 and ${resolvedMax}` });
      }
    }

    // Check for existing evaluation for same group + milestone
    let evaluation = await Evaluation.findOne({ group: groupId, milestone });

    if (evaluation) {
      if (evaluation.isFinalized) {
        return res.status(403).json({
          message: 'Evaluation is finalized and locked. Only Admin can make an authorized correction.',
        });
      }

      // Update existing non-finalized evaluation
      const evalDate = evaluationDate ? new Date(evaluationDate) : new Date();
      evaluation.studentMarks = studentMarks;
      evaluation.maxMarks = resolvedMax;
      evaluation.entryMode = normalizedMode;
      evaluation.overallComments = overallComments;
      evaluation.evaluatedBy = req.user._id;
      evaluation.evaluationDate = evalDate;
      if (!evaluation.auditHistory || evaluation.auditHistory.length === 0) {
        evaluation.originalSubmission = {
          studentMarks: studentMarks.map((sm) => ({
            student: sm.student,
            marks: Number(sm.marks),
            remarks: sm.remarks || '',
          })),
          maxMarks: resolvedMax,
          evaluatedBy: req.user._id,
          evaluationDate: evalDate,
          overallComments: overallComments || '',
          recordedAt: new Date(),
        };
      }
      await evaluation.save();

      await sendEvaluationNotification(evaluation, group, req.user);
      return res.status(200).json({ message: 'Evaluation updated', evaluation });
    }

    // Create new evaluation
    const evalDate = evaluationDate ? new Date(evaluationDate) : new Date();
    evaluation = await Evaluation.create({
      group: groupId,
      milestone,
      milestoneType: milestoneType || 'Custom',
      maxMarks: resolvedMax,
      entryMode: normalizedMode,
      studentMarks,
      evaluatedBy: req.user._id,
      overallComments,
      evaluationDate: evalDate,
      originalSubmission: {
        studentMarks: studentMarks.map((sm) => ({
          student: sm.student,
          marks: Number(sm.marks),
          remarks: sm.remarks || '',
        })),
        maxMarks: resolvedMax,
        evaluatedBy: req.user._id,
        evaluationDate: evalDate,
        overallComments: overallComments || '',
        recordedAt: new Date(),
      },
    });

    await sendEvaluationNotification(evaluation, group, req.user);
    res.status(201).json({ message: 'Evaluation created', evaluation });
  } catch (error) {
    console.error('Create Evaluation Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all evaluations for a specific group
 * @route   GET /api/evaluations/group/:groupId
 * @access  Private
 */
const getGroupEvaluations = async (req, res) => {
  try {
    const { groupId } = req.params;

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }
    if (!canAccessGroup(req.user, group)) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to view evaluations for this group' });
    }

    const evaluations = await Evaluation.find({ group: groupId })
      .populate('evaluatedBy', 'name email')
      .populate('studentMarks.student', 'name enrollmentNumber')
      .sort({ evaluationDate: 1 });

    res.status(200).json({ evaluations, total: evaluations.length });
  } catch (error) {
    console.error('Get Group Evaluations Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get evaluations for the current student's group
 * @route   GET /api/evaluations/my-marks
 * @access  Private (Student)
 */
const getMyMarks = async (req, res) => {
  try {
    const group = await Group.findOne({
      $or: [{ leader: req.user._id }, { members: req.user._id }],
    });

    if (!group) {
      return res.status(404).json({ message: 'No group found' });
    }

    const evaluations = await Evaluation.find({ group: group._id })
      .populate('evaluatedBy', 'name')
      .populate('studentMarks.student', 'name enrollmentNumber')
      .sort({ evaluationDate: 1 });

    res.status(200).json({ evaluations, group: { _id: group._id, groupName: group.groupName } });
  } catch (error) {
    console.error('Get My Marks Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all evaluations (Admin)
 * @route   GET /api/evaluations/all
 * @access  Private (Admin)
 */
const getAllEvaluations = async (req, res) => {
  try {
    const { milestone } = req.query;
    const filter = milestone ? { milestoneType: milestone } : {};

    if (['teacher', 'guide'].includes(req.user.role)) {
      const guideGroups = await Group.find({ guide: req.user._id, guideStatus: 'accepted' }).select('_id');
      const groupIds = guideGroups.map(g => g._id);
      filter.group = { $in: groupIds };
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      const yearGroups = await Group.find({ academicYearRef: req.query.academicYearId }).select('_id');
      filter.group = { $in: yearGroups.map(g => g._id) };
    }

    const evaluations = await Evaluation.find(filter)
      .populate('group', 'groupName projectDetails academicYearRef className section year')
      .populate('evaluatedBy', 'name')
      .populate('studentMarks.student', 'name enrollmentNumber')
      .populate('originalSubmission.evaluatedBy', 'name email')
      .populate('originalSubmission.studentMarks.student', 'name enrollmentNumber')
      .populate('auditHistory.updatedBy', 'name email')
      .sort({ evaluationDate: -1 });

    res.status(200).json({ evaluations, total: evaluations.length });
  } catch (error) {
    console.error('Get All Evaluations Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Finalize/lock an evaluation (Admin)
 * @route   PUT /api/evaluations/:evalId/finalize
 * @access  Private (Admin)
 */
const finalizeEvaluation = async (req, res) => {
  try {
    const evaluation = await Evaluation.findById(req.params.evalId);
    if (!evaluation) {
      return res.status(404).json({ message: 'Evaluation not found' });
    }

    const group = await Group.findById(evaluation.group);
    if (['teacher', 'guide'].includes(req.user.role) && (!group || !isGuideForGroup(req.user, group))) {
      return res.status(403).json({ message: 'Access denied: Only the assigned Guide can finalize evaluations for this group' });
    }

    const targetFinalized = req.body?.isFinalized !== undefined ? Boolean(req.body.isFinalized) : true;
    if (!targetFinalized && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Access denied: Only Admin can reopen a finalized evaluation' });
    }

    if (!evaluation.originalSubmission || !evaluation.originalSubmission.evaluatedBy) {
      evaluation.originalSubmission = {
        studentMarks: (evaluation.studentMarks || []).map((sm) => ({
          student: sm.student,
          marks: sm.marks,
          remarks: sm.remarks || '',
        })),
        maxMarks: evaluation.maxMarks,
        evaluatedBy: evaluation.evaluatedBy,
        evaluationDate: evaluation.evaluationDate,
        overallComments: evaluation.overallComments || '',
        recordedAt: evaluation.createdAt || new Date(),
      };
    }

    const previousFinalized = evaluation.isFinalized;
    evaluation.isFinalized = targetFinalized;

    if (previousFinalized !== targetFinalized && req.user.role === 'admin') {
      const snapshotMarks = (evaluation.studentMarks || []).map((sm) => ({
        student: sm.student,
        marks: sm.marks,
        remarks: sm.remarks || '',
      }));
      evaluation.auditHistory.push({
        updatedBy: req.user._id,
        updatedAt: new Date(),
        reason: String(req.body?.reason || (targetFinalized ? 'Finalized by Admin' : 'Reopened by Admin')).trim(),
        previousMarks: snapshotMarks,
        newMarks: snapshotMarks,
        previousFinalized,
        newFinalized: targetFinalized,
      });
    }

    await evaluation.save();

    if (group && targetFinalized) {
      await sendEvaluationNotification(evaluation, group, req.user);
    }

    res.status(200).json({
      message: targetFinalized ? 'Evaluation finalized' : 'Evaluation reopened for editing',
      evaluation,
    });
  } catch (error) {
    console.error('Finalize Evaluation Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Export all evaluations as CSV
 * @route   GET /api/evaluations/export/csv
 * @access  Private (Admin)
 */
const exportEvaluationsCSV = async (req, res) => {
  try {
    if (req.user.role === 'admin') {
      const { rows: resultRows } = await buildStudentResultRows(req.query);
      const csvRows = resultRows.map((r) => ({
        Student: r.studentName,
        Enrollment: r.enrollmentNumber,
        Department: r.department,
        Class: r.className,
        Year: r.year,
        Section: r.section,
        Group: r.groupName,
        Project: r.projectTitle,
        Guide: r.guideName,
        'Guide Marks': r.guideObtainedMarks != null ? `${r.guideObtainedMarks}/${r.guideMaxMarks}` : 'Pending',
        'Admin Final Marks': r.evaluationStatus === 'Pending' ? 'Pending' : `${r.obtainedMarks}/${r.maxMarks}`,
        Percentage: r.percentage != null ? `${r.percentage}%` : 'Pending',
        Grade: r.grade || 'N/A',
        Status: r.evaluationStatus,
      }));
      const headers = Object.keys(csvRows[0] || { Student: '', Enrollment: '', Group: '', Status: '' });
      const csvLines = [
        headers.join(','),
        ...csvRows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
      ];
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="evaluations.csv"');
      return res.status(200).send(csvLines.join('\n'));
    }

    const filter = {};
    if (['teacher', 'guide'].includes(req.user.role)) {
      const guideGroups = await Group.find({ guide: req.user._id, guideStatus: 'accepted' }).select('_id');
      filter.group = { $in: guideGroups.map(g => g._id) };
    }

    const evaluations = await Evaluation.find(filter)
      .populate('group', 'groupName projectDetails')
      .populate('studentMarks.student', 'name enrollmentNumber');

    // Build flat CSV rows
    const rows = [];
    for (const ev of evaluations) {
      for (const sm of ev.studentMarks) {
        rows.push({
          Group: ev.group?.groupName || 'N/A',
          Project: ev.group?.projectDetails?.title || 'N/A',
          Milestone: ev.milestone,
          Type: ev.milestoneType,
          'Max Marks': ev.maxMarks,
          Student: sm.student?.name || 'N/A',
          Enrollment: sm.student?.enrollmentNumber || 'N/A',
          Marks: sm.marks,
          Remarks: sm.remarks || '',
          Date: ev.evaluationDate?.toISOString().split('T')[0],
        });
      }
    }

    // Build CSV string manually (no heavy lib needed)
    const headers = Object.keys(rows[0] || {});
    const csvLines = [
      headers.join(','),
      ...rows.map((r) =>
        headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ];
    const csvString = csvLines.join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="evaluations.csv"');
    res.status(200).send(csvString);
  } catch (error) {
    console.error('Export CSV Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Export evaluations as PDF (base64)
 * @route   GET /api/evaluations/export/pdf
 * @access  Private (Admin)
 */
const exportEvaluationsPDF = async (req, res) => {
  try {
    const filter = {};
    if (['teacher', 'guide'].includes(req.user.role)) {
      const guideGroups = await Group.find({ guide: req.user._id, guideStatus: 'accepted' }).select('_id');
      filter.group = { $in: guideGroups.map(g => g._id) };
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      const yearGroups = await Group.find({ academicYearRef: req.query.academicYearId }).select('_id');
      filter.group = { $in: yearGroups.map(g => g._id) };
    }

    const evaluations = await Evaluation.find(filter)
      .populate('group', 'groupName projectDetails')
      .populate('studentMarks.student', 'name enrollmentNumber')
      .populate('evaluatedBy', 'name');

    const pdfBase64 = await generateEvaluationPDF(evaluations);

    res.status(200).json({
      pdfBase64,
      filename: 'CollabX_Evaluations.pdf',
    });
  } catch (error) {
    console.error('Export PDF Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin-only authorized override of evaluation marks with mandatory reason & audit trail
 * @route   PUT /api/evaluations/:evalId/admin-override
 * @access  Private (Admin)
 */
const adminOverrideEvaluation = async (req, res) => {
  try {
    const { evalId } = req.params;
    const {
      studentMarks: rawStudentMarks,
      entryMode,
      groupMarks,
      maxMarks,
      overallComments,
      isFinalized,
      reason,
      expectedVersion,
    } = req.body;

    if (!reason || !String(reason).trim()) {
      return res.status(400).json({ message: 'Modification reason is mandatory for Admin marks override' });
    }

    const existing = await Evaluation.findById(evalId);
    if (!existing) {
      return res.status(404).json({ message: 'Evaluation not found' });
    }

    const resolvedMax = maxMarks !== undefined ? Number(maxMarks) : existing.maxMarks;
    if (!Number.isFinite(resolvedMax) || resolvedMax <= 0) {
      return res.status(400).json({ message: 'maxMarks must be a positive number' });
    }

    let studentMarks = rawStudentMarks;
    if (entryMode === 'group' && groupMarks !== undefined && groupMarks !== null && groupMarks !== '') {
      const gm = Number(groupMarks);
      if (!Number.isFinite(gm) || gm < 0 || gm > resolvedMax) {
        return res.status(400).json({ message: `Marks must be between 0 and ${resolvedMax}` });
      }
      const groupDoc = await Group.findById(existing.group).select('leader members');
      const memberIds = groupDoc
        ? Array.from(new Set([...(groupDoc.leader ? [groupDoc.leader.toString()] : []), ...(groupDoc.members || []).map((m) => m.toString())]))
        : (existing.studentMarks || []).map((sm) => sm.student.toString());
      studentMarks = memberIds.map((id) => ({
        student: id,
        marks: gm,
        remarks: Array.isArray(rawStudentMarks)
          ? (rawStudentMarks.find((x) => x.student?.toString() === id)?.remarks || '')
          : '',
      }));
    }

    if (!Array.isArray(studentMarks) || studentMarks.length === 0) {
      return res.status(400).json({ message: 'studentMarks array is required' });
    }

    for (const sm of studentMarks) {
      const m = Number(sm.marks);
      if (!Number.isFinite(m) || m < 0 || m > resolvedMax) {
        return res.status(400).json({ message: `Marks must be between 0 and ${resolvedMax}` });
      }
    }

    const auditEntry = {
      updatedBy: req.user._id,
      updatedAt: new Date(),
      reason: String(reason).trim(),
      previousMarks: existing.studentMarks.map((sm) => ({
        student: sm.student,
        marks: sm.marks,
        remarks: sm.remarks || '',
      })),
      newMarks: studentMarks.map((sm) => ({
        student: sm.student,
        marks: Number(sm.marks),
        remarks: sm.remarks || '',
      })),
      previousFinalized: existing.isFinalized,
      newFinalized: isFinalized !== undefined ? Boolean(isFinalized) : existing.isFinalized,
    };

    if (expectedVersion !== undefined && !Number.isInteger(Number(expectedVersion))) {
      return res.status(400).json({ message: 'expectedVersion must be an integer' });
    }

    const query = { _id: evalId };
    if (expectedVersion !== undefined) {
      query.__v = Number(expectedVersion);
    }

    const setPayload = {
      studentMarks: auditEntry.newMarks,
      maxMarks: resolvedMax,
      overallComments: overallComments !== undefined ? overallComments : existing.overallComments,
      isFinalized: auditEntry.newFinalized,
    };

    if (!existing.originalSubmission || !existing.originalSubmission.evaluatedBy) {
      setPayload.originalSubmission = {
        studentMarks: existing.studentMarks.map((sm) => ({
          student: sm.student,
          marks: sm.marks,
          remarks: sm.remarks || '',
        })),
        maxMarks: existing.maxMarks,
        evaluatedBy: existing.evaluatedBy,
        evaluationDate: existing.evaluationDate,
        overallComments: existing.overallComments || '',
        recordedAt: existing.createdAt || new Date(),
      };
    }

    const updated = await Evaluation.findOneAndUpdate(
      query,
      {
        $set: setPayload,
        $push: { auditHistory: auditEntry },
        $inc: { __v: 1 },
      },
      { new: true }
    )
      .populate('group', 'groupName projectDetails')
      .populate('evaluatedBy', 'name')
      .populate('studentMarks.student', 'name enrollmentNumber')
      .populate('originalSubmission.evaluatedBy', 'name email')
      .populate('originalSubmission.studentMarks.student', 'name enrollmentNumber')
      .populate('auditHistory.updatedBy', 'name email');

    if (!updated) {
      return res.status(409).json({
        message: 'Concurrent modification detected. Please refresh the evaluation and try again.',
      });
    }

    const group = await Group.findById(updated.group?._id || updated.group);
    if (group) {
      await sendEvaluationNotification(updated, group, req.user);
    }

    res.status(200).json({ message: 'Marks updated with audit trail', evaluation: updated });
  } catch (error) {
    console.error('Admin Override Evaluation Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * Helper: Build deduplicated student result rows for Admin Results & Reports
 */
const buildStudentResultRows = async (filters) => {
  const { academicYearId, classId, department, className, year, section, groupId, guideId, status } = filters;

  const studentFilter = { role: 'student', isActive: true };
  if (academicYearId) studentFilter.academicYearRef = academicYearId;
  if (classId) studentFilter.academicClassRef = classId;
  if (department && department.trim()) studentFilter.department = normalizeDepartment(department);
  if (className && className.trim()) {
    studentFilter.className = { $regex: new RegExp(`^${className.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
  }
  if (year !== undefined && year !== '') {
    const yCheck = validateAndNormalizeStudentYear(year);
    if (yCheck.valid) {
      studentFilter.year = { $in: [yCheck.value, String(yCheck.value)] };
    } else {
      studentFilter.year = String(year).trim();
    }
  }
  if (section !== undefined && section !== '') {
    const sCheck = validateAndNormalizeSection(section);
    if (sCheck.valid) {
      studentFilter.section = { $in: [sCheck.value, String(sCheck.value)] };
    } else {
      const escapedSection = String(section).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      studentFilter.section = { $regex: new RegExp(`^${escapedSection}$`, 'i') };
    }
  }

  const groupQuery = academicYearId ? { academicYearRef: academicYearId } : {};
  const [students, groups] = await Promise.all([
    User.find(studentFilter)
      .select('name email enrollmentNumber department className year section academicYearRef academicClassRef')
      .populate('academicYearRef', 'name')
      .populate('academicClassRef', 'name section')
      .sort({ enrollmentNumber: 1 }),
    Group.find(groupQuery)
      .populate('guide', 'name email facultyId')
      .select('groupName projectDetails guide guideStatus members leader className section year academicYearRef'),
  ]);

  const groupByStudentId = new Map();
  for (const g of groups) {
    if (g.leader) groupByStudentId.set(g.leader.toString(), g);
    for (const m of g.members || []) {
      groupByStudentId.set(m.toString(), g);
    }
  }

  const relevantGroupIds = Array.from(new Set(groups.map((g) => g._id)));
  const evals = relevantGroupIds.length > 0
    ? await Evaluation.find({ group: { $in: relevantGroupIds } })
    : [];

  const gradeConfig = await GradeConfig.findOne({ key: 'default', isActive: true }).lean();

  const evalsByGroupId = new Map();
  for (const ev of evals) {
    const gid = ev.group.toString();
    if (!evalsByGroupId.has(gid)) evalsByGroupId.set(gid, []);
    evalsByGroupId.get(gid).push(ev);
  }

  const getRangesForVersion = (versionNum) => {
    if (!gradeConfig) return null;
    if (gradeConfig.version === versionNum) return gradeConfig.ranges;
    const hist = (gradeConfig.history || []).find((h) => h.version === versionNum);
    return hist ? hist.ranges : gradeConfig.ranges;
  };

  const rows = [];
  for (const st of students) {
    const grp = groupByStudentId.get(st._id.toString()) || null;
    if (groupId && (!grp || grp._id.toString() !== groupId)) continue;
    if (guideId && (!grp?.guide || grp.guide._id.toString() !== guideId)) continue;

    const grpEvals = grp ? (evalsByGroupId.get(grp._id.toString()) || []) : [];
    let obtainedMarks = 0;
    let maxMarks = 0;
    let guideObtainedMarks = 0;
    let guideMaxMarks = 0;
    let hasAnyMark = false;
    let hasGuideMark = false;
    let hasAdminOverride = false;
    let allFinalized = grpEvals.length > 0;
    let allPublished = grpEvals.length > 0;
    let lockedGrade = null;
    let publishedVersion = null;

    for (const ev of grpEvals) {
      if (!ev.isFinalized) allFinalized = false;
      if (!ev.isPublished) allPublished = false;
      if (ev.auditHistory && ev.auditHistory.length > 0) hasAdminOverride = true;

      const sm = (ev.studentMarks || []).find((x) => x.student.toString() === st._id.toString());
      if (sm) {
        hasAnyMark = true;
        obtainedMarks += Number(sm.marks) || 0;
        maxMarks += Number(ev.maxMarks) || 0;
        if (ev.isPublished) {
          publishedVersion = ev.publishedGradeConfigVersion || publishedVersion;
          const pg = (ev.publishedGrades || []).find((p) => p.student.toString() === st._id.toString());
          if (pg && grpEvals.length === 1) {
            lockedGrade = pg.grade;
          }
        }
      }

      const origSource = ev.originalSubmission?.studentMarks?.length
        ? ev.originalSubmission.studentMarks
        : ev.studentMarks || [];
      const origMax = ev.originalSubmission?.maxMarks ?? ev.maxMarks;
      const origSm = origSource.find((x) => x.student.toString() === st._id.toString());
      if (origSm) {
        hasGuideMark = true;
        guideObtainedMarks += Number(origSm.marks) || 0;
        guideMaxMarks += Number(origMax) || 0;
      }
    }

    const evaluationStatus = !hasAnyMark ? 'Pending' : allFinalized ? 'Finalized' : 'Editable';
    const percentage = hasAnyMark && maxMarks > 0 ? Math.round((obtainedMarks / maxMarks) * 1000) / 10 : null;

    if (status && evaluationStatus.toLowerCase() !== status.toLowerCase()) continue;

    let grade = null;
    if (hasAnyMark && percentage !== null) {
      if (allPublished && lockedGrade) {
        grade = lockedGrade;
      } else if (allPublished && publishedVersion) {
        const lockedRanges = getRangesForVersion(publishedVersion);
        grade = lockedRanges ? GradeConfig.resolveGradeForPercentage(percentage, lockedRanges) : null;
      } else if (gradeConfig) {
        grade = GradeConfig.resolveGradeForPercentage(percentage, gradeConfig.ranges);
      }
    }

    rows.push({
      studentId: st._id,
      studentName: st.name,
      enrollmentNumber: st.enrollmentNumber || 'N/A',
      department: st.department || 'N/A',
      className: st.academicClassRef?.name || st.className || 'N/A',
      year: st.year || 'N/A',
      section: st.section || 'N/A',
      academicYear: st.academicYearRef?.name || 'N/A',
      groupId: grp?._id || null,
      groupName: grp?.groupName || 'No Group',
      projectTitle: grp?.projectDetails?.title || 'Not submitted',
      guideName: grp?.guide?.name || 'Unassigned',
      guideObtainedMarks: hasGuideMark ? guideObtainedMarks : null,
      guideMaxMarks: hasGuideMark ? guideMaxMarks : null,
      adminFinalMarks: hasAnyMark ? obtainedMarks : null,
      obtainedMarks: hasAnyMark ? obtainedMarks : null,
      maxMarks: hasAnyMark ? maxMarks : null,
      hasAdminOverride,
      percentage,
      grade,
      evaluationStatus,
      isPublished: hasAnyMark && allPublished,
    });
  }

  return { rows, groupsCount: groups.length };
};

/**
 * @desc    Admin filtered results dashboard
 * @route   GET /api/evaluations/results
 * @access  Private (Admin)
 */
const getAdminResults = async (req, res) => {
  try {
    const { rows } = await buildStudentResultRows(req.query);
    res.status(200).json({ results: rows, total: rows.length });
  } catch (error) {
    console.error('Get Admin Results Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Generate 4 structured PDF report types (student, group, class, year)
 * @route   GET /api/evaluations/reports/pdf
 * @access  Private (Admin)
 */
const exportStructuredReportPDF = async (req, res) => {
  try {
    const { reportType, academicYearId, classId, studentId, groupId, department, className, year, section } = req.query;

    let academicYearName = 'All Academic Years';
    if (academicYearId) {
      const ay = await AcademicYear.findById(academicYearId);
      if (!ay) return res.status(404).json({ message: 'Academic year not found' });
      academicYearName = ay.name;
    }

    if (reportType === 'student') {
      if (!studentId) return res.status(400).json({ message: 'studentId is required for student report' });
      const student = await User.findById(studentId)
        .populate('academicYearRef', 'name')
        .populate('academicClassRef', 'name section');
      if (!student || student.role !== 'student') return res.status(404).json({ message: 'Student not found' });
      if (academicYearId && student.academicYearRef?._id.toString() !== academicYearId) {
        return res.status(403).json({ message: 'Student does not belong to selected academic year' });
      }
      const group = await Group.findOne({ $or: [{ leader: student._id }, { members: student._id }] }).populate('guide', 'name');
      const evaluations = group ? await Evaluation.find({ group: group._id }).sort({ evaluationDate: 1 }) : [];
      const pdfBase64 = await generateStudentResultPDF({
        student,
        group,
        evaluations,
        academicYearName: student.academicYearRef?.name || academicYearName,
      });
      return res.status(200).json({ pdfBase64, filename: `Result_${student.enrollmentNumber || student.name}.pdf` });
    }

    if (reportType === 'group') {
      if (!groupId) return res.status(400).json({ message: 'groupId is required for group report' });
      const group = await Group.findById(groupId)
        .populate('members', 'name enrollmentNumber')
        .populate('guide', 'name')
        .populate('academicYearRef', 'name');
      if (!group) return res.status(404).json({ message: 'Group not found' });
      if (academicYearId && group.academicYearRef?._id.toString() !== academicYearId) {
        return res.status(403).json({ message: 'Group does not belong to selected academic year' });
      }
      const evaluations = await Evaluation.find({ group: group._id }).sort({ evaluationDate: 1 });
      const pdfBase64 = await generateGroupResultPDF({
        group,
        evaluations,
        academicYearName: group.academicYearRef?.name || academicYearName,
      });
      return res.status(200).json({ pdfBase64, filename: `Group_Result_${group.groupName}.pdf` });
    }

    if (reportType === 'class') {
      const { rows } = await buildStudentResultRows({ academicYearId, classId, department, className, year, section });
      const classLabel = [department, className, year ? `Yr ${year}` : '', section ? `Sec ${section}` : ''].filter(Boolean).join(' ') || 'Selected Class';
      const pdfBase64 = await generateClassGradeSheetPDF({ classLabel, rows, academicYearName });
      return res.status(200).json({ pdfBase64, filename: `Class_Grade_Sheet_${classLabel.replace(/\s+/g, '_')}.pdf` });
    }

    if (reportType === 'year') {
      if (!academicYearId) return res.status(400).json({ message: 'academicYearId is required for complete year report' });
      const { rows, groupsCount } = await buildStudentResultRows({ academicYearId });
      const byClass = new Map();
      for (const r of rows) {
        const key = `${r.department} - ${r.className}${r.section !== 'N/A' ? ` (Sec ${r.section})` : ''}`;
        if (!byClass.has(key)) byClass.set(key, []);
        byClass.get(key).push(r);
      }
      const sections = Array.from(byClass.entries()).map(([label, secRows]) => ({ label, rows: secRows }));
      const evaluatedStudents = rows.filter((r) => r.evaluationStatus !== 'Pending').length;
      const pdfBase64 = await generateAcademicYearReportPDF({
        academicYearName,
        summary: {
          totalStudents: rows.length,
          totalGroups: groupsCount,
          evaluatedStudents,
          pendingStudents: rows.length - evaluatedStudents,
        },
        sections,
      });
      return res.status(200).json({ pdfBase64, filename: `Academic_Year_Results_${academicYearName}.pdf` });
    }

    return res.status(400).json({ message: 'Invalid reportType. Must be student, group, class, or year.' });
  } catch (error) {
    console.error('Export Structured Report PDF Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get active Grade Configuration (auto-creates default scale if none exists yet)
 * @route   GET /api/evaluations/grade-config
 * @access  Private (Admin, Teacher)
 */
const getGradeConfig = async (req, res) => {
  try {
    let config = await GradeConfig.findOne({ key: 'default' })
      .populate('updatedBy', 'name email')
      .populate('history.updatedBy', 'name email');

    if (!config) {
      config = await GradeConfig.create({
        key: 'default',
        version: 1,
        maxMarks: 100,
        updatedBy: req.user._id,
      });
      config = await GradeConfig.findById(config._id)
        .populate('updatedBy', 'name email')
        .populate('history.updatedBy', 'name email');
    }

    res.status(200).json({ gradeConfig: config });
  } catch (error) {
    console.error('Get Grade Config Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update Grade Configuration with overlap/gap validation and version history.
 *          Never retroactively alters already-published Evaluation records.
 * @route   PUT /api/evaluations/grade-config
 * @access  Private (Admin)
 */
const upsertGradeConfig = async (req, res) => {
  try {
    const { maxMarks, ranges, note } = req.body;
    const validation = GradeConfig.validateGradeRanges(ranges, maxMarks ?? 100);
    if (!validation.valid) {
      return res.status(400).json({ message: validation.message });
    }

    let config = await GradeConfig.findOne({ key: 'default' });
    if (!config) {
      config = new GradeConfig({
        key: 'default',
        version: 1,
        maxMarks: validation.maxMarks,
        ranges: validation.ranges,
        updatedBy: req.user._id,
        history: [],
      });
    } else {
      config.history.push({
        version: config.version,
        maxMarks: config.maxMarks,
        ranges: config.ranges.map((r) => ({
          grade: r.grade,
          minPercentage: r.minPercentage,
          maxPercentage: r.maxPercentage,
          description: r.description || '',
        })),
        updatedBy: config.updatedBy || req.user._id,
        updatedAt: config.updatedAt || new Date(),
        note: String(note || '').trim(),
      });
      config.version = (config.version || 1) + 1;
      config.maxMarks = validation.maxMarks;
      config.ranges = validation.ranges;
      config.updatedBy = req.user._id;
    }

    await config.save();
    const populated = await GradeConfig.findById(config._id)
      .populate('updatedBy', 'name email')
      .populate('history.updatedBy', 'name email');

    res.status(200).json({
      message: `Grade configuration saved (v${populated.version}). Already-published results remain locked.`,
      gradeConfig: populated,
    });
  } catch (error) {
    console.error('Upsert Grade Config Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Publish or unpublish a finalized evaluation's results.
 *          Publishing snapshots each student's grade using the current active GradeConfig.
 * @route   PUT /api/evaluations/:evalId/publish
 * @access  Private (Admin)
 */
const publishEvaluation = async (req, res) => {
  try {
    const { evalId } = req.params;
    const { isPublished = true } = req.body;

    const evaluation = await Evaluation.findById(evalId);
    if (!evaluation) {
      return res.status(404).json({ message: 'Evaluation not found' });
    }

    if (isPublished) {
      if (!evaluation.isFinalized) {
        return res.status(400).json({
          message: 'Only finalized evaluations can be published. Please finalize the evaluation first.',
        });
      }

      let config = await GradeConfig.findOne({ key: 'default', isActive: true });
      if (!config) {
        config = await GradeConfig.create({ key: 'default', version: 1, maxMarks: 100 });
      }

      const maxM = Number(evaluation.maxMarks) || 100;
      const lockedGrades = (evaluation.studentMarks || []).map((sm) => {
        const pct = maxM > 0 ? Math.round(((Number(sm.marks) || 0) / maxM) * 1000) / 10 : 0;
        return {
          student: sm.student,
          percentage: pct,
          grade: GradeConfig.resolveGradeForPercentage(pct, config.ranges),
        };
      });

      evaluation.isPublished = true;
      evaluation.publishedAt = new Date();
      evaluation.publishedBy = req.user._id;
      evaluation.publishedGradeConfigVersion = config.version;
      evaluation.publishedGrades = lockedGrades;
    } else {
      evaluation.isPublished = false;
      evaluation.publishedAt = null;
      evaluation.publishedBy = null;
    }

    await evaluation.save();
    res.status(200).json({
      message: isPublished
        ? 'Evaluation results published and grades locked.'
        : 'Evaluation results unpublished.',
      evaluation,
    });
  } catch (error) {
    console.error('Publish Evaluation Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  createEvaluation,
  getGroupEvaluations,
  getMyMarks,
  getAllEvaluations,
  finalizeEvaluation,
  adminOverrideEvaluation,
  getAdminResults,
  getGradeConfig,
  upsertGradeConfig,
  publishEvaluation,
  exportStructuredReportPDF,
  exportEvaluationsCSV,
  exportEvaluationsPDF,
};
