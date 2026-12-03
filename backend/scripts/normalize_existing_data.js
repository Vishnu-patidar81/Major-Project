/**
 * normalize_existing_data.js
 *
 * Safe, idempotent dry-run normalization script for existing User and Group records
 * in local projx_development.
 *
 * - Dry-run by default (pass --apply only after approval).
 * - Reports department/className aliases (e.g. CS -> CSE), string section -> Number,
 *   string student year -> Number (1..4), email lowercase, and enrollmentNumber uppercase.
 * - Preserves all relationships and never guesses missing values.
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');
const {
  normalizeName,
  normalizeEmail,
  normalizeEnrollment,
  normalizeDepartment,
  validateAndNormalizeSection,
  validateAndNormalizeStudentYear,
} = require('../utils/normalizers');

const LOCAL_DEV_URI = 'mongodb://127.0.0.1:27017/projx_development';
const isApply = process.argv.includes('--apply');

const run = async () => {
  await mongoose.connect(LOCAL_DEV_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(`\nConnected to: ${mongoose.connection.name}`);
  console.log(`Mode: ${isApply ? 'APPLY (writes enabled)' : 'DRY-RUN (no writes)'}\n`);

  const userChanges = [];
  const groupChanges = [];
  const warnings = [];

  const users = await User.find({});
  for (const u of users) {
    const changes = {};

    const nName = normalizeName(u.name || '');
    if (nName && nName !== u.name) changes.name = { from: u.name, to: nName };

    const nEmail = normalizeEmail(u.email || '');
    if (nEmail && nEmail !== u.email) changes.email = { from: u.email, to: nEmail };

    if (u.role === 'student' && u.enrollmentNumber) {
      const nEnr = normalizeEnrollment(u.enrollmentNumber);
      if (nEnr !== u.enrollmentNumber) changes.enrollmentNumber = { from: u.enrollmentNumber, to: nEnr };
    }

    const rawDept = u.department || u.className || '';
    if (rawDept) {
      const nDept = normalizeDepartment(rawDept);
      if (u.department !== nDept) changes.department = { from: u.department, to: nDept };
      if (u.className && u.className !== nDept) changes.className = { from: u.className, to: nDept };
    }

    if (u.section !== undefined && u.section !== null && u.section !== '') {
      const secCheck = validateAndNormalizeSection(u.section);
      if (secCheck.valid && u.section !== secCheck.value) {
        changes.section = { from: u.section, to: secCheck.value };
      } else if (!secCheck.valid) {
        warnings.push({ model: 'User', id: u._id.toString(), name: u.name, field: 'section', value: u.section, reason: secCheck.message });
      }
    }

    if (u.role === 'student' && u.year !== undefined && u.year !== null && u.year !== '') {
      const yrCheck = validateAndNormalizeStudentYear(u.year);
      if (yrCheck.valid && u.year !== yrCheck.value) {
        changes.year = { from: u.year, to: yrCheck.value };
      } else if (!yrCheck.valid) {
        warnings.push({ model: 'User', id: u._id.toString(), name: u.name, field: 'year', value: u.year, reason: yrCheck.message });
      }
    }

    if (Object.keys(changes).length > 0) {
      userChanges.push({ userId: u._id.toString(), name: u.name, role: u.role, changes });
      if (isApply) {
        for (const [k, v] of Object.entries(changes)) {
          u[k] = v.to;
        }
        await u.save({ validateBeforeSave: false });
      }
    }
  }

  const groups = await Group.find({});
  for (const g of groups) {
    const changes = {};
    if (g.className) {
      const nDept = normalizeDepartment(g.className);
      if (nDept !== g.className) changes.className = { from: g.className, to: nDept };
    }
    if (Object.keys(changes).length > 0) {
      groupChanges.push({ groupId: g._id.toString(), groupName: g.groupName, changes });
      if (isApply) {
        for (const [k, v] of Object.entries(changes)) {
          g[k] = v.to;
        }
        await g.save({ validateBeforeSave: false });
      }
    }
  }

  console.log('=== DRY-RUN NORMALIZATION REPORT ===');
  console.log(JSON.stringify({
    mode: isApply ? 'APPLY' : 'DRY-RUN',
    usersScanned: users.length,
    usersWithChanges: userChanges.length,
    groupsScanned: groups.length,
    groupsWithChanges: groupChanges.length,
    warningsCount: warnings.length,
    userChanges,
    groupChanges,
    warnings,
  }, null, 2));

  await mongoose.connection.close();
};

run().catch(async (err) => {
  console.error('Normalization script failed:', err.message);
  try { await mongoose.connection.close(); } catch {}
  process.exit(1);
});
