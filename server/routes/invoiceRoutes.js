const express = require('express');
const {
  generateInvoice,
  getMyInvoices,
  getAllInvoicesAdmin,
  getInvoiceByOrder,
  getInvoiceById,
} = require('../controllers/invoiceController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.post(
  '/generate/:orderId',
  protect,
  authorizeRoles('CUSTOMER', 'ADMIN'),
  generateInvoice
);
router.get('/my-invoices', protect, authorizeRoles('CUSTOMER'), getMyInvoices);
router.get('/admin/all', protect, authorizeRoles('ADMIN'), getAllInvoicesAdmin);
router.get(
  '/order/:orderId',
  protect,
  authorizeRoles('CUSTOMER', 'ADMIN'),
  getInvoiceByOrder
);
router.get('/:id', protect, authorizeRoles('CUSTOMER', 'ADMIN'), getInvoiceById);

module.exports = router;
