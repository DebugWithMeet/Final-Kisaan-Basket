const Order = require('../models/Order');
const Product = require('../models/Product');
const {
  notifyOrderPlaced,
  notifyOrderStatusUpdate,
} = require('../utils/notificationService');
const {
  recordStockLogs,
  syncProductAvailabilityAndAlerts,
} = require('../utils/inventoryHelper');
const {
  createNotification,
  notifyAdmins,
} = require('../utils/inAppNotificationService');
const { buildFarmMapForFarmers } = require('../utils/farmInfoHelper');

const getUserId = (user) => user?.userId || user?.id || user?._id;

// Helper: Restore stock for cancelled/rejected orders and record stock logs + alerts
const restoreOrderStock = async (order, reasonCode, note) => {
  const affectedProductIds = new Set();
  const logEntries = [];

  for (const item of order.items || []) {
    const prod = await Product.findById(item.productId);
    if (!prod) continue;
    const variant = prod.variants.find((v) => v.unitLabel === item.unitLabel);
    if (!variant) continue;

    const prevStock = Number(variant.stock) || 0;
    const newStock = prevStock + Number(item.quantity);
    variant.stock = newStock;
    if (prevStock === 0 && newStock > 0) {
      prod.isAvailable = true;
    }
    await prod.save();

    affectedProductIds.add(String(prod._id));
    logEntries.push({
      productId: prod._id,
      farmerId: prod.farmerId,
      productName: prod.name,
      unitLabel: variant.unitLabel,
      previousStock: prevStock,
      newStock,
      changeAmount: Number(item.quantity),
      reason: reasonCode,
      referenceId: order._id,
      note,
    });
  }

  await recordStockLogs(logEntries);

  for (const pid of affectedProductIds) {
    const freshProd = await Product.findById(pid);
    if (freshProd) {
      await syncProductAvailabilityAndAlerts(freshProd);
    }
  }
};

