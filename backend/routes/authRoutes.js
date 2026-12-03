/**
 * authRoutes.js - Authentication Endpoints
 */
const express = require('express');
const router = express.Router();
const {
  registerUser,
  loginUser,
  changePassword,
  logoutUser,
  getMe,
  forgotPassword,
  resetPassword,
  updateProfile,
  verifyActivationToken,
  activateAccount,
} = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { loginRateLimiter } = require('../middleware/rateLimitMiddleware');

router.post('/register', registerUser);
router.post('/login', loginRateLimiter, loginUser);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);
router.get('/activate-account/verify', verifyActivationToken);
router.post('/activate-account', activateAccount);
router.get('/me', protect, getMe);
router.post('/change-password', protect, changePassword);
router.post('/logout', protect, logoutUser);
router.put('/profile', protect, updateProfile);

module.exports = router;
