const express = require('express');
const {
  getFarmProfile,
  updateFarmProfile,
  getInventoryOverview,
  updateVariantStock,
  updateProductAvailability,
  acknowledgeLowStockAlert,
} = require('../controllers/farmerController');
const {
  protect,
  authorizeRoles,
  requireVerifiedFarmer,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.use(protect, authorizeRoles('FARMER'));

router.get('/profile', getFarmProfile);
router.put('/profile', updateFarmProfile);

router.get('/inventory', getInventoryOverview);
router.patch('/inventory/:productId', requireVerifiedFarmer, updateVariantStock);
router.patch(
  '/products/:productId/availability',
  requireVerifiedFarmer,
  updateProductAvailability
);
router.patch('/alerts/:alertId/acknowledge', acknowledgeLowStockAlert);

module.exports = router;
