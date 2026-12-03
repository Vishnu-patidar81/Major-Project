/**
 * migrate_teacher_assigned_classes.js
 *
 * Safe, idempotent dry-run mapping report for Teacher -> assignedClasses[].
 * - Dry-run by default (requires --apply after explicit approval).
 * - Connects ONLY to mongodb://127.0.0.1:27017/projx_development.
 * - Does NOT guess missing AcademicClass records or overwrite existing assignments.
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');
const { normalizeDepartment, validateAndNormalizeSection } = require('../utils/normalizers');

const LOCAL_DEV_URI = 'mongodb://127.0.0.1:27017/projx_development';
const isApply = process.argv.includes('--apply');

const run = async () => {
  await mongoose.connect(LOCAL_DEV_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(`\nConnected to: ${mongoose.connection.name}`);
  console.log(`Mode: ${isApply ? 'APPLY (writes enabled)' : 'DRY-RUN (no writes)'}\n`);

  const teachers = await User.find({ role: 'teacher' }).populate('academicYearRef', 'name status');
  const allClasses = await AcademicClass.find({}).populate('academicYear', 'name status');

  const mapped = [];
  const unmapped = [];

  for (const t of teachers) {
    const existingIds = new Set([
      ...(t.academicClassRef ? [t.academicClassRef.toString()] : []),
      ...(t.assignedClasses || []).map((id) => id.toString()),
    ]);

    if (existingIds.size > 0) {
      mapped.push({
        teacherId: t._id.toString(),
        name: t.name,
        email: t.email,
        status: 'already_linked',
        assignedClassIds: Array.from(existingIds),
      });
      if (isApply && (!t.assignedClasses || t.assignedClasses.length === 0) && t.academicClassRef) {
        t.assignedClasses = [t.academicClassRef];
        await t.save({ validateBeforeSave: false });
      }
      continue;
    }

    const tDept = normalizeDepartment(t.department || t.className || '');
    const tSecCheck = t.section !== undefined && t.section !== '' ? validateAndNormalizeSection(t.section) : { valid: false };
    const tSec = tSecCheck.valid ? String(tSecCheck.value) : '';

    const candidates = allClasses.filter((c) => {
      const cDept = normalizeDepartment(c.department || c.name || '');
      const cSec = (c.section || '').trim();
      return cDept === tDept && (!tSec || cSec === tSec);
    });

    if (candidates.length === 1) {
      const match = candidates[0];
      mapped.push({
        teacherId: t._id.toString(),
        name: t.name,
        email: t.email,
        status: 'matched_single_class',
        matchedClass: {
          id: match._id.toString(),
          name: match.name,
          section: match.section,
          academicYear: match.academicYear?.name || null,
        },
      });
      if (isApply) {
        t.academicClassRef = match._id;
        t.academicYearRef = t.academicYearRef || match.academicYear?._id || match.academicYear;
        t.assignedClasses = [match._id];
        await t.save({ validateBeforeSave: false });
      }
    } else {
      unmapped.push({
        teacherId: t._id.toString(),
        name: t.name,
        email: t.email,
        department: t.department || '',
        className: t.className || '',
        section: t.section ?? '',
        candidateMatchesCount: candidates.length,
        reason: candidates.length === 0
          ? 'No matching AcademicClass record exists in database'
          : 'Ambiguous: multiple AcademicClass records match department/section across years',
      });
    }
  }

  console.log('=== STAGE A: TEACHER CLASS MAPPING REPORT ===');
  console.log(JSON.stringify({
    mode: isApply ? 'APPLY' : 'DRY-RUN',
    teachersScanned: teachers.length,
    academicClassesAvailable: allClasses.length,
    mappedCount: mapped.length,
    unmappedCount: unmapped.length,
    mapped,
    unmapped,
  }, null, 2));

  await mongoose.connection.close();
};

run().catch(async (err) => {
  console.error('Stage A migration script failed:', err.message);
  try { await mongoose.connection.close(); } catch {}
  process.exit(1);
});
