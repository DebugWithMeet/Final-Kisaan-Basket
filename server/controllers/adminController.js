const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const FarmProfile = require('../models/FarmProfile');
const Category = require('../models/Category');
const Review = require('../models/Review');
const { ensureFarmProfileForFarmer } = require('../utils/inventoryHelper');
const { resolveOrderPaymentStatus } = require('../utils/paymentStatusHelper');
const { createNotification } = require('../utils/inAppNotificationService');

const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const INAPPROPRIATE_TERMS = [
  'spam',
  'scam',
  'fraud',
  'fake',
  'abuse',
  'idiots',
  'stupid',
  'shit',
  'fuck',
  'bitch',
  'asshole',
];

const hasPotentialIssue = (review) => {
  const text = `${review.title || ''} ${review.comment || ''}`.toLowerCase();
  return INAPPROPRIATE_TERMS.some((term) => text.includes(term));
};

const ensureSeedCategories = async (products) => {
  const names = new Set(['Vegetables', 'Fruits']);
  (products || []).forEach((p) => {
    if (p.category && p.category.trim()) {
      names.add(p.category.trim());
    }
  });

  const existing = await Category.find();
  const existingLower = new Set(existing.map((c) => c.name.toLowerCase()));

  for (const name of names) {
    if (!existingLower.has(name.toLowerCase())) {
      await Category.updateOne(
        { name },
        { $setOnInsert: { name, description: '', isVisible: true } },
        { upsert: true }
      );
      existingLower.add(name.toLowerCase());
    }
  }
};

const buildCategoryListWithCounts = async () => {
  const [categories, products] = await Promise.all([
    Category.find().sort({ name: 1 }),
    Product.find().select('category'),
  ]);

  return categories.map((cat) => {
    const regex = new RegExp(`^${escapeRegex(cat.name)}$`, 'i');
    const productCount = products.filter((p) => regex.test(p.category || '')).length;
    return {
      ...cat.toObject(),
      productCount,
    };
  });
};

