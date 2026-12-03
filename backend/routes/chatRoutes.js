const express = require('express');
const router = express.Router();
const { getChatHistory, markAsRead, getChatSummary } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');

router.get('/:groupId', protect, getChatHistory);
router.get('/:groupId/summary', protect, getChatSummary);
router.put('/:groupId/read', protect, markAsRead);

module.exports = router;
