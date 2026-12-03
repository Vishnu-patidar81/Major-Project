/**
 * guideRoutes.js - Guide Assignment & Consent Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  getAvailableGuides,
  assignGuide,
  autoAssignGuide,
  autoAssignAllGuides,
  autoAssignPreview,
  autoAssignConfirm,
  acceptAssignment,
  rejectAssignment,
  getPendingConsents,
  getAllocationReportStatus,
  finalizeAllocationReport,
  getAvailableAllocationReports,
  downloadAllocationReportPDF,
} = require('../controllers/guideController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.get('/available', protect, authorize('admin'), getAvailableGuides);
router.put('/assign', protect, authorize('admin'), assignGuide);
router.post('/auto-assign-preview', protect, authorize('admin'), autoAssignPreview);
router.post('/auto-assign-confirm', protect, authorize('admin'), autoAssignConfirm);
router.post('/auto-assign-all', protect, authorize('admin'), autoAssignAllGuides);
router.post('/auto-assign/:groupId', protect, authorize('admin'), autoAssignGuide);
router.get('/pending-consents', protect, authorize('guide', 'teacher'), getPendingConsents);
router.put('/accept/:groupId', protect, authorize('guide', 'teacher'), acceptAssignment);
router.put('/reject/:groupId', protect, authorize('guide', 'teacher'), rejectAssignment);

// Consolidated Guide Allocation PDF & Distribution
router.get('/allocation-report/status', protect, authorize('admin'), getAllocationReportStatus);
router.post('/allocation-report/finalize', protect, authorize('admin'), finalizeAllocationReport);
router.get('/allocation-reports', protect, getAvailableAllocationReports);
router.get('/allocation-reports/:reportId/pdf', protect, downloadAllocationReportPDF);

module.exports = router;