// PLACE NEW ORDER (Customer)
const placeOrder = async (req, res) => {
  try {
    const { items, shippingAddress, paymentMethod, paymentId } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty.' });
    }

    if (!shippingAddress || !shippingAddress.trim()) {
      return res.status(400).json({ message: 'Delivery address is required.' });
    }

    let totalAmount = 0;
    const orderItems = [];
    const stockDeductions = [];

    // 1. Validate all items, availability, and stock before deducting
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${item.name}` });
      }

      if (product.isVisible === false || product.isAvailable === false) {
        return res.status(400).json({
          message: `${product.name} is currently unavailable.`,
        });
      }

      const variant = product.variants.find((v) => v.unitLabel === item.unitLabel);
      if (!variant) {
        return res.status(404).json({
          message: `Variant ${item.unitLabel} not found for ${product.name}`,
        });
      }

      const qty = Math.floor(Number(item.quantity));
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({
          message: `Invalid quantity for ${product.name}.`,
        });
      }

      if (variant.stock < qty) {
        return res.status(400).json({
          message: `Only ${variant.stock} left in stock for ${product.name} (${variant.unitLabel}).`,
        });
      }

      totalAmount += variant.price * qty;
      orderItems.push({
        productId: product._id,
        farmerId: product.farmerId,
        name: product.name,
        unitLabel: variant.unitLabel,
        price: variant.price,
        quantity: qty,
      });
      stockDeductions.push({
        productId: product._id,
        farmerId: product.farmerId,
        productName: product.name,
        unitLabel: variant.unitLabel,
        previousStock: Number(variant.stock) || 0,
        quantity: qty,
      });
    }

    // 2. Atomically deduct stock in MongoDB (prevents negative stock on concurrent orders)
    const completedDeductions = [];
    for (const d of stockDeductions) {
      const result = await Product.updateOne(
        {
          _id: d.productId,
          variants: {
            $elemMatch: {
              unitLabel: d.unitLabel,
              stock: { $gte: d.quantity },
            },
          },
        },
        { $inc: { 'variants.$.stock': -d.quantity } }
      );

      if (result.modifiedCount !== 1) {
        // Rollback earlier deductions in this request
        for (const done of completedDeductions) {
          await Product.updateOne(
            { _id: done.productId, 'variants.unitLabel': done.unitLabel },
            { $inc: { 'variants.$.stock': done.quantity } }
          );
        }
        return res.status(400).json({
          message: `Insufficient stock for ${d.productName} (${d.unitLabel}).`,
        });
      }

      completedDeductions.push(d);
    }

    // 2b. Snapshot farm & farmer details on each ordered item
    const farmMap = await buildFarmMapForFarmers(
      orderItems.map((i) => i.farmerId)
    );
    orderItems.forEach((item) => {
      const farm = farmMap.get(String(item.farmerId));
      if (farm) {
        item.farmerName = farm.farmerName;
        item.farmName = farm.farmName;
        item.farmAddress = farm.farmAddress;
      }
    });

    // 3. Create the order
    const normalizedMethod = (paymentMethod || 'COD').toUpperCase();
    const initialPaymentStatus =
      ['ONLINE', 'UPI'].includes(normalizedMethod) && paymentId
        ? 'SUCCESS'
        : 'PENDING';

    const order = await Order.create({
      customerId: req.user.userId,
      items: orderItems,
      totalAmount,
      shippingAddress: shippingAddress.trim(),
      paymentMethod: paymentMethod || 'COD',
      paymentId: paymentId || null,
      paymentStatus: initialPaymentStatus,
      statusHistory: [
        {
          status: 'PENDING',
          timestamp: new Date(),
          note: 'Order placed',
        },
      ],
    });

    // 4. Record stock change logs and sync product availability + low-stock alerts
    await recordStockLogs(
      completedDeductions.map((d) => ({
        productId: d.productId,
        farmerId: d.farmerId,
        productName: d.productName,
        unitLabel: d.unitLabel,
        previousStock: d.previousStock,
        newStock: Math.max(0, d.previousStock - d.quantity),
        changeAmount: -d.quantity,
        reason: 'ORDER_PLACED',
        referenceId: order._id,
        note: `Order #${String(order._id).slice(-6).toUpperCase()}`,
      }))
    );

    const uniqueProductIds = [...new Set(completedDeductions.map((d) => String(d.productId)))];
    for (const pid of uniqueProductIds) {
      const updatedProd = await Product.findById(pid);
      if (updatedProd) {
        await syncProductAvailabilityAndAlerts(updatedProd);
      }
    }

    // 5. Notify both Customer & Farmer(s) via Email + SMS + In-App Notifications
    notifyOrderPlaced(order);

    const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
    await createNotification({
      userId: req.user.userId,
      role: 'CUSTOMER',
      type: 'ORDER_PLACED',
      title: `Order Placed (${orderCode})`,
      message: `Your order ${orderCode} for ₹${totalAmount} has been placed.`,
      relatedEntityType: 'ORDER',
      relatedEntityId: order._id,
      dedupeKey: `order_placed:${req.user.userId}:${order._id}`,
    });

    const uniqueFarmerIds = [...new Set(orderItems.map((i) => String(i.farmerId)))];
    for (const fId of uniqueFarmerIds) {
      await createNotification({
        userId: fId,
        role: 'FARMER',
        type: 'ORDER_PLACED',
        title: `New Order Received (${orderCode})`,
        message: `You received a new order (${orderCode}). Open Orders to review and process it.`,
        relatedEntityType: 'ORDER',
        relatedEntityId: order._id,
        dedupeKey: `order_placed:${fId}:${order._id}`,
      });
    }

    await notifyAdmins({
      type: 'SYSTEM_EVENT',
      title: `New Order Placed (${orderCode})`,
      message: `Order ${orderCode} for ₹${totalAmount} (${paymentMethod}) was placed.`,
      relatedEntityType: 'ORDER',
      relatedEntityId: order._id,
      dedupeKeyPrefix: `admin_order_placed:${order._id}`,
    });

    res.status(201).json({
      message: 'Order placed successfully!',
      order,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN CUSTOMER'S ORDERS
const getMyOrders = async (req, res) => {
  try {
    const orders = await Order.find({ customerId: req.user.userId }).sort({
      createdAt: -1,
    });
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET INCOMING ORDERS FOR LOGGED-IN FARMER
const getFarmerOrders = async (req, res) => {
  try {
    const orders = await Order.find({ 'items.farmerId': req.user.userId })
      .populate('customerId', 'name email phone')
      .sort({ createdAt: -1 });
    res.status(200).json(orders);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ACCEPT, REJECT, OR UPDATE ORDER STATUS (Farmer)
const updateOrderStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const allowedStatuses = [
      'PLACED',
      'PENDING',
      'CONFIRMED',
      'ACCEPTED',
      'PROCESSING',
      'PACKED',
      'SHIPPED',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
      'REJECTED',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    const ownsOrderItem = (order.items || []).some(
      (item) => String(item.farmerId) === String(req.user.userId)
    );
    if (!isAdmin && !ownsOrderItem) {
      return res.status(403).json({
        message: 'Not authorized to update this order.',
      });
    }

    const wasCancelled = ['REJECTED', 'CANCELLED'].includes(order.status);
    const isNowCancelled = ['REJECTED', 'CANCELLED'].includes(status);

    // Restore stock once when an order is rejected or cancelled
    if (!wasCancelled && isNowCancelled) {
      await restoreOrderStock(
        order,
        status === 'REJECTED' ? 'ORDER_REJECTED' : 'ORDER_CANCELLED',
        `Order ${status.toLowerCase()} by farmer`
      );
    }

    order.status = status;
    if (status === 'DELIVERED') {
      order.paymentStatus = 'SUCCESS';
    } else if (isNowCancelled && order.paymentStatus !== 'SUCCESS' && !order.paymentId) {
      order.paymentStatus = 'FAILED';
    }
    if (!Array.isArray(order.statusHistory)) {
      order.statusHistory = [];
    }
    order.statusHistory.push({
      status,
      timestamp: new Date(),
      note: 'Updated by farmer',
    });
    await order.save();

    // Notify Customer about the status change via Email + SMS + In-App Notification
    notifyOrderStatusUpdate(order, status);
    const statusOrderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
    await createNotification({
      userId: order.customerId,
      role: 'CUSTOMER',
      type: 'ORDER_STATUS_UPDATED',
      title: `Order ${statusOrderCode}: ${status.replace(/_/g, ' ')}`,
      message: `Your order ${statusOrderCode} status has been updated to ${status.replace(/_/g, ' ')}.`,
      relatedEntityType: 'ORDER',
      relatedEntityId: order._id,
      dedupeKey: `order_status:${order._id}:${status}`,
    });

    if (isNowCancelled && !wasCancelled) {
      const actorId = String(getUserId(req.user) || '');
      const farmerItemsMap = new Map();
      for (const item of order.items || []) {
        let fId = item.farmerId ? String(item.farmerId) : '';
        if (!fId && item.productId) {
          const prod = await Product.findById(item.productId).select('farmerId').lean();
          fId = prod?.farmerId ? String(prod.farmerId) : '';
        }
        if (!fId || fId === actorId) continue;
        if (!farmerItemsMap.has(fId)) farmerItemsMap.set(fId, []);
        farmerItemsMap
          .get(fId)
          .push(`${item.name}${item.unitLabel ? ` (${item.unitLabel})` : ''} × ${item.quantity}`);
      }

      for (const [fId, itemLabels] of farmerItemsMap.entries()) {
        await createNotification({
          userId: fId,
          role: 'FARMER',
          type: 'ORDER_STATUS_UPDATED',
          title: `Order ${status} (${statusOrderCode})`,
          message: `Order ${statusOrderCode} for ${itemLabels.join(', ')} was ${status.toLowerCase()}.`,
          relatedEntityType: 'ORDER',
          relatedEntityId: order._id,
          dedupeKey: `order_${status.toLowerCase()}:${fId}:${order._id}`,
        });
      }
    }

    res.status(200).json({ message: `Order updated to ${status}`, order });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CANCEL ORDER (Customer — only when permitted)
const cancelCustomerOrder = async (req, res) => {
  try {
    const { reason } = req.body;

    if (!reason || !reason.trim()) {
      return res.status(400).json({ message: 'Cancellation reason is required.' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const customerId = getUserId(req.user);
    if (String(order.customerId) !== String(customerId)) {
      return res.status(403).json({ message: 'Not authorized to cancel this order.' });
    }

    const currentStatus = (order.status || 'PENDING').toUpperCase();

    if (currentStatus === 'DELIVERED') {
      return res.status(400).json({ message: 'Delivered orders cannot be cancelled.' });
    }

    if (['CANCELLED', 'REJECTED'].includes(currentStatus)) {
      return res.status(400).json({ message: 'This order has already been cancelled.' });
    }

    if (['SHIPPED', 'OUT_FOR_DELIVERY'].includes(currentStatus)) {
      return res.status(400).json({
        message: 'Orders that have already been shipped cannot be cancelled.',
      });
    }

    await restoreOrderStock(order, 'ORDER_CANCELLED', reason.trim().slice(0, 200));

    const cancelledAt = new Date();
    order.status = 'CANCELLED';
    order.cancellationReason = reason.trim().slice(0, 300);
    order.cancelledAt = cancelledAt;
    order.cancelledBy = 'CUSTOMER';
    if (!Array.isArray(order.statusHistory)) {
      order.statusHistory = [];
    }
    order.statusHistory.push({
      status: 'CANCELLED',
      timestamp: cancelledAt,
      note: order.cancellationReason,
    });

    await order.save();
    notifyOrderStatusUpdate(order, 'CANCELLED');
    const cancelOrderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
    await createNotification({
      userId: order.customerId,
      role: 'CUSTOMER',
      type: 'ORDER_STATUS_UPDATED',
      title: `Order ${cancelOrderCode}: CANCELLED`,
      message: `Your order ${cancelOrderCode} was cancelled (${order.cancellationReason}).`,
      relatedEntityType: 'ORDER',
      relatedEntityId: order._id,
      dedupeKey: `order_status:${order._id}:CANCELLED`,
    });

    const farmerItemsMap = new Map();
    for (const item of order.items || []) {
      let fId = item.farmerId ? String(item.farmerId) : '';
      if (!fId && item.productId) {
        const prod = await Product.findById(item.productId).select('farmerId').lean();
        fId = prod?.farmerId ? String(prod.farmerId) : '';
      }
      if (!fId) continue;
      if (!farmerItemsMap.has(fId)) farmerItemsMap.set(fId, []);
      farmerItemsMap
        .get(fId)
        .push(`${item.name}${item.unitLabel ? ` (${item.unitLabel})` : ''} × ${item.quantity}`);
    }

    for (const [fId, itemLabels] of farmerItemsMap.entries()) {
      await createNotification({
        userId: fId,
        role: 'FARMER',
        type: 'ORDER_STATUS_UPDATED',
        title: `Order Cancelled by Customer (${cancelOrderCode})`,
        message: `Customer cancelled order ${cancelOrderCode} (${itemLabels.join(', ')}). Reason: ${order.cancellationReason}`,
        relatedEntityType: 'ORDER',
        relatedEntityId: order._id,
        dedupeKey: `order_cancelled:${fId}:${order._id}`,
      });
    }

    await notifyAdmins({
      type: 'SYSTEM_EVENT',
      title: `Order Cancelled (${cancelOrderCode})`,
      message: `Order ${cancelOrderCode} was cancelled by customer. Reason: ${order.cancellationReason}`,
      relatedEntityType: 'ORDER',
      relatedEntityId: order._id,
      dedupeKeyPrefix: `admin_order_cancelled:${order._id}`,
    });

    res.status(200).json({
      message: 'Order cancelled successfully.',
      order,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE ORDER (Farmer / Admin)
const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    const ownsOrderItem = (order.items || []).some(
      (item) => String(item.farmerId) === String(req.user.userId)
    );
    if (!isAdmin && !ownsOrderItem) {
      return res.status(403).json({
        message: 'Not authorized to delete this order.',
      });
    }

    await order.deleteOne();
    res.status(200).json({ message: 'Order deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  placeOrder,
  getMyOrders,
  getFarmerOrders,
  updateOrderStatus,
  cancelCustomerOrder,
  deleteOrder,
};