// GET FULL ADMIN OVERVIEW (Users, Farms, Categories, Products, Orders, Payments, Reviews, Stats)
const getAdminOverview = async (req, res) => {
  try {
    const [rawUsers, products, orders, reviews] = await Promise.all([
      User.find()
        .populate('roleId', 'roleName name')
        .select('-password -passwordHash -resetOtp -resetOtpExpiry')
        .sort({ createdAt: -1 }),
      Product.find().populate('farmerId', 'name email phone').sort({ createdAt: -1 }),
      Order.find()
        .populate('customerId', 'name email phone')
        .populate('items.farmerId', 'name email')
        .sort({ createdAt: -1 }),
      Review.find()
        .populate('productId', 'name category')
        .populate('customerId', 'name email')
        .sort({ createdAt: -1 }),
    ]);

    const normalizedUsers = rawUsers.map((u) => {
      const obj = u.toObject();
      const resolvedRole = (
        obj.roleId?.roleName ||
        obj.roleId?.name ||
        obj.role ||
        'CUSTOMER'
      ).toUpperCase();
      return {
        ...obj,
        role: resolvedRole,
      };
    });

    const customers = normalizedUsers.filter((u) => u.role === 'CUSTOMER');
    const farmers = normalizedUsers.filter((u) => u.role === 'FARMER');
    const nonAdminUsers = normalizedUsers.filter((u) => u.role !== 'ADMIN');

    for (const farmer of farmers) {
      await ensureFarmProfileForFarmer(farmer._id);
    }

    await ensureSeedCategories(products);

    const [farmProfiles, categories] = await Promise.all([
      FarmProfile.find()
        .populate('ownerUserId', 'name email phone role createdAt')
        .sort({ createdAt: -1 }),
      buildCategoryListWithCounts(),
    ]);

    const payments = orders.map((o) => {
      const paymentStatus = resolveOrderPaymentStatus(o);
      return {
        _id: o._id,
        orderId: o._id,
        orderCode: `KB/${String(o._id).slice(-6).toUpperCase()}`,
        customer: o.customerId,
        amount: Number(o.totalAmount) || 0,
        paymentMethod: o.paymentMethod || 'COD',
        paymentId: o.paymentId || null,
        paymentStatus,
        orderStatus: o.status || 'PENDING',
        createdAt: o.createdAt,
      };
    });

    const enrichedReviews = reviews.map((r) => ({
      ...r.toObject(),
      status: r.status || (r.isHidden ? 'REJECTED' : 'APPROVED'),
      potentialIssue: hasPotentialIssue(r),
    }));

    const pendingVerifications = farmProfiles.filter(
      (fp) => fp.verificationStatus === 'PENDING'
    ).length;

    const verifiedRevenue = payments
      .filter(
        (p) =>
          p.paymentStatus === 'SUCCESS' &&
          !['CANCELLED', 'REJECTED'].includes((p.orderStatus || '').toUpperCase())
      )
      .reduce((sum, p) => sum + p.amount, 0);

    const stats = {
      totalCustomers: customers.length,
      totalFarmers: farmers.length,
      pendingVerifications,
      totalProducts: products.length,
      totalOrders: orders.length,
      verifiedRevenue,
      successfulPayments: payments.filter((p) => p.paymentStatus === 'SUCCESS').length,
      pendingPayments: payments.filter((p) => p.paymentStatus === 'PENDING').length,
      failedPayments: payments.filter((p) => p.paymentStatus === 'FAILED').length,
    };

    res.status(200).json({
      users: nonAdminUsers,
      products,
      orders,
      farmProfiles,
      categories,
      payments,
      reviews: enrichedReviews,
      stats,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// APPROVE OR REJECT FARMER VERIFICATION
const verifyFarmProfile = async (req, res) => {
  try {
    const { status, rejectionReason } = req.body;
    const normalizedStatus = (status || '').toUpperCase();

    if (!['VERIFIED', 'REJECTED', 'PENDING'].includes(normalizedStatus)) {
      return res.status(400).json({
        message: 'Status must be VERIFIED, REJECTED, or PENDING.',
      });
    }

    if (
      normalizedStatus === 'REJECTED' &&
      (!rejectionReason || !rejectionReason.trim())
    ) {
      return res.status(400).json({
        message: 'A rejection reason is required when rejecting verification.',
      });
    }

    const profile = await FarmProfile.findById(req.params.id);
    if (!profile) {
      return res.status(404).json({ message: 'Farm profile not found.' });
    }

    profile.verificationStatus = normalizedStatus;
    profile.rejectionReason =
      normalizedStatus === 'REJECTED' ? rejectionReason.trim().slice(0, 400) : '';
    profile.verifiedAt = normalizedStatus === 'VERIFIED' ? new Date() : null;
    profile.reviewedBy = req.user.userId;

    await profile.save();

    if (normalizedStatus === 'VERIFIED') {
      await createNotification({
        userId: profile.ownerUserId,
        role: 'FARMER',
        type: 'FARMER_VERIFICATION_APPROVED',
        title: 'Farm Verification Approved',
        message: `Your farm "${profile.farmName}" has been verified by an administrator. You can now list products and process orders.`,
        relatedEntityType: 'FARM_PROFILE',
        relatedEntityId: profile._id,
        dedupeKey: `farm_verify:${profile._id}:VERIFIED`,
        onlyIfNoUnread: true,
      });
    } else if (normalizedStatus === 'REJECTED') {
      await createNotification({
        userId: profile.ownerUserId,
        role: 'FARMER',
        type: 'FARMER_VERIFICATION_REJECTED',
        title: 'Farm Verification Rejected',
        message: `Your farm "${profile.farmName}" verification was rejected. Reason: ${profile.rejectionReason}`,
        relatedEntityType: 'FARM_PROFILE',
        relatedEntityId: profile._id,
        dedupeKey: `farm_verify:${profile._id}:REJECTED:${profile.rejectionReason}`,
        onlyIfNoUnread: true,
      });
    }

    const populated = await FarmProfile.findById(profile._id).populate(
      'ownerUserId',
      'name email phone role createdAt'
    );

    res.status(200).json({
      message: `Farmer verification marked as ${normalizedStatus}.`,
      profile: populated,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CATEGORY MANAGEMENT
const getCategories = async (req, res) => {
  try {
    const products = await Product.find().select('category');
    await ensureSeedCategories(products);
    const categories = await buildCategoryListWithCounts();
    res.status(200).json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const createCategory = async (req, res) => {
  try {
    const { name, description, isVisible } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required.' });
    }

    const trimmedName = name.trim();
    const existing = await Category.findOne({
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    });
    if (existing) {
      return res.status(400).json({ message: 'Category already exists.' });
    }

    await Category.create({
      name: trimmedName,
      description: typeof description === 'string' ? description.trim() : '',
      isVisible: typeof isVisible === 'boolean' ? isVisible : true,
    });

    const categories = await buildCategoryListWithCounts();
    res.status(201).json({ message: 'Category added.', categories });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    const { name, description, isVisible } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required.' });
    }

    const trimmedName = name.trim();
    const duplicate = await Category.findOne({
      _id: { $ne: category._id },
      name: new RegExp(`^${escapeRegex(trimmedName)}$`, 'i'),
    });
    if (duplicate) {
      return res.status(400).json({ message: 'Another category with this name already exists.' });
    }

    const oldName = category.name;
    category.name = trimmedName;
    if (typeof description === 'string') category.description = description.trim();
    if (typeof isVisible === 'boolean') category.isVisible = isVisible;
    await category.save();

    if (oldName !== trimmedName) {
      await Product.updateMany(
        { category: new RegExp(`^${escapeRegex(oldName)}$`, 'i') },
        { $set: { category: trimmedName } }
      );
    }

    const categories = await buildCategoryListWithCounts();
    res.status(200).json({ message: 'Category updated.', categories });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const toggleCategoryVisibility = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    category.isVisible =
      typeof req.body.isVisible === 'boolean'
        ? req.body.isVisible
        : !category.isVisible;
    await category.save();

    const categories = await buildCategoryListWithCounts();
    res.status(200).json({ message: 'Category visibility updated.', categories });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const category = await Category.findById(req.params.id);
    if (!category) {
      return res.status(404).json({ message: 'Category not found.' });
    }

    const associatedCount = await Product.countDocuments({
      category: new RegExp(`^${escapeRegex(category.name)}$`, 'i'),
    });

    if (associatedCount > 0) {
      return res.status(400).json({
        message: `Cannot delete category "${category.name}" because ${associatedCount} product(s) are associated with it.`,
      });
    }

    await category.deleteOne();
    const categories = await buildCategoryListWithCounts();
    res.status(200).json({ message: 'Category deleted.', categories });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ADMIN PRODUCT REMOVAL
const deleteProductAdmin = async (req, res) => {
  try {
    const product = await Product.findByIdAndDelete(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.status(200).json({ message: 'Product removed successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// REVIEW MODERATION
const moderateReview = async (req, res) => {
  try {
    const review = await Review.findById(req.params.id);
    if (!review) {
      return res.status(404).json({ message: 'Review not found.' });
    }

    if (typeof req.body.status === 'string') {
      const nextStatus = req.body.status.trim().toUpperCase();
      if (!['APPROVED', 'PENDING', 'REJECTED'].includes(nextStatus)) {
        return res.status(400).json({
          message: 'Review status must be APPROVED, PENDING, or REJECTED.',
        });
      }
      review.status = nextStatus;
      if (nextStatus === 'APPROVED') {
        review.isHidden = false;
        review.isFlagged = false;
      } else if (nextStatus === 'REJECTED') {
        review.isHidden = true;
      }
    } else if (typeof req.body.isHidden === 'boolean') {
      review.isHidden = req.body.isHidden;
      review.status = req.body.isHidden ? 'REJECTED' : 'APPROVED';
    }
    if (typeof req.body.isFlagged === 'boolean') {
      review.isFlagged = req.body.isFlagged;
    }
    if (typeof req.body.moderationNote === 'string') {
      review.moderationNote = req.body.moderationNote.trim().slice(0, 300);
    }

    await review.save();

    const populated = await Review.findById(review._id)
      .populate('productId', 'name category')
      .populate('customerId', 'name email');

    res.status(200).json({
      message: 'Review moderation updated.',
      review: {
        ...populated.toObject(),
        status: populated.status || (populated.isHidden ? 'REJECTED' : 'APPROVED'),
        potentialIssue: hasPotentialIssue(populated),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const deleteReviewAdmin = async (req, res) => {
  try {
    const review = await Review.findByIdAndDelete(req.params.id);
    if (!review) {
      return res.status(404).json({ message: 'Review not found.' });
    }
    res.status(200).json({ message: 'Review permanently removed.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELIVERY MANAGEMENT
const updateDelivery = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const { deliveryAssignedTo, deliveryNotes, status } = req.body;

    if (typeof deliveryAssignedTo === 'string') {
      order.deliveryAssignedTo = deliveryAssignedTo.trim().slice(0, 120);
    }
    if (typeof deliveryNotes === 'string') {
      order.deliveryNotes = deliveryNotes.trim().slice(0, 300);
    }

    const allowedDeliveryStatuses = [
      'CONFIRMED',
      'PROCESSING',
      'PACKED',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
    ];
    if (status && allowedDeliveryStatuses.includes(status)) {
      if (['CANCELLED', 'REJECTED'].includes((order.status || '').toUpperCase())) {
        return res.status(400).json({
          message: 'Cannot update delivery status on a cancelled or rejected order.',
        });
      }
      order.status = status;
      if (status === 'DELIVERED') {
        order.paymentStatus = 'SUCCESS';
      }
      if (!Array.isArray(order.statusHistory)) {
        order.statusHistory = [];
      }
      order.statusHistory.push({
        status,
        timestamp: new Date(),
        note: order.deliveryAssignedTo
          ? `Updated by admin (${order.deliveryAssignedTo})`
          : 'Updated by admin',
      });
    }

    await order.save();

    if (status && allowedDeliveryStatuses.includes(status)) {
      const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
      await createNotification({
        userId: order.customerId,
        role: 'CUSTOMER',
        type: 'ORDER_STATUS_UPDATED',
        title: `Order ${orderCode}: ${status.replace(/_/g, ' ')}`,
        message: `Your order ${orderCode} status has been updated to ${status.replace(/_/g, ' ')}.`,
        relatedEntityType: 'ORDER',
        relatedEntityId: order._id,
        dedupeKey: `order_status:${order._id}:${status}`,
      });
    }

    const populated = await Order.findById(order._id)
      .populate('customerId', 'name email phone')
      .populate('items.farmerId', 'name email');

    res.status(200).json({
      message: 'Delivery details updated.',
      order: populated,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE USER (Admin — cannot delete self or other Admins)
const deleteUser = async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (
      String(target._id) === String(req.user.userId) ||
      (target.role || '').toUpperCase() === 'ADMIN'
    ) {
      return res.status(403).json({
        message: 'Admin accounts cannot be deleted.',
      });
    }

    await target.deleteOne();
    res.status(200).json({ message: 'User deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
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
};
