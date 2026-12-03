/**
 * roleMiddleware.js - Role-Based Access Control (RBAC) Middleware
 * Restricts route access based on user role from JWT payload
 * Must be used AFTER the protect middleware (req.user must exist)
 */

/**
 * authorize - Higher-order middleware factory for role-based restrictions
 * @param {...string} roles - Allowed roles (e.g., 'admin', 'guide', 'student')
 * @returns {Function} Express middleware function
 *
 * Usage: router.get('/admin-only', protect, authorize('admin'), controller)
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    // req.user is set by authMiddleware.protect
    if (!req.user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    // Check if the authenticated user's role is in the allowed roles list
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Access denied. Role '${req.user.role}' is not authorized for this resource. Required: ${roles.join(', ')}`,
      });
    }

    next(); // Role matches, proceed
  };
};

module.exports = { authorize };
