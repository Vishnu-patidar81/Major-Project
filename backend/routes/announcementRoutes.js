/**
 * announcementRoutes.js - Routes for the Centralized Announcement System
 */

const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  createAnnouncement,
  getAnnouncements,
  updateAnnouncement,
  deleteAnnouncement,
  markAsRead
} = require('../controllers/announcementController');

// All endpoints require a valid token
router.post('/', protect, authorize('teacher', 'guide', 'admin'), createAnnouncement);
router.get('/', protect, getAnnouncements);
router.put('/:id', protect, authorize('teacher', 'guide', 'admin'), updateAnnouncement);
router.delete('/:id', protect, authorize('teacher', 'guide', 'admin'), deleteAnnouncement);
router.put('/:id/read', protect, authorize('student'), markAsRead);

module.exports = router;
