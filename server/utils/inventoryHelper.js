const FarmProfile = require('../models/FarmProfile');
const LowStockAlert = require('../models/LowStockAlert');
const StockLog = require('../models/StockLog');
const User = require('../models/User');
const { notifyFarmerLowStock } = require('./notificationService');
const { createNotification } = require('./inAppNotificationService');

const ensureFarmProfileForFarmer = async (userId) => {
  let profile = await FarmProfile.findOne({ ownerUserId: userId });
  if (profile) return profile;

  const user = await User.findById(userId).select(
    'name email phone farmName farmAddress landArea landAreaUnit'
  );
  if (!user) return null;

  profile = await FarmProfile.create({
    ownerUserId: user._id,
    farmName: (user.farmName || '').trim() || `${user.name || 'Farmer'}'s Farm`,
    farmAddress: (user.farmAddress || '').trim() || 'Not provided',
    landArea: Number(user.landArea) > 0 ? Number(user.landArea) : 1,
    landAreaUnit: ['ACRE', 'HECTARE', 'BIGHA'].includes(user.landAreaUnit)
      ? user.landAreaUnit
      : 'ACRE',
    contactPhone: user.phone || '',
    contactEmail: user.email || '',
    verificationStatus: 'PENDING',
  });

  return profile;
};

const recordStockLogs = async (entries) => {
  if (!Array.isArray(entries) || entries.length === 0) return;
  await StockLog.insertMany(entries);
};

const syncProductAvailabilityAndAlerts = async (product, thresholdOverride = null) => {
  if (!product) return;

  const totalStock = (product.variants || []).reduce(
    (sum, v) => sum + Math.max(0, Number(v.stock) || 0),
    0
  );

  // Automatically mark unavailable when total stock reaches 0
  if (totalStock <= 0 && product.isAvailable !== false) {
    product.isAvailable = false;
    await product.save();
    await createNotification({
      userId: product.farmerId,
      role: 'FARMER',
      type: 'PRODUCT_UNAVAILABLE',
      title: `Product Unavailable: ${product.name}`,
      message: `"${product.name}" has reached 0 stock and was marked unavailable.`,
      relatedEntityType: 'PRODUCT',
      relatedEntityId: product._id,
      dedupeKey: `product_unavailable:${product._id}`,
      onlyIfNoUnread: true,
    });
  }

  let threshold = thresholdOverride;
  if (threshold === null || threshold === undefined) {
    const profile = await FarmProfile.findOne({ ownerUserId: product.farmerId }).select(
      'lowStockThreshold'
    );
    threshold =
      profile && Number.isFinite(Number(profile.lowStockThreshold))
        ? Number(profile.lowStockThreshold)
        : 5;
  }

  let farmer = null;

  for (const variant of product.variants || []) {
    const stock = Number(variant.stock) || 0;
    const existingOpenAlert = await LowStockAlert.findOne({
      farmerId: product.farmerId,
      productId: product._id,
      unitLabel: variant.unitLabel,
      status: { $in: ['ACTIVE', 'ACKNOWLEDGED'] },
    });

    if (stock < threshold) {
      if (existingOpenAlert) {
        // Avoid duplicate notifications for the same low-stock condition; update stock snapshot only
        if (
          existingOpenAlert.currentStock !== stock ||
          existingOpenAlert.threshold !== threshold
        ) {
          existingOpenAlert.currentStock = stock;
          existingOpenAlert.threshold = threshold;
          await existingOpenAlert.save();
        }
      } else {
        const alert = await LowStockAlert.create({
          farmerId: product.farmerId,
          productId: product._id,
          productName: product.name,
          unitLabel: variant.unitLabel,
          currentStock: stock,
          threshold,
          status: 'ACTIVE',
          notifiedViaEmail: false,
          notifiedAt: new Date(),
        });

        if (!farmer) {
          farmer = await User.findById(product.farmerId).select('name email phone');
        }
        if (farmer && farmer.email) {
          notifyFarmerLowStock(farmer, product.name, variant.unitLabel, stock, threshold);
          alert.notifiedViaEmail = true;
          await alert.save();
        }

        await createNotification({
          userId: product.farmerId,
          role: 'FARMER',
          type: 'LOW_STOCK',
          title: `Low Stock: ${product.name} (${variant.unitLabel})`,
          message: `"${product.name}" (${variant.unitLabel}) has only ${stock} unit(s) left (threshold: ${threshold}).`,
          relatedEntityType: 'PRODUCT',
          relatedEntityId: product._id,
          dedupeKey: `low_stock:${product._id}:${variant.unitLabel}`,
          onlyIfNoUnread: true,
        });
      }
    } else if (existingOpenAlert) {
      existingOpenAlert.status = 'RESOLVED';
      existingOpenAlert.currentStock = stock;
      existingOpenAlert.resolvedAt = new Date();
      await existingOpenAlert.save();
    }
  }
};

module.exports = {
  ensureFarmProfileForFarmer,
  recordStockLogs,
  syncProductAvailabilityAndAlerts,
};
