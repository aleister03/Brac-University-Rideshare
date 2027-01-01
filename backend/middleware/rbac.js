// Role-Based Access Control (RBAC)
// Use like: router.get('/some-route', protect, authorize('admin'), handler)
// Pass multiple roles if more than one role should be allowed:
//   authorize('admin', 'rider')

const authorize = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Not authorized' });
    }

    // userType 'admin' is always treated as the 'admin' role.
    // Students instead carry a rider/passenger role, set at registration.
    const effectiveRole = req.user.userType === 'admin' ? 'admin' : req.user.role;

    if (!allowedRoles.includes(effectiveRole)) {
      return res.status(403).json({
        message: `Access denied. This action requires one of these roles: ${allowedRoles.join(', ')}`,
      });
    }

    next();
  };
};

module.exports = { authorize };
