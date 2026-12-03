const express = require('express');
const multer = require('multer');
const path = require('path');
const router = express.Router();
const {
  getDashboardStats,
  getAcademicYears,
  createAcademicYear,
  updateAcademicYear,
  deleteAcademicYear,
  getAcademicYearDeletePreview,
  deleteAcademicYearPermanently,
  getAcademicYearOverview,
  getClassesByYear,
  getPaginatedClasses,
  createClass,
  updateClass,
  deleteClass,
  getClassOverview,
  assignOrRemoveClassTeacher,
  transferStudentClass,
  getAdminProgressOverview,
  getAdminSubmissionsOverview,
  getGroupFullDetails,
  getUsers,
  createUser,
  updateUser,
  toggleUserStatus,
  getUserDetails,
  getAdminStudents,
  getAdminStudentProfile,
  downloadTeacherTemplate,
  previewTeacherBulkImport,
  confirmTeacherBulkImport,
} = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (['.xlsx', '.xls', '.csv'].includes(ext)) {
      return cb(null, true);
    }
    cb(new Error('Only .xlsx, .xls, or .csv files are allowed'));
  },
});

// All admin routes require authentication and admin role
router.use(protect, authorize('admin'));

// Dashboard statistics
router.get('/stats', getDashboardStats);

// Academic Year management
router.get('/academic-years', getAcademicYears);
router.post('/academic-years', createAcademicYear);
router.put('/academic-years/:id', updateAcademicYear);
router.delete('/academic-years/:id', deleteAcademicYear);
router.get('/academic-years/:id/delete-preview', getAcademicYearDeletePreview);
router.delete('/academic-years/:id/permanent', deleteAcademicYearPermanently);
router.get('/academic-years/:id/overview', getAcademicYearOverview);

// Class & Section management
router.get('/classes', getPaginatedClasses);
router.get('/academic-years/:yearId/classes', getClassesByYear);
router.post('/academic-years/:yearId/classes', createClass);
router.put('/classes/:classId', updateClass);
router.delete('/classes/:classId', deleteClass);
router.get('/classes/:classId/overview', getClassOverview);
router.put('/classes/:classId/teachers', assignOrRemoveClassTeacher);
router.put('/students/:studentId/transfer-class', transferStudentClass);
router.get('/progress', getAdminProgressOverview);
router.get('/submissions', getAdminSubmissionsOverview);
router.get('/groups/:groupId/full-details', getGroupFullDetails);

// User & Faculty management (Admin only)
router.get('/users', getUsers);
router.post('/users', createUser);
router.put('/users/:userId', updateUser);
router.put('/users/:userId/status', toggleUserStatus);
router.get('/users/:userId/details', getUserDetails);

// Centralized Student Management & Full Profile (Admin only)
router.get('/students', getAdminStudents);
router.get('/students/:studentId/profile', getAdminStudentProfile);

// Bulk Teacher Import (Admin only)
router.get('/teachers/template', downloadTeacherTemplate);
router.post('/teachers/import/preview', upload.single('file'), previewTeacherBulkImport);
router.post('/teachers/import/confirm', confirmTeacherBulkImport);

module.exports = router;
