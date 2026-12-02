const express = require('express');
const {
  placeOrder,
  getMyOrders,
  getFarmerOrders,
  updateOrderStatus,
  cancelCustomerOrder,
  deleteOrder,
} = require('../controllers/orderController');
const {
  protect,
  authorizeRoles,
  requireVerifiedFarmer,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/place', protect, placeOrder);
router.get('/my-orders', protect, getMyOrders);
router.get('/farmer-orders', protect, authorizeRoles('FARMER'), getFarmerOrders);
router.put('/:id/status', protect, authorizeRoles('FARMER', 'ADMIN'), requireVerifiedFarmer, updateOrderStatus);
router.put('/:id/cancel', protect, authorizeRoles('CUSTOMER'), cancelCustomerOrder);
router.delete('/:id', protect, authorizeRoles('FARMER', 'ADMIN'), requireVerifiedFarmer, deleteOrder);

module.exports = router;
