const mongoose = require('mongoose');
const User = require('../models/User');
const Product = require('../models/Product');
const LowStockAlert = require('../models/LowStockAlert');
const StockLog = require('../models/StockLog');
const {
  ensureFarmProfileForFarmer,
  recordStockLogs,
  syncProductAvailabilityAndAlerts,
} = require('../utils/inventoryHelper');
const {
  createNotification,
  notifyAdmins,
} = require('../utils/inAppNotificationService');

const getUserId = (user) => user?.userId || user?.id || user?._id;

// GET FARMER PROFILE & VERIFICATION STATUS
exports.getFarmProfile = async (req, res) => {
  try {
    const [profile, user] = await Promise.all([
      ensureFarmProfileForFarmer(req.user.userId),
      User.findById(req.user.userId).select('name email phone role'),
    ]);

    if (!profile || !user) {
      return res.status(404).json({ message: 'Farmer profile not found.' });
    }

    res.status(200).json({
      profile,
      farmer: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        role: user.role,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE FARM PROFILE (allows resubmitting if previously rejected)
exports.updateFarmProfile = async (req, res) => {
  try {
    const {
      farmName,
      farmAddress,
      farmDescription,
      landArea,
      landAreaUnit,
      contactPhone,
      contactEmail,
      lowStockThreshold,
      resubmitForVerification,
    } = req.body;

    if (!farmName || !farmName.trim() || !farmAddress || !farmAddress.trim()) {
      return res.status(400).json({
        message: 'Farm name and farm address are required.',
      });
    }

    const numericArea = Number(landArea);
    if (!Number.isFinite(numericArea) || numericArea <= 0) {
      return res.status(400).json({
        message: 'Land area must be greater than 0.',
      });
    }

    const cleanedPhone = String(contactPhone || '').trim();
    if (cleanedPhone && !/^[0-9]{10}$/.test(cleanedPhone)) {
      return res.status(400).json({
        message: 'Contact phone must be a valid 10-digit number.',
      });
    }

    const thresholdNum =
      lowStockThreshold !== undefined ? Number(lowStockThreshold) : undefined;
    if (
      thresholdNum !== undefined &&
      (!Number.isFinite(thresholdNum) || thresholdNum < 0)
    ) {
      return res.status(400).json({
        message: 'Low-stock threshold must be 0 or greater.',
      });
    }

    const profile = await ensureFarmProfileForFarmer(req.user.userId);
    if (!profile) {
      return res.status(404).json({ message: 'Farm profile not found.' });
    }

    const prevThreshold = profile.lowStockThreshold;
    const allowedUnits = ['ACRE', 'HECTARE', 'BIGHA'];

    profile.farmName = farmName.trim();
    profile.farmAddress = farmAddress.trim();
    profile.farmDescription =
      typeof farmDescription === 'string'
        ? farmDescription.trim().slice(0, 600)
        : profile.farmDescription;
    profile.landArea = numericArea;
    profile.landAreaUnit = allowedUnits.includes(landAreaUnit)
      ? landAreaUnit
      : profile.landAreaUnit;
    profile.contactPhone = cleanedPhone;
    profile.contactEmail =
      typeof contactEmail === 'string'
        ? contactEmail.trim().toLowerCase()
        : profile.contactEmail;

    if (thresholdNum !== undefined) {
      profile.lowStockThreshold = Math.floor(thresholdNum);
    }

    let resubmittedForVerification = false;
    if (
      profile.verificationStatus === 'REJECTED' &&
      resubmitForVerification !== false
    ) {
      profile.verificationStatus = 'PENDING';
      profile.rejectionReason = '';
      profile.verifiedAt = null;
      profile.reviewedBy = null;
      resubmittedForVerification = true;
    }

    await profile.save();

    if (resubmittedForVerification) {
      await notifyAdmins({
        type: 'FARMER_VERIFICATION_REQUEST',
        title: `Farmer Verification Resubmitted: ${profile.farmName}`,
        message: `${profile.farmName} updated its farm details and resubmitted for verification.`,
        relatedEntityType: 'FARM_PROFILE',
        relatedEntityId: profile._id,
        dedupeKeyPrefix: `farm_verify_request:${profile._id}`,
        onlyIfNoUnread: true,
      });
    }

    // Keep legacy User farm fields & phone synchronized cleanly
    const userUpdates = {
      farmName: profile.farmName,
      farmAddress: profile.farmAddress,
      landArea: profile.landArea,
      landAreaUnit: profile.landAreaUnit,
    };
    if (cleanedPhone) {
      userUpdates.phone = cleanedPhone;
    }
    await User.findByIdAndUpdate(req.user.userId, userUpdates);

    // Re-evaluate low-stock alerts if threshold changed
    if (thresholdNum !== undefined && profile.lowStockThreshold !== prevThreshold) {
      const products = await Product.find({ farmerId: req.user.userId });
      for (const product of products) {
        await syncProductAvailabilityAndAlerts(product, profile.lowStockThreshold);
      }
    }

    res.status(200).json({
      message: 'Farm profile updated successfully.',
      profile,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET FARMER INVENTORY OVERVIEW, LOW-STOCK ITEMS, ALERTS & STOCK LOGS
exports.getInventoryOverview = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized: Farmer ID missing.' });
    }

    const profile = await ensureFarmProfileForFarmer(farmerId);
    const threshold = profile?.lowStockThreshold ?? 5;

    const [products, alerts, stockLogs] = await Promise.all([
      Product.find({ farmerId }).sort({ createdAt: -1 }),
      LowStockAlert.find({ farmerId }).sort({
        status: 1,
        createdAt: -1,
      }),
      StockLog.find({ farmerId })
        .sort({ createdAt: -1 })
        .limit(50),
    ]);

    const lowStockItems = [];
    const outOfStockItems = [];
    products.forEach((p) => {
      (p.variants || []).forEach((v) => {
        const qty = Number(v.stock) || 0;
        if (qty <= 0) {
          outOfStockItems.push({
            productId: p._id,
            productName: p.name,
            unitLabel: v.unitLabel,
            stock: 0,
            isAvailable: p.isAvailable !== false,
          });
        } else if (qty < threshold) {
          lowStockItems.push({
            productId: p._id,
            productName: p.name,
            unitLabel: v.unitLabel,
            stock: qty,
            isAvailable: p.isAvailable !== false,
          });
        }
      });
    });

    res.status(200).json({
      products,
      lowStockThreshold: threshold,
      lowStockItems,
      outOfStockItems,
      alerts,
      stockLogs,
      verificationStatus: profile?.verificationStatus || 'PENDING',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE PRODUCT VARIANT STOCK QUANTITY (Verified Farmer Only)
exports.updateVariantStock = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized: Farmer ID missing.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const { unitLabel, variantId, stock, note } = req.body;

    if ((!unitLabel || !String(unitLabel).trim()) && !variantId) {
      return res.status(400).json({ message: 'Variant unitLabel is required.' });
    }

    if (
      typeof stock === 'boolean' ||
      stock === '' ||
      stock === null ||
      stock === undefined ||
      (typeof stock === 'string' && stock.trim() === '')
    ) {
      return res.status(400).json({
        message: 'Please enter a valid stock quantity.',
      });
    }

    const parsedStock = Number(stock);
    if (!Number.isFinite(parsedStock) || !Number.isInteger(parsedStock) || parsedStock < 0) {
      return res.status(400).json({
        message: 'Stock quantity must be a whole number of 0 or greater.',
      });
    }

    const newStock = parsedStock;
    const product = await Product.findById(req.params.productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    if (String(product.farmerId) !== String(farmerId)) {
      return res.status(403).json({
        message: 'Not authorized to update inventory for this product.',
      });
    }

    const trimmedUnit = typeof unitLabel === 'string' ? unitLabel.trim() : '';
    const variant =
      (variantId &&
        product.variants.find((v) => String(v._id) === String(variantId))) ||
      product.variants.find((v) => v.unitLabel === trimmedUnit) ||
      product.variants.find(
        (v) => v.unitLabel.trim().toLowerCase() === trimmedUnit.toLowerCase()
      );
    if (!variant) {
      return res.status(404).json({
        message: `Variant "${trimmedUnit || variantId}" not found on this product.`,
      });
    }

    const previousStock = Number(variant.stock) || 0;
    const totalStockAfterUpdate = product.variants.reduce(
      (sum, v) =>
        sum +
        (String(v._id || v.unitLabel) === String(variant._id || variant.unitLabel)
          ? newStock
          : Math.max(0, Number(v.stock) || 0)),
      0
    );

    let nextIsAvailable = product.isAvailable !== false;
    if (totalStockAfterUpdate <= 0) {
      nextIsAvailable = false;
    } else if (previousStock === 0 && newStock > 0 && product.isVisible !== false) {
      nextIsAvailable = true;
    }

    const matchQuery = {
      _id: product._id,
      farmerId: product.farmerId,
      ...(variant._id
        ? { 'variants._id': variant._id }
        : { 'variants.unitLabel': variant.unitLabel }),
    };

    const updatedProduct = await Product.findOneAndUpdate(
      matchQuery,
      {
        $set: {
          'variants.$.stock': newStock,
          isAvailable: nextIsAvailable,
        },
      },
      { new: true, runValidators: true }
    );

    if (!updatedProduct) {
      return res.status(404).json({
        message: 'Could not locate product variant to update.',
      });
    }

    if (previousStock !== newStock) {
      await recordStockLogs([
        {
          productId: updatedProduct._id,
          farmerId: updatedProduct.farmerId,
          productName: updatedProduct.name,
          unitLabel: variant.unitLabel,
          previousStock,
          newStock,
          changeAmount: newStock - previousStock,
          reason: 'MANUAL_UPDATE',
          note: typeof note === 'string' ? note.trim().slice(0, 200) : '',
        },
      ]);
    }

    await syncProductAvailabilityAndAlerts(updatedProduct);

    res.status(200).json({
      message: 'Stock quantity updated successfully.',
      product: updatedProduct,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// MANAGE PRODUCT AVAILABILITY & VISIBILITY STATUS (Verified Farmer Only)
exports.updateProductAvailability = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized: Farmer ID missing.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.productId)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }

    const { status, isAvailable, isVisible } = req.body;
    const product = await Product.findById(req.params.productId);

    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    if (String(product.farmerId) !== String(farmerId)) {
      return res.status(403).json({
        message: 'Not authorized to modify this product.',
      });
    }

    const totalStock = (product.variants || []).reduce(
      (sum, v) => sum + (Number(v.stock) || 0),
      0
    );

    if (status !== undefined) {
      if (typeof status !== 'string') {
        return res.status(400).json({
          message: 'Invalid product status. Allowed values: AVAILABLE, UNAVAILABLE, HIDDEN.',
        });
      }
      const normalizedStatus = status.trim().toUpperCase();
      if (!['AVAILABLE', 'UNAVAILABLE', 'HIDDEN'].includes(normalizedStatus)) {
        return res.status(400).json({
          message: 'Invalid product status. Allowed values: AVAILABLE, UNAVAILABLE, HIDDEN.',
        });
      }

      if (normalizedStatus === 'AVAILABLE') {
        if (totalStock <= 0) {
          return res.status(400).json({
            message: 'Cannot mark product available when stock is 0.',
          });
        }
        product.isAvailable = true;
        product.isVisible = true;
      } else if (normalizedStatus === 'UNAVAILABLE') {
        product.isAvailable = false;
        product.isVisible = true;
      } else if (normalizedStatus === 'HIDDEN') {
        product.isVisible = false;
        product.isAvailable = false;
      }
    } else if (isAvailable !== undefined || isVisible !== undefined) {
      if (isAvailable !== undefined && typeof isAvailable !== 'boolean') {
        return res.status(400).json({ message: 'isAvailable must be a boolean.' });
      }
      if (isVisible !== undefined && typeof isVisible !== 'boolean') {
        return res.status(400).json({ message: 'isVisible must be a boolean.' });
      }
      if (isAvailable === true && totalStock <= 0) {
        return res.status(400).json({
          message: 'Cannot mark product available when stock is 0.',
        });
      }
      if (typeof isAvailable === 'boolean') {
        product.isAvailable = isAvailable;
      }
      if (typeof isVisible === 'boolean') {
        product.isVisible = isVisible;
      }
    } else {
      return res.status(400).json({
        message: 'Please provide a valid product status or availability flag.',
      });
    }

    await product.save();

    if (product.isAvailable === false) {
      await createNotification({
        userId: farmerId,
        role: 'FARMER',
        type: 'PRODUCT_UNAVAILABLE',
        title: `Product Unavailable: ${product.name}`,
        message: `"${product.name}" is currently marked as unavailable.`,
        relatedEntityType: 'PRODUCT',
        relatedEntityId: product._id,
        dedupeKey: `product_unavailable:${product._id}`,
        onlyIfNoUnread: true,
      });
    }

    res.status(200).json({
      message: 'Product status updated successfully.',
      product,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ACKNOWLEDGE A LOW-STOCK ALERT
exports.acknowledgeLowStockAlert = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!mongoose.Types.ObjectId.isValid(req.params.alertId)) {
      return res.status(400).json({ message: 'Invalid alert ID.' });
    }
    const alert = await LowStockAlert.findOne({
      _id: req.params.alertId,
      farmerId,
    });

    if (!alert) {
      return res.status(404).json({ message: 'Alert not found.' });
    }

    if (alert.status === 'ACTIVE') {
      alert.status = 'ACKNOWLEDGED';
      await alert.save();
    }

    res.status(200).json({ message: 'Alert acknowledged.', alert });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
