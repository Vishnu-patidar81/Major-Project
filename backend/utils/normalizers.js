/**
 * normalizers.js - Centralized field normalization & validation helpers
 * Used across registration, Admin user management, academic year validation, and filtering.
 */

const DEPARTMENT_ALIASES = {
  CS: 'CSE',
  CSE: 'CSE',
  'COMPUTER SCIENCE': 'CSE',
  'COMPUTER SCIENCE & ENGINEERING': 'CSE',
  'COMPUTER SCIENCE AND ENGINEERING': 'CSE',
  IT: 'IT',
  'INFORMATION TECHNOLOGY': 'IT',
  AIML: 'AIML',
  'AI/ML': 'AIML',
  'AI & ML': 'AIML',
  'ARTIFICIAL INTELLIGENCE AND MACHINE LEARNING': 'AIML',
  ECE: 'ECE',
  EC: 'ECE',
  'ELECTRONICS AND COMMUNICATION': 'ECE',
  ME: 'ME',
  'MECHANICAL ENGINEERING': 'ME',
  CE: 'CE',
  'CIVIL ENGINEERING': 'CE',
  EE: 'EE',
  'ELECTRICAL ENGINEERING': 'EE',
  BCA: 'BCA',
  MCA: 'MCA',
};

const normalizeName = (val) => {
  if (typeof val !== 'string') return '';
  return val.trim().replace(/\s+/g, ' ');
};

const normalizeEmail = (val) => {
  if (typeof val !== 'string') return '';
  return val.trim().toLowerCase();
};

const normalizeEnrollment = (val) => {
  if (typeof val !== 'string') return '';
  return val.trim().toUpperCase();
};

const isValidEnrollmentFormat = (val) => {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim().toUpperCase();
  if (!trimmed || /\s/.test(trimmed)) return false;
  return /^[A-Z0-9_-]{3,40}$/.test(trimmed);
};

const normalizeDepartment = (val) => {
  if (typeof val !== 'string') return '';
  const cleaned = val.trim().replace(/\s+/g, ' ').toUpperCase();
  if (!cleaned) return '';
  return DEPARTMENT_ALIASES[cleaned] || cleaned;
};

const validateAndNormalizeSection = (val) => {
  if (val === undefined || val === null || val === '') {
    return { valid: false, value: null, message: 'Section is required and must be a positive integer (1, 2, 3, ...)' };
  }
  const str = String(val).trim();
  if (!/^\d+$/.test(str)) {
    return { valid: false, value: null, message: 'Section must be a positive integer (e.g. 1, 2, 3)' };
  }
  const num = Number(str);
  if (!Number.isInteger(num) || num < 1) {
    return { valid: false, value: null, message: 'Section must be a positive integer (1 or greater)' };
  }
  return { valid: true, value: num };
};

const validateAndNormalizeStudentYear = (val) => {
  if (val === undefined || val === null || val === '') {
    return { valid: false, value: null, message: 'Student Year is required and must be 1, 2, 3, or 4' };
  }
  const str = String(val).trim();
  if (!/^[1-4]$/.test(str)) {
    return { valid: false, value: null, message: 'Student Year must be 1, 2, 3, or 4' };
  }
  return { valid: true, value: Number(str) };
};

const validateAcademicYearFormat = (val) => {
  if (typeof val !== 'string') return { valid: false, value: '', message: 'Academic Year is required (e.g. 2025-26)' };
  const trimmed = val.trim();
  const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
  if (!match) {
    return { valid: false, value: trimmed, message: 'Academic Year must follow YYYY-YY format (e.g. 2025-26)' };
  }
  const startYear = Number(match[1]);
  const endShort = Number(match[2]);
  if ((startYear + 1) % 100 !== endShort) {
    return { valid: false, value: trimmed, message: 'Academic Year must be consecutive years in YYYY-YY format (e.g. 2025-26)' };
  }
  return { valid: true, value: trimmed };
};

module.exports = {
  DEPARTMENT_ALIASES,
  normalizeName,
  normalizeEmail,
  normalizeEnrollment,
  isValidEnrollmentFormat,
  normalizeDepartment,
  validateAndNormalizeSection,
  validateAndNormalizeStudentYear,
  validateAcademicYearFormat,
};
