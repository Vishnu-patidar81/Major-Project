/**
 * authMiddleware.js - JWT Authentication Middleware
 * Verifies Bearer token from Authorization header, checks tokenVersion,
 * account status, and enforces mandatory password-change restrictions.
 */

const jwt = require('jsonwebtoken');
const User = require('../models/User');

const ALLOWED_WHEN_PASSWORD_CHANGE_REQUIRED = new Set([
  '/api/auth/me',
  '/api/auth/change-password',
  '/api/auth/logout',
]);

const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user) {
        return res.status(401).json({ message: 'User not found, token invalid' });
      }

      if (!req.user.isActive) {
        return res.status(403).json({
          code: 'ACCOUNT_INACTIVE',
          message: 'Account is deactivated. Contact administrator.',
        });
      }

      if (req.user.isActivated === false) {
        return res.status(403).json({
          code: 'ACCOUNT_NOT_ACTIVATED',
          message: 'Account is not activated yet.',
        });
      }

      const userTokenVersion = req.user.tokenVersion || 0;
      const jwtTokenVersion = decoded.tokenVersion ?? 0;
      if (jwtTokenVersion !== userTokenVersion) {
        return res.status(401).json({
          code: 'TOKEN_INVALIDATED',
          message: 'Session has been invalidated. Please log in again.',
        });
      }

      const tokenScope = decoded.scope || 'full';
      const mustChange = req.user.mustChangePassword === true || tokenScope === 'password_change_only';
      const fullPath = `${req.baseUrl || ''}${req.path || ''}`.replace(/\/+$/, '');

      if (mustChange && !ALLOWED_WHEN_PASSWORD_CHANGE_REQUIRED.has(fullPath)) {
        return res.status(403).json({
          code: 'PASSWORD_CHANGE_REQUIRED',
          mustChangePassword: true,
          message: 'Password change is required before accessing this resource.',
        });
      }

      req.authScope = tokenScope;
      return next();
    } catch (error) {
      console.error('JWT Verification Error:', error.message);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token provided' });
  }
};

module.exports = { protect };
