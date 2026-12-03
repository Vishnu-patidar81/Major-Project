/**
 * migrate_academic_years_classes.js
 *
 * Safe, idempotent migration script to link existing Groups and Users
 * to AcademicYear and AcademicClass ObjectId references.
 *
 * SAFETY RULES:
 * - Connects ONLY to local mongodb://127.0.0.1:27017/projx_development.
 * - Runs in DRY-RUN mode by default. Pass --apply to write changes.
 * - NEVER guesses missing academic years (e.g. never defaults to "2025-2026").
 * - Records with missing or ambiguous academic-year or class info are
 *   reported in the Unmapped Records Report and left untouched.
 * - Preserves all existing string fields (academicYear, className, section, year)
 *   and all relationships (members, leader, guide, projects, meetings, etc.).
 */

const mongoose = require('mongoose');
const User = require('../models/User');
const Group = require('../models/Group');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');

const LOCAL_DEV_URI = 'mongodb://127.0.0.1:27017/projx_development';
const isApply = process.argv.includes('--apply');

const run = async () => {
  const mongoUri = LOCAL_DEV_URI;
  if (!mongoUri.includes('127.0.0.1') || !mongoUri.endsWith('/projx_development')) {
    throw new Error('Refusing to run migration on non-development database');
  }

  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 5000 });
  console.log(`\nConnected to: ${mongoose.connection.name}`);
  console.log(`Mode: ${isApply ? 'APPLY (writes enabled)' : 'DRY-RUN (no writes)'}\n`);

  const existingYears = await AcademicYear.find({});
  const yearByNormalizedName = new Map(
    existingYears.map((y) => [y.normalizedName, y])
  );

  const existingClasses = await AcademicClass.find({});
  const classKey = (yearId, name, section) =>
    `${yearId.toString()}::${(name || '').trim().toLowerCase()}::${(section || '').trim().toLowerCase()}`;
  const classByKey = new Map(
    existingClasses.map((c) => [classKey(c.academicYear, c.name, c.section), c])
  );

  const summary = {
    groupsScanned: 0,
    groupsMatchedYear: 0,
    groupsMatchedClass: 0,
    groupsUpdated: 0,
    groupsUnmapped: [],
    usersScanned: 0,
    usersMatchedYear: 0,
    usersMatchedClass: 0,
    usersUpdated: 0,
    usersUnmapped: [],
    classesWouldCreate: [],
  };

  // 1. Inspect Groups
  const groups = await Group.find({});
  summary.groupsScanned = groups.length;

  // Track unambiguous year per user from their groups
  const userGroupYears = new Map();

  for (const group of groups) {
    const rawYear = (group.academicYear || '').trim();
    if (!rawYear) {
      summary.groupsUnmapped.push({
        groupId: group._id.toString(),
        groupName: group.groupName,
        reason: 'Missing academicYear string',
        className: group.className || '',
        section: group.section || '',
        year: group.year || '',
      });
      continue;
    }

    const matchedYear = yearByNormalizedName.get(rawYear.toLowerCase());
    if (!matchedYear) {
      summary.groupsUnmapped.push({
        groupId: group._id.toString(),
        groupName: group.groupName,
        reason: `No AcademicYear record matches "${rawYear}"`,
        academicYear: rawYear,
        className: group.className || '',
        section: group.section || '',
        year: group.year || '',
      });
      continue;
    }

    summary.groupsMatchedYear++;

    // Record group's year for its members/leader
    const participantIds = [group.leader, ...(group.members || [])].filter(Boolean);
    for (const uid of participantIds) {
      const key = uid.toString();
      if (!userGroupYears.has(key)) userGroupYears.set(key, new Set());
      userGroupYears.get(key).add(matchedYear._id.toString());
    }

    // Match or plan class
    let matchedClass = null;
    const rawClass = (group.className || '').trim();
    const rawSection = (group.section || '').trim();
    if (rawClass) {
      const ck = classKey(matchedYear._id, rawClass, rawSection);
      matchedClass = classByKey.get(ck) || null;
      if (!matchedClass) {
        if (isApply) {
          matchedClass = await AcademicClass.create({
            academicYear: matchedYear._id,
            name: rawClass,
            normalizedName: rawClass.toLowerCase(),
            section: rawSection,
            normalizedSection: rawSection.toLowerCase(),
            year: (group.year || '').trim(),
          });
          classByKey.set(ck, matchedClass);
        } else {
          summary.classesWouldCreate.push({
            academicYear: matchedYear.name,
            name: rawClass,
            section: rawSection,
            year: (group.year || '').trim(),
          });
        }
      }
      if (matchedClass) summary.groupsMatchedClass++;
    }

    const needsYearUpdate = !group.academicYearRef || group.academicYearRef.toString() !== matchedYear._id.toString();
    const needsClassUpdate = matchedClass && (!group.academicClassRef || group.academicClassRef.toString() !== matchedClass._id.toString());

    if (needsYearUpdate || needsClassUpdate) {
      summary.groupsUpdated++;
      if (isApply) {
        if (needsYearUpdate) group.academicYearRef = matchedYear._id;
        if (needsClassUpdate) group.academicClassRef = matchedClass._id;
        await group.save();
      }
    }
  }

  // 2. Inspect Users (students & teachers; admins/guides are not class-bound)
  const users = await User.find({ role: { $in: ['student', 'teacher'] } });
  summary.usersScanned = users.length;

  for (const user of users) {
    let targetYearId = user.academicYearRef ? user.academicYearRef.toString() : null;

    if (!targetYearId && user.role === 'student') {
      const yearsForStudent = userGroupYears.get(user._id.toString());
      if (yearsForStudent && yearsForStudent.size === 1) {
        targetYearId = Array.from(yearsForStudent)[0];
      } else if (yearsForStudent && yearsForStudent.size > 1) {
        summary.usersUnmapped.push({
          userId: user._id.toString(),
          name: user.name,
          role: user.role,
          reason: 'Ambiguous: student belongs to groups in multiple academic years',
        });
        continue;
      }
    }

    if (!targetYearId) {
      summary.usersUnmapped.push({
        userId: user._id.toString(),
        name: user.name,
        role: user.role,
        className: user.className || '',
        section: user.section || '',
        year: user.year || '',
        reason: 'Missing or ambiguous academic year (no unambiguous AcademicYear match)',
      });
      continue;
    }

    summary.usersMatchedYear++;

    let matchedClass = null;
    const rawClass = (user.className || '').trim();
    const rawSection = (user.section || '').trim();
    if (rawClass) {
      const ck = classKey(targetYearId, rawClass, rawSection);
      matchedClass = classByKey.get(ck) || null;
      if (matchedClass) summary.usersMatchedClass++;
    }

    const needsYearUpdate = !user.academicYearRef || user.academicYearRef.toString() !== targetYearId;
    const needsClassUpdate = matchedClass && (!user.academicClassRef || user.academicClassRef.toString() !== matchedClass._id.toString());

    if (needsYearUpdate || needsClassUpdate) {
      summary.usersUpdated++;
      if (isApply) {
        if (needsYearUpdate) user.academicYearRef = targetYearId;
        if (needsClassUpdate) user.academicClassRef = matchedClass._id;
        await user.save();
      }
    }
  }

  console.log('=== MIGRATION SUMMARY ===');
  console.log(JSON.stringify({
    mode: isApply ? 'APPLY' : 'DRY-RUN',
    existingAcademicYears: existingYears.map((y) => ({ id: y._id.toString(), name: y.name, status: y.status })),
    existingAcademicClassesCount: existingClasses.length,
    groupsScanned: summary.groupsScanned,
    groupsMatchedYear: summary.groupsMatchedYear,
    groupsMatchedClass: summary.groupsMatchedClass,
    groupsToUpdateOrUpdated: summary.groupsUpdated,
    groupsUnmappedCount: summary.groupsUnmapped.length,
    usersScanned: summary.usersScanned,
    usersMatchedYear: summary.usersMatchedYear,
    usersMatchedClass: summary.usersMatchedClass,
    usersToUpdateOrUpdated: summary.usersUpdated,
    usersUnmappedCount: summary.usersUnmapped.length,
    classesWouldCreateCount: summary.classesWouldCreate.length,
  }, null, 2));

  console.log('\n=== UNMAPPED RECORDS REPORT ===');
  console.log(JSON.stringify({
    unmappedGroups: summary.groupsUnmapped,
    unmappedUsers: summary.usersUnmapped,
  }, null, 2));

  await mongoose.connection.close();
};

run().catch(async (err) => {
  console.error('Migration failed:', err.message);
  try { await mongoose.connection.close(); } catch {}
  process.exit(1);
});
