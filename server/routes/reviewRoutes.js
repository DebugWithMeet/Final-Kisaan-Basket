const express = require('express');
const {
  getProductReviews,
  getProductReviewSummaries,
  checkReviewEligibility,
  getMyReviews,
  createReview,
  updateReview,
  deleteReview,
} = require('../controllers/reviewController');
const { protect, authorizeRoles } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/summary', getProductReviewSummaries);
router.get(
  '/eligibility/:productId',
  protect,
  authorizeRoles('CUSTOMER'),
  checkReviewEligibility
);
router.get('/product/:productId', getProductReviews);
router.get('/my-reviews', protect, authorizeRoles('CUSTOMER'), getMyReviews);
router.post('/', protect, authorizeRoles('CUSTOMER'), createReview);
router.put('/:reviewId', protect, authorizeRoles('CUSTOMER'), updateReview);
router.delete('/:reviewId', protect, authorizeRoles('CUSTOMER', 'ADMIN'), deleteReview);

module.exports = router;
