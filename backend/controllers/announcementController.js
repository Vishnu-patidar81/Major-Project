/**
 * announcementController.js - Announcement System Controllers
 * Handles posting, local attachment saving, dynamic audience scoping
 * (Year, Class, Groups), deduplicated notifications, and read tracking.
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const Announcement = require('../models/Announcement');
const Group = require('../models/Group');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const AcademicClass = require('../models/AcademicClass');
const { createNotification } = require('../utils/notificationHelper');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

/**
 * Helper: Processes incoming base64 file attachments, saving new ones to disk
 * and returning the updated metadata array.
 */
const processAttachments = (attachmentsInput) => {
  if (!attachmentsInput || !Array.isArray(attachmentsInput)) return [];

  const uploadsDir = path.join(__dirname, '../uploads');
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }

  return attachmentsInput
    .map((file) => {
      if (file.filePath && !file.data) {
        return {
          fileName: file.fileName,
          originalName: file.originalName || file.name,
          mimeType: file.mimeType,
          filePath: file.filePath,
          fileSize: file.fileSize,
        };
      }

      if (file.data) {
        try {
          const base64Data = file.data.split(';base64,').pop();
          const uniqueFileName = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}-${file.name}`;
          const filePathOnDisk = path.join(uploadsDir, uniqueFileName);

          fs.writeFileSync(filePathOnDisk, base64Data, { encoding: 'base64' });

          return {
            fileName: uniqueFileName,
            originalName: file.name,
            mimeType: file.mimeType,
            filePath: `/uploads/${uniqueFileName}`,
            fileSize: Buffer.byteLength(base64Data, 'base64'),
          };
        } catch (err) {
          console.error('File save error:', err);
        }
      }

      return null;
    })
    .filter(Boolean);
};

/**
 * @desc    Create a new announcement (Teacher, Guide, or Admin)
 * @route   POST /api/announcements
 * @access  Private (Teacher, Guide, Admin)
 */
const createAnnouncement = async (req, res) => {
  try {
    const {
      title,
      topic,
      message,
      attachments,
      targetType,
      targetGroups,
      targetAcademicYear,
      targetClassRef,
      publishDate,
      expiryDate,
    } = req.body;

    if (!title || !title.trim() || !message || !message.trim()) {
      return res.status(400).json({ message: 'Title and message are required' });
    }

    const now = new Date();
    const pubDate = publishDate ? new Date(publishDate) : now;
    const expDate = expiryDate ? new Date(expiryDate) : undefined;

    if (Number.isNaN(pubDate.getTime())) {
      return res.status(400).json({ message: 'Invalid publishDate' });
    }
    if (expDate && (Number.isNaN(expDate.getTime()) || expDate <= pubDate)) {
      return res.status(400).json({ message: 'Expiry date must be after publish date' });
    }

    const status = pubDate > now ? 'scheduled' : 'published';
    const processedFiles = processAttachments(attachments);
    const creatorRole = req.user.role === 'teacher' && req.query.mode === 'guide' ? 'guide' : req.user.role;

    const announcementData = {
      title: title.trim(),
      topic: (topic && topic.trim()) || 'General Notice',
      message: message.trim(),
      attachments: processedFiles,
      createdBy: req.user._id,
      creatorRole,
      targetType,
      publishDate: pubDate,
      status,
      expiryDate: expDate,
    };

    // Map of recipientId -> notification link
    const recipientLinks = new Map();

    if (targetType === 'year') {
      if (req.user.role !== 'admin') {
        return res.status(403).json({ message: 'Only Admin can post academic-year announcements' });
      }
      if (!targetAcademicYear || !isValidId(targetAcademicYear)) {
        return res.status(400).json({ message: 'Valid targetAcademicYear is required for year announcements' });
      }
      const yr = await AcademicYear.findById(targetAcademicYear);
      if (!yr) return res.status(404).json({ message: 'Academic year not found' });
      if (yr.status === 'Archived') {
        return res.status(403).json({ message: 'Cannot publish announcements to an Archived academic year' });
      }

      announcementData.targetAcademicYear = yr._id;

      const yearUsers = await User.find({
        academicYearRef: yr._id,
        isActive: true,
        role: { $in: ['student', 'teacher', 'guide'] },
      }).select('_id role');

      for (const u of yearUsers) {
        const link = u.role === 'student' ? '/student/announcements' : u.role === 'teacher' ? '/teacher/announcements' : '/guide/announcements';
        recipientLinks.set(u._id.toString(), link);
      }
    } else if (targetType === 'class') {
      if (req.user.role === 'admin') {
        if (!targetClassRef || !isValidId(targetClassRef)) {
          return res.status(400).json({ message: 'Valid targetClassRef is required for Admin class announcements' });
        }
        const cls = await AcademicClass.findById(targetClassRef).populate('academicYear');
        if (!cls) return res.status(404).json({ message: 'Academic class not found' });
        if (targetAcademicYear && cls.academicYear?._id.toString() !== targetAcademicYear.toString()) {
          return res.status(400).json({ message: 'Selected class does not belong to the selected academic year' });
        }
        if (cls.academicYear?.status === 'Archived') {
          return res.status(403).json({ message: 'Cannot publish announcements to an Archived academic year' });
        }

        announcementData.targetAcademicYear = cls.academicYear?._id || null;
        announcementData.targetClassRef = cls._id;
        announcementData.targetClass = cls.name;
        announcementData.targetSection = cls.section ? String(cls.section) : '';

        const legacyOr = [{ academicClassRef: cls._id }, { assignedClasses: cls._id }];
        if (cls.name) {
          const leg = { className: cls.name };
          if (cls.academicYear?._id) leg.academicYearRef = cls.academicYear._id;
          if (cls.section) leg.section = { $in: [cls.section, Number(cls.section)].filter((v) => !Number.isNaN(v)) };
          legacyOr.push(leg);
        }

        const classUsers = await User.find({
          isActive: true,
          role: { $in: ['student', 'teacher'] },
          $or: legacyOr,
        }).select('_id role');

        for (const u of classUsers) {
          recipientLinks.set(u._id.toString(), u.role === 'student' ? '/student/announcements' : '/teacher/announcements');
        }
      } else if (req.user.role === 'teacher') {
        // Teacher class announcement (supports assignedClasses or legacy className/section)
        let resolvedClass = req.user.className;
        let resolvedSection = req.user.section;

        if (targetClassRef) {
          const authorizedIds = [
            ...(req.user.academicClassRef ? [req.user.academicClassRef.toString()] : []),
            ...(req.user.assignedClasses || []).map((c) => c.toString()),
          ];
          if (!authorizedIds.includes(targetClassRef.toString())) {
            return res.status(403).json({ message: 'Access denied: You are not assigned to this class' });
          }
          const cls = await AcademicClass.findById(targetClassRef);
          if (!cls) return res.status(404).json({ message: 'Class not found' });
          announcementData.targetClassRef = cls._id;
          announcementData.targetAcademicYear = cls.academicYear;
          resolvedClass = cls.name;
          resolvedSection = cls.section;
        }

        announcementData.targetClass = resolvedClass;
        announcementData.targetSection = resolvedSection ? String(resolvedSection) : '';

        const studentFilter = { role: 'student', isActive: true };
        if (announcementData.targetClassRef) {
          studentFilter.$or = [
            { academicClassRef: announcementData.targetClassRef },
            { className: resolvedClass, section: resolvedSection },
          ];
        } else {
          studentFilter.className = resolvedClass;
          studentFilter.section = resolvedSection;
        }

        const classStudents = await User.find(studentFilter).select('_id');
        for (const s of classStudents) {
          recipientLinks.set(s._id.toString(), '/student/announcements');
        }
      } else {
        return res.status(403).json({ message: 'Only class Teachers or Admin can post class announcements' });
      }
    } else if (targetType === 'groups') {
      if (!targetGroups || !Array.isArray(targetGroups) || targetGroups.length === 0) {
        return res.status(400).json({ message: 'Target groups list is required' });
      }

      const groupFilter = { _id: { $in: targetGroups } };
      if (req.user.role !== 'admin') {
        groupFilter.guide = req.user._id;
        groupFilter.guideStatus = 'accepted';
      }

      const validGroups = await Group.find(groupFilter)
        .populate('leader', '_id')
        .populate('members', '_id');

      if (validGroups.length !== targetGroups.length) {
        return res.status(403).json({ message: 'One or more selected groups are unauthorized or invalid' });
      }

      if (req.user.role === 'admin' && targetAcademicYear) {
        const crossYear = validGroups.some(
          (g) => !g.academicYearRef || g.academicYearRef.toString() !== targetAcademicYear.toString()
        );
        if (crossYear) {
          return res.status(400).json({ message: 'Selected group(s) do not belong to the selected academic year' });
        }
        announcementData.targetAcademicYear = targetAcademicYear;
      } else if (validGroups[0]?.academicYearRef) {
        announcementData.targetAcademicYear = validGroups[0].academicYearRef;
      }

      announcementData.targetGroups = targetGroups;

      for (const group of validGroups) {
        if (group.leader) recipientLinks.set(group.leader._id.toString(), '/student/announcements');
        for (const m of group.members || []) {
          recipientLinks.set(m._id.toString(), '/student/announcements');
        }
        if (req.user.role === 'admin' && group.guide && group.guideStatus === 'accepted') {
          recipientLinks.set(group.guide.toString(), '/guide/announcements');
        }
      }
    } else {
      return res.status(400).json({ message: 'Invalid target type' });
    }

    const announcement = await Announcement.create(announcementData);

    // Send deduplicated notifications immediately if published now
    if (status === 'published') {
      const notifTitle =
        req.user.role === 'admin'
          ? `[Admin Announcement] ${announcement.topic}`
          : req.user.role === 'teacher'
            ? '[New Teacher Announcement]'
            : '[New Guide Announcement]';

      for (const [recipientId, link] of recipientLinks.entries()) {
        if (recipientId === req.user._id.toString()) continue;
        await createNotification({
          recipient: recipientId,
          sender: req.user._id,
          title: notifTitle,
          message: `${req.user.name} posted an announcement: "${announcement.title}"`,
          type: 'announcement',
          link,
        });
      }
    }

    res.status(201).json({
      message: status === 'scheduled' ? 'Announcement scheduled (notifications will not auto-send without a cron job)' : 'Announcement created successfully',
      announcement,
      notifiedCount: status === 'published' ? recipientLinks.size : 0,
    });
  } catch (error) {
    console.error('Create Announcement Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get announcements feed
 * @route   GET /api/announcements
 * @access  Private
 */
const getAnnouncements = async (req, res) => {
  try {
    const now = new Date();
    const activeFilter = {
      $and: [
        {
          $or: [
            { expiryDate: { $exists: false } },
            { expiryDate: null },
            { expiryDate: { $gt: now } },
          ],
        },
        {
          $or: [
            { publishDate: { $exists: false } },
            { publishDate: null },
            { publishDate: { $lte: now } },
          ],
        },
      ],
    };

    if (req.user.role === 'student') {
      const studentGroup = await Group.findOne({
        $or: [{ leader: req.user._id }, { members: req.user._id }],
      });

      const audienceOr = [
        {
          targetType: 'class',
          targetClass: req.user.className,
          targetSection: req.user.section != null ? String(req.user.section) : undefined,
        },
      ];

      if (req.user.academicClassRef) {
        audienceOr.push({ targetType: 'class', targetClassRef: req.user.academicClassRef });
      }
      if (studentGroup) {
        audienceOr.push({ targetType: 'groups', targetGroups: studentGroup._id });
      }
      if (req.user.academicYearRef) {
        audienceOr.push({ targetType: 'year', targetAcademicYear: req.user.academicYearRef });
      }

      const filter = {
        $and: [...activeFilter.$and, { $or: audienceOr }],
      };

      const announcements = await Announcement.find(filter)
        .populate('createdBy', 'name role')
        .sort({ publishDate: -1, createdAt: -1 });

      const formatted = announcements.map((ann) => {
        const obj = ann.toObject();
        obj.isRead = ann.readBy.some((id) => id.toString() === req.user._id.toString());
        return obj;
      });

      return res.status(200).json({ announcements: formatted });
    } else if (req.user.role === 'admin') {
      const filter = { createdBy: req.user._id };
      if (req.query.academicYearId) filter.targetAcademicYear = req.query.academicYearId;
      if (req.query.targetType) filter.targetType = req.query.targetType;
      if (req.query.topic) filter.topic = req.query.topic;
      if (req.query.search && req.query.search.trim()) {
        const rx = new RegExp(req.query.search.trim(), 'i');
        filter.$or = [{ title: rx }, { message: rx }, { topic: rx }];
      }

      const announcements = await Announcement.find(filter)
        .populate('targetAcademicYear', 'name')
        .populate('targetClassRef', 'name section')
        .populate('targetGroups', 'groupName')
        .sort({ createdAt: -1 });

      const withStatus = announcements.map((ann) => {
        const obj = ann.toObject();
        if (obj.expiryDate && new Date(obj.expiryDate) <= now) {
          obj.effectiveStatus = 'expired';
        } else if (obj.publishDate && new Date(obj.publishDate) > now) {
          obj.effectiveStatus = 'scheduled';
        } else {
          obj.effectiveStatus = 'published';
        }
        return obj;
      });

      const finalFiltered = req.query.status
        ? withStatus.filter((a) => a.effectiveStatus === req.query.status)
        : withStatus;

      return res.status(200).json({ announcements: finalFiltered });
    } else {
      const filter = {
        ...activeFilter,
        createdBy: req.user._id,
      };

      const announcements = await Announcement.find(filter)
        .populate('targetGroups', 'groupName')
        .sort({ createdAt: -1 });

      return res.status(200).json({ announcements });
    }
  } catch (error) {
    console.error('Get Announcements Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update a posted announcement
 * @route   PUT /api/announcements/:id
 * @access  Private (Teacher, Guide, Admin)
 */
const updateAnnouncement = async (req, res) => {
  try {
    const { title, topic, message, attachments, targetGroups, expiryDate } = req.body;
    const announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    if (announcement.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Unauthorized to update this announcement' });
    }

    const processedFiles = processAttachments(attachments);

    announcement.attachments.forEach((oldFile) => {
      const isRetained = processedFiles.some((newFile) => newFile.filePath === oldFile.filePath);
      if (!isRetained) {
        const oldPath = path.join(__dirname, '..', oldFile.filePath);
        if (fs.existsSync(oldPath)) {
          try { fs.unlinkSync(oldPath); } catch (e) { console.error('Delete old file error:', e); }
        }
      }
    });

    announcement.title = title || announcement.title;
    if (topic) announcement.topic = topic.trim();
    announcement.message = message || announcement.message;
    announcement.attachments = processedFiles;
    announcement.expiryDate = expiryDate ? new Date(expiryDate) : undefined;

    if (announcement.targetType === 'groups' && targetGroups) {
      const groupFilter = { _id: { $in: targetGroups } };
      if (req.user.role !== 'admin') {
        groupFilter.guide = req.user._id;
        groupFilter.guideStatus = 'accepted';
      }
      const validGroups = await Group.find(groupFilter);
      if (validGroups.length !== targetGroups.length) {
        return res.status(403).json({ message: 'Unauthorized target groups selected' });
      }
      announcement.targetGroups = targetGroups;
    }

    await announcement.save();

    res.status(200).json({ message: 'Announcement updated successfully', announcement });
  } catch (error) {
    console.error('Update Announcement Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Delete a posted announcement
 * @route   DELETE /api/announcements/:id
 * @access  Private (Teacher, Guide, Admin)
 */
const deleteAnnouncement = async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);

    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    if (announcement.createdBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Unauthorized to delete this announcement' });
    }

    announcement.attachments.forEach((file) => {
      const filePathOnDisk = path.join(__dirname, '..', file.filePath);
      if (fs.existsSync(filePathOnDisk)) {
        try { fs.unlinkSync(filePathOnDisk); } catch (e) { console.error('Delete attachment error:', e); }
      }
    });

    await Announcement.findByIdAndDelete(req.params.id);

    res.status(200).json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    console.error('Delete Announcement Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Mark announcement as read
 * @route   PUT /api/announcements/:id/read
 * @access  Private (Student)
 */
const markAsRead = async (req, res) => {
  try {
    const announcement = await Announcement.findById(req.params.id);
    if (!announcement) {
      return res.status(404).json({ message: 'Announcement not found' });
    }

    if (!announcement.readBy.some((id) => id.toString() === req.user._id.toString())) {
      announcement.readBy.push(req.user._id);
      await announcement.save();
    }

    res.status(200).json({ message: 'Announcement marked as read' });
  } catch (error) {
    console.error('Mark Read Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  createAnnouncement,
  getAnnouncements,
  updateAnnouncement,
  deleteAnnouncement,
  markAsRead,
};
