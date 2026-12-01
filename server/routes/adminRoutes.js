const express = require('express');
const { getAdminOverview, deleteUser } = require('../controllers/adminController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

// Middleware to ensure only ADMIN users can access
const adminOnly = (req, res, next) => {
  if ((req.user?.role || '').toUpperCase() !== 'ADMIN') {
    return res.status(403).json({ message: 'Access denied. Admins only.' });
  }
  next();
};

router.get('/overview', protect, adminOnly, getAdminOverview);
router.delete('/users/:id', protect, adminOnly, deleteUser);

module.exports = router;