const Order = require('../models/Order');
const Product = require('../models/Product');
const {
  notifyOrderPlaced,
  notifyOrderStatusUpdate,
} = require('../utils/notificationService');

// PLACE NEW ORDER (Customer)
const placeOrder = async (req, res) => {
  try {
    const { items, shippingAddress, paymentMethod } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Your cart is empty.' });
    }

    if (!shippingAddress || !shippingAddress.trim()) {
      return res.status(400).json({ message: 'Delivery address is required.' });
    }

    let totalAmount = 0;
    const orderItems = [];

    // 1. Validate all items before deducting stock
    for (const item of items) {
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found: ${item.name}` });
      }

      const variant = product.variants.find((v) => v.unitLabel === item.unitLabel);
      if (!variant) {
        return res.status(404).json({
          message: `Variant ${item.unitLabel} not found for ${product.name}`,
        });
      }

      const qty = Number(item.quantity) || 1;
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
    }

    // 2. Deduct stock in MongoDB
    for (const item of orderItems) {
      await Product.updateOne(
        { _id: item.productId, 'variants.unitLabel': item.unitLabel },
        { $inc: { 'variants.$.stock': -item.quantity } }
      );
    }

    // 3. Create the order
    const order = await Order.create({
      customerId: req.user.userId,
      items: orderItems,
      totalAmount,
      shippingAddress: shippingAddress.trim(),
      paymentMethod: paymentMethod || 'COD',
    });

    // 4. Notify both Customer & Farmer(s) via Email + SMS
    notifyOrderPlaced(order);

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
      'PENDING',
      'ACCEPTED',
      'REJECTED',
      'SHIPPED',
      'DELIVERED',
      'CANCELLED',
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }

    const order = await Order.findById(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const wasCancelled = ['REJECTED', 'CANCELLED'].includes(order.status);
    const isNowCancelled = ['REJECTED', 'CANCELLED'].includes(status);

    // Restore stock once when an order is rejected or cancelled
    if (!wasCancelled && isNowCancelled) {
      for (const item of order.items) {
        await Product.updateOne(
          { _id: item.productId, 'variants.unitLabel': item.unitLabel },
          { $inc: { 'variants.$.stock': item.quantity } }
        );
      }
    }

    order.status = status;
    await order.save();

    // Notify Customer about the status change via Email + SMS
    notifyOrderStatusUpdate(order, status);

    res.status(200).json({ message: `Order updated to ${status}`, order });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE ORDER (Farmer)
const deleteOrder = async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }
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
  deleteOrder,
};