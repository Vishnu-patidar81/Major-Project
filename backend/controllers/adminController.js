/**
 * adminController.js
 * Controller for Admin-specific functionality:
 * - Dashboard Stats (global or scoped to an AcademicYear)
 * - Academic Year CRUD & Overview
 * - Academic Class & Section CRUD & Overview
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const User = require('../models/User');
const Group = require('../models/Group');
const Meeting = require('../models/Meeting');
const Evaluation = require('../models/Evaluation');
const ProjectProgress = require('../models/ProjectProgress');
const Submission = require('../models/Submission');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');
const GuideAllocationReport = require('../models/GuideAllocationReport');
const Announcement = require('../models/Announcement');
const ChatMessage = require('../models/ChatMessage');
const PresentationSchedule = require('../models/PresentationSchedule');
const Notification = require('../models/Notification');
const {
  normalizeName,
  normalizeEmail,
  normalizeEnrollment,
  normalizeDepartment,
  validateAndNormalizeSection,
  validateAndNormalizeStudentYear,
  validateAcademicYearFormat,
} = require('../utils/normalizers');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const parseExpertiseInput = (input) => {
  const items = Array.isArray(input)
    ? input
    : typeof input === 'string'
      ? input.split(',')
      : [];
  const seen = new Set();
  const result = [];
  for (const raw of items) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
};

const resolveAcademicYearForAdmin = async (academicYearId) => {
  if (academicYearId) {
    if (!isValidId(academicYearId)) {
      return { ok: false, status: 400, message: 'Invalid academicYearId' };
    }
    const yr = await AcademicYear.findById(academicYearId);
    if (!yr) {
      return { ok: false, status: 404, message: 'Academic year not found' };
    }
    if (yr.status === 'Archived') {
      return { ok: false, status: 403, message: 'Cannot modify or register teachers in an Archived academic year' };
    }
    return { ok: true, academicYear: yr };
  }

  const activeYears = await AcademicYear.find({ status: 'Active' });
  if (activeYears.length === 1) {
    return { ok: true, academicYear: activeYears[0] };
  }
  if (activeYears.length === 0) {
    return { ok: false, status: 400, message: 'No active academic year found. Please select or create an Academic Year.' };
  }
  return { ok: false, status: 400, message: 'Multiple active academic years found. Please select an Academic Year explicitly.' };
};

const resolveOrCreateAcademicClass = async ({ academicYearId, department, year, section, actorId }) => {
  const dept = normalizeDepartment(department);
  if (!dept) {
    return { ok: false, status: 400, message: 'Department is required' };
  }
  const yCheck = validateAndNormalizeStudentYear(year);
  if (!yCheck.valid) {
    return { ok: false, status: 400, message: yCheck.message };
  }
  const sCheck = validateAndNormalizeSection(section);
  if (!sCheck.valid) {
    return { ok: false, status: 400, message: sCheck.message };
  }

  const yearStr = String(yCheck.value);
  const secStr = String(sCheck.value);
  const normDept = dept.toLowerCase();
  const normSec = secStr.toLowerCase();

  const ayDoc = await AcademicYear.findById(academicYearId).select('name studyYears').lean();
  if (ayDoc) {
    const allowedYears = Array.isArray(ayDoc.studyYears) && ayDoc.studyYears.length > 0
      ? ayDoc.studyYears
      : ['1', '2', '3', '4'];
    if (!allowedYears.includes(yearStr)) {
      return {
        ok: false,
        status: 400,
        message: `Study Year ${yearStr} is not enabled for Academic Session '${ayDoc.name}'`,
      };
    }
  }

  let existing = await AcademicClass.findOne({
    academicYear: academicYearId,
    normalizedDepartment: normDept,
    year: yearStr,
    normalizedSection: normSec,
  });

  if (existing) {
    return { ok: true, academicClass: existing, created: false };
  }

  try {
    const created = await AcademicClass.create({
      academicYear: academicYearId,
      name: dept,
      normalizedName: normDept,
      department: dept,
      normalizedDepartment: normDept,
      year: yearStr,
      section: secStr,
      normalizedSection: normSec,
      createdBy: actorId || null,
    });
    return { ok: true, academicClass: created, created: true };
  } catch (err) {
    if (err.code === 11000) {
      existing = await AcademicClass.findOne({
        academicYear: academicYearId,
        normalizedDepartment: normDept,
        year: yearStr,
        normalizedSection: normSec,
      });
      if (existing) return { ok: true, academicClass: existing, created: false };
    }
    throw err;
  }
};

/**
 * Helper: Build a filter for Users/Groups belonging to a specific AcademicClass
 * Matches structured academicClassRef OR legacy (academicYearRef + className + section)
 */
const buildClassMemberFilter = (academicClass) => {
  const yearId = academicClass.academicYear._id || academicClass.academicYear;
  const orConditions = [{ academicClassRef: academicClass._id }];

  if (academicClass.name) {
    const legacyMatch = {
      academicYearRef: yearId,
      className: academicClass.name,
    };
    if (academicClass.section) {
      legacyMatch.section = academicClass.section;
    }
    orConditions.push(legacyMatch);
  }

  return { $or: orConditions };
};

/**
 * @desc    Get dashboard statistics for Admin (supports optional ?academicYearId=)
 * @route   GET /api/admin/stats
 * @access  Private (Admin)
 */
