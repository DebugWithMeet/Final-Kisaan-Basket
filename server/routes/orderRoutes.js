const express = require('express');
const {
  placeOrder,
  getMyOrders,
  getFarmerOrders,
  updateOrderStatus,
  deleteOrder,
} = require('../controllers/orderController');
const { protect } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/place', protect, placeOrder);
router.get('/my-orders', protect, getMyOrders);
router.get('/farmer-orders', protect, getFarmerOrders);
router.put('/:id/status', protect, updateOrderStatus);
router.delete('/:id', protect, deleteOrder);

module.exports = router;