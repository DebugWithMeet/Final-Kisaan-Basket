const mongoose = require('mongoose');
const Review = require('../models/Review');
const Product = require('../models/Product');
const Order = require('../models/Order');
const { createNotification } = require('../utils/inAppNotificationService');

const buildProductReviewSummary = async (productId) => {
  const reviews = await Review.find({
    productId,
    isHidden: { $ne: true },
    status: { $nin: ['REJECTED', 'PENDING'] },
  })
    .populate('customerId', 'name')
    .sort({ isVerifiedPurchase: -1, createdAt: -1 });

  const totalReviews = reviews.length;
  const averageRating =
    totalReviews > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            totalReviews
          ).toFixed(1)
        )
      : 0;

  return { reviews, averageRating, totalReviews };
};

// GET PUBLIC RATING SUMMARIES FOR ALL PRODUCTS
exports.getProductReviewSummaries = async (req, res) => {
  try {
    const grouped = await Review.aggregate([
      {
        $match: {
          isHidden: { $ne: true },
          status: { $nin: ['REJECTED', 'PENDING'] },
        },
      },
      {
        $group: {
          _id: '$productId',
          averageRating: { $avg: '$rating' },
          totalReviews: { $sum: 1 },
        },
      },
    ]);

    const summaries = {};
    grouped.forEach((entry) => {
      if (entry._id) {
        summaries[String(entry._id)] = {
          averageRating: Number(Number(entry.averageRating || 0).toFixed(1)),
          totalReviews: entry.totalReviews || 0,
        };
      }
    });

    res.status(200).json({ summaries });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET REVIEWS FOR A PRODUCT (Public)
exports.getProductReviews = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const summary = await buildProductReviewSummary(req.params.productId);
    res.status(200).json(summary);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getUserId = (user) => user?.userId || user?.id || user?._id;

const resolveReviewEligibility = async ({ customerId, productId, orderId = null }) => {
  if (orderId) {
    const order = await Order.findById(orderId);
    if (!order) {
      return {
        statusCode: 404,
        eligible: false,
        reason: 'ORDER_NOT_FOUND',
        message: 'Order not found.',
        eligibleOrderId: null,
      };
    }

    if (String(order.customerId) !== String(customerId)) {
      return {
        statusCode: 403,
        eligible: false,
        reason: 'NOT_ORDER_OWNER',
        message: 'You can only review products from your own orders.',
        eligibleOrderId: null,
      };
    }

    const containsProduct = (order.items || []).some(
      (item) => String(item.productId) === String(productId)
    );
    if (!containsProduct) {
      return {
        statusCode: 400,
        eligible: false,
        reason: 'PRODUCT_NOT_IN_ORDER',
        message: 'This product was not found in the specified order.',
        eligibleOrderId: null,
      };
    }

    if ((order.status || '').toUpperCase() !== 'DELIVERED') {
      return {
        statusCode: 403,
        eligible: false,
        reason: 'NOT_DELIVERED',
        message: 'Your order must be delivered before you can review this product.',
        eligibleOrderId: null,
      };
    }

    const existingForOrder = await Review.findOne({
      productId,
      customerId,
      orderId: order._id,
    });
    if (existingForOrder) {
      return {
        statusCode: 400,
        eligible: false,
        reason: 'ALREADY_REVIEWED',
        message: 'You have already reviewed this purchase.',
        eligibleOrderId: null,
      };
    }

    return {
      statusCode: 200,
      eligible: true,
      reason: 'ELIGIBLE',
      message: '',
      eligibleOrderId: order._id,
    };
  }

  const customerOrders = await Order.find({
    customerId,
    'items.productId': productId,
  })
    .select('_id status createdAt')
    .sort({ createdAt: -1 });

  if (customerOrders.length === 0) {
    return {
      statusCode: 403,
      eligible: false,
      reason: 'NOT_PURCHASED',
      message: 'Purchase this product to write a review.',
      eligibleOrderId: null,
    };
  }

  const deliveredOrders = customerOrders.filter(
    (o) => (o.status || '').toUpperCase() === 'DELIVERED'
  );

  if (deliveredOrders.length === 0) {
    return {
      statusCode: 403,
      eligible: false,
      reason: 'NOT_DELIVERED',
      message: 'Your order must be delivered before you can review this product.',
      eligibleOrderId: null,
    };
  }

  const existingReviews = await Review.find({
    productId,
    customerId,
    orderId: { $in: deliveredOrders.map((o) => o._id) },
  }).select('orderId');

  const reviewedOrderIds = new Set(existingReviews.map((r) => String(r.orderId)));
  const unreviewedOrder = deliveredOrders.find(
    (o) => !reviewedOrderIds.has(String(o._id))
  );

  if (!unreviewedOrder) {
    return {
      statusCode: 400,
      eligible: false,
      reason: 'ALREADY_REVIEWED',
      message: 'You have already reviewed this purchase.',
      eligibleOrderId: null,
    };
  }

  return {
    statusCode: 200,
    eligible: true,
    reason: 'ELIGIBLE',
    message: '',
    eligibleOrderId: unreviewedOrder._id,
  };
};

// CHECK WHETHER LOGGED-IN CUSTOMER IS ELIGIBLE TO REVIEW A PRODUCT
exports.checkReviewEligibility = async (req, res) => {
  try {
    const customerId = getUserId(req.user);
    const { productId } = req.params;
    const { orderId } = req.query;

    if (!customerId) {
      return res.status(401).json({ message: 'Unauthorized.' });
    }
    if (!mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    if (orderId && !mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: 'Invalid order ID.' });
    }

    const result = await resolveReviewEligibility({
      customerId,
      productId,
      orderId: orderId || null,
    });

    res.status(200).json({
      eligible: result.eligible,
      reason: result.reason,
      message: result.message,
      eligibleOrderId: result.eligibleOrderId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN CUSTOMER'S REVIEWS
exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ customerId: getUserId(req.user) })
      .populate('productId', 'name category')
      .sort({ createdAt: -1 });
    res.status(200).json(reviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// SUBMIT A PRODUCT REVIEW (Authenticated Customer with Delivered Purchase)
exports.createReview = async (req, res) => {
  try {
    const customerId = getUserId(req.user);
    if (!customerId) {
      return res.status(401).json({ message: 'Please log in as a customer to submit a review.' });
    }

    const { productId, orderId, rating, title, comment } = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({ message: 'Valid product ID is required.' });
    }

    if (orderId && !mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ message: 'Valid order ID is required.' });
    }

    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
    }

    if (!comment || !comment.trim()) {
      return res.status(400).json({ message: 'Review comment is required.' });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const eligibility = await resolveReviewEligibility({
      customerId,
      productId,
      orderId: orderId || null,
    });

    if (!eligibility.eligible || !eligibility.eligibleOrderId) {
      return res.status(eligibility.statusCode || 403).json({
        message: eligibility.message || 'You are not eligible to review this product.',
        reason: eligibility.reason,
      });
    }

    const review = await Review.create({
      productId,
      customerId,
      orderId: eligibility.eligibleOrderId,
      rating: Math.round(numericRating),
      title: typeof title === 'string' ? title.trim().slice(0, 120) : '',
      comment: comment.trim().slice(0, 1000),
      isVerifiedPurchase: true,
      status: 'APPROVED',
    });

    const summary = await buildProductReviewSummary(productId);

    if (product.farmerId && String(product.farmerId) !== String(customerId)) {
      await createNotification({
        userId: product.farmerId,
        role: 'FARMER',
        type: 'NEW_REVIEW',
        title: `New ${Math.round(numericRating)}/5 Review on ${product.name}`,
        message: `A customer left a new review on "${product.name}": "${comment
          .trim()
          .slice(0, 80)}"`,
        relatedEntityType: 'REVIEW',
        relatedEntityId: review._id,
        dedupeKey: `new_review:${review._id}`,
      });
    }

    res.status(201).json({
      message: 'Review submitted successfully.',
      review,
      ...summary,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({
        message: 'You have already submitted a review for this purchase.',
      });
    }
    res.status(500).json({ message: error.message });
  }
};

// EDIT OWN REVIEW
exports.updateReview = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.reviewId)) {
      return res.status(400).json({ message: 'Invalid review ID.' });
    }
    const review = await Review.findById(req.params.reviewId);
    if (!review) {
      return res.status(404).json({ message: 'Review not found.' });
    }

    if (String(review.customerId) !== String(req.user.userId)) {
      return res.status(403).json({
        message: 'You are only permitted to edit your own reviews.',
      });
    }

    const { rating, title, comment } = req.body;
    const numericRating = Number(rating);
    if (!Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'Rating must be between 1 and 5.' });
    }

    if (!comment || !comment.trim()) {
      return res.status(400).json({ message: 'Review comment is required.' });
    }

    review.rating = Math.round(numericRating);
    review.title = typeof title === 'string' ? title.trim().slice(0, 120) : '';
    review.comment = comment.trim().slice(0, 1000);
    await review.save();

    const summary = await buildProductReviewSummary(review.productId);

    res.status(200).json({
      message: 'Review updated successfully.',
      review,
      ...summary,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE OWN REVIEW (or Admin)
exports.deleteReview = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.reviewId)) {
      return res.status(400).json({ message: 'Invalid review ID.' });
    }
    const review = await Review.findById(req.params.reviewId);
    if (!review) {
      return res.status(404).json({ message: 'Review not found.' });
    }

    const isOwner = String(review.customerId) === String(req.user.userId);
    const isAdmin = (req.user.role || '').toUpperCase() === 'ADMIN';

    if (!isOwner && !isAdmin) {
      return res.status(403).json({
        message: 'You are only permitted to delete your own reviews.',
      });
    }

    const productId = review.productId;
    await review.deleteOne();

    const summary = await buildProductReviewSummary(productId);

    res.status(200).json({
      message: 'Review deleted successfully.',
      ...summary,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
