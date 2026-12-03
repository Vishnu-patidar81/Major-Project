/**
 * submissionController.js - Controllers for Student File Submission & Review
 */

const crypto = require('crypto');
const Submission = require('../models/Submission');
const Group = require('../models/Group');
const User = require('../models/User');
const { createNotification } = require('../utils/notificationHelper');

/**
 * @desc    Get available recipients for a student (class teacher and assigned guide)
 * @route   GET /api/submissions/recipients
 * @access  Private (Student)
 */
const getRecipients = async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied: Only students can fetch recipients' });
    }

    // 1. Get student's class teacher(s)
    const teachers = await User.find({
      role: 'teacher',
      className: req.user.className,
      section: req.user.section,
      isActive: true,
    }).select('name email');

    // 2. Get student's group guide
    let guide = null;
    const group = await Group.findOne({
      members: req.user._id,
    }).populate('guide', 'name email');

    if (group && group.guide && group.guideStatus === 'accepted') {
      guide = group.guide;
    }

    res.status(200).json({ teachers, guide });
  } catch (error) {
    console.error('Get Recipients Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Generate authentication parameters for ImageKit client-side upload
 * @route   GET /api/submissions/imagekit-auth
 * @access  Private
 */
const getImageKitAuth = async (req, res) => {
  try {
    const token = crypto.randomBytes(16).toString('hex');
    const expire = Math.floor(Date.now() / 1000) + 1800; // 30 minutes expiry
    const privateKey = process.env.IMAGEKIT_PRIVATE_KEY || 'dummy_private_key';
    const publicKey = process.env.IMAGEKIT_PUBLIC_KEY || 'dummy_public_key';
    const urlEndpoint = process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/dummy/';

    const signature = crypto
      .createHmac('sha1', privateKey)
      .update(token + expire)
      .digest('hex');

    res.status(200).json({
      token,
      expire,
      signature,
      publicKey,
      urlEndpoint,
    });
  } catch (error) {
    console.error('ImageKit Auth Parameters Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Submit a new file submission
 * @route   POST /api/submissions/submit
 * @access  Private (Student)
 */
const submitFile = async (req, res) => {
  try {
    const {
      title,
      description,
      submittedTo,
      submissionType,
      fileName,
      fileUrl,
      imageKitFileId,
      fileSize,
    } = req.body;

    if (!title || !description || !submittedTo || !submissionType || !fileName || !fileUrl || !imageKitFileId || !fileSize) {
      return res.status(400).json({ message: 'All submission and file metadata fields are required' });
    }

    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied: Only students can upload submissions' });
    }

    // Verify student has className and section
    if (!req.user.className || !req.user.section) {
      return res.status(400).json({ message: 'Profile incomplete: Student has no assigned class or section' });
    }

    // Create submission document
    const submission = new Submission({
      title,
      description,
      fileName,
      fileUrl,
      imageKitFileId,
      fileSize,
      submittedBy: req.user._id,
      submittedTo,
      submissionType,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
      className: req.user.className,
      section: req.user.section,
      versions: [
        {
          versionNumber: 1,
          fileName,
          fileUrl,
          imageKitFileId,
          fileSize,
          uploadedBy: req.user._id,
          uploadedAt: new Date(),
          status: 'Pending Review',
        },
      ],
    });

    await submission.save();

    // Notify the recipient (Teacher or Guide)
    await createNotification({
      recipient: submittedTo,
      sender: req.user._id,
      title: 'New File Submission',
      message: `[File Submission] Student "${req.user.name}" submitted "${title}" for review.`,
      type: 'general',
      link: submissionType === 'teacher' ? '/teacher/submissions' : '/guide/submissions',
      relatedEntity: submission._id,
      entityModel: 'User',
    });

    res.status(201).json({ message: 'Submission uploaded successfully', submission });
  } catch (error) {
    console.error('Submit File Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Submit a new version of an existing submission
 * @route   POST /api/submissions/:id/version
 * @access  Private (Student)
 */
const submitNewVersion = async (req, res) => {
  try {
    const { id } = req.params;
    const { fileName, fileUrl, imageKitFileId, fileSize } = req.body;

    if (!fileName || !fileUrl || !imageKitFileId || !fileSize) {
      return res.status(400).json({ message: 'All file metadata fields are required' });
    }

    const submission = await Submission.findById(id);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    // Security Check: Student can only submit versions to their own submissions
    if (submission.submittedBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied: You can only add versions to your own submissions' });
    }

    const nextVersionNumber = submission.versions.length + 1;

    // Push new version to versions history
    submission.versions.push({
      versionNumber: nextVersionNumber,
      fileName,
      fileUrl,
      imageKitFileId,
      fileSize,
      uploadedBy: req.user._id,
      uploadedAt: new Date(),
      status: 'Pending Review',
    });

    // Update parent document's latest version fields and reset status
    submission.fileName = fileName;
    submission.fileUrl = fileUrl;
    submission.imageKitFileId = imageKitFileId;
    submission.fileSize = fileSize;
    submission.status = 'Pending Review';
    
    // Clear review details for the new version
    submission.review = '';
    submission.comments = '';
    submission.reviewedBy = undefined;
    submission.reviewedAt = undefined;
    submission.reviewAttachment = undefined;

    await submission.save();

    // Notify the recipient (Teacher or Guide)
    await createNotification({
      recipient: submission.submittedTo,
      sender: req.user._id,
      title: 'New Submission Version',
      message: `[File Submission] Student "${req.user.name}" uploaded version ${nextVersionNumber} of "${submission.title}".`,
      type: 'general',
      link: submission.submissionType === 'teacher' ? '/teacher/submissions' : '/guide/submissions',
      relatedEntity: submission._id,
      entityModel: 'User',
    });

    res.status(200).json({ message: `Version ${nextVersionNumber} submitted successfully`, submission });
  } catch (error) {
    console.error('Submit Version Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get all submissions for the logged-in student
 * @route   GET /api/submissions/student
 * @access  Private (Student)
 */
const getStudentSubmissions = async (req, res) => {
  try {
    if (req.user.role !== 'student') {
      return res.status(403).json({ message: 'Access denied: Only students can view their submissions' });
    }

    const submissions = await Submission.find({ submittedBy: req.user._id })
      .populate('submittedTo', 'name role email')
      .populate('reviewedBy', 'name role')
      .populate('versions.reviewedBy', 'name role')
      .sort({ updatedAt: -1 });

    res.status(200).json({ submissions });
  } catch (error) {
    console.error('Get Student Submissions Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Get student submissions for a reviewer (Teacher or Guide)
 * @route   GET /api/submissions/reviewer
 * @access  Private (Teacher / Guide)
 */
const getReviewerSubmissions = async (req, res) => {
  try {
    const isTeacher = req.user.role === 'teacher';
    const isGuide = req.user.role === 'guide';

    if (!isTeacher && !isGuide) {
      return res.status(403).json({ message: 'Access denied: Only teachers and guides can view submissions' });
    }

    const mode = req.query.mode || req.user.role;
    let filter = {};

    if (mode === 'guide') {
      // Guide can only see files submitted directly to them as guide
      filter = {
        submittedTo: req.user._id,
        submissionType: 'guide',
      };
    } else if (mode === 'teacher') {
      // Teacher can switch mode or view submissions of their own class and section
      if (!req.user.className || !req.user.section) {
        return res.status(400).json({ message: 'Teacher profile incomplete: no className or section assigned' });
      }
      filter = {
        className: req.user.className,
        section: req.user.section,
        submissionType: 'teacher',
      };
    } else {
      return res.status(400).json({ message: 'Invalid query mode parameter' });
    }

    const submissions = await Submission.find(filter)
      .populate('submittedBy', 'name email enrollmentNumber className section')
      .populate('submittedTo', 'name email')
      .populate('reviewedBy', 'name')
      .populate('versions.reviewedBy', 'name')
      .sort({ updatedAt: -1 });

    res.status(200).json({ submissions });
  } catch (error) {
    console.error('Get Reviewer Submissions Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Review/comment and update status of a student submission
 * @route   PUT /api/submissions/:id/review
 * @access  Private (Teacher / Guide)
 */
const reviewSubmission = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, review, comments, reviewAttachment } = req.body;

    if (!status) {
      return res.status(400).json({ message: 'Review status is required' });
    }

    const validStatuses = ['Pending Review', 'Reviewed', 'Needs Changes', 'Approved'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status value' });
    }

    const submission = await Submission.findById(id);
    if (!submission) {
      return res.status(404).json({ message: 'Submission not found' });
    }

    // Security Check: Make sure reviewer is authorized to review this submission
    let isAuthorized = false;
    if (submission.submittedTo.toString() === req.user._id.toString()) {
      isAuthorized = true;
    } else if (req.user.role === 'teacher' && submission.submissionType === 'teacher') {
      if (submission.className === req.user.className && submission.section === req.user.section) {
        isAuthorized = true;
      }
    }

    if (!isAuthorized) {
      return res.status(403).json({ message: 'Access denied: You are not authorized to review this submission' });
    }

    // Update parent submission document with latest review info
    submission.status = status;
    submission.review = review || '';
    submission.comments = comments || '';
    submission.reviewedBy = req.user._id;
    submission.reviewedAt = new Date();
    
    if (reviewAttachment && reviewAttachment.fileUrl) {
      submission.reviewAttachment = reviewAttachment;
    } else {
      submission.reviewAttachment = undefined;
    }

    // Update the active version's review details inside versions history
    const latestVersion = submission.versions[submission.versions.length - 1];
    if (latestVersion) {
      latestVersion.status = status;
      latestVersion.review = review || '';
      latestVersion.comments = comments || '';
      latestVersion.reviewedBy = req.user._id;
      latestVersion.reviewedAt = new Date();
      if (reviewAttachment && reviewAttachment.fileUrl) {
        latestVersion.reviewAttachment = reviewAttachment;
      } else {
        latestVersion.reviewAttachment = undefined;
      }
    }

    await submission.save();

    // Notify the student
    await createNotification({
      recipient: submission.submittedBy,
      sender: req.user._id,
      title: 'Submission Reviewed',
      message: `[File Reviewed] Your submission "${submission.title}" has been reviewed. Status: ${status}.`,
      type: 'general',
      link: '/student/submissions',
      relatedEntity: submission._id,
      entityModel: 'User',
    });

    res.status(200).json({ message: 'Review saved successfully', submission });
  } catch (error) {
    console.error('Review Submission Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  getRecipients,
  getImageKitAuth,
  submitFile,
  submitNewVersion,
  getStudentSubmissions,
  getReviewerSubmissions,
  reviewSubmission,
};