const getDashboardStats = async (req, res) => {
  try {
    const { academicYearId } = req.query;

    if (academicYearId) {
      if (!isValidId(academicYearId)) {
        return res.status(400).json({ message: 'Invalid academicYearId' });
      }
      const year = await AcademicYear.findById(academicYearId);
      if (!year) {
        return res.status(404).json({ message: 'Academic year not found' });
      }

    const [totalStudents, totalTeachers, totalGuides, totalGroups, totalClasses] = await Promise.all([
        User.countDocuments({ role: 'student', academicYearRef: year._id }),
        User.countDocuments({ role: 'teacher', academicYearRef: year._id }),
        User.countDocuments({ role: 'guide', academicYearRef: year._id }),
        Group.countDocuments({ academicYearRef: year._id }),
        AcademicClass.countDocuments({ academicYear: year._id }),
      ]);

      return res.status(200).json({
        academicYearId: year._id,
        totalStudents,
        totalTeachers,
        totalGuides,
        totalGroups,
        totalClasses,
      });
    }

    const [totalStudents, totalTeachers, totalGuides, totalGroups] = await Promise.all([
      User.countDocuments({ role: 'student' }),
      User.countDocuments({ role: 'teacher' }),
      User.countDocuments({ role: 'guide' }),
      Group.countDocuments({}),
    ]);

    res.status(200).json({
      totalStudents,
      totalTeachers,
      totalGuides,
      totalGroups,
    });
  } catch (error) {
    console.error('Get Dashboard Stats Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List all academic years with summary counts
 * @route   GET /api/admin/academic-years
 * @access  Private (Admin)
 */
const getAcademicYears = async (req, res) => {
  try {
    const filter = {};
    if (req.query.status && ['Active', 'Completed', 'Archived'].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const years = await AcademicYear.find(filter)
      .populate('createdBy', 'name email')
      .sort({ name: -1, createdAt: -1 });

    const enriched = await Promise.all(
      years.map(async (yr) => {
    const [classesCount, studentsCount, teachersCount, groupsCount, projectsCount] = await Promise.all([
          AcademicClass.countDocuments({ academicYear: yr._id }),
          User.countDocuments({ role: 'student', academicYearRef: yr._id }),
          User.countDocuments({ role: 'teacher', academicYearRef: yr._id }),
          Group.countDocuments({ academicYearRef: yr._id }),
          Group.countDocuments({ academicYearRef: yr._id, projectStatus: { $ne: 'not_submitted' } }),
        ]);

        return {
          ...yr.toObject(),
          counts: {
            classesCount,
            studentsCount,
            teachersCount,
            groupsCount,
            projectsCount,
          },
        };
      })
    );

    res.status(200).json({ academicYears: enriched, total: enriched.length });
  } catch (error) {
    console.error('Get Academic Years Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Create a new academic year
 * @route   POST /api/admin/academic-years
 * @access  Private (Admin)
 */
const createAcademicYear = async (req, res) => {
  try {
    const { name, startDate, endDate, status = 'Completed', description = '', studyYears } = req.body;

    let normalizedStudyYears = ['1', '2', '3', '4'];
    if (studyYears !== undefined) {
      const arr = Array.isArray(studyYears) ? studyYears : [studyYears];
      const cleaned = Array.from(new Set(arr.map((y) => String(y).trim()).filter((y) => ['1', '2', '3', '4'].includes(y)))).sort();
      if (cleaned.length === 0) {
        return res.status(400).json({ message: 'Select at least one valid Study Year (1-4)' });
      }
      normalizedStudyYears = cleaned;
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Academic Year name is required' });
    }

    const yearFormatCheck = validateAcademicYearFormat(name);
    if (!yearFormatCheck.valid) {
      return res.status(400).json({ message: yearFormatCheck.message });
    }

    let start = null;
    if (startDate !== undefined && startDate !== null && String(startDate).trim() !== '') {
      start = new Date(startDate);
      if (Number.isNaN(start.getTime())) {
        return res.status(400).json({ message: 'Invalid start date' });
      }
    }

    let end = null;
    if (endDate !== undefined && endDate !== null && String(endDate).trim() !== '') {
      end = new Date(endDate);
      if (Number.isNaN(end.getTime())) {
        return res.status(400).json({ message: 'Invalid end date' });
      }
      if (start && end <= start) {
        return res.status(400).json({ message: 'End date must be after start date' });
      }
    }

    if (!['Active', 'Completed', 'Archived'].includes(status)) {
      return res.status(400).json({ message: 'Status must be Active, Completed, or Archived' });
    }

    const normalizedName = name.trim().toLowerCase();
    const duplicate = await AcademicYear.findOne({ normalizedName });
    if (duplicate) {
      return res.status(409).json({ message: `Academic year '${name.trim()}' already exists` });
    }

    // Prevent overlapping date ranges only when startDate is provided
    if (start) {
      const overlapQuery = end
        ? {
            $or: [
              { startDate: { $lte: end }, endDate: { $gte: start } },
              { endDate: null, startDate: { $lte: end, $gte: start } },
            ],
          }
        : { startDate: { $lte: start }, endDate: { $gte: start } };
      const overlapping = await AcademicYear.findOne(overlapQuery);
      if (overlapping) {
        return res.status(409).json({
          message: `Date range overlaps with existing academic year '${overlapping.name}'`,
        });
      }
    }

    // Enforce single Active academic year without silently modifying others
    if (status === 'Active') {
      const existingActive = await AcademicYear.findOne({ status: 'Active' });
      if (existingActive) {
        return res.status(409).json({
          message: `Academic year '${existingActive.name}' is already Active. Mark it as Completed or Archived before activating another year.`,
        });
      }
    }

    const academicYear = await AcademicYear.create({
      name: name.trim(),
      normalizedName,
      startDate: start,
      endDate: end,
      status,
      studyYears: normalizedStudyYears,
      description: description.trim(),
      createdBy: req.user._id,
    });

    res.status(201).json({ message: 'Academic year created successfully', academicYear });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Academic year with this name already exists' });
    }
    console.error('Create Academic Year Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update an academic year (details or status)
 * @route   PUT /api/admin/academic-years/:id
 * @access  Private (Admin)
 */
const updateAcademicYear = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }

    const academicYear = await AcademicYear.findById(id);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    const { name, startDate, endDate, status, description, studyYears } = req.body;

    // Archived years are read-only by default unless status itself is being changed
    if (academicYear.status === 'Archived' && (!status || status === 'Archived')) {
      return res.status(403).json({
        message: 'Archived academic year is read-only. Change its status to Completed or Active first to edit details.',
      });
    }

    const nextName = name !== undefined ? name.trim() : academicYear.name;
    let nextStart = academicYear.startDate || null;
    if (startDate !== undefined) {
      nextStart = startDate === null || String(startDate).trim() === '' ? null : new Date(startDate);
    }
    let nextEnd = academicYear.endDate || null;
    if (endDate !== undefined) {
      nextEnd = endDate === null || String(endDate).trim() === '' ? null : new Date(endDate);
    }
    const nextStatus = status !== undefined ? status : academicYear.status;

    if (!nextName) {
      return res.status(400).json({ message: 'Academic year name cannot be empty' });
    }
    const yearFormatCheck = validateAcademicYearFormat(nextName);
    if (!yearFormatCheck.valid) {
      return res.status(400).json({ message: yearFormatCheck.message });
    }
    if (nextStart !== null && Number.isNaN(nextStart.getTime())) {
      return res.status(400).json({ message: 'Invalid start date' });
    }
    if (nextEnd !== null) {
      if (Number.isNaN(nextEnd.getTime())) {
        return res.status(400).json({ message: 'Invalid end date' });
      }
      if (nextStart && nextEnd <= nextStart) {
        return res.status(400).json({ message: 'End date must be after start date' });
      }
    }
    if (!['Active', 'Completed', 'Archived'].includes(nextStatus)) {
      return res.status(400).json({ message: 'Invalid status value' });
    }

    const normalizedName = nextName.toLowerCase();
    const duplicate = await AcademicYear.findOne({ normalizedName, _id: { $ne: id } });
    if (duplicate) {
      return res.status(409).json({ message: `Academic year '${nextName}' already exists` });
    }

    if (nextStart) {
      const overlapQuery = nextEnd
        ? {
            _id: { $ne: id },
            $or: [
              { startDate: { $lte: nextEnd }, endDate: { $gte: nextStart } },
              { endDate: null, startDate: { $lte: nextEnd, $gte: nextStart } },
            ],
          }
        : { _id: { $ne: id }, startDate: { $lte: nextStart }, endDate: { $gte: nextStart } };
      const overlapping = await AcademicYear.findOne(overlapQuery);
      if (overlapping) {
        return res.status(409).json({
          message: `Date range overlaps with existing academic year '${overlapping.name}'`,
        });
      }
    }

    if (nextStatus === 'Active' && academicYear.status !== 'Active') {
      const existingActive = await AcademicYear.findOne({ status: 'Active', _id: { $ne: id } });
      if (existingActive) {
        return res.status(409).json({
          message: `Academic year '${existingActive.name}' is already Active. Mark it as Completed or Archived before activating another year.`,
        });
      }
    }

    academicYear.name = nextName;
    academicYear.normalizedName = normalizedName;
    academicYear.startDate = nextStart;
    academicYear.endDate = nextEnd;
    academicYear.status = nextStatus;
    if (studyYears !== undefined) {
      const arr = Array.isArray(studyYears) ? studyYears : [studyYears];
      const cleaned = Array.from(new Set(arr.map((y) => String(y).trim()).filter((y) => ['1', '2', '3', '4'].includes(y)))).sort();
      if (cleaned.length === 0) {
        return res.status(400).json({ message: 'Select at least one valid Study Year (1-4)' });
      }
      academicYear.studyYears = cleaned;
    }
    if (description !== undefined) {
      academicYear.description = description.trim();
    }

    await academicYear.save();
    res.status(200).json({ message: 'Academic year updated successfully', academicYear });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Academic year with this name already exists' });
    }
    console.error('Update Academic Year Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get overview dashboard for a selected Academic Year
 * @route   GET /api/admin/academic-years/:id/overview
 * @access  Private (Admin)
 */
const getAcademicYearOverview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }

    const academicYear = await AcademicYear.findById(id);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    const classes = await AcademicClass.find({ academicYear: academicYear._id }).sort({ name: 1, section: 1 });

    const yearGroups = await Group.find({ academicYearRef: academicYear._id }).select('_id leader members');
    const yearGroupIds = yearGroups.map((g) => g._id);
    const groupedStudentIds = new Set();
    for (const g of yearGroups) {
      if (g.leader) groupedStudentIds.add(g.leader.toString());
      for (const m of g.members || []) {
        groupedStudentIds.add(m.toString());
      }
    }

    const yearStudentIds = await User.find({ role: 'student', academicYearRef: academicYear._id }).distinct('_id');

    const [
      studentsCount,
      teachersCount,
      guidesCount,
      groupsCount,
      projectsCount,
      pendingProjectsCount,
      approvedProjectsCount,
      unassignedGroupsCount,
      pendingGuideConsentCount,
      rejectedGuideCount,
      trulyUnassignedGuideCount,
      studentsWithoutGroupCount,
      meetingsCount,
      pendingMeetingsCount,
      evaluationsCount,
      publishedEvaluationsCount,
      submissionsCount,
      pendingSubmissionsCount,
      completedProjectsCount,
    ] = await Promise.all([
      User.countDocuments({ role: 'student', academicYearRef: academicYear._id }),
      User.countDocuments({ role: 'teacher', academicYearRef: academicYear._id }),
      User.countDocuments({ role: 'guide', academicYearRef: academicYear._id }),
      Group.countDocuments({ academicYearRef: academicYear._id }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: { $ne: 'not_submitted' } }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'pending' }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'approved' }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'approved', $or: [{ guide: null }, { guide: { $exists: false } }, { guideStatus: { $ne: 'accepted' } }] }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'approved', guide: { $ne: null }, guideStatus: 'pending_consent' }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'approved', guideStatus: 'rejected' }),
      Group.countDocuments({ academicYearRef: academicYear._id, projectStatus: 'approved', $or: [{ guide: null }, { guide: { $exists: false } }], guideStatus: { $nin: ['accepted', 'pending_consent', 'rejected'] } }),
      User.countDocuments({
        role: 'student',
        isActive: true,
        academicYearRef: academicYear._id,
        _id: { $nin: Array.from(groupedStudentIds) },
      }),
      Meeting.countDocuments({ group: { $in: yearGroupIds } }),
      Meeting.countDocuments({ group: { $in: yearGroupIds }, status: 'scheduled' }),
      Evaluation.countDocuments({ group: { $in: yearGroupIds } }),
      Evaluation.countDocuments({ group: { $in: yearGroupIds }, isPublished: true }),
      Submission.countDocuments({ submittedBy: { $in: yearStudentIds } }),
      Submission.countDocuments({ submittedBy: { $in: yearStudentIds }, status: 'Pending Review' }),
      ProjectProgress.countDocuments({ group: { $in: yearGroupIds }, progressPercentage: 100 }),
    ]);

    const classesWithCounts = await Promise.all(
      classes.map(async (cls) => {
        const memberFilter = buildClassMemberFilter(cls);
    const [clsStudents, clsTeachers, clsGroups, clsProjects, clsUnassignedStudents] = await Promise.all([
          User.countDocuments({ role: 'student', ...memberFilter }),
          User.countDocuments({ role: 'teacher', ...memberFilter }),
          Group.countDocuments(memberFilter),
          Group.countDocuments({ ...memberFilter, projectStatus: { $ne: 'not_submitted' } }),
          User.countDocuments({
            role: 'student',
            isActive: true,
            _id: { $nin: Array.from(groupedStudentIds) },
            ...memberFilter,
          }),
        ]);

        return {
          ...cls.toObject(),
          counts: {
            studentsCount: clsStudents,
            teachersCount: clsTeachers,
            groupsCount: clsGroups,
            projectsCount: clsProjects,
            studentsWithoutGroupCount: clsUnassignedStudents,
          },
        };
      })
    );

    res.set('Cache-Control', 'no-store');
    res.status(200).json({
      academicYear,
      stats: {
        classesCount: classes.length,
        studentsCount,
        teachersCount,
        guidesCount,
        groupsCount,
        projectsCount,
        pendingProjectsCount,
        approvedProjectsCount,
        unassignedGroupsCount,
        pendingGuideConsentCount,
        rejectedGuideCount,
        trulyUnassignedGuideCount,
        studentsWithoutGroupCount,
        meetingsCount,
        pendingMeetingsCount,
        evaluationsCount,
        publishedEvaluationsCount,
        submissionsCount,
        pendingSubmissionsCount,
        completedProjectsCount,
      },
      classes: classesWithCounts,
    });
  } catch (error) {
    console.error('Get Academic Year Overview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List all classes under a specific Academic Year
 * @route   GET /api/admin/academic-years/:yearId/classes
 * @access  Private (Admin)
 */
const getClassesByYear = async (req, res) => {
  try {
    const { yearId } = req.params;
    if (!isValidId(yearId)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }

    const academicYear = await AcademicYear.findById(yearId);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    const classes = await AcademicClass.find({ academicYear: yearId }).sort({ name: 1, section: 1 });
    res.status(200).json({ academicYear, classes, total: classes.length });
  } catch (error) {
    console.error('Get Classes By Year Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Create a class/section under an Academic Year
 * @route   POST /api/admin/academic-years/:yearId/classes
 * @access  Private (Admin)
 */
const createClass = async (req, res) => {
  try {
    const { yearId } = req.params;
    if (!isValidId(yearId)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }

    const academicYear = await AcademicYear.findById(yearId);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    if (academicYear.status === 'Archived') {
      return res.status(403).json({ message: 'Archived academic year is read-only. Cannot add classes.' });
    }

    const { name, department = '', year = '', section = '', description = '' } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Class name is required' });
    }

    const normalizedName = name.trim().toLowerCase();
    const normalizedDepartment = (department.trim() || name.trim()).toLowerCase();
    const normalizedSection = section.trim().toLowerCase();
    const trimmedYear = String(year || '').trim();
    if (trimmedYear) {
      const allowedYears = Array.isArray(academicYear.studyYears) && academicYear.studyYears.length > 0
        ? academicYear.studyYears
        : ['1', '2', '3', '4'];
      if (!allowedYears.includes(trimmedYear)) {
        return res.status(400).json({
          message: `Study Year ${trimmedYear} is not enabled for Academic Session '${academicYear.name}' (allowed: ${allowedYears.join(', ')})`,
        });
      }
    }

    const duplicate = await AcademicClass.findOne({
      academicYear: yearId,
      normalizedDepartment,
      year: trimmedYear,
      normalizedSection,
    });
    if (duplicate) {
      return res.status(409).json({
        message: `Class '${name.trim()}'${trimmedYear ? ` Year ${trimmedYear}` : ''}${section.trim() ? ` (Section ${section.trim()})` : ''} already exists in academic year '${academicYear.name}'`,
      });
    }

    const academicClass = await AcademicClass.create({
      academicYear: yearId,
      name: name.trim(),
      normalizedName,
      department: department.trim(),
      normalizedDepartment,
      year: trimmedYear,
      section: section.trim(),
      normalizedSection,
      description: description.trim(),
      createdBy: req.user._id,
    });

    res.status(201).json({ message: 'Class created successfully', academicClass });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Duplicate class/section in this academic year' });
    }
    console.error('Create Class Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update a class/section
 * @route   PUT /api/admin/classes/:classId
 * @access  Private (Admin)
 */
const updateClass = async (req, res) => {
  try {
    const { classId } = req.params;
    if (!isValidId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }

    const academicClass = await AcademicClass.findById(classId).populate('academicYear');
    if (!academicClass) {
      return res.status(404).json({ message: 'Class not found' });
    }

    if (academicClass.academicYear?.status === 'Archived') {
      return res.status(403).json({ message: 'Cannot modify classes in an Archived academic year' });
    }

    const { academicYearId, name, department, year, section, description, isActive } = req.body;

    // Validate class-to-academic-year relationship if caller specifies academicYearId
    if (academicYearId && academicYearId !== academicClass.academicYear._id.toString()) {
      return res.status(400).json({ message: 'Class does not belong to the specified academic year' });
    }

    const nextName = name !== undefined ? name.trim() : academicClass.name;
    const nextSectionRaw = section !== undefined ? section.trim() : academicClass.section;
    const nextDeptRaw = department !== undefined ? department.trim() : academicClass.department;
    const nextYearRaw = year !== undefined ? year.trim() : academicClass.year;

    if (!nextName) {
      return res.status(400).json({ message: 'Class name cannot be empty' });
    }

    let nextSection = nextSectionRaw;
    if (nextSectionRaw) {
      const sCheck = validateAndNormalizeSection(nextSectionRaw);
      if (!sCheck.valid) return res.status(400).json({ message: sCheck.message });
      nextSection = sCheck.value;
    }

    let nextYear = nextYearRaw;
    if (nextYearRaw) {
      const yCheck = validateAndNormalizeStudentYear(nextYearRaw);
      if (!yCheck.valid) return res.status(400).json({ message: yCheck.message });
      nextYear = yCheck.value;
    }

    const nextDept = nextDeptRaw ? normalizeDepartment(nextDeptRaw) : '';
    const normalizedName = nextName.toLowerCase();
    const normalizedSection = nextSection.toLowerCase();
    const normalizedDepartment = nextDept.toLowerCase();

    const duplicateQuery = normalizedDepartment && nextYear
      ? {
          _id: { $ne: classId },
          academicYear: academicClass.academicYear._id,
          normalizedDepartment,
          year: nextYear,
          normalizedSection,
        }
      : {
          _id: { $ne: classId },
          academicYear: academicClass.academicYear._id,
          normalizedName,
          normalizedSection,
        };

    const duplicate = await AcademicClass.findOne(duplicateQuery);
    if (duplicate) {
      return res.status(409).json({
        message: `Class '${nextName}'${nextSection ? ` (Section ${nextSection})` : ''} already exists in this academic year`,
      });
    }

    academicClass.name = nextName;
    academicClass.normalizedName = normalizedName;
    academicClass.section = nextSection;
    academicClass.normalizedSection = normalizedSection;
    if (department !== undefined) {
      academicClass.department = nextDept;
      academicClass.normalizedDepartment = normalizedDepartment;
    }
    if (year !== undefined) academicClass.year = nextYear;
    if (description !== undefined) academicClass.description = description.trim();
    if (isActive !== undefined) academicClass.isActive = Boolean(isActive);

    await academicClass.save();
    res.status(200).json({ message: 'Class updated successfully', academicClass });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Duplicate class/section in this academic year' });
    }
    console.error('Update Class Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get class-specific overview (teachers, students, groups, projects)
 * @route   GET /api/admin/classes/:classId/overview
 * @access  Private (Admin)
 */
const getClassOverview = async (req, res) => {
  try {
    const { classId } = req.params;
    const { academicYearId } = req.query;

    if (!isValidId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }

    const academicClass = await AcademicClass.findById(classId).populate('academicYear');
    if (!academicClass) {
      return res.status(404).json({ message: 'Class not found' });
    }

    if (academicYearId && academicClass.academicYear._id.toString() !== academicYearId) {
      return res.status(400).json({ message: 'Class does not belong to the selected academic year' });
    }

    const memberFilter = buildClassMemberFilter(academicClass);

    const [teachers, students, groups] = await Promise.all([
      User.find({ role: 'teacher', ...memberFilter }).select('name email facultyId department className section isActive'),
      User.find({ role: 'student', ...memberFilter }).select('name email enrollmentNumber className section year isActive'),
      Group.find(memberFilter)
        .populate('leader', 'name email enrollmentNumber')
        .populate('members', 'name email enrollmentNumber')
        .populate('guide', 'name email facultyId department')
        .sort({ createdAt: -1 }),
    ]);

    const groupIds = groups.map((g) => g._id);
    const progressDocs = await ProjectProgress.find({ group: { $in: groupIds } }).select('group progressPercentage');
    const progressMap = new Map(progressDocs.map((p) => [p.group.toString(), p.progressPercentage]));

    const groupsWithProgress = groups.map((g) => ({
      ...g.toObject(),
      progressPercentage: progressMap.get(g._id.toString()) ?? 0,
    }));

    const projectBreakdown = {
      not_submitted: groups.filter((g) => g.projectStatus === 'not_submitted').length,
      pending: groups.filter((g) => g.projectStatus === 'pending').length,
      approved: groups.filter((g) => g.projectStatus === 'approved').length,
      rejected: groups.filter((g) => g.projectStatus === 'rejected').length,
    };

    res.status(200).json({
      academicYear: academicClass.academicYear,
      academicClass,
      stats: {
        teachersCount: teachers.length,
        studentsCount: students.length,
        groupsCount: groups.length,
        projectsCount: groups.length - projectBreakdown.not_submitted,
        projectBreakdown,
      },
      teachers,
      students,
      groups: groupsWithProgress,
    });
  } catch (error) {
    console.error('Get Class Overview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    List users (students, teachers, guides) with year/class/role/search filters
 * @route   GET /api/admin/users
 * @access  Private (Admin)
 */
const getUsers = async (req, res) => {
  try {
    const { role, academicYearId, academicClassId, isActive, search, groupType } = req.query;

    const filter = {};
    if (groupType === 'faculty') {
      filter.role = { $in: ['teacher', 'guide'] };
    } else if (role && ['student', 'teacher', 'guide'].includes(role)) {
      filter.role = role;
    } else {
      filter.role = { $in: ['student', 'teacher', 'guide'] };
    }

    if (academicYearId) {
      if (!isValidId(academicYearId)) return res.status(400).json({ message: 'Invalid academicYearId' });
      filter.academicYearRef = academicYearId;
    }
    if (academicClassId) {
      if (!isValidId(academicClassId)) return res.status(400).json({ message: 'Invalid academicClassId' });
      filter.academicClassRef = academicClassId;
    }
    if (isActive === 'true') filter.isActive = true;
    if (isActive === 'false') filter.isActive = false;

    if (search && search.trim()) {
      const rx = new RegExp(search.trim(), 'i');
      filter.$or = [
        { name: rx },
        { email: rx },
        { enrollmentNumber: rx },
        { facultyId: rx },
        { department: rx },
      ];
    }

    const users = await User.find(filter)
      .select('-password -resetOtp -resetOtpExpiry')
      .populate('academicYearRef', 'name status')
      .populate('academicClassRef', 'name section department year')
      .populate('assignedClasses', 'name section department year academicYear')
      .sort({ createdAt: -1 });

    // Enrich faculty with workload & capacity, students with group info
    const enriched = await Promise.all(
      users.map(async (u) => {
        const obj = u.toObject();
        if (u.role === 'teacher' || u.role === 'guide') {
          const groupQuery = { guide: u._id, guideStatus: 'accepted' };
          if (academicYearId) groupQuery.academicYearRef = academicYearId;
          const assignedGroups = await Group.find(groupQuery)
            .select('groupName projectDetails.title projectDetails.domain projectStatus className section');
          obj.currentWorkload = assignedGroups.length;
          obj.assignedGroups = assignedGroups;
          obj.remainingCapacity =
            u.maxGroupCapacity != null ? Math.max(0, u.maxGroupCapacity - assignedGroups.length) : null;
        } else if (u.role === 'student') {
          const group = await Group.findOne({ members: u._id }).select('groupName projectDetails.title projectStatus');
          obj.group = group || null;
        }
        return obj;
      })
    );

    res.status(200).json({ users: enriched, total: enriched.length });
  } catch (error) {
    console.error('Get Users Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin registers a student, teacher, or guide (never admin)
 * @route   POST /api/admin/users
 * @access  Private (Admin)
 */
const createUser = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      enrollmentNumber,
      facultyId,
      department,
      expertiseDomains,
      expertise,
      maxGroupCapacity,
      academicYearId,
      academicClassId,
      assignedClasses,
      className,
      section,
      year,
      phoneNumber,
    } = req.body;

    const cleanName = normalizeName(name);
    const cleanEmail = normalizeEmail(email);

    if (!cleanName || !cleanEmail || !role) {
      return res.status(400).json({ message: 'Name, email, and role are required' });
    }

    if (!['student', 'teacher', 'guide'].includes(role)) {
      return res.status(403).json({ message: 'Admin can only register student, teacher, or guide accounts' });
    }

    let resolvedPassword = password;
    let resolvedMustChangePassword = false;
    if (role === 'teacher' || role === 'guide') {
      const teacherTemp = process.env.TEACHER_TEMP_PASSWORD;
      if (!teacherTemp) {
        return res.status(500).json({ message: 'TEACHER_TEMP_PASSWORD is not configured on the server' });
      }
      resolvedPassword = teacherTemp;
      resolvedMustChangePassword = true;
    } else if (role === 'student') {
      const studentTemp = process.env.STUDENT_TEMP_PASSWORD;
      if (!resolvedPassword) {
        if (!studentTemp) {
          return res.status(500).json({ message: 'STUDENT_TEMP_PASSWORD is not configured on the server' });
        }
        resolvedPassword = studentTemp;
        resolvedMustChangePassword = true;
      }
    }

    const existingEmail = await User.findOne({ email: cleanEmail });
    if (existingEmail) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    let resolvedYearRef = null;
    let resolvedClassRef = null;
    let resolvedDept = normalizeDepartment(department || className || '');
    let resolvedClassName = resolvedDept;
    let resolvedSection;
    let resolvedYear;

    if (academicYearId) {
      if (!isValidId(academicYearId)) return res.status(400).json({ message: 'Invalid academicYearId' });
      const yr = await AcademicYear.findById(academicYearId);
      if (!yr) return res.status(404).json({ message: 'Academic year not found' });
      if (yr.status === 'Archived') {
        return res.status(403).json({ message: 'Cannot register users into an Archived academic year' });
      }
      resolvedYearRef = yr._id;
    }

    if (academicClassId) {
      if (!isValidId(academicClassId)) return res.status(400).json({ message: 'Invalid academicClassId' });
      const cls = await AcademicClass.findById(academicClassId);
      if (!cls) return res.status(404).json({ message: 'Academic class not found' });
      if (resolvedYearRef && cls.academicYear.toString() !== resolvedYearRef.toString()) {
        return res.status(400).json({ message: 'Selected class does not belong to the selected academic year' });
      }
      resolvedYearRef = resolvedYearRef || cls.academicYear;
      resolvedClassRef = cls._id;
      resolvedDept = normalizeDepartment(cls.department || cls.name || resolvedDept);
      resolvedClassName = cls.name;
      if (cls.section !== undefined && cls.section !== '') {
        const sCheck = validateAndNormalizeSection(cls.section);
        if (sCheck.valid) resolvedSection = sCheck.value;
      }
      if (cls.year !== undefined && cls.year !== '') {
        const yCheck = validateAndNormalizeStudentYear(cls.year);
        if (yCheck.valid) resolvedYear = yCheck.value;
      }
    }

    let cleanEnrollment;
    let cleanFacultyId = facultyId ? String(facultyId).trim().toUpperCase() : undefined;
    let autoCreatedClass = null;
    let classCreatedFlag = false;

    if (role === 'student') {
      cleanEnrollment = normalizeEnrollment(enrollmentNumber);
      if (!cleanEnrollment) {
        return res.status(400).json({ message: 'Enrollment number is required for students' });
      }
      if (!resolvedDept) {
        return res.status(400).json({ message: 'Department is required for students' });
      }
      const dupEnr = await User.findOne({
        enrollmentNumber: { $regex: new RegExp(`^${cleanEnrollment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      });
      if (dupEnr) return res.status(409).json({ message: 'Enrollment number already registered' });

      const yrInput = year !== undefined && year !== '' ? year : resolvedYear;
      const yCheck = validateAndNormalizeStudentYear(yrInput);
      if (!yCheck.valid) return res.status(400).json({ message: yCheck.message });
      resolvedYear = yCheck.value;

      const secInput = section !== undefined && section !== '' ? section : resolvedSection;
      const sCheck = validateAndNormalizeSection(secInput);
      if (!sCheck.valid) return res.status(400).json({ message: sCheck.message });
      resolvedSection = sCheck.value;
    } else {
      if (!resolvedDept) {
        return res.status(400).json({ message: 'Department is required for faculty' });
      }
      if (!cleanFacultyId) {
        cleanFacultyId = `FAC-${Date.now().toString().slice(-6)}`;
      } else {
        const dupFac = await User.findOne({
          facultyId: { $regex: new RegExp(`^${escapeRegex(cleanFacultyId)}$`, 'i') },
        });
        if (dupFac) return res.status(409).json({ message: 'Faculty ID already registered' });
      }
      if (section !== undefined && section !== '') {
        const sCheck = validateAndNormalizeSection(section);
        if (!sCheck.valid) return res.status(400).json({ message: sCheck.message });
        resolvedSection = sCheck.value;
      }

      // Automatic AcademicClass find-or-create when Teacher has Department + Year + Section
      if (role === 'teacher' && year !== undefined && year !== '' && section !== undefined && section !== '') {
        const ayRes = await resolveAcademicYearForAdmin(resolvedYearRef || academicYearId);
        if (!ayRes.ok) {
          return res.status(ayRes.status).json({ message: ayRes.message });
        }
        resolvedYearRef = ayRes.academicYear._id;

        const clsRes = await resolveOrCreateAcademicClass({
          academicYearId: resolvedYearRef,
          department: resolvedDept,
          year,
          section,
          actorId: req.user._id,
        });
        if (!clsRes.ok) {
          return res.status(clsRes.status).json({ message: clsRes.message });
        }
        autoCreatedClass = clsRes.academicClass;
        classCreatedFlag = clsRes.created;
        resolvedClassRef = resolvedClassRef || autoCreatedClass._id;
        resolvedDept = autoCreatedClass.department;
        resolvedClassName = autoCreatedClass.name;
        resolvedYear = autoCreatedClass.year;
        resolvedSection = autoCreatedClass.section;
      }
    }

    let parsedCapacity = null;
    if (maxGroupCapacity !== undefined && maxGroupCapacity !== '' && maxGroupCapacity !== null) {
      parsedCapacity = Number(maxGroupCapacity);
      if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
        return res.status(400).json({ message: 'Maximum group capacity must be a positive integer' });
      }
    }

    let resolvedAssignedClasses = [];
    if (role === 'teacher' && Array.isArray(assignedClasses) && assignedClasses.length > 0) {
      const uniqueIds = Array.from(new Set(assignedClasses.map((id) => String(id).trim()).filter(Boolean)));
      for (const cid of uniqueIds) {
        if (!isValidId(cid)) return res.status(400).json({ message: 'Invalid class ID in assignedClasses' });
      }
      const foundClasses = await AcademicClass.find({ _id: { $in: uniqueIds } });
      if (foundClasses.length !== uniqueIds.length) {
        return res.status(404).json({ message: 'One or more assigned classes were not found' });
      }
      if (resolvedYearRef && foundClasses.some((c) => c.academicYear.toString() !== resolvedYearRef.toString())) {
        return res.status(400).json({ message: 'All assigned classes must belong to the selected academic year' });
      }
      resolvedAssignedClasses = foundClasses.map((c) => c._id);
      if (!resolvedClassRef && foundClasses[0]) {
        resolvedClassRef = foundClasses[0]._id;
        resolvedYearRef = resolvedYearRef || foundClasses[0].academicYear;
        resolvedClassName = foundClasses[0].name;
      }
    } else if (resolvedClassRef && role === 'teacher') {
      resolvedAssignedClasses = [resolvedClassRef];
    }

    if (role === 'teacher' && autoCreatedClass) {
      const autoIdStr = autoCreatedClass._id.toString();
      if (!resolvedAssignedClasses.some((id) => id.toString() === autoIdStr)) {
        resolvedAssignedClasses.push(autoCreatedClass._id);
      }
    }

    const mergedExpertise = parseExpertiseInput([
      ...(Array.isArray(expertiseDomains) ? expertiseDomains : []),
      ...parseExpertiseInput(expertise),
    ]);

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: resolvedPassword,
      role,
      enrollmentNumber: role === 'student' ? cleanEnrollment : undefined,
      facultyId: role !== 'student' ? cleanFacultyId : undefined,
      department: resolvedDept,
      expertiseDomains: role !== 'student' ? mergedExpertise : [],
      maxGroupCapacity: role !== 'student' ? parsedCapacity : null,
      academicYearRef: resolvedYearRef,
      academicClassRef: resolvedClassRef,
      assignedClasses: role === 'teacher' ? resolvedAssignedClasses : [],
      className: resolvedClassName || resolvedDept || undefined,
      section: resolvedSection,
      year: role === 'student' ? resolvedYear : (resolvedYear || undefined),
      phoneNumber: phoneNumber || '',
      isActivated: true,
      mustChangePassword: resolvedMustChangePassword,
    });

    const userObj = user.toObject();
    delete userObj.password;
    delete userObj.resetOtp;
    delete userObj.activationTokenHash;

    res.status(201).json({
      message: `${role} registered successfully`,
      user: userObj,
      classCreated: classCreatedFlag,
      resolvedClass: autoCreatedClass || null,
    });
  } catch (error) {
    console.error('Admin Create User Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin updates user info, expertise, capacity, or year/class assignment
 * @route   PUT /api/admin/users/:userId
 * @access  Private (Admin)
 */
const updateUser = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidId(userId)) return res.status(400).json({ message: 'Invalid user ID' });

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Cannot modify admin account through user management' });
    }

    const {
      name,
      email,
      department,
      expertiseDomains,
      maxGroupCapacity,
      academicYearId,
      academicClassId,
      assignedClasses,
      className,
      section,
      year,
      phoneNumber,
    } = req.body;

    if (email && normalizeEmail(email) !== user.email) {
      const cleanEmail = normalizeEmail(email);
      const dupEmail = await User.findOne({ email: cleanEmail, _id: { $ne: userId } });
      if (dupEmail) return res.status(409).json({ message: 'Email is already in use' });
      user.email = cleanEmail;
    }

    if (name !== undefined && normalizeName(name)) user.name = normalizeName(name);
    if (phoneNumber !== undefined) user.phoneNumber = phoneNumber;

    if (department !== undefined) {
      const cleanDept = normalizeDepartment(department);
      if (cleanDept) {
        user.department = cleanDept;
        if (!user.academicClassRef) user.className = cleanDept;
      }
    }

    if (user.role !== 'student') {
      if (Array.isArray(expertiseDomains)) user.expertiseDomains = expertiseDomains;
      if (maxGroupCapacity !== undefined) {
        if (maxGroupCapacity === '' || maxGroupCapacity === null) {
          user.maxGroupCapacity = null;
        } else {
          const cap = Number(maxGroupCapacity);
          if (!Number.isInteger(cap) || cap < 1) {
            return res.status(400).json({ message: 'Maximum group capacity must be a positive integer' });
          }
          user.maxGroupCapacity = cap;
        }
      }
    }

    if (academicYearId !== undefined) {
      if (!academicYearId) {
        user.academicYearRef = null;
        user.academicClassRef = null;
      } else {
        if (!isValidId(academicYearId)) return res.status(400).json({ message: 'Invalid academicYearId' });
        const yr = await AcademicYear.findById(academicYearId);
        if (!yr) return res.status(404).json({ message: 'Academic year not found' });
        user.academicYearRef = yr._id;
      }
    }

    if (user.role === 'student' && (academicYearId !== undefined || academicClassId !== undefined)) {
      const existingGroup = await Group.findOne({ $or: [{ leader: user._id }, { members: user._id }] }).select('_id groupName');
      if (existingGroup) {
        const yearChanging = academicYearId !== undefined && String(academicYearId || '') !== String(user.academicYearRef || '');
        const classChanging = academicClassId !== undefined && String(academicClassId || '') !== String(user.academicClassRef || '');
        if (yearChanging || classChanging) {
          return res.status(400).json({
            message: `Cannot change academic year or class while student belongs to group '${existingGroup.groupName}'`,
          });
        }
      }
    }

    if (user.role === 'teacher' && Array.isArray(assignedClasses)) {
      const uniqueIds = Array.from(new Set(assignedClasses.map((id) => String(id).trim()).filter(Boolean)));
      for (const cid of uniqueIds) {
        if (!isValidId(cid)) return res.status(400).json({ message: 'Invalid class ID in assignedClasses' });
      }
      const foundClasses = uniqueIds.length > 0 ? await AcademicClass.find({ _id: { $in: uniqueIds } }) : [];
      if (foundClasses.length !== uniqueIds.length) {
        return res.status(404).json({ message: 'One or more assigned classes were not found' });
      }
      if (user.academicYearRef && foundClasses.some((c) => c.academicYear.toString() !== user.academicYearRef.toString())) {
        return res.status(400).json({ message: 'All assigned classes must belong to the user academic year' });
      }
      user.assignedClasses = foundClasses.map((c) => c._id);
      user.academicClassRef = foundClasses[0] ? foundClasses[0]._id : null;
      if (foundClasses[0]) {
        user.className = foundClasses[0].name;
        user.section = foundClasses[0].section || '';
        if (foundClasses[0].year) user.year = foundClasses[0].year;
      }
    } else if (academicClassId !== undefined) {
      if (!academicClassId) {
        user.academicClassRef = null;
      } else {
        if (!isValidId(academicClassId)) return res.status(400).json({ message: 'Invalid academicClassId' });
        const cls = await AcademicClass.findById(academicClassId);
        if (!cls) return res.status(404).json({ message: 'Academic class not found' });
        if (user.academicYearRef && cls.academicYear.toString() !== user.academicYearRef.toString()) {
          return res.status(400).json({ message: 'Selected class does not belong to user academic year' });
        }
        user.academicYearRef = user.academicYearRef || cls.academicYear;
        user.academicClassRef = cls._id;
        user.className = cls.name;
        user.section = cls.section || '';
        if (cls.year) user.year = cls.year;
      }
    } else {
      if (className !== undefined) user.className = normalizeDepartment(className) || className.trim();
      if (section !== undefined && section !== '') {
        const sCheck = validateAndNormalizeSection(section);
        if (!sCheck.valid) return res.status(400).json({ message: sCheck.message });
        user.section = sCheck.value;
      }
      if (year !== undefined && year !== '' && user.role === 'student') {
        const yCheck = validateAndNormalizeStudentYear(year);
        if (!yCheck.valid) return res.status(400).json({ message: yCheck.message });
        user.year = yCheck.value;
      }
    }

    await user.save();

    const updated = await User.findById(user._id)
      .select('-password -resetOtp -resetOtpExpiry')
      .populate('academicYearRef', 'name status')
      .populate('academicClassRef', 'name section department year')
      .populate('assignedClasses', 'name section department year academicYear');

    res.status(200).json({ message: 'User updated successfully', user: updated });
  } catch (error) {
    console.error('Admin Update User Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Activate or deactivate a user account
 * @route   PUT /api/admin/users/:userId/status
 * @access  Private (Admin)
 */
const toggleUserStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidId(userId)) return res.status(400).json({ message: 'Invalid user ID' });

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (user.role === 'admin') {
      return res.status(403).json({ message: 'Cannot deactivate admin account' });
    }

    user.isActive = req.body.isActive !== undefined ? Boolean(req.body.isActive) : !user.isActive;
    await user.save({ validateBeforeSave: false });

    res.status(200).json({
      message: `Account ${user.isActive ? 'activated' : 'deactivated'} successfully`,
      isActive: user.isActive,
    });
  } catch (error) {
    console.error('Toggle User Status Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get detailed profile, assigned groups, and workload for a user
 * @route   GET /api/admin/users/:userId/details
 * @access  Private (Admin)
 */
const getUserDetails = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!isValidId(userId)) return res.status(400).json({ message: 'Invalid user ID' });

    const user = await User.findById(userId)
      .select('-password -resetOtp -resetOtpExpiry')
      .populate('academicYearRef', 'name status')
      .populate('academicClassRef', 'name section department year')
      .populate('assignedClasses', 'name section department year academicYear');

    if (!user) return res.status(404).json({ message: 'User not found' });

    let assignedGroups = [];
    let studentGroup = null;
    let classesAssigned = [];

    if (user.role === 'teacher' || user.role === 'guide') {
      assignedGroups = await Group.find({ guide: user._id })
        .populate('leader', 'name enrollmentNumber')
        .populate('academicYearRef', 'name')
        .sort({ createdAt: -1 });
      if (user.assignedClasses && user.assignedClasses.length > 0) {
        classesAssigned = user.assignedClasses;
      } else if (user.academicClassRef) {
        classesAssigned = [user.academicClassRef];
      }
    } else if (user.role === 'student') {
      studentGroup = await Group.findOne({ members: user._id })
        .populate('leader', 'name enrollmentNumber')
        .populate('guide', 'name email');
    }

    const activeAcceptedCount = assignedGroups.filter((g) => g.guideStatus === 'accepted').length;
    const remainingCapacity =
      user.maxGroupCapacity != null ? Math.max(0, user.maxGroupCapacity - activeAcceptedCount) : null;

    res.status(200).json({
      user,
      workload: {
        currentWorkload: activeAcceptedCount,
        maxGroupCapacity: user.maxGroupCapacity,
        remainingCapacity,
      },
      classesAssigned,
      assignedGroups,
      studentGroup,
    });
  } catch (error) {
    console.error('Get User Details Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get complete aggregated details for a single Group (9-tab GroupDetails page)
 * @route   GET /api/admin/groups/:groupId/full-details
 * @access  Private (Admin)
 */
const getGroupFullDetails = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { academicYearId } = req.query;

    if (!isValidId(groupId)) {
      return res.status(400).json({ message: 'Invalid group ID' });
    }

    const group = await Group.findById(groupId)
      .populate('leader', 'name email enrollmentNumber department year section')
      .populate('members', 'name email enrollmentNumber department year section isActive')
      .populate('guide', 'name email facultyId department expertiseDomains maxGroupCapacity')
      .populate('academicYearRef', 'name status startDate endDate')
      .populate('academicClassRef', 'name section department year');

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (academicYearId) {
      if (!isValidId(academicYearId)) {
        return res.status(400).json({ message: 'Invalid academicYearId' });
      }
      if (!group.academicYearRef || group.academicYearRef._id.toString() !== academicYearId) {
        return res.status(403).json({ message: 'Group does not belong to the selected academic year' });
      }
    }

    const participantIds = Array.from(
      new Set([
        ...(group.leader ? [group.leader._id.toString()] : []),
        ...(group.members || []).map((m) => m._id.toString()),
      ])
    );

    const [progressDoc, meetings, submissions, evaluations] = await Promise.all([
      ProjectProgress.findOne({ group: group._id })
        .populate('updatedBy', 'name')
        .populate('auditHistory.updatedBy', 'name email'),
      Meeting.find({ group: group._id })
        .populate('guide', 'name facultyId')
        .populate('scheduledBy', 'name')
        .populate('createdBy', 'name email role')
        .populate('editHistory.editedBy', 'name email')
        .sort({ meetingNumber: 1, completedDate: 1, createdAt: 1 }),
      Submission.find({ submittedBy: { $in: participantIds } })
        .populate('submittedBy', 'name enrollmentNumber')
        .populate('submittedTo', 'name role')
        .populate('reviewedBy', 'name')
        .sort({ updatedAt: -1 }),
      Evaluation.find({ group: group._id })
        .populate('evaluatedBy', 'name')
        .populate('studentMarks.student', 'name enrollmentNumber')
        .populate('originalSubmission.evaluatedBy', 'name email')
        .populate('originalSubmission.studentMarks.student', 'name enrollmentNumber')
        .populate('auditHistory.updatedBy', 'name email')
        .sort({ evaluationDate: 1 }),
    ]);

    const defaultMilestones = [
      { milestoneId: 1, title: 'Problem Definition', status: 'Pending', remarks: '' },
      { milestoneId: 2, title: 'Requirement Analysis', status: 'Pending', remarks: '' },
      { milestoneId: 3, title: 'System Design / Architecture', status: 'Pending', remarks: '' },
      { milestoneId: 4, title: 'Development / Implementation', status: 'Pending', remarks: '' },
      { milestoneId: 5, title: 'Testing & Documentation', status: 'Pending', remarks: '' },
    ];

    res.status(200).json({
      group,
      progress: progressDoc || {
        group: group._id,
        milestones: defaultMilestones,
        progressPercentage: 0,
        updatedBy: null,
        updatedAt: null,
      },
      meetings,
      submissions,
      evaluations,
    });
  } catch (error) {
    console.error('Get Group Full Details Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Paginated, indexed Admin student search & filter (including Group Status & Students Without Group)
 * @route   GET /api/admin/students
 * @access  Private (Admin)
 */
const getAdminStudents = async (req, res) => {
  try {
    const {
      academicYearId,
      department,
      className,
      year,
      section,
      groupStatus,
      activeOnly,
      search,
      page = 1,
      limit = 20,
    } = req.query;

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * limitNum;

    const filter = { role: 'student' };

    if (academicYearId) {
      if (!isValidId(academicYearId)) return res.status(400).json({ message: 'Invalid academicYearId' });
      filter.academicYearRef = academicYearId;
    }

    if (department && department.trim()) {
      filter.department = normalizeDepartment(department);
    }

    if (className && className.trim()) {
      filter.className = { $regex: new RegExp(`^${className.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
    }

    if (year !== undefined && year !== '') {
      const yCheck = validateAndNormalizeStudentYear(year);
      if (!yCheck.valid) return res.status(400).json({ message: yCheck.message });
      filter.year = { $in: [yCheck.value, String(yCheck.value)] };
    }

    if (section !== undefined && section !== '') {
      const sCheck = validateAndNormalizeSection(section);
      if (!sCheck.valid) return res.status(400).json({ message: sCheck.message });
      filter.section = { $in: [sCheck.value, String(sCheck.value)] };
    }

    if (activeOnly === 'true') {
      filter.isActive = true;
    }

    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { enrollmentNumber: rx }, { email: rx }];
    }

    // Single-query group lookup to avoid N+1 queries
    const groupQuery = academicYearId ? { academicYearRef: academicYearId } : {};
    const groups = await Group.find(groupQuery).select('_id groupName leader members projectStatus projectDetails.title');

    const groupByStudentId = new Map();
    for (const g of groups) {
      const summary = {
        _id: g._id,
        groupName: g.groupName,
        projectTitle: g.projectDetails?.title || '',
        projectStatus: g.projectStatus,
      };
      if (g.leader) groupByStudentId.set(g.leader.toString(), summary);
      for (const m of g.members || []) {
        groupByStudentId.set(m.toString(), summary);
      }
    }

    const groupedIds = Array.from(groupByStudentId.keys());
    if (groupStatus === 'in_group') {
      filter._id = { $in: groupedIds };
    } else if (groupStatus === 'without_group') {
      filter._id = { $nin: groupedIds };
    }

    const [total, students] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('-password -resetOtp -resetOtpExpiry -activationTokenHash -activationTokenExpiry')
        .populate('academicYearRef', 'name status')
        .populate('academicClassRef', 'name section department year')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
    ]);

    const formatted = students.map((s) => {
      const obj = s.toObject();
      const grp = groupByStudentId.get(s._id.toString()) || null;
      return {
        ...obj,
        group: grp,
        groupStatus: grp ? 'In Group' : 'Without Group',
      };
    });

    res.status(200).json({
      students: formatted,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (error) {
    console.error('Get Admin Students Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get full student profile (personal, academic, group, project, guide, progress, meetings, submissions, marks)
 * @route   GET /api/admin/students/:studentId/profile
 * @access  Private (Admin)
 */
const getAdminStudentProfile = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { academicYearId } = req.query;

    if (!isValidId(studentId)) return res.status(400).json({ message: 'Invalid student ID' });

    const student = await User.findById(studentId)
      .select('-password -resetOtp -resetOtpExpiry -activationTokenHash -activationTokenExpiry')
      .populate('academicYearRef', 'name status')
      .populate('academicClassRef', 'name section department year');

    if (!student || student.role !== 'student') {
      return res.status(404).json({ message: 'Student not found' });
    }

    if (academicYearId) {
      if (!isValidId(academicYearId)) return res.status(400).json({ message: 'Invalid academicYearId' });
      if (!student.academicYearRef || student.academicYearRef._id.toString() !== academicYearId) {
        return res.status(403).json({ message: 'Student does not belong to the selected academic year' });
      }
    }

    const group = await Group.findOne({
      $or: [{ leader: student._id }, { members: student._id }],
    })
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber department year section')
      .populate('guide', 'name email facultyId department')
      .populate('academicYearRef', 'name')
      .populate('academicClassRef', 'name section');

    const [progress, meetings, evaluations, submissions] = await Promise.all([
      group ? ProjectProgress.findOne({ group: group._id }) : Promise.resolve(null),
      group ? Meeting.find({ group: group._id }).populate('guide', 'name').sort({ meetingNumber: 1 }) : Promise.resolve([]),
      group ? Evaluation.find({ group: group._id }).populate('evaluatedBy', 'name').sort({ evaluationDate: 1 }) : Promise.resolve([]),
      Submission.find({ submittedBy: student._id }).populate('submittedTo', 'name role').populate('reviewedBy', 'name').sort({ updatedAt: -1 }),
    ]);

    res.status(200).json({
      student,
      group: group || null,
      progress: progress || null,
      meetings,
      submissions,
      evaluations,
    });
  } catch (error) {
    console.error('Get Admin Student Profile Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const MAX_TEACHER_IMPORT_ROWS = 1000;

const extractTeacherRowFields = (rawRow) => {
  const normalized = {};
  for (const [k, v] of Object.entries(rawRow || {})) {
    normalized[String(k).trim().toLowerCase()] = v;
  }
  const facultyIdRaw = normalized['faculty id'] ?? normalized.facultyid ?? normalized['faculty_id'] ?? '';
  const nameRaw = normalized.name ?? normalized['teacher name'] ?? normalized['faculty name'] ?? '';
  const emailRaw = normalized.email ?? normalized['email address'] ?? '';
  const deptRaw = normalized.department ?? normalized.dept ?? '';
  const yearRaw = normalized.year ?? '';
  const sectionRaw = normalized.section ?? '';
  const expertiseRaw = normalized.expertise ?? normalized['expertise domains'] ?? '';

  return {
    facultyId: String(facultyIdRaw || '').trim().toUpperCase(),
    name: normalizeName(String(nameRaw || '')),
    email: normalizeEmail(String(emailRaw || '')),
    department: normalizeDepartment(String(deptRaw || '')),
    year: String(yearRaw ?? '').trim(),
    section: String(sectionRaw ?? '').trim(),
    expertise: parseExpertiseInput(String(expertiseRaw || '')),
  };
};

const validateTeacherImportRows = async (rawRows, academicYearId) => {
  const validRows = [];
  const duplicateRows = [];
  const invalidRows = [];

  const seenEmails = new Set();
  const seenFacultyIds = new Set();

  const parsed = rawRows.map((r, idx) => ({ rowNumber: idx + 2, ...extractTeacherRowFields(r) }));
  const candidateEmails = parsed.map((r) => r.email).filter(Boolean);
  const candidateFacIds = parsed.map((r) => r.facultyId).filter(Boolean);

  const existingEmailSet = new Set();
  const existingFacIdSet = new Set();

  if (candidateEmails.length > 0) {
    const foundByEmail = await User.find({ email: { $in: candidateEmails } }).select('email');
    foundByEmail.forEach((u) => existingEmailSet.add(u.email.toLowerCase()));
  }
  if (candidateFacIds.length > 0) {
    const foundByFac = await User.find({
      facultyId: { $in: candidateFacIds.map((f) => new RegExp(`^${escapeRegex(f)}$`, 'i')) },
    }).select('facultyId');
    foundByFac.forEach((u) => existingFacIdSet.add(String(u.facultyId).toUpperCase()));
  }

  // Preload existing classes in the target academicYear to report Existing vs Will Auto-Create
  const existingClasses = academicYearId
    ? await AcademicClass.find({ academicYear: academicYearId }).select('normalizedDepartment year normalizedSection')
    : [];
  const existingClassKeys = new Set(
    existingClasses.map((c) => `${c.normalizedDepartment}|${c.year}|${c.normalizedSection}`)
  );

  for (const row of parsed) {
    const errors = [];
    if (!row.facultyId) errors.push('Missing Faculty ID');
    else if (/\s/.test(row.facultyId)) errors.push('Faculty ID cannot contain spaces');
    if (!row.name) errors.push('Missing Name');
    if (!row.email) errors.push('Missing Email');
    else if (!/^\S+@\S+\.\S+$/.test(row.email)) errors.push('Invalid Email format');
    if (!row.department) errors.push('Missing Department');

    const yCheck = validateAndNormalizeStudentYear(row.year);
    if (!yCheck.valid) errors.push(yCheck.message);
    const sCheck = validateAndNormalizeSection(row.section);
    if (!sCheck.valid) errors.push(sCheck.message);

    if (errors.length > 0) {
      invalidRows.push({ ...row, reason: errors.join('; ') });
      continue;
    }

    const normYearStr = String(yCheck.value);
    const normSecStr = String(sCheck.value);

    const dupReasons = [];
    if (seenEmails.has(row.email)) dupReasons.push('Duplicate Email in file');
    if (seenFacultyIds.has(row.facultyId)) dupReasons.push('Duplicate Faculty ID in file');
    if (existingEmailSet.has(row.email)) dupReasons.push('Email already exists in system');
    if (existingFacIdSet.has(row.facultyId)) dupReasons.push('Faculty ID already exists in system');

    if (dupReasons.length > 0) {
      duplicateRows.push({ ...row, year: normYearStr, section: normSecStr, reason: dupReasons.join('; ') });
      continue;
    }

    seenEmails.add(row.email);
    seenFacultyIds.add(row.facultyId);

    const classKey = `${row.department.toLowerCase()}|${normYearStr}|${normSecStr.toLowerCase()}`;
    validRows.push({
      ...row,
      year: normYearStr,
      section: normSecStr,
      classStatus: existingClassKeys.has(classKey) ? 'Existing' : 'Will Auto-Create',
    });
  }

  return {
    validRows,
    duplicateRows,
    invalidRows,
    summary: {
      totalRows: parsed.length,
      validCount: validRows.length,
      duplicateCount: duplicateRows.length,
      invalidCount: invalidRows.length,
    },
  };
};

/**
 * @desc    Download Excel (.xlsx) or CSV (.csv) teacher bulk import template
 * @route   GET /api/admin/teachers/template
 * @access  Private (Admin)
 */
const downloadTeacherTemplate = async (req, res) => {
  try {
    const format = (req.query.format || 'xlsx').toLowerCase();
    const rows = [
      {
        'Faculty ID': 'FAC001',
        Name: 'Rahul Sharma',
        Email: 'rahul@gmail.com',
        Department: 'CSE',
        Year: 3,
        Section: 1,
        Expertise: 'Java, DSA',
      },
    ];

    if (format === 'csv') {
      const csv = 'Faculty ID,Name,Email,Department,Year,Section,Expertise\nFAC001,Rahul Sharma,rahul@gmail.com,CSE,3,1,"Java, DSA"\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="CollabX_Teacher_Import_Template.csv"');
      return res.status(200).send(csv);
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 14 }, { wch: 22 }, { wch: 28 }, { wch: 14 }, { wch: 8 }, { wch: 10 }, { wch: 24 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Teachers');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="CollabX_Teacher_Import_Template.xlsx"');
    res.status(200).send(buffer);
  } catch (error) {
    console.error('Download Teacher Template Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Preview Excel/CSV bulk teacher import
 * @route   POST /api/admin/teachers/import/preview
 * @access  Private (Admin)
 */
const previewTeacherBulkImport = async (req, res) => {
  try {
    const ayRes = await resolveAcademicYearForAdmin(req.body.academicYearId);
    if (!ayRes.ok) {
      return res.status(ayRes.status).json({ message: ayRes.message });
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an Excel (.xlsx/.xls) or CSV (.csv) file' });
    }

    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return res.status(400).json({ message: 'Uploaded file contains no worksheets' });
    }

    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheetName], { defval: '' });
    if (!Array.isArray(rawRows) || rawRows.length === 0) {
      return res.status(400).json({ message: 'Uploaded file contains no data rows' });
    }
    if (rawRows.length > MAX_TEACHER_IMPORT_ROWS) {
      return res.status(400).json({ message: `Maximum ${MAX_TEACHER_IMPORT_ROWS} rows allowed per upload` });
    }

    const result = await validateTeacherImportRows(rawRows, ayRes.academicYear._id);
    res.status(200).json({
      academicYear: { _id: ayRes.academicYear._id, name: ayRes.academicYear.name },
      ...result,
    });
  } catch (error) {
    console.error('Preview Teacher Bulk Import Error:', error);
    res.status(500).json({ message: 'Server error parsing uploaded file', error: error.message });
  }
};

/**
 * @desc    Confirm and persist validated teacher rows with automatic AcademicClass creation
 * @route   POST /api/admin/teachers/import/confirm
 * @access  Private (Admin)
 */
const confirmTeacherBulkImport = async (req, res) => {
  try {
    const { academicYearId, rows } = req.body;
    const ayRes = await resolveAcademicYearForAdmin(academicYearId);
    if (!ayRes.ok) {
      return res.status(ayRes.status).json({ message: ayRes.message });
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'No rows provided for import' });
    }
    if (rows.length > MAX_TEACHER_IMPORT_ROWS) {
      return res.status(400).json({ message: `Maximum ${MAX_TEACHER_IMPORT_ROWS} rows allowed per import` });
    }

    const teacherTempPassword = process.env.TEACHER_TEMP_PASSWORD;
    if (!teacherTempPassword) {
      return res.status(500).json({ message: 'TEACHER_TEMP_PASSWORD is not configured on the server' });
    }

    const revalidated = await validateTeacherImportRows(
      rows.map((r) => ({
        'Faculty ID': r.facultyId,
        Name: r.name,
        Email: r.email,
        Department: r.department,
        Year: r.year,
        Section: r.section,
        Expertise: Array.isArray(r.expertise) ? r.expertise.join(', ') : (r.expertise || ''),
      })),
      ayRes.academicYear._id
    );

    const passwordHash = await bcrypt.hash(teacherTempPassword, 10);
    let importedCount = 0;
    let skippedCount = revalidated.duplicateRows.length + revalidated.invalidRows.length;
    let classesCreatedCount = 0;
    let classesReusedCount = 0;
    const runtimeDuplicates = [];
    const failedRows = [];
    const importedTeachers = [];
    const newlyCreatedClassIds = new Set();

    for (const row of revalidated.validRows) {
      try {
        const clsRes = await resolveOrCreateAcademicClass({
          academicYearId: ayRes.academicYear._id,
          department: row.department,
          year: row.year,
          section: row.section,
          actorId: req.user._id,
        });
        if (!clsRes.ok) {
          skippedCount++;
          failedRows.push({ ...row, reason: clsRes.message });
          continue;
        }
        const cls = clsRes.academicClass;
        if (clsRes.created && !newlyCreatedClassIds.has(cls._id.toString())) {
          newlyCreatedClassIds.add(cls._id.toString());
          classesCreatedCount++;
        } else {
          classesReusedCount++;
        }

        const created = await User.collection.insertOne({
          name: row.name,
          email: row.email,
          password: passwordHash,
          role: 'teacher',
          facultyId: row.facultyId,
          department: cls.department,
          className: cls.name,
          year: cls.year,
          section: cls.section,
          academicYearRef: ayRes.academicYear._id,
          academicClassRef: cls._id,
          assignedClasses: [cls._id],
          expertiseDomains: row.expertise || [],
          maxGroupCapacity: null,
          isActive: true,
          isActivated: true,
          mustChangePassword: true,
          tokenVersion: 0,
          phoneNumber: '',
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        importedCount++;
        importedTeachers.push({
          _id: created.insertedId,
          facultyId: row.facultyId,
          name: row.name,
          email: row.email,
          department: cls.department,
          year: cls.year,
          section: cls.section,
          academicClassId: cls._id,
          expertiseDomains: row.expertise || [],
          mustChangePassword: true,
          isActivated: true,
        });
      } catch (err) {
        if (err.code === 11000) {
          skippedCount++;
          runtimeDuplicates.push({ ...row, reason: 'Concurrent duplicate email or Faculty ID' });
        } else {
          skippedCount++;
          failedRows.push({ ...row, reason: err.message || 'Insert failed' });
        }
      }
    }

    res.status(201).json({
      message: `Import complete: ${importedCount} teacher(s) imported`,
      summary: {
        importedCount,
        skippedCount,
        duplicateCount: revalidated.duplicateRows.length + runtimeDuplicates.length,
        invalidCount: revalidated.invalidRows.length,
        failedCount: failedRows.length,
        classesCreatedCount,
        classesReusedCount,
      },
      importedTeachers,
      duplicateRows: [...revalidated.duplicateRows, ...runtimeDuplicates],
      invalidRows: revalidated.invalidRows,
      failedRows,
    });
  } catch (error) {
    console.error('Confirm Teacher Bulk Import Error:', error);
    res.status(500).json({ message: 'Server error during teacher import', error: error.message });
  }
};

// =========================================================================
// PHASE C – CENTRALIZED ADMIN ACADEMIC MANAGEMENT
// =========================================================================

/**
 * @desc    Paginated, searchable, filterable Academic Classes list with live counts
 * @route   GET /api/admin/classes
 * @access  Private (Admin)
 */
const getPaginatedClasses = async (req, res) => {
  try {
    const { academicYearId, department, year, section, isActive, search } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));

    const filter = {};
    if (academicYearId && isValidId(academicYearId)) filter.academicYear = academicYearId;
    if (department && department.trim()) {
      filter.normalizedDepartment = normalizeDepartment(department).toLowerCase();
    }
    if (year && year.trim()) {
      const yCheck = validateAndNormalizeStudentYear(year);
      filter.year = yCheck.valid ? yCheck.value : year.trim();
    }
    if (section && section.trim()) {
      const sCheck = validateAndNormalizeSection(section);
      filter.normalizedSection = (sCheck.valid ? sCheck.value : section.trim()).toLowerCase();
    }
    if (isActive !== undefined && isActive !== '') {
      filter.isActive = isActive === 'true' || isActive === true;
    }
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { department: rx }, { section: rx }, { year: rx }];
    }

    const total = await AcademicClass.countDocuments(filter);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const classes = await AcademicClass.find(filter)
      .populate('academicYear', 'name status')
      .sort({ department: 1, year: 1, section: 1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const enriched = await Promise.all(
      classes.map(async (c) => {
    const [teachersCount, students, groups] = await Promise.all([
          User.countDocuments({
            role: 'teacher',
            isActive: true,
            $or: [{ academicClassRef: c._id }, { assignedClasses: c._id }],
          }),
          User.find({ role: 'student', academicClassRef: c._id, isActive: true }).select('_id').lean(),
          Group.find({ academicClassRef: c._id }).select('_id leader members').lean(),
        ]);

        const groupedIds = new Set();
        groups.forEach((g) => {
          if (g.leader) groupedIds.add(g.leader.toString());
          (g.members || []).forEach((m) => groupedIds.add(m.toString()));
        });
        const studentsWithoutGroupCount = students.filter((s) => !groupedIds.has(s._id.toString())).length;

        return {
          ...c,
          teachersCount,
          studentsCount: students.length,
          groupsCount: groups.length,
          studentsWithoutGroupCount,
        };
      })
    );

    res.status(200).json({ classes: enriched, total, page, totalPages });
  } catch (error) {
    console.error('Get Paginated Classes Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Safe delete of an AcademicClass (blocks if teachers, students, or groups depend on it)
 * @route   DELETE /api/admin/classes/:classId
 * @access  Private (Admin)
 */
const deleteClass = async (req, res) => {
  try {
    const { classId } = req.params;
    if (!isValidId(classId)) {
      return res.status(400).json({ message: 'Invalid class ID' });
    }

    const academicClass = await AcademicClass.findById(classId).populate('academicYear');
    if (!academicClass) {
      return res.status(404).json({ message: 'Class not found' });
    }
    if (academicClass.academicYear?.status === 'Archived') {
      return res.status(403).json({ message: 'Archived academic year is read-only' });
    }

    const [teachersCount, studentsCount, groupsCount] = await Promise.all([
      User.countDocuments({
        role: 'teacher',
        $or: [{ academicClassRef: classId }, { assignedClasses: classId }],
      }),
      User.countDocuments({ role: 'student', academicClassRef: classId }),
      Group.countDocuments({ academicClassRef: classId }),
    ]);

    if (teachersCount > 0 || studentsCount > 0 || groupsCount > 0) {
      return res.status(409).json({
        message:
          'Cannot delete class with dependent records. Reassign or remove teachers, students, and groups first, or deactivate the class instead.',
        dependencies: { teachersCount, studentsCount, groupsCount },
      });
    }

    await AcademicClass.findByIdAndDelete(classId);
    res.status(200).json({ message: 'Academic class deleted successfully', deletedClassId: classId });
  } catch (error) {
    console.error('Delete Class Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Assign or remove a Teacher from an AcademicClass without deleting the Teacher account
 * @route   PUT /api/admin/classes/:classId/teachers
 * @access  Private (Admin)
 */
const assignOrRemoveClassTeacher = async (req, res) => {
  try {
    const { classId } = req.params;
    const { teacherId, action } = req.body;

    if (!isValidId(classId) || !isValidId(teacherId)) {
      return res.status(400).json({ message: 'Invalid class ID or teacher ID' });
    }
    if (!['assign', 'remove'].includes(action)) {
      return res.status(400).json({ message: 'Action must be "assign" or "remove"' });
    }

    const [academicClass, teacher] = await Promise.all([
      AcademicClass.findById(classId).populate('academicYear'),
      User.findById(teacherId),
    ]);
    if (!academicClass) return res.status(404).json({ message: 'Class not found' });
    if (!teacher || teacher.role !== 'teacher') {
      return res.status(404).json({ message: 'Teacher not found' });
    }
    if (academicClass.academicYear?.status === 'Archived') {
      return res.status(403).json({ message: 'Archived academic year is read-only' });
    }

    const currentAssigned = (teacher.assignedClasses || []).map((id) => id.toString());

    if (action === 'assign') {
      if (academicClass.classTeacher && academicClass.classTeacher.toString() !== teacherId) {
        return res.status(409).json({
          message: 'This class already has a designated class teacher. Remove the current class teacher before assigning another.',
        });
      }
      academicClass.classTeacher = teacher._id;
      await academicClass.save();

      if (!currentAssigned.includes(classId)) {
        teacher.assignedClasses = [...(teacher.assignedClasses || []), academicClass._id];
      }
      if (!teacher.academicClassRef) {
        teacher.academicClassRef = academicClass._id;
        teacher.academicYearRef = teacher.academicYearRef || academicClass.academicYear._id;
        teacher.className = academicClass.name;
        teacher.section = academicClass.section;
        teacher.year = academicClass.year;
        teacher.department = teacher.department || academicClass.department;
      }
    } else {
      if (academicClass.classTeacher && academicClass.classTeacher.toString() === teacherId) {
        academicClass.classTeacher = null;
        await academicClass.save();
      }
      teacher.assignedClasses = (teacher.assignedClasses || []).filter(
        (id) => id.toString() !== classId
      );
      if (teacher.academicClassRef && teacher.academicClassRef.toString() === classId) {
        const nextId = teacher.assignedClasses[0] || null;
        teacher.academicClassRef = nextId;
        if (nextId) {
          const nextCls = await AcademicClass.findById(nextId).lean();
          if (nextCls) {
            teacher.className = nextCls.name;
            teacher.section = nextCls.section;
            teacher.year = nextCls.year;
          }
        }
      }
    }

    await teacher.save();
    res.status(200).json({
      message: action === 'assign' ? 'Teacher assigned to class' : 'Teacher removed from class',
      teacher: {
        _id: teacher._id,
        name: teacher.name,
        email: teacher.email,
        isGuide: teacher.isGuide,
        assignedClasses: teacher.assignedClasses,
        academicClassRef: teacher.academicClassRef,
      },
    });
  } catch (error) {
    console.error('Assign/Remove Class Teacher Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Safely transfer a Student to another active AcademicClass
 * @route   PUT /api/admin/students/:studentId/transfer-class
 * @access  Private (Admin)
 */
const transferStudentClass = async (req, res) => {
  try {
    const { studentId } = req.params;
    const { targetClassId } = req.body;

    if (!isValidId(studentId) || !isValidId(targetClassId)) {
      return res.status(400).json({ message: 'Invalid student ID or target class ID' });
    }

    const [student, targetClass] = await Promise.all([
      User.findById(studentId),
      AcademicClass.findById(targetClassId).populate('academicYear'),
    ]);
    if (!student || student.role !== 'student') {
      return res.status(404).json({ message: 'Student not found' });
    }
    if (!targetClass || !targetClass.isActive) {
      return res.status(404).json({ message: 'Target class not found or inactive' });
    }
    if (targetClass.academicYear?.status === 'Archived') {
      return res.status(403).json({ message: 'Cannot transfer student into an archived academic year' });
    }

    // Prevent orphaned cross-class group membership
    const activeGroup = await Group.findOne({
      $or: [{ members: student._id }, { leader: student._id }],
    }).lean();
    if (
      activeGroup &&
      activeGroup.academicClassRef &&
      activeGroup.academicClassRef.toString() !== targetClassId
    ) {
      return res.status(409).json({
        message: `Student belongs to group "${activeGroup.groupName}" in another class. Remove them from that group before transferring classes.`,
      });
    }

    student.academicClassRef = targetClass._id;
    student.academicYearRef = targetClass.academicYear._id;
    student.department = targetClass.department || student.department;
    student.year = targetClass.year || student.year;
    student.section = targetClass.section || student.section;
    student.className = targetClass.name;

    await student.save();
    res.status(200).json({
      message: `Student transferred to ${targetClass.name} successfully`,
      student: {
        _id: student._id,
        name: student.name,
        enrollmentNumber: student.enrollmentNumber,
        academicClassRef: student.academicClassRef,
        academicYearRef: student.academicYearRef,
        department: student.department,
        year: student.year,
        section: student.section,
      },
    });
  } catch (error) {
    console.error('Transfer Student Class Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin progress monitoring across academic years, classes, departments, and guides
 * @route   GET /api/admin/progress
 * @access  Private (Admin)
 */
const getAdminProgressOverview = async (req, res) => {
  try {
    const { academicYearId, classId, department, guideId, status, search } = req.query;
    const groupFilter = {};

    if (academicYearId && isValidId(academicYearId)) groupFilter.academicYearRef = academicYearId;
    if (classId && isValidId(classId)) groupFilter.academicClassRef = classId;
    if (department && department.trim()) {
      groupFilter.department = new RegExp(`^${department.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    }
    if (guideId && isValidId(guideId)) groupFilter.guide = guideId;
    if (status && status.trim()) groupFilter['projectDetails.approvalStatus'] = status.trim();
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      groupFilter.$or = [{ groupName: rx }, { 'projectDetails.title': rx }];
    }

    const groups = await Group.find(groupFilter)
      .populate('leader', 'name enrollmentNumber')
      .populate('members', 'name enrollmentNumber')
      .populate('guide', 'name email')
      .populate('academicClassRef', 'name department year section')
      .populate('academicYearRef', 'name')
      .sort({ updatedAt: -1 })
      .lean();

    const groupIds = groups.map((g) => g._id);
    const progresses = groupIds.length > 0
      ? await ProjectProgress.find({ group: { $in: groupIds } })
          .populate('updatedBy', 'name role')
          .lean()
      : [];

    const progressMap = new Map(progresses.map((p) => [p.group.toString(), p]));

    const items = groups.map((g) => {
      const p = progressMap.get(g._id.toString()) || null;
      return {
        groupId: g._id,
        groupName: g.groupName,
        projectTitle: g.projectDetails?.title || 'Not submitted',
        projectStatus: g.projectDetails?.approvalStatus || 'pending',
        academicYear: g.academicYearRef?.name || 'N/A',
        academicClass: g.academicClassRef || null,
        department: g.department || g.academicClassRef?.department || 'N/A',
        guide: g.guide || null,
        leader: g.leader || null,
        memberCount: (g.members || []).length,
        hasStoredProgress: Boolean(p),
        completionPercentage: p ? p.progressPercentage : null,
        currentPhase: p?.currentPhase || null,
        milestones: p ? p.milestones : [],
        history: p?.history || [],
        lastUpdatedAt: p ? p.updatedAt : null,
        updatedBy: p?.updatedBy || null,
      };
    });

    res.status(200).json({ progressList: items, total: items.length });
  } catch (error) {
    console.error('Get Admin Progress Overview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Admin submissions monitoring across classes, groups, and statuses
 * @route   GET /api/admin/submissions
 * @access  Private (Admin)
 */
const getAdminSubmissionsOverview = async (req, res) => {
  try {
    const { academicYearId, classId, groupId, status, search } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 25));

    const subFilter = {};
    if (groupId && isValidId(groupId)) {
      const grp = await Group.findById(groupId).select('leader members').lean();
      const memberIds = grp ? [grp.leader, ...(grp.members || [])].filter(Boolean) : [];
      subFilter.submittedBy = { $in: memberIds };
    } else if (academicYearId || classId) {
      const stuQuery = { role: 'student' };
      if (academicYearId && isValidId(academicYearId)) stuQuery.academicYearRef = academicYearId;
      if (classId && isValidId(classId)) stuQuery.academicClassRef = classId;
      const matchingStudentIds = await User.find(stuQuery).distinct('_id');
      subFilter.submittedBy = { $in: matchingStudentIds };
    }

    if (status && status.trim()) subFilter.status = status.trim();
    if (search && search.trim()) {
      const rx = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      subFilter.$or = [{ title: rx }, { description: rx }, { fileName: rx }];
    }

    const total = await Submission.countDocuments(subFilter);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const submissions = await Submission.find(subFilter)
      .populate({
        path: 'submittedBy',
        select: 'name enrollmentNumber email academicClassRef academicYearRef',
        populate: [
          { path: 'academicClassRef', select: 'name department year section' },
          { path: 'academicYearRef', select: 'name' },
        ],
      })
      .populate('submittedTo', 'name email role')
      .sort({ updatedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    res.status(200).json({ submissions, total, page, totalPages });
  } catch (error) {
    console.error('Get Admin Submissions Overview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Safe delete of an AcademicYear (blocks if classes, users, groups, or allocation reports depend on it)
 * @route   DELETE /api/admin/academic-years/:id
 * @access  Private (Admin)
 */
const deleteAcademicYear = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) {
      return res.status(400).json({ message: 'Invalid academic year ID' });
    }

    const academicYear = await AcademicYear.findById(id);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic year not found' });
    }

    const [classesCount, usersCount, groupsCount, reportsCount] = await Promise.all([
      AcademicClass.countDocuments({ academicYear: id }),
      User.countDocuments({ academicYearRef: id }),
      Group.countDocuments({ academicYearRef: id }),
      GuideAllocationReport.countDocuments({ academicYear: id }),
    ]);

    if (classesCount > 0 || usersCount > 0 || groupsCount > 0 || reportsCount > 0) {
      return res.status(409).json({
        message:
          'Cannot delete Academic Session with dependent records. Remove dependent classes, users, groups, or allocation reports first, or mark the session Completed.',
        dependencies: { classesCount, usersCount, groupsCount, reportsCount },
      });
    }

    await AcademicYear.findByIdAndDelete(id);
    res.status(200).json({ message: `Academic Session '${academicYear.name}' deleted successfully` });
  } catch (error) {
    console.error('Delete Academic Year Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

// In-process lock to prevent concurrent permanent deletion of the same session
const deletingAcademicYearLocks = new Set();

const collectSessionDeletionPlan = async (yearId) => {
  const yearIdStr = yearId.toString();
  const classes = await AcademicClass.find({ academicYear: yearId }).select('_id').lean();
  const classIds = classes.map((c) => c._id);
  const classIdStrs = new Set(classIds.map((id) => id.toString()));

  const groups = await Group.find({
    $or: [
      { academicYearRef: yearId },
      ...(classIds.length > 0 ? [{ academicClassRef: { $in: classIds } }] : []),
    ],
  })
    .select('_id')
    .lean();
  const groupIds = groups.map((g) => g._id);

  // Inspect all Users associated with this session or its classes
  const candidateUsers = await User.find({
    $or: [
      { academicYearRef: yearId },
      ...(classIds.length > 0
        ? [{ academicClassRef: { $in: classIds } }, { assignedClasses: { $in: classIds } }]
        : []),
    ],
  })
    .select('_id role academicYearRef academicClassRef assignedClasses')
    .lean();

  const exclusiveStudentIds = [];
  const exclusiveTeacherIds = [];
  const sharedUserIdsToClean = [];

  for (const u of candidateUsers) {
    if (u.role === 'admin') {
      sharedUserIdsToClean.push(u._id);
      continue;
    }

    const otherYearRef = u.academicYearRef && u.academicYearRef.toString() !== yearIdStr;
    const remainingAssignedClasses = (u.assignedClasses || []).filter(
      (cid) => cid && !classIdStrs.has(cid.toString())
    );
    const otherClassRef =
      u.academicClassRef && !classIdStrs.has(u.academicClassRef.toString());

    const otherGroupsCount = await Group.countDocuments({
      ...(groupIds.length > 0 ? { _id: { $nin: groupIds } } : {}),
      $or: [{ leader: u._id }, { members: u._id }, { guide: u._id }],
    });

    let otherClassTeacherCount = 0;
    if (u.role === 'teacher' || u.role === 'guide') {
      otherClassTeacherCount = await AcademicClass.countDocuments({
        academicYear: { $ne: yearId },
        classTeacher: u._id,
      });
    }

    const isSharedWithOtherSession =
      otherYearRef ||
      remainingAssignedClasses.length > 0 ||
      otherClassRef ||
      otherGroupsCount > 0 ||
      otherClassTeacherCount > 0;

    if (isSharedWithOtherSession) {
      sharedUserIdsToClean.push(u._id);
    } else if (u.role === 'student') {
      exclusiveStudentIds.push(u._id);
    } else {
      exclusiveTeacherIds.push(u._id);
    }
  }

  const exclusiveUserIds = [...exclusiveStudentIds, ...exclusiveTeacherIds];

  const [
    meetings,
    evaluationsCount,
    progressCount,
    chatMessagesCount,
    submissions,
    reports,
    schedules,
    announcements,
  ] = await Promise.all([
    groupIds.length > 0 ? Meeting.find({ group: { $in: groupIds } }).select('_id').lean() : [],
    groupIds.length > 0 ? Evaluation.countDocuments({ group: { $in: groupIds } }) : 0,
    groupIds.length > 0 ? ProjectProgress.countDocuments({ group: { $in: groupIds } }) : 0,
    groupIds.length > 0 ? ChatMessage.countDocuments({ group: { $in: groupIds } }) : 0,
    exclusiveStudentIds.length > 0
      ? Submission.find({ submittedBy: { $in: exclusiveStudentIds } }).select('_id fileUrl versions').lean()
      : [],
    GuideAllocationReport.find({ academicYear: yearId }).select('_id fileName').lean(),
    PresentationSchedule.find({ academicYearRef: yearId }).select('_id').lean(),
    Announcement.find({
      $or: [
        { targetAcademicYear: yearId },
        ...(classIds.length > 0 ? [{ targetClassRef: { $in: classIds } }] : []),
        ...(groupIds.length > 0 ? [{ targetGroups: { $in: groupIds } }] : []),
      ],
    })
      .select('_id targetAcademicYear targetClassRef targetGroups attachments')
      .lean(),
  ]);

  const meetingIds = meetings.map((m) => m._id);
  const reportIds = reports.map((r) => r._id);
  const scheduleIds = schedules.map((s) => s._id);
  const submissionIds = submissions.map((s) => s._id);

  // Only delete announcements exclusively targeting this session/classes/groups; otherwise just pull groupIds
  const exclusiveAnnouncementIds = [];
  const partialAnnouncementIds = [];
  const groupIdStrSet = new Set(groupIds.map((g) => g.toString()));
  for (const a of announcements) {
    const isSessionOrClass =
      (a.targetAcademicYear && a.targetAcademicYear.toString() === yearIdStr) ||
      (a.targetClassRef && classIdStrs.has(a.targetClassRef.toString()));
    const remainingGroups = (a.targetGroups || []).filter((g) => !groupIdStrSet.has(g.toString()));
    if (isSessionOrClass || remainingGroups.length === 0) {
      exclusiveAnnouncementIds.push(a._id);
    } else {
      partialAnnouncementIds.push(a._id);
    }
  }

  const relatedEntityIds = [...groupIds, ...meetingIds, ...reportIds, ...scheduleIds];
  const notificationsCount =
    relatedEntityIds.length > 0 || exclusiveUserIds.length > 0
      ? await Notification.countDocuments({
          $or: [
            ...(relatedEntityIds.length > 0 ? [{ relatedEntity: { $in: relatedEntityIds } }] : []),
            ...(exclusiveUserIds.length > 0 ? [{ recipient: { $in: exclusiveUserIds } }] : []),
          ],
        })
      : 0;

  return {
    classIds,
    groupIds,
    exclusiveStudentIds,
    exclusiveTeacherIds,
    exclusiveUserIds,
    sharedUserIdsToClean,
    meetingIds,
    submissionIds,
    submissions,
    reportIds,
    scheduleIds,
    exclusiveAnnouncementIds,
    partialAnnouncementIds,
    announcements: announcements.filter((a) =>
      exclusiveAnnouncementIds.some((id) => id.toString() === a._id.toString())
    ),
    relatedEntityIds,
    counts: {
      classes: classIds.length,
      students: exclusiveStudentIds.length,
      teachers: exclusiveTeacherIds.length,
      sharedUsersPreserved: sharedUserIdsToClean.length,
      groups: groupIds.length,
      meetings: meetingIds.length,
      submissions: submissionIds.length,
      progressRecords: progressCount,
      evaluations: evaluationsCount,
      chatMessages: chatMessagesCount,
      allocationReports: reportIds.length,
      presentationSchedules: scheduleIds.length,
      announcements: exclusiveAnnouncementIds.length,
      notifications: notificationsCount,
    },
  };
};

/**
 * @desc    Preview counts of all records that will be permanently deleted with an Academic Session
 * @route   GET /api/admin/academic-years/:id/delete-preview
 * @access  Private (Admin)
 */
const getAcademicYearDeletePreview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!isValidId(id)) return res.status(400).json({ message: 'Invalid academic year ID' });

    const academicYear = await AcademicYear.findById(id).lean();
    if (!academicYear) return res.status(404).json({ message: 'Academic Session not found' });

    const plan = await collectSessionDeletionPlan(academicYear._id);
    res.status(200).json({
      academicYear: { _id: academicYear._id, name: academicYear.name, status: academicYear.status },
      counts: plan.counts,
    });
  } catch (error) {
    console.error('Get Academic Year Delete Preview Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Permanently delete an Academic Session and all records exclusively belonging to it
 *          while preserving shared Users, other Academic Sessions, and global Project Ideas.
 * @route   DELETE /api/admin/academic-years/:id/permanent
 * @access  Private (Admin)
 */
const deleteAcademicYearPermanently = async (req, res) => {
  const { id } = req.params;
  if (!isValidId(id)) return res.status(400).json({ message: 'Invalid academic year ID' });

  const lockKey = id.toString();
  if (deletingAcademicYearLocks.has(lockKey)) {
    return res.status(409).json({ message: 'Deletion is already in progress for this Academic Session' });
  }
  deletingAcademicYearLocks.add(lockKey);

  try {
    const academicYear = await AcademicYear.findById(id);
    if (!academicYear) {
      return res.status(404).json({ message: 'Academic Session not found' });
    }

    const expectedConfirm = `DELETE ${academicYear.name}`;
    const providedConfirm = String(req.body?.confirmationText || '').trim();
    if (providedConfirm !== expectedConfirm) {
      return res.status(400).json({
        message: `Confirmation text must match "${expectedConfirm}" exactly`,
      });
    }

    const plan = await collectSessionDeletionPlan(academicYear._id);
    const classIdStrSet = new Set(plan.classIds.map((c) => c.toString()));

    const executeDeletes = async (sessionOpt = undefined) => {
      const opt = sessionOpt ? { session: sessionOpt } : {};

      if (plan.relatedEntityIds.length > 0 || plan.exclusiveUserIds.length > 0) {
        await Notification.deleteMany(
          {
            $or: [
              ...(plan.relatedEntityIds.length > 0 ? [{ relatedEntity: { $in: plan.relatedEntityIds } }] : []),
              ...(plan.exclusiveUserIds.length > 0 ? [{ recipient: { $in: plan.exclusiveUserIds } }] : []),
            ],
          },
          opt
        );
      }

      if (plan.groupIds.length > 0) {
        await Promise.all([
          Meeting.deleteMany({ group: { $in: plan.groupIds } }, opt),
          Evaluation.deleteMany({ group: { $in: plan.groupIds } }, opt),
          ProjectProgress.deleteMany({ group: { $in: plan.groupIds } }, opt),
          ChatMessage.deleteMany({ group: { $in: plan.groupIds } }, opt),
        ]);
      }

      if (plan.submissionIds.length > 0) {
        await Submission.deleteMany({ _id: { $in: plan.submissionIds } }, opt);
      }
      if (plan.reportIds.length > 0) {
        await GuideAllocationReport.deleteMany({ _id: { $in: plan.reportIds } }, opt);
      }
      if (plan.scheduleIds.length > 0) {
        await PresentationSchedule.deleteMany({ _id: { $in: plan.scheduleIds } }, opt);
      }
      if (plan.exclusiveAnnouncementIds.length > 0) {
        await Announcement.deleteMany({ _id: { $in: plan.exclusiveAnnouncementIds } }, opt);
      }
      if (plan.partialAnnouncementIds.length > 0 && plan.groupIds.length > 0) {
        await Announcement.updateMany(
          { _id: { $in: plan.partialAnnouncementIds } },
          { $pull: { targetGroups: { $in: plan.groupIds } } },
          opt
        );
      }

      if (plan.groupIds.length > 0) {
        await Group.deleteMany({ _id: { $in: plan.groupIds } }, opt);
      }
      if (plan.exclusiveUserIds.length > 0) {
        await User.deleteMany({ _id: { $in: plan.exclusiveUserIds } }, opt);
      }

      // Clean session-specific references on preserved shared users without deleting their accounts
      for (const sharedUid of plan.sharedUserIdsToClean) {
        const u = await User.findById(sharedUid, null, opt);
        if (!u) continue;
        u.assignedClasses = (u.assignedClasses || []).filter((cid) => !classIdStrSet.has(cid.toString()));
        if (u.academicClassRef && classIdStrSet.has(u.academicClassRef.toString())) {
          u.academicClassRef = u.assignedClasses[0] || null;
        }
        if (u.academicYearRef && u.academicYearRef.toString() === academicYear._id.toString()) {
          u.academicYearRef = null;
        }
        await u.save(opt);
      }

      if (plan.classIds.length > 0) {
        await AcademicClass.deleteMany({ _id: { $in: plan.classIds } }, opt);
      }

      await AcademicYear.findByIdAndDelete(academicYear._id, opt);
    };

    // Attempt MongoDB transaction first; fall back safely on standalone MongoDB instances
    let usedTransaction = false;
    const dbSession = await mongoose.startSession();
    try {
      await dbSession.withTransaction(async () => {
        await executeDeletes(dbSession);
      });
      usedTransaction = true;
    } catch (txErr) {
      const msg = String(txErr?.message || '');
      const isStandaloneErr =
        txErr?.code === 20 ||
        msg.includes('Transaction numbers are only allowed on a replica set') ||
        msg.includes('does not support retryable writes');
      if (!isStandaloneErr) {
        throw txErr;
      }
      await executeDeletes(undefined);
    } finally {
      await dbSession.endSession();
    }

    // Best-effort cleanup of local uploaded files exclusively associated with deleted records
    let cleanedLocalFiles = 0;
    const uploadsRoot = path.resolve(__dirname, '..', 'uploads');
    const tryUnlinkLocalFile = async (relOrUrl, checkRemaining) => {
      if (!relOrUrl || typeof relOrUrl !== 'string') return;
      if (/^https?:\/\//i.test(relOrUrl)) return; // External URL (e.g. ImageKit)
      const normalized = relOrUrl.replace(/^\/+/, '');
      if (!normalized.startsWith('uploads')) return;
      const absPath = path.resolve(__dirname, '..', normalized);
      if (!absPath.startsWith(uploadsRoot)) return;
      if (await checkRemaining(relOrUrl)) return;
      if (fs.existsSync(absPath)) {
        fs.unlinkSync(absPath);
        cleanedLocalFiles++;
      }
    };

    for (const sub of plan.submissions) {
      const urls = [sub.fileUrl, ...(sub.versions || []).map((v) => v.fileUrl)].filter(Boolean);
      for (const u of urls) {
        await tryUnlinkLocalFile(u, async (val) =>
          Boolean(await Submission.exists({ $or: [{ fileUrl: val }, { 'versions.fileUrl': val }] }))
        );
      }
    }
    for (const ann of plan.announcements) {
      for (const att of ann.attachments || []) {
        await tryUnlinkLocalFile(att.filePath, async (val) =>
          Boolean(await Announcement.exists({ 'attachments.filePath': val }))
        );
      }
    }

    res.status(200).json({
      message: `Academic Session '${academicYear.name}' and all exclusive data permanently deleted.`,
      usedTransaction,
      deletedSession: academicYear.name,
      summary: {
        ...plan.counts,
        cleanedLocalFiles,
      },
    });
  } catch (error) {
    console.error('Permanent Delete Academic Year Error:', error);
    res.status(500).json({ message: 'Permanent deletion failed without completing', error: error.message });
  } finally {
    deletingAcademicYearLocks.delete(lockKey);
  }
};

module.exports = {
  getDashboardStats,
  getAcademicYears,
  createAcademicYear,
  updateAcademicYear,
  deleteAcademicYear,
  getAcademicYearDeletePreview,
  deleteAcademicYearPermanently,
  getAcademicYearOverview,
  getClassesByYear,
  getPaginatedClasses,
  createClass,
  updateClass,
  deleteClass,
  getClassOverview,
  assignOrRemoveClassTeacher,
  transferStudentClass,
  getAdminProgressOverview,
  getAdminSubmissionsOverview,
  getGroupFullDetails,
  getUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  getUserDetails,
  getAdminStudents,
  getAdminStudentProfile,
  downloadTeacherTemplate,
  previewTeacherBulkImport,
  confirmTeacherBulkImport,
};
