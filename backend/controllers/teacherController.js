/**
 * teacherController.js - Teacher Class & Student Management (Manual + Bulk Import)
 * Enforces strict backend class ownership and derives all academic fields
 * from the verified AcademicClass + AcademicYear records.
 */

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const XLSX = require('xlsx');
const User = require('../models/User');
const AcademicClass = require('../models/AcademicClass');
const AcademicYear = require('../models/AcademicYear');
const { sendEmail } = require('../utils/emailService');
const {
  normalizeName,
  normalizeEmail,
  normalizeEnrollment,
  isValidEnrollmentFormat,
  normalizeDepartment,
  validateAndNormalizeSection,
  validateAndNormalizeStudentYear,
} = require('../utils/normalizers');

const MAX_IMPORT_ROWS = 1000;
const ACTIVATION_TTL_MS = 48 * 60 * 60 * 1000; // 48 hours

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const getAuthorizedClassIds = (user) => {
  const ids = new Set();
  if (user.academicClassRef) ids.add(user.academicClassRef.toString());
  if (Array.isArray(user.assignedClasses)) {
    for (const cid of user.assignedClasses) {
      if (cid) ids.add(cid.toString());
    }
  }
  return Array.from(ids);
};

/**
 * Verify teacher owns academicClassId and derive canonical student academic fields.
 */
const verifyTeacherOwnsClass = async (user, academicClassId) => {
  if (!academicClassId || !isValidId(academicClassId)) {
    return { ok: false, status: 400, message: 'Valid academicClassId is required' };
  }

  const authorizedIds = getAuthorizedClassIds(user);
  if (!authorizedIds.includes(academicClassId.toString())) {
    return { ok: false, status: 403, message: 'Access denied: You are not assigned to this class' };
  }

  const cls = await AcademicClass.findById(academicClassId).populate('academicYear');
  if (!cls) {
    return { ok: false, status: 404, message: 'Assigned class not found' };
  }
  if (!cls.academicYear) {
    return { ok: false, status: 400, message: 'Class is not linked to an Academic Year' };
  }
  if (cls.academicYear.status === 'Archived') {
    return { ok: false, status: 403, message: 'Cannot add students to an Archived academic year' };
  }

  const department = normalizeDepartment(cls.department || cls.name || '');
  const secCheck = cls.section !== undefined && cls.section !== '' ? validateAndNormalizeSection(cls.section) : { valid: false };
  const yrCheck = cls.year !== undefined && cls.year !== '' ? validateAndNormalizeStudentYear(cls.year) : { valid: false };

  return {
    ok: true,
    cls,
    derived: {
      department: department || cls.name,
      className: cls.name,
      section: secCheck.valid ? secCheck.value : cls.section,
      year: yrCheck.valid ? yrCheck.value : cls.year,
      academicYear: cls.academicYear.name,
      academicYearRef: cls.academicYear._id,
      academicClassRef: cls._id,
    },
  };
};

const buildActivationPayload = () => {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expiry = new Date(Date.now() + ACTIVATION_TTL_MS);
  return { rawToken, tokenHash, expiry };
};

const sendActivationEmail = async (student, rawToken, derived) => {
  const baseUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
  const activationLink = `${baseUrl}/activate-account?token=${rawToken}`;
  await sendEmail({
    to: student.email,
    subject: 'Activate Your CollabX Student Account',
    html: `
      <h2>Welcome to CollabX, ${student.name}</h2>
      <p>Your teacher has registered you for <strong>${derived.className}${derived.section ? ` (Section ${derived.section})` : ''}</strong> (${derived.academicYear}).</p>
      <p>Click the single-use link below within 48 hours to set your password and activate your account:</p>
      <p><a href="${activationLink}">${activationLink}</a></p>
      <p>Enrollment Number: <strong>${student.enrollmentNumber}</strong></p>
    `,
  });
};

