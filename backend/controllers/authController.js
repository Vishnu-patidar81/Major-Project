/**
 * authController.js - Authentication Logic
 * Handles: Register, Login, Get Profile, Forgot Password (OTP), Reset Password
 */

const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const AcademicYear = require('../models/AcademicYear');
const { sendEmail } = require('../utils/emailService');
const { createNotification } = require('../utils/notificationHelper');
const {
  normalizeName,
  normalizeEmail,
  normalizeEnrollment,
  isValidEnrollmentFormat,
  normalizeDepartment,
  validateAndNormalizeSection,
  validateAndNormalizeStudentYear,
  validateAcademicYearFormat,
} = require('../utils/normalizers');

/**
 * Generate signed JWT token from user document
 * @param {Object} user - Mongoose User document
 * @param {Object} [options]
 * @returns {string} JWT token
 */
const generateToken = (user, options = {}) => {
  const id = user._id || user;
  const tokenVersion = user.tokenVersion || 0;
  const scope = options.scope || (user.mustChangePassword ? 'password_change_only' : 'full');

  return jwt.sign({ id, tokenVersion, scope }, process.env.JWT_SECRET, {
    expiresIn: scope === 'password_change_only' ? '30m' : (process.env.JWT_EXPIRES_IN || '7d'),
  });
};

const sanitizeUserObject = async (user) => {
  const userObj = user.toObject ? user.toObject() : { ...user };
  delete userObj.password;
  delete userObj.resetOtp;
  delete userObj.resetOtpExpiry;
  delete userObj.activationTokenHash;
  delete userObj.activationTokenExpiry;

  userObj.mustChangePassword = Boolean(userObj.mustChangePassword);

  const Group = require('../models/Group');
  if (user.role === 'student') {
    const group = await Group.findOne({ members: user._id });
    userObj.groupName = group ? group.groupName : 'N/A';
    userObj.projectTitle = group?.projectDetails?.title || 'N/A';
  } else if (user.role === 'teacher') {
    const count = await Group.countDocuments({ className: user.className, section: user.section });
    userObj.assignedGroupsCount = count;
    const guideCount = await Group.countDocuments({ guide: user._id, guideStatus: { $in: ['accepted', 'pending_consent'] } });
    userObj.isAlsoGuide = guideCount > 0;
  } else if (user.role === 'guide') {
    const count = await Group.countDocuments({ guide: user._id, guideStatus: 'accepted' });
    userObj.assignedGroupsCount = count;
  } else if (user.role === 'admin') {
    const totalStudents = await User.countDocuments({ role: 'student' });
    const totalTeachers = await User.countDocuments({ role: 'teacher' });
    const totalGuides = await User.countDocuments({ role: 'guide' });
    const totalGroups = await Group.countDocuments();
    userObj.systemSummary = `Students: ${totalStudents} | Teachers: ${totalTeachers} | Guides: ${totalGuides} | Groups: ${totalGroups}`;
  }

  return userObj;
};

/**
 * @desc    Register a new user (Admin bootstrap only; public Student/Teacher/Guide registration is disabled)
 * @route   POST /api/auth/register
 * @access  Public (Admin setup key required)
 */
const registerUser = async (req, res) => {
  try {
    const {
      name,
      email,
      password,
      role,
      facultyId,
      adminSetupKey,
    } = req.body;

    if (role !== 'admin') {
      return res.status(403).json({
        code: 'PUBLIC_REGISTRATION_DISABLED',
        message: 'Public registration is disabled. Teachers are created by Admin and Students are registered by their assigned Teacher.',
      });
    }

    const cleanName = normalizeName(name);
    const cleanEmail = normalizeEmail(email);

    if (!cleanName || !cleanEmail || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    if (adminSetupKey !== process.env.ADMIN_SETUP_KEY) {
      return res.status(403).json({ message: 'Invalid Admin Setup Key' });
    }

    const existingAdmin = await User.findOne({ role: 'admin' });
    if (existingAdmin) {
      return res.status(409).json({ message: 'Admin account already exists in the system' });
    }

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(409).json({ message: 'Email already registered' });
    }

    const cleanFacultyId = facultyId ? facultyId.trim() : '';
    if (!cleanFacultyId) {
      return res.status(400).json({ message: 'Faculty ID is required for admins' });
    }
    const existingFacultyId = await User.findOne({ facultyId: cleanFacultyId });
    if (existingFacultyId) {
      return res.status(409).json({ message: 'Faculty ID already registered' });
    }

    const user = await User.create({
      name: cleanName,
      email: cleanEmail,
      password,
      role: 'admin',
      facultyId: cleanFacultyId,
      mustChangePassword: false,
    });

    const userObj = await sanitizeUserObject(user);
    res.status(201).json({
      message: 'Admin registration successful',
      user: userObj,
      token: generateToken(user, { scope: 'full' }),
    });
  } catch (error) {
    console.error('Register Error:', error);
    res.status(500).json({ message: 'Server error during registration', error: error.message });
  }
};

