/**
 * groupController.js - Group Creation and Management Logic
 * Group Leader is auto-assigned as the student who creates the group
 * Members are added by enrollment number lookup
 */

const Group = require('../models/Group');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');
const Notification = require('../models/Notification');
const { createNotification } = require('../utils/notificationHelper');
const { buildTeacherClassFilter, canAccessGroup } = require('../utils/accessControl');
const { normalizeEnrollment } = require('../utils/normalizers');

/**
 * Strict same-class check using canonical AcademicClass reference (with safe fallback)
 */
const isSameCanonicalAcademicClass = (leader, candidate) => {
  if (!leader || !candidate) return false;
  if (leader.academicYearRef && candidate.academicYearRef) {
    if (leader.academicYearRef.toString() !== candidate.academicYearRef.toString()) return false;
  }
  if (leader.academicClassRef && candidate.academicClassRef) {
    return leader.academicClassRef.toString() === candidate.academicClassRef.toString();
  }
  if (leader.academicClassRef || candidate.academicClassRef) {
    return false;
  }
  const sameDept =
    String(leader.department || '').trim().toLowerCase() ===
    String(candidate.department || '').trim().toLowerCase();
  const sameClass =
    String(leader.className || '').trim().toLowerCase() ===
    String(candidate.className || '').trim().toLowerCase();
  const sameYear = String(leader.year ?? '').trim() === String(candidate.year ?? '').trim();
  const sameSection =
    String(leader.section ?? '').trim().toLowerCase() ===
    String(candidate.section ?? '').trim().toLowerCase();
  return sameDept && sameClass && sameYear && sameSection;
};

/**
 * @desc    Create a new group (Student only)
 * @route   POST /api/groups
 * @access  Private (Student)
 */
