/**
 * evaluationRoutes.js - Marks Entry & Export Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  createEvaluation,
  getGroupEvaluations,
  getMyMarks,
  getAllEvaluations,
  finalizeEvaluation,
  adminOverrideEvaluation,
  getAdminResults,
  getGradeConfig,
  upsertGradeConfig,
  publishEvaluation,
  exportStructuredReportPDF,
  exportEvaluationsCSV,
  exportEvaluationsPDF,
} = require('../controllers/evaluationController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

router.post('/', protect, authorize('teacher', 'guide'), createEvaluation);
router.get('/my-marks', protect, authorize('student'), getMyMarks);
router.get('/all', protect, authorize('admin', 'teacher', 'guide'), getAllEvaluations);
router.get('/results', protect, authorize('admin'), getAdminResults);
router.get('/grade-config', protect, authorize('admin', 'teacher', 'guide'), getGradeConfig);
router.put('/grade-config', protect, authorize('admin'), upsertGradeConfig);
router.get('/reports/pdf', protect, authorize('admin'), exportStructuredReportPDF);
router.get('/export/csv', protect, authorize('admin', 'teacher', 'guide'), exportEvaluationsCSV);
router.get('/export/pdf', protect, authorize('admin', 'teacher', 'guide'), exportEvaluationsPDF);
router.put('/:evalId/finalize', protect, authorize('admin', 'teacher', 'guide'), finalizeEvaluation);
router.put('/:evalId/publish', protect, authorize('admin'), publishEvaluation);
router.put('/:evalId/admin-override', protect, authorize('admin'), adminOverrideEvaluation);
router.get('/group/:groupId', protect, getGroupEvaluations);

module.exports = router;