/**
 * @desc    Role-aware login (Student via Enrollment Number; Teacher/Guide/Admin via Email)
 * @route   POST /api/auth/login
 * @access  Public (Rate-limited)
 */
const loginUser = async (req, res) => {
  try {
    const { enrollmentNumber, email, identifier, password, loginType } = req.body;

    if (!password) {
      return res.status(400).json({ message: 'Password is required' });
    }

    const isStudentLogin = Boolean(enrollmentNumber) || loginType === 'student';
    let user = null;

    if (isStudentLogin) {
      const cleanEnrollment = normalizeEnrollment(enrollmentNumber || identifier);
      if (!cleanEnrollment || !isValidEnrollmentFormat(cleanEnrollment)) {
        return res.status(400).json({ message: 'Valid enrollment number (without spaces) and password are required' });
      }
      user = await User.findOne({
        role: 'student',
        enrollmentNumber: cleanEnrollment,
      }).select('+password');
    } else {
      const cleanEmail = normalizeEmail(email || identifier);
      if (!cleanEmail) {
        return res.status(400).json({ message: 'Email and password are required' });
      }
      user = await User.findOne({
        email: cleanEmail,
        role: { $in: ['teacher', 'guide', 'admin'] },
      }).select('+password');
    }

    if (!user) {
      if (req.recordLoginFailure) req.recordLoginFailure();
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      return res.status(403).json({
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is deactivated. Contact administrator.',
      });
    }

    if (user.isActivated === false) {
      return res.status(403).json({
        code: 'ACCOUNT_NOT_ACTIVATED',
        message: 'Account is not activated yet. Please use the activation link sent to your email to set your password.',
      });
    }

    const isPasswordMatch = await user.matchPassword(password);
    if (!isPasswordMatch) {
      if (req.recordLoginFailure) req.recordLoginFailure();
      return res.status(401).json({ code: 'INVALID_CREDENTIALS', message: 'Invalid credentials' });
    }

    if (req.clearLoginFailures) req.clearLoginFailures();

    const userObj = await sanitizeUserObject(user);
    const mustChange = Boolean(user.mustChangePassword);
    const token = generateToken(user, { scope: mustChange ? 'password_change_only' : 'full' });

    res.status(200).json({
      message: mustChange ? 'Password change required' : 'Login successful',
      mustChangePassword: mustChange,
      user: userObj,
      token,
    });
  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error during login', error: error.message });
  }
};

/**
 * @desc    Mandatory / authenticated password change (invalidates old tokens & clears mustChangePassword)
 * @route   POST /api/auth/change-password
 * @access  Private (allows password_change_only scope)
 */
const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: 'Current password and new password are required' });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'New password and confirmation do not match' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }
    if (newPassword === currentPassword) {
      return res.status(400).json({ message: 'New password must be different from current password' });
    }

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!user.isActive) {
      return res.status(403).json({ code: 'ACCOUNT_INACTIVE', message: 'Account is deactivated.' });
    }
    if (user.isActivated === false) {
      return res.status(403).json({ code: 'ACCOUNT_NOT_ACTIVATED', message: 'Account is not activated yet.' });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ message: 'Current password is incorrect' });
    }

    user.password = newPassword; // hashed once by User pre-save hook
    user.mustChangePassword = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    const userObj = await sanitizeUserObject(user);
    const freshToken = generateToken(user, { scope: 'full' });

    res.status(200).json({
      message: 'Password changed successfully',
      mustChangePassword: false,
      user: userObj,
      token: freshToken,
    });
  } catch (error) {
    console.error('Change Password Error:', error);
    res.status(500).json({ message: 'Server error during password change', error: error.message });
  }
};

/**
 * @desc    Logout current user
 * @route   POST /api/auth/logout
 * @access  Private (allows password_change_only scope)
 */
