/**
 * progressRoutes.js - Project Progress Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  getProgressDashboard,
  getGroupProgress,
  updateGroupProgress,
} = require('../controllers/progressController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.get('/dashboard', protect, authorize('guide', 'teacher'), getProgressDashboard);
router.get('/group/:groupId', protect, getGroupProgress);
router.put('/group/:groupId', protect, authorize('admin', 'guide', 'teacher'), updateGroupProgress);

module.exports = router;
