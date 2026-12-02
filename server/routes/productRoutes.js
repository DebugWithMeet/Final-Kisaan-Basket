const express = require('express');
const {
  addProduct,
  getAllProducts,
  getVisibleCategories,
  getFarmerProducts,
  getProductById,
  updateProduct,
  deleteProduct,
} = require('../controllers/productController');
const {
  protect,
  authorizeRoles,
  requireVerifiedFarmer,
} = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getAllProducts);
router.get('/categories', getVisibleCategories);
router.get('/my-products', protect, authorizeRoles('FARMER'), getFarmerProducts);
router.get('/:id', getProductById);
router.post('/add', protect, authorizeRoles('FARMER'), requireVerifiedFarmer, addProduct);
router.post('/', protect, authorizeRoles('FARMER'), requireVerifiedFarmer, addProduct);
router.put('/:id', protect, authorizeRoles('FARMER', 'ADMIN'), requireVerifiedFarmer, updateProduct);
router.delete('/:id', protect, authorizeRoles('FARMER', 'ADMIN'), requireVerifiedFarmer, deleteProduct);

module.exports = router;