const createGroup = async (req, res) => {
  try {
    const { groupName, memberEnrollments } = req.body;

    if (!groupName || groupName.trim() === '') {
      return res.status(400).json({ message: 'Group name is required and cannot be empty' });
    }

    // Derive Academic Session & Study Year strictly from the authenticated student's DB records (ignore frontend-supplied session/year)
    let resolvedYearRef = req.user.academicYearRef || null;
    let resolvedClassRef = req.user.academicClassRef || null;
    let resolvedSessionName = new Date().getFullYear().toString();
    let resolvedClassName = req.user.className || '';
    let resolvedDepartment = req.user.department || '';
    let resolvedYear = req.user.year !== undefined && req.user.year !== null ? String(req.user.year).trim() : '';
    let resolvedSection = req.user.section !== undefined && req.user.section !== null ? String(req.user.section).trim() : '';

    if (resolvedClassRef) {
      const clsDoc = await AcademicClass.findById(resolvedClassRef).populate('academicYear');
      if (!clsDoc || !clsDoc.isActive) {
        return res.status(400).json({ message: 'Your assigned Academic Class is not active' });
      }
      resolvedClassName = clsDoc.name;
      resolvedDepartment = clsDoc.department || clsDoc.name;
      resolvedYear = clsDoc.year ? String(clsDoc.year).trim() : resolvedYear;
      resolvedSection = clsDoc.section ? String(clsDoc.section).trim() : resolvedSection;
      if (clsDoc.academicYear) {
        resolvedYearRef = clsDoc.academicYear._id;
        resolvedSessionName = clsDoc.academicYear.name;
        if (clsDoc.academicYear.status === 'Archived') {
          return res.status(403).json({ message: 'Cannot create groups in an Archived Academic Session' });
        }
        const allowedYears = Array.isArray(clsDoc.academicYear.studyYears) && clsDoc.academicYear.studyYears.length > 0
          ? clsDoc.academicYear.studyYears
          : ['1', '2', '3', '4'];
        if (resolvedYear && !allowedYears.includes(resolvedYear)) {
          return res.status(400).json({ message: `Study Year ${resolvedYear} is not enabled for Academic Session '${resolvedSessionName}'` });
        }
      }
    } else if (resolvedYearRef) {
      const ayDoc = await AcademicYear.findById(resolvedYearRef);
      if (ayDoc) {
        resolvedSessionName = ayDoc.name;
        if (ayDoc.status === 'Archived') {
          return res.status(403).json({ message: 'Cannot create groups in an Archived Academic Session' });
        }
        const allowedYears = Array.isArray(ayDoc.studyYears) && ayDoc.studyYears.length > 0
          ? ayDoc.studyYears
          : ['1', '2', '3', '4'];
        if (resolvedYear && !allowedYears.includes(resolvedYear)) {
          return res.status(400).json({ message: `Study Year ${resolvedYear} is not enabled for Academic Session '${resolvedSessionName}'` });
        }
      }
    }

    // Check if group name already exists (either groupName or legacy name)
    const existingName = await Group.findOne({ 
      $or: [{ groupName: groupName.trim() }, { name: groupName.trim() }] 
    });
    
    if (existingName) {
      return res.status(400).json({ message: 'Group name already exists. Please choose a different name.' });
    }

    // Check if this student already leads or is in a group
    const existingGroup = await Group.findOne({
      $or: [{ leader: req.user._id }, { members: req.user._id }],
    });

    if (existingGroup) {
      return res.status(409).json({ message: 'You are already part of a group' });
    }

    // Resolve member enrollment numbers to user IDs
    let memberIds = [req.user._id]; // Leader is always a member

    if (memberEnrollments && memberEnrollments.length > 0) {
      const normalizedList = memberEnrollments
        .map((e) => normalizeEnrollment(String(e || '')))
        .filter(Boolean);

      if (new Set(normalizedList).size !== normalizedList.length) {
        return res.status(400).json({ message: 'Duplicate enrollment numbers are not allowed' });
      }

      if (normalizedList.length + 1 > 4) {
        return res.status(400).json({ message: 'A group can have a maximum of 4 members' });
      }
      for (const enrollment of normalizedList) {
        const member = await User.findOne({
          enrollmentNumber: { $regex: new RegExp(`^${enrollment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          role: 'student',
        });

        if (!member) {
          return res.status(404).json({
            message: `Student with enrollment number '${enrollment}' not found`,
          });
        }

        if (!member.isActive) {
          return res.status(400).json({
            message: `Student '${member.name}' (${enrollment}) is inactive and cannot be added`,
          });
        }

        if (member._id.toString() === req.user._id.toString()) {
          return res.status(400).json({ message: 'You are already the group leader' });
        }

        // Strict same AcademicClass / AcademicYear / Department / Year / Section validation
        if (!isSameCanonicalAcademicClass(req.user, member)) {
          return res.status(400).json({
            message: `Student '${member.name}' (${enrollment}) does not belong to your exact Academic Class`,
          });
        }

        // Check if this member is already in another group (leader or member)
        const memberInGroup = await Group.findOne({
          $or: [{ leader: member._id }, { members: member._id }],
        });
        if (memberInGroup) {
          return res.status(409).json({
            message: `Student '${member.name}' (${enrollment}) is already in another group`,
          });
        }

        if (!memberIds.some((id) => id.toString() === member._id.toString())) {
          memberIds.push(member._id);
        }
      }
    }

    // Create the group with the creator as leader (using DB-derived Academic Session & Class)
    const group = await Group.create({
      groupName: groupName.trim(),
      name: groupName.trim(), // Explicit mapping for legacy unique index
      leader: req.user._id,
      members: memberIds,
      academicYear: resolvedSessionName,
      className: resolvedClassName,
      department: resolvedDepartment,
      section: resolvedSection,
      year: resolvedYear,
      academicYearRef: resolvedYearRef,
      academicClassRef: resolvedClassRef,
      phase: 'formation',
    });

    // Populate for response
    const populatedGroup = await Group.findById(group._id)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber');

    // Notify all added members
    const formattedDate = new Date().toLocaleString();
    for (const memberId of memberIds) {
      if (memberId.toString() !== req.user._id.toString()) {
        await createNotification({
          recipient: memberId,
          sender: req.user._id,
          title: 'Group Invitation',
          message: `[Group Invite] Group: "${groupName}" | Project: "N/A" | User: "${req.user.name}" | Date: ${formattedDate}`,
          type: 'group_invite',
          link: '/student/group',
        });
      }
    }

    res.status(201).json({
      message: 'Group created successfully',
      group: populatedGroup,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Group name already exists. Please choose a different name.' });
    }
    console.error('Create Group Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get current user's group
 * @route   GET /api/groups/my-group
 * @access  Private (Student)
 */
const getMyGroup = async (req, res) => {
  try {
    const group = await Group.findOne({
      $or: [{ leader: req.user._id }, { members: req.user._id }],
    })
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department phoneNumber');

    if (!group) {
      return res.status(404).json({ message: 'You are not part of any group yet' });
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error('Get My Group Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Add a member to the group (Leader only)
 * @route   POST /api/groups/add-member
 * @access  Private (Student - Group Leader)
 */
const addMember = async (req, res) => {
  try {
    const { enrollmentNumber } = req.body;

    const group = await Group.findOne({ leader: req.user._id });
    if (!group) {
      return res.status(403).json({ message: 'Only the group leader can add members' });
    }

    if (group.projectStatus === 'approved') {
      return res.status(400).json({ message: 'Cannot modify group members after project has been approved' });
    }

    if (group.members.length >= 4) {
      return res.status(400).json({ message: 'Group size limit reached (Max 4 members)' });
    }

    const cleanEnrollment = normalizeEnrollment(String(enrollmentNumber || ''));
    if (!cleanEnrollment) {
      return res.status(400).json({ message: 'Enrollment number is required' });
    }

    const newMember = await User.findOne({
      enrollmentNumber: { $regex: new RegExp(`^${cleanEnrollment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
      role: 'student',
    });
    if (!newMember) {
      return res.status(404).json({ message: `Student with enrollment '${cleanEnrollment}' not found` });
    }

    if (!newMember.isActive) {
      return res.status(400).json({ message: `Student '${newMember.name}' is inactive and cannot be added` });
    }

    // Strict same AcademicClass / AcademicYear / Department / Year / Section validation
    if (!isSameCanonicalAcademicClass(req.user, newMember)) {
      return res.status(400).json({
        message: `Student '${newMember.name}' (${cleanEnrollment}) does not belong to your exact Academic Class`,
      });
    }

    if (group.members.some((m) => m.toString() === newMember._id.toString())) {
      return res.status(409).json({ message: 'This student is already in your group' });
    }

    // Check if already in another group (leader or member)
    const alreadyInGroup = await Group.findOne({
      _id: { $ne: group._id },
      $or: [{ leader: newMember._id }, { members: newMember._id }],
    });
    if (alreadyInGroup) {
      return res.status(409).json({ message: 'This student is already in another group' });
    }

    group.members.push(newMember._id);
    await group.save();

    const formattedDate = new Date().toLocaleString();
    await createNotification({
      recipient: newMember._id,
      sender: req.user._id,
      title: 'Group Invitation',
      message: `[Group Invite] Group: "${group.groupName}" | Project: "${group.projectDetails?.title || 'N/A'}" | User: "${req.user.name}" | Date: ${formattedDate}`,
      type: 'group_invite',
      link: '/student/group',
    });

    const updated = await Group.findById(group._id)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber');

    res.status(200).json({ message: 'Member added successfully', group: updated });
  } catch (error) {
    console.error('Add Member Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Remove a member from the group (Leader only)
 * @route   DELETE /api/groups/remove-member/:memberId
 * @access  Private (Student - Group Leader)
 */
const removeMember = async (req, res) => {
  try {
    const { memberId } = req.params;

    const group = await Group.findOne({ leader: req.user._id });
    if (!group) {
      return res.status(403).json({ message: 'Only the group leader can remove members' });
    }

    if (group.projectStatus === 'approved') {
      return res.status(400).json({ message: 'Cannot modify group members after project has been approved' });
    }

    if (memberId === req.user._id.toString()) {
      return res.status(400).json({ message: 'Leader cannot remove themselves from the group' });
    }

    group.members = group.members.filter((m) => m.toString() !== memberId);
    await group.save();

    res.status(200).json({ message: 'Member removed successfully' });
  } catch (error) {
    console.error('Remove Member Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all groups (Admin only)
 * @route   GET /api/groups/all
 * @access  Private (Admin)
 */
const getAllGroups = async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'teacher') {
      filter = buildTeacherClassFilter(req.user);
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter.academicYearRef = req.query.academicYearId;
    }

    if (req.user.role === 'teacher') {
      const teacherScope = buildTeacherClassFilter(req.user);
      filter = Object.keys(filter).length > 0 ? { $and: [filter, teacherScope] } : teacherScope;
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter = Object.keys(filter).length > 0
        ? { $and: [filter, { academicYearRef: req.query.academicYearId }] }
        : { academicYearRef: req.query.academicYearId };
    }

    const groups = await Group.find(filter)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department')
      .sort({ createdAt: -1 });

    res.status(200).json({ groups, total: groups.length });
  } catch (error) {
    console.error('Get All Groups Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get group by ID
 * @route   GET /api/groups/:id
 * @access  Private
 */
const getGroupById = async (req, res) => {
  try {
    const group = await Group.findById(req.params.id)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department');

    if (!group) {
      return res.status(404).json({ message: 'Group not found' });
    }

    if (!canAccessGroup(req.user, group)) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to view this group' });
    }

    res.status(200).json({ group });
  } catch (error) {
    console.error('Get Group By ID Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get groups assigned to a guide
 * @route   GET /api/groups/guide-groups
 * @access  Private (Guide)
 */
const getGuideGroups = async (req, res) => {
  try {
    const groups = await Group.find({ guide: req.user._id, guideStatus: 'accepted' })
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .sort({ createdAt: -1 });

    res.status(200).json({ groups, total: groups.length });
  } catch (error) {
    console.error('Get Guide Groups Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Search groups by Group Name, Leader Name, or Project Title
 * @route   GET /api/groups/search
 * @access  Private (Admin, Teacher)
 */
const searchGroups = async (req, res) => {
  try {
    const query = req.query.query || '';
    let filter = {};

    if (query) {
      const searchRegex = new RegExp(query, 'i');
      
      // Find students whose name matches the search query
      const matchingUsers = await User.find({
        name: { $regex: searchRegex },
        role: 'student'
      }).select('_id');
      
      const userIds = matchingUsers.map(u => u._id);
      
      filter = {
        $or: [
          { groupName: { $regex: searchRegex } },
          { 'projectDetails.title': { $regex: searchRegex } },
          { leader: { $in: userIds } }
        ]
      };
    }

    if (req.user.role === 'teacher') {
      const teacherScope = buildTeacherClassFilter(req.user);
      filter = Object.keys(filter).length > 0 ? { $and: [filter, teacherScope] } : teacherScope;
    } else if (req.user.role === 'admin' && req.query.academicYearId) {
      filter = Object.keys(filter).length > 0
        ? { $and: [filter, { academicYearRef: req.query.academicYearId }] }
        : { academicYearRef: req.query.academicYearId };
    }

    const groups = await Group.find(filter)
      .populate('leader', 'name email enrollmentNumber')
      .populate('members', 'name email enrollmentNumber')
      .populate('guide', 'name email facultyId department')
      .sort({ createdAt: -1 });

    const formatted = groups.map(g => ({
      groupId: g._id,
      groupName: g.groupName,
      projectTitle: g.projectDetails?.title || '',
      leaderName: g.leader?.name || '',
      members: (g.members || []).map(m => ({
        id: m._id,
        name: m.name,
        enrollmentNumber: m.enrollmentNumber
      })),
      guideName: g.guide?.name || null,
      projectStatus: g.projectStatus
    }));

    res.status(200).json(formatted);
  } catch (error) {
    console.error('Search Groups Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all eligible classmates from the student's exact AcademicClass who are not in any group
 * @route   GET /api/groups/eligible-students
 * @access  Private (Student)
 */
const getEligibleClassmates = async (req, res) => {
  try {
    const search = String(req.query.search || '').trim();
    const stuFilter = {
      role: 'student',
      isActive: true,
      _id: { $ne: req.user._id },
    };

    if (req.user.academicClassRef) {
      stuFilter.academicClassRef = req.user.academicClassRef;
      if (req.user.academicYearRef) {
        stuFilter.academicYearRef = req.user.academicYearRef;
      }
    } else {
      if (req.user.academicYearRef) stuFilter.academicYearRef = req.user.academicYearRef;
      stuFilter.department = req.user.department;
      stuFilter.year = req.user.year;
      stuFilter.section = req.user.section;
    }

    if (search) {
      const rx = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      stuFilter.$or = [{ name: rx }, { enrollmentNumber: rx }];
    }

    const [classmates, existingGroups] = await Promise.all([
      User.find(stuFilter)
        .select('name enrollmentNumber email department year section academicClassRef academicYearRef')
        .sort({ enrollmentNumber: 1, name: 1 })
        .lean(),
      Group.find({}).select('leader members').lean(),
    ]);

    const groupedStudentIds = new Set();
    for (const g of existingGroups) {
      if (g.leader) groupedStudentIds.add(g.leader.toString());
      for (const m of g.members || []) {
        if (m) groupedStudentIds.add(m.toString());
      }
    }

    const eligibleStudents = classmates.filter(
      (s) => !groupedStudentIds.has(s._id.toString())
    );

    res.status(200).json({
      students: eligibleStudents,
      total: eligibleStudents.length,
    });
  } catch (error) {
    console.error('Get Eligible Classmates Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  createGroup,
  getMyGroup,
  addMember,
  removeMember,
  getAllGroups,
  getGroupById,
  getGuideGroups,
  searchGroups,
  getEligibleClassmates,
};
