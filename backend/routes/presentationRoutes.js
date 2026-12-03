const express = require('express');
const router = express.Router();
const {
  generateSchedule,
  getAdminSchedules,
  updateScheduleSlot,
  publishSchedule,
  getMyPresentationSchedule,
} = require('../controllers/presentationController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.get('/my-schedule', protect, getMyPresentationSchedule);
router.get('/', protect, authorize('admin'), getAdminSchedules);
router.post('/generate', protect, authorize('admin'), generateSchedule);
router.put('/:scheduleId/slots/:slotIndex', protect, authorize('admin'), updateScheduleSlot);
router.post('/:scheduleId/publish', protect, authorize('admin'), publishSchedule);

module.exports = router;