/**
 * @desc    Get teacher's authorized classes and optionally students in a selected class
 * @route   GET /api/teacher/classes
 * @access  Private (Teacher)
 */
const getTeacherClasses = async (req, res) => {
  try {
    const authorizedIds = getAuthorizedClassIds(req.user);
    const classes = authorizedIds.length > 0
      ? await AcademicClass.find({ _id: { $in: authorizedIds } })
          .populate('academicYear', 'name status')
          .sort({ name: 1, section: 1 })
      : [];

    let students = [];
    const { academicClassId } = req.query;
    if (academicClassId) {
      const check = await verifyTeacherOwnsClass(req.user, academicClassId);
      if (!check.ok) {
        return res.status(check.status).json({ message: check.message });
      }
      students = await User.find({
        role: 'student',
        academicClassRef: academicClassId,
      })
        .select('name email enrollmentNumber department className year section isActive isActivated createdAt')
        .sort({ createdAt: -1 });
    }

    res.status(200).json({ classes, students });
  } catch (error) {
    console.error('Get Teacher Classes Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Download Excel (.xlsx) or CSV (.csv) student import template
 * @route   GET /api/teacher/students/template
 * @access  Private (Teacher)
 */
/**
 * Resolve AcademicYear safely for a Teacher (explicit academicYearId, single year from assigned classes, or single Active year).
 */
const resolveAcademicYearForTeacher = async (user, academicYearId) => {
  if (academicYearId) {
    if (!isValidId(academicYearId)) {
      return { ok: false, status: 400, message: 'Invalid academicYearId' };
    }
    const ay = await AcademicYear.findById(academicYearId);
    if (!ay) return { ok: false, status: 404, message: 'Academic year not found' };
    if (ay.status === 'Archived') {
      return { ok: false, status: 403, message: 'Cannot register students into an Archived academic year' };
    }
    return { ok: true, academicYear: ay };
  }

  const authorizedIds = getAuthorizedClassIds(user);
  if (authorizedIds.length > 0) {
    const clsList = await AcademicClass.find({ _id: { $in: authorizedIds } }).populate('academicYear');
    const yearMap = new Map();
    for (const c of clsList) {
      if (c.academicYear && c.academicYear.status !== 'Archived') {
        yearMap.set(c.academicYear._id.toString(), c.academicYear);
      }
    }
    if (yearMap.size === 1) {
      return { ok: true, academicYear: Array.from(yearMap.values())[0] };
    }
    if (yearMap.size > 1) {
      return { ok: false, status: 400, message: 'Multiple academic years in your assigned classes. Please select an Academic Year explicitly.' };
    }
  }

  const activeYears = await AcademicYear.find({ status: 'Active' });
  if (activeYears.length === 1) {
    return { ok: true, academicYear: activeYears[0] };
  }
  if (activeYears.length === 0) {
    return { ok: false, status: 400, message: 'No active academic year found. Please select an Academic Year.' };
  }
  return { ok: false, status: 400, message: 'Multiple active academic years found. Please select an Academic Year explicitly.' };
};

/**
 * Check if (department, year, section) matches the Teacher's authorized scope for auto-creating a missing AcademicClass.
 */
const isWithinTeacherAuthorizedScope = async (user, dept, yearStr, secStr) => {
  const normDept = dept.toLowerCase();
  const normSec = secStr.toLowerCase();

  // Check legacy teacher profile fields (e.g. department/className + section + optional year)
  const userDept = normalizeDepartment(user.department || user.className || '');
  const userSec = user.section !== undefined && user.section !== null && user.section !== '' ? String(user.section).trim().toLowerCase() : '';
  const userYr = user.year !== undefined && user.year !== null && user.year !== '' ? String(user.year).trim() : '';

  if (userDept && userDept.toLowerCase() === normDept && userSec && userSec === normSec) {
    if (!userYr || userYr === yearStr) {
      return true;
    }
  }

  // Also check if Teacher has an existing assigned class matching (dept, year, section)
  const authorizedIds = getAuthorizedClassIds(user);
  if (authorizedIds.length > 0) {
    const yearCandidates = Number.isInteger(Number(yearStr)) ? [yearStr, Number(yearStr)] : [yearStr];
    const matched = await AcademicClass.findOne({
      _id: { $in: authorizedIds },
      normalizedDepartment: normDept,
      year: { $in: yearCandidates },
      normalizedSection: normSec,
    });
    if (matched) return true;
  }

  return false;
};

/**
 * Resolve & authorize Teacher's target class either by academicClassId or by (department, year, section, academicYearId).
 * Reuses existing AcademicClass if authorized; creates missing AcademicClass only if within Teacher's authorized scope.
 */
const resolveAndAuthorizeTeacherClass = async (user, { academicClassId, academicYearId, department, year, section }) => {
  const hasDYS = Boolean(department || (year !== undefined && year !== '') || (section !== undefined && section !== ''));

  if (academicClassId && !hasDYS) {
    const check = await verifyTeacherOwnsClass(user, academicClassId);
    if (!check.ok) return check;
    return { ...check, classCreated: false };
  }

  if (hasDYS) {
    const dept = normalizeDepartment(department);
    if (!dept) return { ok: false, status: 400, message: 'Department is required' };
    const yCheck = validateAndNormalizeStudentYear(year);
    if (!yCheck.valid) return { ok: false, status: 400, message: yCheck.message };
    const sCheck = validateAndNormalizeSection(section);
    if (!sCheck.valid) return { ok: false, status: 400, message: sCheck.message };

    const yearStr = String(yCheck.value);
    const secStr = String(sCheck.value);
    const normDept = dept.toLowerCase();
    const normSec = secStr.toLowerCase();

    if (academicClassId) {
      const check = await verifyTeacherOwnsClass(user, academicClassId);
      if (!check.ok) return check;
      if (
        String(check.derived.department).toLowerCase() !== normDept ||
        String(check.derived.year) !== yearStr ||
        String(check.derived.section).toLowerCase() !== normSec
      ) {
        return {
          ok: false,
          status: 403,
          message: `Access denied: Requested class (${dept} Yr ${yearStr} Sec ${secStr}) does not match selected authorized class`,
        };
      }
      return { ...check, classCreated: false };
    }

    const ayRes = await resolveAcademicYearForTeacher(user, academicYearId);
    if (!ayRes.ok) return ayRes;

    const allowedYears = Array.isArray(ayRes.academicYear.studyYears) && ayRes.academicYear.studyYears.length > 0
      ? ayRes.academicYear.studyYears
      : ['1', '2', '3', '4'];
    if (!allowedYears.includes(yearStr)) {
      return {
        ok: false,
        status: 400,
        message: `Study Year ${yearStr} is not enabled for Academic Session '${ayRes.academicYear.name}'`,
      };
    }

    const existing = await AcademicClass.findOne({
      academicYear: ayRes.academicYear._id,
      normalizedDepartment: normDept,
      year: yearStr,
      normalizedSection: normSec,
    }).populate('academicYear');

    if (existing) {
      const authorizedIds = getAuthorizedClassIds(user);
      const ownsById = authorizedIds.includes(existing._id.toString());
      const ownsByScope = await isWithinTeacherAuthorizedScope(user, dept, yearStr, secStr);
      if (!ownsById && !ownsByScope) {
        return {
          ok: false,
          status: 403,
          message: `Access denied: Class ${dept} Year ${yearStr} Section ${secStr} is not assigned to you`,
        };
      }
      return {
        ok: true,
        cls: existing,
        classCreated: false,
        derived: {
          department: existing.department || dept,
          className: existing.name,
          section: sCheck.value,
          year: yCheck.value,
          academicYear: ayRes.academicYear.name,
          academicYearRef: ayRes.academicYear._id,
          academicClassRef: existing._id,
        },
      };
    }

    // Class does not exist: allow creation ONLY if within Teacher's authorized scope
    const scopeAllowed = await isWithinTeacherAuthorizedScope(user, dept, yearStr, secStr);
    if (!scopeAllowed) {
      return {
        ok: false,
        status: 403,
        message: `Access denied: You are not authorized to create or register students in ${dept} Year ${yearStr} Section ${secStr}`,
      };
    }

    let cls;
    let classCreated = false;
    try {
      cls = await AcademicClass.create({
        academicYear: ayRes.academicYear._id,
        name: dept,
        normalizedName: normDept,
        department: dept,
        normalizedDepartment: normDept,
        year: yearStr,
        section: secStr,
        normalizedSection: normSec,
        createdBy: user._id,
      });
      classCreated = true;
    } catch (err) {
      if (err.code === 11000) {
        cls = await AcademicClass.findOne({
          academicYear: ayRes.academicYear._id,
          normalizedDepartment: normDept,
          year: yearStr,
          normalizedSection: normSec,
        });
      } else {
        throw err;
      }
    }

    await User.findByIdAndUpdate(user._id, {
      $addToSet: { assignedClasses: cls._id },
    });

    return {
      ok: true,
      cls,
      classCreated,
      derived: {
        department: cls.department,
        className: cls.name,
        section: sCheck.value,
        year: yCheck.value,
        academicYear: ayRes.academicYear.name,
        academicYearRef: ayRes.academicYear._id,
        academicClassRef: cls._id,
      },
    };
  }

  return { ok: false, status: 400, message: 'Select an authorized class or provide Department, Year, and Section' };
};

const downloadStudentTemplate = async (req, res) => {
  try {
    const format = (req.query.format || 'xlsx').toLowerCase();
    const rows = [
      {
        'Enrollment Number': '0901CS231001',
        Name: 'Mohit Sharma',
        Email: 'mohit@gmail.com',
        Department: 'CSE',
        Year: 3,
        Section: 1,
      },
    ];

    if (format === 'csv') {
      const csv = 'Enrollment Number,Name,Email,Department,Year,Section\n0901CS231001,Mohit Sharma,mohit@gmail.com,CSE,3,1\n';
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename="CollabX_Student_Import_Template.csv"');
      return res.status(200).send(csv);
    }

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 20 }, { wch: 22 }, { wch: 28 }, { wch: 14 }, { wch: 8 }, { wch: 10 }];
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="CollabX_Student_Import_Template.xlsx"');
    res.status(200).send(buffer);
  } catch (error) {
    console.error('Download Template Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Manually register a single student into an authorized class
 * @route   POST /api/teacher/students/manual
 * @access  Private (Teacher)
 */
const manualRegisterStudent = async (req, res) => {
  try {
    const { name, enrollmentNumber, email, academicClassId, academicYearId, department, year, section } = req.body;

    const classCheck = await resolveAndAuthorizeTeacherClass(req.user, {
      academicClassId,
      academicYearId,
      department,
      year,
      section,
    });
    if (!classCheck.ok) {
      return res.status(classCheck.status).json({ message: classCheck.message });
    }

    const cleanName = normalizeName(name);
    const cleanEnrollment = normalizeEnrollment(enrollmentNumber);
    const cleanEmail = normalizeEmail(email);

    if (!cleanName || !cleanEnrollment || !cleanEmail) {
      return res.status(400).json({ message: 'Student Name, Enrollment Number, and Email are required' });
    }
    if (!isValidEnrollmentFormat(cleanEnrollment)) {
      return res.status(400).json({ message: 'Invalid Enrollment Number format (3-40 alphanumeric/hyphen/underscore characters, no spaces)' });
    }
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    const studentTempPassword = process.env.STUDENT_TEMP_PASSWORD;
    if (!studentTempPassword) {
      return res.status(500).json({ message: 'STUDENT_TEMP_PASSWORD is not configured on the server' });
    }

    const [dupEmail, dupEnr] = await Promise.all([
      User.findOne({ email: cleanEmail }).select('_id'),
      User.findOne({ enrollmentNumber: { $regex: new RegExp(`^${escapeRegex(cleanEnrollment)}$`, 'i') } }).select('_id'),
    ]);

    if (dupEmail) {
      return res.status(409).json({ message: `Email '${cleanEmail}' is already registered` });
    }
    if (dupEnr) {
      return res.status(409).json({ message: `Enrollment number '${cleanEnrollment}' is already registered` });
    }

    const { derived } = classCheck;

    const student = await User.create({
      name: cleanName,
      email: cleanEmail,
      password: studentTempPassword,
      role: 'student',
      enrollmentNumber: cleanEnrollment,
      department: derived.department,
      className: derived.className,
      section: derived.section,
      year: derived.year,
      academicYearRef: derived.academicYearRef,
      academicClassRef: derived.academicClassRef,
      isActive: true,
      isActivated: true,
      mustChangePassword: true,
    });

    res.status(201).json({
      message: 'Student registered successfully',
      classCreated: Boolean(classCheck.classCreated),
      student: {
        _id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber,
        department: student.department,
        className: student.className,
        year: student.year,
        section: student.section,
        isActivated: student.isActivated,
        mustChangePassword: student.mustChangePassword,
      },
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'Duplicate email or enrollment number' });
    }
    console.error('Manual Student Register Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

const extractRowFields = (rawRow) => {
  const normalizedKeys = {};
  for (const [k, v] of Object.entries(rawRow || {})) {
    normalizedKeys[String(k).trim().toLowerCase().replace(/\s+/g, ' ')] = v;
  }
  const rawName = normalizedKeys['student name'] ?? normalizedKeys['name'] ?? '';
  const rawEnr = normalizedKeys['enrollment number'] ?? normalizedKeys['enrollment'] ?? normalizedKeys['enrollmentno'] ?? '';
  const rawEmail = normalizedKeys['email'] ?? normalizedKeys['email address'] ?? '';
  const rawDept = normalizedKeys['department'] ?? normalizedKeys['dept'] ?? '';
  const rawYear = normalizedKeys['year'] ?? '';
  const rawSection = normalizedKeys['section'] ?? '';

  return {
    name: normalizeName(String(rawName)),
    enrollmentNumber: normalizeEnrollment(String(rawEnr)),
    email: normalizeEmail(String(rawEmail)),
    department: rawDept !== '' ? normalizeDepartment(String(rawDept)) : '',
    year: rawYear !== undefined && rawYear !== '' ? String(rawYear).trim() : '',
    section: rawSection !== undefined && rawSection !== '' ? String(rawSection).trim() : '',
  };
};

const validateImportRows = async (rawRows, context = {}) => {
  const { user, academicYearId, fallbackDerived } = context;
  const validRows = [];
  const duplicateRows = [];
  const invalidRows = [];

  const seenEmails = new Set();
  const seenEnrollments = new Set();

  // Pre-collect normalized emails & enrollments for single-query DB lookup
  const candidateEmails = [];
  const candidateEnrollments = [];
  const parsed = rawRows.map((r, idx) => {
    const fields = extractRowFields(r);
    if (fields.email) candidateEmails.push(fields.email);
    if (fields.enrollmentNumber) candidateEnrollments.push(fields.enrollmentNumber);
    return { rowNumber: idx + 2, ...fields };
  });

  const existingEmailSet = new Set();
  const existingEnrollmentSet = new Set();

  if (candidateEmails.length > 0) {
    const foundByEmail = await User.find({ email: { $in: candidateEmails } }).select('email');
    foundByEmail.forEach((u) => existingEmailSet.add(u.email.toLowerCase()));
  }
  if (candidateEnrollments.length > 0) {
    const foundByEnr = await User.find({
      enrollmentNumber: { $in: candidateEnrollments.map((e) => new RegExp(`^${escapeRegex(e)}$`, 'i')) },
    }).select('enrollmentNumber');
    foundByEnr.forEach((u) => existingEnrollmentSet.add(String(u.enrollmentNumber).toUpperCase()));
  }

  const existingClasses = academicYearId
    ? await AcademicClass.find({ academicYear: academicYearId }).select('_id normalizedDepartment year normalizedSection')
    : [];
  const classMap = new Map(
    existingClasses.map((c) => [`${c.normalizedDepartment}|${String(c.year ?? '').trim()}|${c.normalizedSection}`, c])
  );
  const authorizedIds = user ? getAuthorizedClassIds(user) : [];

  for (const row of parsed) {
    const rowDept = row.department || (fallbackDerived ? fallbackDerived.department : '');
    const rowYearRaw = row.year !== '' ? row.year : (fallbackDerived ? String(fallbackDerived.year) : '');
    const rowSecRaw = row.section !== '' ? row.section : (fallbackDerived ? String(fallbackDerived.section) : '');

    const errors = [];
    if (!row.name) errors.push('Missing Student Name');
    if (!row.enrollmentNumber) errors.push('Missing Enrollment Number');
    else if (!isValidEnrollmentFormat(row.enrollmentNumber)) errors.push('Invalid Enrollment Number format (no spaces allowed)');
    if (!row.email) errors.push('Missing Email');
    else if (!/^\S+@\S+\.\S+$/.test(row.email)) errors.push('Invalid Email format');
    if (!rowDept) errors.push('Missing Department');

    const yCheck = validateAndNormalizeStudentYear(rowYearRaw);
    if (!yCheck.valid) errors.push(yCheck.message);
    const sCheck = validateAndNormalizeSection(rowSecRaw);
    if (!sCheck.valid) errors.push(sCheck.message);

    if (errors.length > 0) {
      invalidRows.push({ ...row, department: rowDept, year: rowYearRaw, section: rowSecRaw, reason: errors.join('; ') });
      continue;
    }

    const normYearStr = String(yCheck.value);
    const normSecStr = String(sCheck.value);
    const classKey = `${rowDept.toLowerCase()}|${normYearStr}|${normSecStr.toLowerCase()}`;
    const existingCls = classMap.get(classKey);
    const classStatus = existingCls ? 'Existing' : 'Will Auto-Create';

    if (user) {
      if (existingCls) {
        const ownsById = authorizedIds.includes(existingCls._id.toString());
        const ownsByScope = await isWithinTeacherAuthorizedScope(user, rowDept, normYearStr, normSecStr);
        if (!ownsById && !ownsByScope) {
          invalidRows.push({
            ...row,
            department: rowDept,
            year: normYearStr,
            section: normSecStr,
            reason: `Not authorized for class ${rowDept} Year ${normYearStr} Section ${normSecStr}`,
          });
          continue;
        }
      } else {
        const scopeAllowed = await isWithinTeacherAuthorizedScope(user, rowDept, normYearStr, normSecStr);
        if (!scopeAllowed) {
          invalidRows.push({
            ...row,
            department: rowDept,
            year: normYearStr,
            section: normSecStr,
            reason: `Not authorized to create class ${rowDept} Year ${normYearStr} Section ${normSecStr}`,
          });
          continue;
        }
      }
    }

    const dupReasons = [];
    if (seenEmails.has(row.email)) dupReasons.push('Duplicate Email in file');
    if (seenEnrollments.has(row.enrollmentNumber)) dupReasons.push('Duplicate Enrollment Number in file');
    if (existingEmailSet.has(row.email)) dupReasons.push('Email already exists in system');
    if (existingEnrollmentSet.has(row.enrollmentNumber)) dupReasons.push('Enrollment Number already exists in system');

    if (dupReasons.length > 0) {
      duplicateRows.push({ ...row, department: rowDept, year: normYearStr, section: normSecStr, reason: dupReasons.join('; ') });
      continue;
    }

    seenEmails.add(row.email);
    seenEnrollments.add(row.enrollmentNumber);
    validRows.push({
      ...row,
      department: rowDept,
      year: normYearStr,
      section: normSecStr,
      classStatus,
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
 * @desc    Upload and preview Excel/CSV student import
 * @route   POST /api/teacher/students/import/preview
 * @access  Private (Teacher)
 */
const previewBulkImport = async (req, res) => {
  try {
    const { academicClassId, academicYearId } = req.body;
    let fallbackDerived = null;
    let resolvedYearId = academicYearId;
    let academicClassMeta = null;

    if (academicClassId) {
      const classCheck = await verifyTeacherOwnsClass(req.user, academicClassId);
      if (!classCheck.ok) {
        return res.status(classCheck.status).json({ message: classCheck.message });
      }
      fallbackDerived = classCheck.derived;
      resolvedYearId = classCheck.derived.academicYearRef;
      academicClassMeta = {
        _id: classCheck.cls._id,
        name: classCheck.cls.name,
        section: classCheck.cls.section,
        department: classCheck.derived.department,
        year: classCheck.derived.year,
        academicYear: classCheck.derived.academicYear,
      };
    } else {
      const ayRes = await resolveAcademicYearForTeacher(req.user, academicYearId);
      if (!ayRes.ok) {
        return res.status(ayRes.status).json({ message: ayRes.message });
      }
      resolvedYearId = ayRes.academicYear._id;
    }

    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an .xlsx or .csv file' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return res.status(400).json({ message: 'Uploaded file contains no sheets' });
    }

    const sheet = workbook.Sheets[firstSheetName];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });

    if (rawRows.length === 0) {
      return res.status(400).json({ message: 'Uploaded file has no data rows' });
    }
    if (rawRows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ message: `Maximum ${MAX_IMPORT_ROWS} rows allowed per import` });
    }

    const result = await validateImportRows(rawRows, {
      user: req.user,
      academicYearId: resolvedYearId,
      fallbackDerived,
    });
    res.status(200).json({
      academicClass: academicClassMeta,
      academicYearId: resolvedYearId,
      ...result,
    });
  } catch (error) {
    console.error('Preview Bulk Import Error:', error);
    res.status(500).json({ message: 'Failed to parse uploaded file', error: error.message });
  }
};

/**
 * @desc    Confirm and persist validated student rows into authorized class
 * @route   POST /api/teacher/students/import/confirm
 * @access  Private (Teacher)
 */
const confirmBulkImport = async (req, res) => {
  try {
    const { academicClassId, academicYearId, rows } = req.body;
    let fallbackDerived = null;
    let resolvedYearId = academicYearId;

    if (academicClassId) {
      const classCheck = await verifyTeacherOwnsClass(req.user, academicClassId);
      if (!classCheck.ok) {
        return res.status(classCheck.status).json({ message: classCheck.message });
      }
      fallbackDerived = classCheck.derived;
      resolvedYearId = classCheck.derived.academicYearRef;
    } else {
      const ayRes = await resolveAcademicYearForTeacher(req.user, academicYearId);
      if (!ayRes.ok) {
        return res.status(ayRes.status).json({ message: ayRes.message });
      }
      resolvedYearId = ayRes.academicYear._id;
    }

    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ message: 'No rows provided for import' });
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ message: `Maximum ${MAX_IMPORT_ROWS} rows allowed per import` });
    }

    const studentTempPassword = process.env.STUDENT_TEMP_PASSWORD;
    if (!studentTempPassword) {
      return res.status(500).json({ message: 'STUDENT_TEMP_PASSWORD is not configured on the server' });
    }

    // Re-validate all rows server-side using the 6 canonical student fields
    const revalidated = await validateImportRows(
      rows.map((r) => ({
        'Enrollment Number': r.enrollmentNumber,
        Name: r.name,
        Email: r.email,
        Department: r.department || '',
        Year: r.year || '',
        Section: r.section || '',
      })),
      { user: req.user, academicYearId: resolvedYearId, fallbackDerived }
    );

    let importedCount = 0;
    let skippedCount = revalidated.duplicateRows.length + revalidated.invalidRows.length;
    let classesCreatedCount = 0;
    let classesReusedCount = 0;
    const runtimeDuplicates = [];
    const failedRows = [];
    const importedStudents = [];
    const newlyCreatedClassIds = new Set();
    const passwordHash = await bcrypt.hash(studentTempPassword, 10);

    for (const row of revalidated.validRows) {
      try {
        const hasRowDYS = Boolean(row.department && row.year !== '' && row.section !== '');
        const clsRes = await resolveAndAuthorizeTeacherClass(req.user, {
          academicClassId: hasRowDYS ? undefined : (academicClassId || undefined),
          academicYearId: resolvedYearId,
          department: row.department,
          year: row.year,
          section: row.section,
        });
        if (!clsRes.ok) {
          skippedCount++;
          failedRows.push({ ...row, reason: clsRes.message });
          continue;
        }
        const { derived } = clsRes;
        if (clsRes.classCreated && !newlyCreatedClassIds.has(derived.academicClassRef.toString())) {
          newlyCreatedClassIds.add(derived.academicClassRef.toString());
          classesCreatedCount++;
        } else {
          classesReusedCount++;
        }

        const created = await User.collection.insertOne({
          name: row.name,
          email: row.email,
          password: passwordHash,
          role: 'student',
          enrollmentNumber: row.enrollmentNumber,
          department: derived.department,
          className: derived.className,
          section: derived.section,
          year: derived.year,
          academicYearRef: derived.academicYearRef,
          academicClassRef: derived.academicClassRef,
          expertiseDomains: [],
          assignedClasses: [],
          isActive: true,
          isActivated: true,
          mustChangePassword: true,
          tokenVersion: 0,
          activationTokenHash: null,
          activationTokenExpiry: null,
          phoneNumber: '',
          createdAt: new Date(),
          updatedAt: new Date(),
        });

        importedCount++;
        const studentDoc = {
          _id: created.insertedId,
          name: row.name,
          email: row.email,
          enrollmentNumber: row.enrollmentNumber,
          department: derived.department,
          year: derived.year,
          section: derived.section,
          isActivated: true,
          mustChangePassword: true,
        };
        importedStudents.push(studentDoc);
      } catch (err) {
        if (err.code === 11000) {
          skippedCount++;
          runtimeDuplicates.push({ ...row, reason: 'Concurrent duplicate email or enrollment' });
        } else {
          skippedCount++;
          failedRows.push({ ...row, reason: err.message || 'Insert failed' });
        }
      }
    }

    res.status(201).json({
      message: `Import complete: ${importedCount} student(s) imported`,
      summary: {
        importedCount,
        skippedCount,
        duplicateCount: revalidated.duplicateRows.length + runtimeDuplicates.length,
        invalidCount: revalidated.invalidRows.length,
        failedCount: failedRows.length,
        classesCreatedCount,
        classesReusedCount,
      },
      importedStudents,
      duplicateRows: [...revalidated.duplicateRows, ...runtimeDuplicates],
      invalidRows: revalidated.invalidRows,
      failedRows,
    });
  } catch (error) {
    console.error('Confirm Bulk Import Error:', error);
    res.status(500).json({ message: 'Server error during import', error: error.message });
  }
};

module.exports = {
  getTeacherClasses,
  downloadStudentTemplate,
  manualRegisterStudent,
  previewBulkImport,
  confirmBulkImport,
};
