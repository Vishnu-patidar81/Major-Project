/**
 * submissionRoutes.js - Express Routes for Student File Submission & Review Module
 */

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getRecipients,
  getImageKitAuth,
  submitFile,
  submitNewVersion,
  getStudentSubmissions,
  getReviewerSubmissions,
  reviewSubmission,
} = require('../controllers/submissionController');

router.get('/recipients', protect, getRecipients);
router.get('/imagekit-auth', protect, getImageKitAuth);
router.post('/submit', protect, submitFile);
router.post('/:id/version', protect, submitNewVersion);
router.get('/student', protect, getStudentSubmissions);
router.get('/reviewer', protect, getReviewerSubmissions);
router.put('/:id/review', protect, reviewSubmission);

module.exports = router;
