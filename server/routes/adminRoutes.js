const express = require('express');
const {
  getAdminOverview,
  verifyFarmProfile,
  getCategories,
  createCategory,
  updateCategory,
  toggleCategoryVisibility,
  deleteCategory,
  deleteProductAdmin,
  moderateReview,
  deleteReviewAdmin,
  updateDelivery,
  deleteUser,
} = require('../controllers/adminController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

// Protect every admin operation on the backend
router.use(protect, authorizeRoles('ADMIN'));

router.get('/overview', getAdminOverview);
router.put('/farm-profiles/:id/verify', verifyFarmProfile);

router.get('/categories', getCategories);
router.post('/categories', createCategory);
router.put('/categories/:id', updateCategory);
router.patch('/categories/:id/visibility', toggleCategoryVisibility);
router.delete('/categories/:id', deleteCategory);

router.delete('/products/:id', deleteProductAdmin);

router.patch('/reviews/:id/moderate', moderateReview);
router.delete('/reviews/:id', deleteReviewAdmin);

router.patch('/deliveries/:id', updateDelivery);

router.delete('/users/:id', deleteUser);

module.exports = router;
