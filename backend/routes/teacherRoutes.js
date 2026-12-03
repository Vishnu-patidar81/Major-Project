const express = require('express');
const multer = require('multer');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');
const {
  getTeacherClasses,
  downloadStudentTemplate,
  manualRegisterStudent,
  previewBulkImport,
  confirmBulkImport,
} = require('../controllers/teacherController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB limit
  fileFilter: (req, file, cb) => {
    const name = (file.originalname || '').toLowerCase();
    if (name.endsWith('.xlsx') || name.endsWith('.csv') || name.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx and .csv files are supported'));
    }
  },
});

router.use(protect, authorize('teacher'));

router.get('/classes', getTeacherClasses);
router.get('/students/template', downloadStudentTemplate);
router.post('/students/manual', manualRegisterStudent);
router.post('/students/import/preview', upload.single('file'), previewBulkImport);
router.post('/students/import/confirm', confirmBulkImport);

module.exports = router;
