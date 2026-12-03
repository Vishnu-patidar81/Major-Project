/**
 * User.js - Mongoose Schema for all system users
 * Handles Students (enrollment number), Guides, and Admin/Teacher (facultyId)
 * Password is hashed before saving using bcryptjs pre-save hook
 */

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
    },
    role: {
      type: String,
      enum: ['student', 'guide', 'teacher', 'admin'],
      default: 'student',
    },
    // Student / Teacher specific fields
    className: {
      type: String,
      trim: true,
    },
    section: {
      type: mongoose.Schema.Types.Mixed,
    },
    // Student academic level (1, 2, 3, 4)
    year: {
      type: mongoose.Schema.Types.Mixed,
    },
    // Structured references to AcademicYear and AcademicClass (backward-compatible)
    academicYearRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicYear',
      default: null,
    },
    academicClassRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AcademicClass',
      default: null,
    },
    // Multiple assigned classes for Teachers
    assignedClasses: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AcademicClass',
      },
    ],
    enrollmentNumber: {
      type: String,
      unique: true,
      sparse: true, // Allows multiple undefined values in unique index
      uppercase: true,
      trim: true,
      validate: {
        validator: function (v) {
          if (v === undefined || v === null || v === '') return true;
          return !/\s/.test(v) && /^[A-Z0-9_-]{3,40}$/i.test(v);
        },
        message: 'Enrollment number must not contain internal spaces and may only use letters, digits, hyphens, or underscores.',
      },
    },
    // Guide / Admin specific field
    facultyId: {
      type: String,
      unique: true,
      sparse: true,
      uppercase: true,
      trim: true,
    },
    // Department / domain expertise for guides (used in auto-allocation)
    department: {
      type: String,
      trim: true,
    },
    // Domains a guide specializes in (for auto-allocation matching)
    expertiseDomains: [
      {
        type: String,
      },
    ],
    // Configurable maximum group capacity for faculty/guides (null = unset/unlimited)
    maxGroupCapacity: {
      type: Number,
      default: null,
      min: [1, 'Maximum group capacity must be at least 1'],
    },
    // OTP for password reset simulation
    resetOtp: {
      type: String,
    },
    resetOtpExpiry: {
      type: Date,
    },
    phoneNumber: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: function(v) {
          if (v === '') return true;
          return /^\d{10}$/.test(v);
        },
        message: 'Please enter a valid 10-digit mobile number.',
      }
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    // Account activation for teacher-imported students (existing users default to true)
    isActivated: {
      type: Boolean,
      default: true,
    },
    activationTokenHash: {
      type: String,
      default: null,
    },
    activationTokenExpiry: {
      type: Date,
      default: null,
    },
    // Mandatory first-login password change flag (safe default for existing accounts)
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    // Incremented on password change/reset to invalidate old JWTs
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt automatically
  }
);

/**
 * Pre-save hook: Normalize enrollmentNumber and hash password before persisting
 * Only hashes if the password field was modified (avoids re-hashing on updates)
 */
userSchema.pre('save', async function (next) {
  if (this.enrollmentNumber === null || this.enrollmentNumber === '') {
    this.enrollmentNumber = undefined;
  } else if (typeof this.enrollmentNumber === 'string') {
    const cleanEnr = this.enrollmentNumber.trim().toUpperCase();
    this.enrollmentNumber = cleanEnr || undefined;
  }

  if (this.facultyId === null || this.facultyId === '') {
    this.facultyId = undefined;
  } else if (typeof this.facultyId === 'string') {
    const cleanFac = this.facultyId.trim().toUpperCase();
    this.facultyId = cleanFac || undefined;
  }

  if (!this.isModified('password')) {
    return next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

/**
 * Instance method: Compare entered plain-text password with hashed DB password
 * @param {string} enteredPassword - Plain text password from login form
 * @returns {boolean} - True if passwords match
 */
userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

userSchema.index({ role: 1, academicYearRef: 1, department: 1, year: 1, section: 1 });
userSchema.index({ role: 1, isActive: 1 });

const User = mongoose.model('User', userSchema);
module.exports = User;
