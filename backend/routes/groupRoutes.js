/**
 * groupRoutes.js - Group Management Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  createGroup,
  getMyGroup,
  getEligibleClassmates,
  addMember,
  removeMember,
  getAllGroups,
  getGroupById,
  getGuideGroups,
  searchGroups,
} = require('../controllers/groupController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.post('/', protect, authorize('student'), createGroup);
router.get('/my-group', protect, authorize('student'), getMyGroup);
router.get('/eligible-students', protect, authorize('student'), getEligibleClassmates);
router.post('/add-member', protect, authorize('student'), addMember);
router.delete('/remove-member/:memberId', protect, authorize('student'), removeMember);
router.get('/guide-groups', protect, authorize('guide', 'teacher'), getGuideGroups);
router.get('/all', protect, authorize('admin', 'teacher'), getAllGroups);
router.get('/search', protect, authorize('admin', 'teacher'), searchGroups);
router.get('/:id', protect, getGroupById);

module.exports = router;
