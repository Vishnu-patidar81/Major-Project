/**
 * accessControl.js - Centralized authorization & class-scoping helpers
 * Supports:
 * - Teachers with multiple assignedClasses[] + legacy className/section + academicClassRef
 * - Dual Teacher + Guide capability (union of both permissions)
 * - Group membership & leadership checks
 */

const normalizeSectionCandidates = (sec) => {
  if (sec === undefined || sec === null || sec === '') return [];
  const str = String(sec).trim();
  const num = Number(str);
  if (Number.isInteger(num) && num >= 1) {
    return [num, str];
  }
  return [str];
};

/**
 * Build a MongoDB filter matching Groups belonging to a Teacher's authorized classes
 * (union of assignedClasses[], academicClassRef, and legacy className + section).
 */
const buildTeacherClassFilter = (user) => {
  const orConditions = [];

  const classIds = new Set();
  if (user.academicClassRef) {
    classIds.add(user.academicClassRef.toString());
  }
  if (Array.isArray(user.assignedClasses)) {
    for (const cid of user.assignedClasses) {
      if (cid) classIds.add(cid.toString());
    }
  }

  if (classIds.size > 0) {
    orConditions.push({ academicClassRef: { $in: Array.from(classIds) } });
  }

  if (user.className && user.section !== undefined && user.section !== null && user.section !== '') {
    const secCandidates = normalizeSectionCandidates(user.section);
    orConditions.push({
      className: user.className,
      section: { $in: secCandidates },
    });
  }

  if (orConditions.length === 0) {
    return { _id: null }; // Teacher has no assigned classes
  }

  return orConditions.length === 1 ? orConditions[0] : { $or: orConditions };
};

const isTeacherForGroup = (user, group) => {
  if (!user || !group || user.role !== 'teacher') return false;

  const groupClassId = group.academicClassRef?._id
    ? group.academicClassRef._id.toString()
    : group.academicClassRef?.toString();

  if (groupClassId) {
    if (user.academicClassRef && user.academicClassRef.toString() === groupClassId) return true;
    if (Array.isArray(user.assignedClasses) && user.assignedClasses.some((c) => c.toString() === groupClassId)) {
      return true;
    }
  }

  if (user.className && group.className && user.className.trim().toLowerCase() === group.className.trim().toLowerCase()) {
    const userSec = user.section !== undefined && user.section !== null ? String(user.section).trim() : '';
    const grpSec = group.section !== undefined && group.section !== null ? String(group.section).trim() : '';
    if (userSec && grpSec && userSec === grpSec) {
      return true;
    }
  }

  return false;
};

const isGuideForGroup = (user, group) => {
  if (!user || !group) return false;
  if (!['guide', 'teacher'].includes(user.role)) return false;
  const guideId = group.guide?._id ? group.guide._id.toString() : group.guide?.toString();
  return Boolean(guideId && guideId === user._id.toString() && group.guideStatus === 'accepted');
};

const isMemberOfGroup = (user, group) => {
  if (!user || !group) return false;
  const uid = user._id.toString();
  const leaderId = group.leader?._id ? group.leader._id.toString() : group.leader?.toString();
  if (leaderId && leaderId === uid) return true;
  return (group.members || []).some((m) => (m._id ? m._id.toString() : m.toString()) === uid);
};

const canAccessGroup = (user, group) => {
  if (!user || !group) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return isTeacherForGroup(user, group) || isGuideForGroup(user, group);
  if (user.role === 'guide') return isGuideForGroup(user, group);
  if (user.role === 'student') return isMemberOfGroup(user, group);
  return false;
};

module.exports = {
  buildTeacherClassFilter,
  isTeacherForGroup,
  isGuideForGroup,
  isMemberOfGroup,
  canAccessGroup,
};
