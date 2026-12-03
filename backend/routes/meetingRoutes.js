/**
 * meetingRoutes.js - Meeting Scheduling & Report Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  addMeetingEntry,
  editMeetingEntry,
  scheduleMeeting,
  getMyMeetings,
  getGuideMeetings,
  submitMeetingReport,
  downloadMeetingPDF,
  downloadConsolidatedMeetingPDF,
  getAllMeetings,
  cancelMeeting,
  acceptMeeting,
  rejectMeeting,
  completeMeeting,
  rescheduleMeeting,
} = require('../controllers/meetingController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.post('/', protect, authorize('student', 'guide', 'teacher', 'admin'), addMeetingEntry);
router.post('/entry', protect, authorize('student', 'guide', 'teacher', 'admin'), addMeetingEntry);
router.post('/schedule', protect, authorize('student', 'guide', 'teacher', 'admin'), scheduleMeeting);
router.get('/my-meetings', protect, authorize('student'), getMyMeetings);
router.get('/guide-meetings', protect, authorize('guide', 'teacher'), getGuideMeetings);
router.get('/all', protect, authorize('admin', 'teacher', 'guide'), getAllMeetings);
router.get('/group/:groupId/consolidated-pdf', protect, authorize('student', 'admin', 'teacher', 'guide'), downloadConsolidatedMeetingPDF);
router.put('/:meetingId', protect, authorize('admin'), editMeetingEntry);
router.put('/:meetingId/report', protect, authorize('guide', 'teacher'), submitMeetingReport);
router.put('/:meetingId/accept', protect, authorize('student', 'guide', 'teacher'), acceptMeeting);
router.put('/:meetingId/reject', protect, authorize('student', 'guide', 'teacher'), rejectMeeting);
router.put('/:meetingId/complete', protect, authorize('guide', 'teacher'), completeMeeting);
router.put('/:meetingId/reschedule', protect, authorize('student', 'guide', 'teacher'), rescheduleMeeting);
router.get('/:meetingId/pdf', protect, downloadMeetingPDF);
router.put('/:meetingId/cancel', protect, cancelMeeting);

module.exports = router;
