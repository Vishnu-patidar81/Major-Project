/**
 * projectRoutes.js - Project Registration & Approval Endpoints
 */
const express = require('express');
const multer = require('multer');
const router = express.Router();
const {
  submitProject,
  getPendingProjects,
  approveProject,
  rejectProject,
  getAllProjects,
  getProjectIdeas,
  downloadProjectIdeaTemplate,
  previewProjectIdeaImport,
  confirmProjectIdeaImport,
  createProjectIdea,
  updateProjectIdea,
  deleteProjectIdea,
  requestIdeaChange,
  reviewIdeaChangeRequest,
  getIdeaChangeRequests,
} = require('../controllers/projectController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.csv') || name.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx and .csv files are supported'));
    }
  },
});

router.get('/ideas', protect, getProjectIdeas);
router.get('/ideas/template', protect, authorize('admin'), downloadProjectIdeaTemplate);
router.post('/ideas/import/preview', protect, authorize('admin'), upload.single('file'), previewProjectIdeaImport);
router.post('/ideas/import/confirm', protect, authorize('admin'), confirmProjectIdeaImport);
router.post('/ideas', protect, authorize('admin'), createProjectIdea);
router.put('/ideas/:ideaId', protect, authorize('admin'), updateProjectIdea);
router.delete('/ideas/:ideaId', protect, authorize('admin'), deleteProjectIdea);

router.get('/idea-change-requests', protect, getIdeaChangeRequests);
router.post('/:groupId/idea-change-request', protect, authorize('student'), requestIdeaChange);
router.put('/:groupId/idea-change-request/:requestId/review', protect, authorize('guide', 'teacher'), reviewIdeaChangeRequest);

router.post('/submit', protect, authorize('student'), submitProject);
router.get('/pending', protect, authorize('admin', 'teacher', 'guide'), getPendingProjects);
router.get('/all', protect, authorize('admin', 'teacher', 'guide'), getAllProjects);
router.put('/:groupId/approve', protect, authorize('teacher', 'guide'), approveProject);
router.put('/:groupId/reject', protect, authorize('teacher', 'guide'), rejectProject);

module.exports = router;
