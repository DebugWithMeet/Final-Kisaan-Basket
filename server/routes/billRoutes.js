const express = require('express');
const {
  createProcurementBill,
  getAllProcurementBillsAdmin,
  getMyProcurementBills,
  getProcurementBillById,
  updateProcurementPayout,
} = require('../controllers/billController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/', protect, authorizeRoles('ADMIN'), createProcurementBill);
router.get('/admin/all', protect, authorizeRoles('ADMIN'), getAllProcurementBillsAdmin);
router.get('/my-bills', protect, authorizeRoles('FARMER'), getMyProcurementBills);
router.get('/:id', protect, authorizeRoles('ADMIN', 'FARMER'), getProcurementBillById);
router.patch('/:id/payout', protect, authorizeRoles('ADMIN'), updateProcurementPayout);

module.exports = router;
