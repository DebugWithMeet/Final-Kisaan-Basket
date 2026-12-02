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

// GET LOGGED-IN CUSTOMER'S REVIEWS
exports.getMyReviews = async (req, res) => {
  try {
    const reviews = await Review.find({ customerId: req.user.userId })
      .populate('productId', 'name category')
      .sort({ createdAt: -1 });
    res.status(200).json(reviews);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// SUBMIT A PRODUCT REVIEW (Authenticated Customer)
exports.createReview = async (req, res) => {
  try {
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

    let linkedOrderId = null;
    let isVerifiedPurchase = false;

    if (orderId) {
      const order = await Order.findOne({
        _id: orderId,
        customerId: req.user.userId,
        'items.productId': productId,
        status: { $nin: ['CANCELLED', 'REJECTED'] },
      });

      if (!order) {
        return res.status(403).json({
          message: 'No valid purchase found for this order and product.',
        });
      }

      linkedOrderId = order._id;
      isVerifiedPurchase = true;
    } else {
      // Prefer a delivered order first, otherwise any active purchase by this customer
      const deliveredOrder = await Order.findOne({
        customerId: req.user.userId,
        'items.productId': productId,
        status: 'DELIVERED',
      }).sort({ createdAt: -1 });

      const activeOrder =
        deliveredOrder ||
        (await Order.findOne({
          customerId: req.user.userId,
          'items.productId': productId,
          status: { $nin: ['CANCELLED', 'REJECTED'] },
        }).sort({ createdAt: -1 }));

      if (activeOrder) {
        linkedOrderId = activeOrder._id;
        isVerifiedPurchase = true;
      }
    }

    const existingReview = await Review.findOne({
      productId,
      customerId: req.user.userId,
      orderId: linkedOrderId,
    });

    if (existingReview) {
      return res.status(400).json({
        message: 'You have already submitted a review for this purchase.',
      });
    }

    const review = await Review.create({
      productId,
      customerId: req.user.userId,
      orderId: linkedOrderId,
      rating: Math.round(numericRating),
      title: typeof title === 'string' ? title.trim().slice(0, 120) : '',
      comment: comment.trim().slice(0, 1000),
      isVerifiedPurchase,
      status: 'APPROVED',
    });

    const summary = await buildProductReviewSummary(productId);

    if (product.farmerId && String(product.farmerId) !== String(req.user.userId)) {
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
