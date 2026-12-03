const jwt = require('jsonwebtoken');
const { ensureFarmProfileForFarmer } = require('../utils/inventoryHelper');

// Verify JWT token
const protect = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ message: 'Not authorized, no token provided.' });
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET || 'kisaan_basket_secret'
    );
    req.user = decoded; // { userId, role }
    next();
  } catch (error) {
    return res.status(401).json({ message: 'Invalid or expired token.' });
  }
};

// Restrict route to specific roles (e.g., authorizeRoles('FARMER'))
const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    const userRole = (req.user?.role || '').toUpperCase();
    const allowed = roles.map((r) => r.toUpperCase());
    if (!req.user || !allowed.includes(userRole)) {
      return res.status(403).json({ message: 'Access denied.' });
    }
    next();
  };
};

// Ensure farmer's FarmProfile is verified by Admin before accessing restricted actions
const requireVerifiedFarmer = async (req, res, next) => {
  try {
    const userRole = (req.user?.role || '').toUpperCase();
    if (userRole === 'ADMIN') {
      return next();
    }
    if (userRole !== 'FARMER') {
      return res.status(403).json({ message: 'Access denied.' });
    }

    const farmerUserId = req.user?.userId || req.user?.id || req.user?._id;
    const profile = await ensureFarmProfileForFarmer(farmerUserId);
    if (!profile) {
      return res.status(404).json({ message: 'Farm profile not found.' });
    }

    if (profile.verificationStatus !== 'VERIFIED') {
      return res.status(403).json({
        message:
          profile.verificationStatus === 'REJECTED'
            ? `Farm verification was rejected${
                profile.rejectionReason ? `: ${profile.rejectionReason}` : ''
              }. Please update your farm profile and resubmit for approval.`
            : 'Your farm verification is pending admin approval. Access to this feature is restricted until verified.',
        verificationStatus: profile.verificationStatus,
        rejectionReason: profile.rejectionReason || '',
      });
    }

    req.farmProfile = profile;
    next();
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

module.exports = { protect, authorizeRoles, requireVerifiedFarmer };