const logoutUser = async (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  res.status(200).json({ message: 'Logged out successfully' });
};

/**
 * @desc    Get current logged-in user profile
 * @route   GET /api/auth/me
 * @access  Private (requires JWT)
 */
const getMe = async (req, res) => {
  try {
    // req.user is set by authMiddleware
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const userObj = await sanitizeUserObject(user);
    res.status(200).json({ user: userObj });
  } catch (error) {
    console.error('Get Me Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Forgot password - generate and send OTP (simulated)
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
const forgotPassword = async (req, res) => {
  try {
    const { email, enrollmentNumber } = req.body;

    if (!email && !enrollmentNumber) {
      return res.status(400).json({ message: 'Enrollment number or email is required' });
    }

    let user = null;
    if (enrollmentNumber) {
      const cleanEnrollment = normalizeEnrollment(enrollmentNumber);
      if (!cleanEnrollment) {
        return res.status(400).json({ message: 'Valid enrollment number is required' });
      }
      user = await User.findOne({ role: 'student', enrollmentNumber: cleanEnrollment });
    } else {
      const cleanEmail = normalizeEmail(email);
      if (!cleanEmail) {
        return res.status(400).json({ message: 'Valid email is required' });
      }
      user = await User.findOne({ email: cleanEmail, role: { $in: ['teacher', 'guide', 'admin'] } });
    }

    if (!user || !user.isActive || user.isActivated === false) {
      // Security: generic response to prevent account/email enumeration
      return res.status(200).json({
        message: 'If an eligible account exists, a password reset OTP has been sent to its registered email.',
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

    user.resetOtp = otp;
    user.resetOtpExpiry = otpExpiry;
    await user.save({ validateBeforeSave: false });

    await sendEmail({
      to: user.email,
      subject: 'CollabX Password Reset OTP',
      html: `
        <h2>Password Reset Request</h2>
        <p>Your OTP for password reset is: <strong>${otp}</strong></p>
        <p>This OTP is valid for 10 minutes.</p>
        <p>If you did not request this, please ignore this email.</p>
      `,
    });

    res.status(200).json({
      message: 'If an eligible account exists, a password reset OTP has been sent to its registered email.',
      ...(process.env.NODE_ENV === 'development' && { otp }),
    });
  } catch (error) {
    console.error('Forgot Password Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Verify OTP and reset password (clears mustChangePassword & invalidates old JWTs)
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
const resetPassword = async (req, res) => {
  try {
    const { email, enrollmentNumber, otp, newPassword, confirmPassword } = req.body;

    if ((!email && !enrollmentNumber) || !otp || !newPassword) {
      return res.status(400).json({ message: 'Identifier (enrollment number or email), OTP, and new password are required' });
    }
    if (confirmPassword !== undefined && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'New password and confirmation do not match' });
    }
    if (typeof newPassword !== 'string' || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters' });
    }

    let user = null;
    if (enrollmentNumber) {
      user = await User.findOne({ role: 'student', enrollmentNumber: normalizeEnrollment(enrollmentNumber) });
    } else {
      user = await User.findOne({ email: normalizeEmail(email), role: { $in: ['teacher', 'guide', 'admin'] } });
    }

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }
    if (!user.isActive) {
      return res.status(403).json({ code: 'ACCOUNT_INACTIVE', message: 'Account is deactivated. Contact administrator.' });
    }
    if (user.isActivated === false) {
      return res.status(403).json({ code: 'ACCOUNT_NOT_ACTIVATED', message: 'Account is not activated yet.' });
    }

    if (!user.resetOtp || user.resetOtp !== String(otp).trim()) {
      return res.status(400).json({ message: 'Invalid OTP' });
    }
    if (!user.resetOtpExpiry || user.resetOtpExpiry < new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    user.password = newPassword;
    user.resetOtp = undefined;
    user.resetOtpExpiry = undefined;
    user.mustChangePassword = false;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    res.status(200).json({ message: 'Password reset successfully. You can now login.' });
  } catch (error) {
    console.error('Reset Password Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Update user profile
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = async (req, res) => {
  try {
    const { name, email, phoneNumber, password, expertiseDomains } = req.body;

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Phone number validation
    if (!phoneNumber) {
      return res.status(400).json({ message: 'Phone number is required' });
    }
    if (!/^\d{10}$/.test(phoneNumber)) {
      return res.status(400).json({ message: 'Please enter a valid 10-digit mobile number.' });
    }

    // Validate email uniqueness if changing email
    if (email && email.toLowerCase() !== user.email.toLowerCase()) {
      const emailExists = await User.findOne({ email: email.toLowerCase() });
      if (emailExists) {
        return res.status(409).json({ message: 'Email is already in use by another account' });
      }
      user.email = email.toLowerCase();
    }

    if (name) user.name = name;
    user.phoneNumber = phoneNumber;
    if (password) user.password = password; // Will be hashed by pre-save hook

    if ((user.role === 'guide' || user.role === 'teacher') && expertiseDomains !== undefined) {
      user.expertiseDomains = expertiseDomains;
    }

    const updatedUser = await user.save();

    const userObj = updatedUser.toObject();
    if (updatedUser.role === 'student') {
      const Group = require('../models/Group');
      const group = await Group.findOne({ members: updatedUser._id });
      userObj.groupName = group ? group.groupName : 'N/A';
      userObj.projectTitle = group?.projectDetails?.title || 'N/A';
    } else if (updatedUser.role === 'teacher') {
      const Group = require('../models/Group');
      const count = await Group.countDocuments({ className: updatedUser.className, section: updatedUser.section });
      userObj.assignedGroupsCount = count;
      const guideCount = await Group.countDocuments({ guide: updatedUser._id, guideStatus: { $in: ['accepted', 'pending_consent'] } });
      userObj.isAlsoGuide = guideCount > 0;
    } else if (updatedUser.role === 'guide') {
      const Group = require('../models/Group');
      const count = await Group.countDocuments({ guide: updatedUser._id, guideStatus: 'accepted' });
      userObj.assignedGroupsCount = count;
    } else if (updatedUser.role === 'admin') {
      const Group = require('../models/Group');
      const totalStudents = await User.countDocuments({ role: 'student' });
      const totalTeachers = await User.countDocuments({ role: 'teacher' });
      const totalGuides = await User.countDocuments({ role: 'guide' });
      const totalGroups = await Group.countDocuments();
      userObj.systemSummary = `Students: ${totalStudents} | Teachers: ${totalTeachers} | Guides: ${totalGuides} | Groups: ${totalGroups}`;
    }

    res.status(200).json({
      message: 'Profile updated successfully',
      user: userObj,
    });
  } catch (error) {
    console.error('Update Profile Error:', error);
    res.status(500).json({ message: 'Server error during profile update', error: error.message });
  }
};

/**
 * @desc    Verify single-use account activation token
 * @route   GET /api/auth/activate-account/verify
 * @access  Public
 */
const verifyActivationToken = async (req, res) => {
  try {
    const { token } = req.query;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ message: 'Activation token is required' });
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
    const user = await User.findOne({
      activationTokenHash: tokenHash,
      activationTokenExpiry: { $gt: new Date() },
    }).select('name email enrollmentNumber isActivated');

    if (!user) {
      return res.status(400).json({ message: 'Activation link is invalid or has expired' });
    }

    res.status(200).json({
      valid: true,
      student: {
        name: user.name,
        email: user.email,
        enrollmentNumber: user.enrollmentNumber,
      },
    });
  } catch (error) {
    console.error('Verify Activation Token Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

/**
 * @desc    Activate student account and set password (single-use, time-limited)
 * @route   POST /api/auth/activate-account
 * @access  Public
 */
const activateAccount = async (req, res) => {
  try {
    const { token, newPassword } = req.body;
    if (!token || typeof token !== 'string' || !newPassword) {
      return res.status(400).json({ message: 'Activation token and new password are required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    const tokenHash = crypto.createHash('sha256').update(token.trim()).digest('hex');
    const user = await User.findOne({
      activationTokenHash: tokenHash,
      activationTokenExpiry: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({ message: 'Activation link is invalid, already used, or expired' });
    }

    user.password = newPassword; // hashed by User pre-save hook
    user.isActivated = true;
    user.activationTokenHash = null;
    user.activationTokenExpiry = null;
    await user.save();

    res.status(200).json({ message: 'Account activated successfully. You can now log in.' });
  } catch (error) {
    console.error('Activate Account Error:', error);
    res.status(500).json({ message: 'Server error', error: error.message });
  }
};

module.exports = {
  registerUser,
  loginUser,
  changePassword,
  logoutUser,
  getMe,
  forgotPassword,
  resetPassword,
  updateProfile,
  verifyActivationToken,
  activateAccount,
};
