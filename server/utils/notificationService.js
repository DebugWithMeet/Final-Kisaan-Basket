const nodemailer = require('nodemailer');
const User = require('../models/User');

// Create Gmail transporter
const getMailTransporter = () => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log('EMAIL SKIPPED: EMAIL_USER or EMAIL_PASS is missing in server/.env');
    return null;
  }
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Helper: Send Email safely
const sendEmail = async (to, subject, text) => {
  const transporter = getMailTransporter();
  if (!transporter) return;
  if (!to) {
    console.log('EMAIL SKIPPED: Recipient has no email address.');
    return;
  }

  try {
    await transporter.sendMail({
      from: `"Kisaan Basket" <${process.env.EMAIL_USER}>`,
      to,
      subject,
      text,
    });
    console.log(`Email sent to ${to}`);
  } catch (err) {
    console.error(`Email failed (${to}):`, err.message);
  }
};

// Helper: Send SMS via Twilio safely
const sendSms = async (toPhone, bodyText) => {
  if (
    !process.env.TWILIO_ACCOUNT_SID ||
    !process.env.TWILIO_AUTH_TOKEN ||
    !process.env.TWILIO_PHONE_NUMBER
  ) {
    console.log('SMS SKIPPED: Twilio credentials missing in server/.env');
    return;
  }
  if (!toPhone) {
    console.log('SMS SKIPPED: Recipient has no phone number.');
    return;
  }

  try {
    const cleaned = String(toPhone).replace(/\D/g, '');
    const formattedPhone = cleaned.startsWith('91')
      ? `+${cleaned}`
      : cleaned.length === 10
      ? `+91${cleaned}`
      : `+${cleaned}`;

    const twilio = require('twilio');
    const client = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );

    await client.messages.create({
      body: bodyText,
      from: process.env.TWILIO_PHONE_NUMBER,
      to: formattedPhone,
    });
    console.log(`SMS sent to ${formattedPhone}`);
  } catch (err) {
    console.error(`SMS failed (${toPhone}):`, err.message);
  }
};

// 1. NOTIFY BOTH CUSTOMER & FARMER(S) WHEN ORDER IS PLACED
const notifyOrderPlaced = async (order) => {
  try {
    const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
    const customer = await User.findById(order.customerId).select('name email phone');

    console.log('DEBUG NOTIFY ORDER PLACED:', {
      orderCode,
      hasEmailUser: !!process.env.EMAIL_USER,
      hasEmailPass: !!process.env.EMAIL_PASS,
      hasTwilio: !!process.env.TWILIO_ACCOUNT_SID,
      customerEmail: customer?.email || 'MISSING',
      customerPhone: customer?.phone || 'MISSING',
    });

    // --- A. Notify Customer ---
    if (customer) {
      const allItemsText = order.items
        .map((i) => `- ${i.name} (${i.unitLabel}) x ${i.quantity} = ₹${i.price * i.quantity}`)
        .join('\n');

      const customerEmailBody =
        `Hello ${customer.name || 'Customer'},\n\n` +
        `Thank you for ordering from Kisaan Basket!\n` +
        `Your order ${orderCode} has been placed successfully.\n\n` +
        `Items Ordered:\n${allItemsText}\n\n` +
        `Total Amount: ₹${order.totalAmount}\n` +
        `Payment Method: ${order.paymentMethod || 'COD'}\n` +
        `Delivery Address: ${order.shippingAddress}\n\n` +
        `We will notify you as soon as the farmer updates your order status.`;

      await sendEmail(
        customer.email,
        `Order Confirmed (${orderCode}) — Kisaan Basket`,
        customerEmailBody
      );

      await sendSms(
        customer.phone,
        `Kisaan Basket: Order ${orderCode} confirmed! Total: ₹${order.totalAmount} (${order.paymentMethod || 'COD'}).`
      );
    }

    // --- B. Notify Each Farmer ---
    const itemsByFarmer = {};
    for (const item of order.items) {
      const fId = String(item.farmerId);
      if (!itemsByFarmer[fId]) itemsByFarmer[fId] = [];
      itemsByFarmer[fId].push(item);
    }

    for (const [farmerId, farmerItems] of Object.entries(itemsByFarmer)) {
      const farmer = await User.findById(farmerId).select('name email phone');
      console.log('DEBUG FARMER RECIPIENT:', {
        farmerId,
        farmerEmail: farmer?.email || 'MISSING',
        farmerPhone: farmer?.phone || 'MISSING',
      });
      if (!farmer) continue;

      const farmerTotal = farmerItems.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0
      );

      const farmerItemsText = farmerItems
        .map((i) => `- ${i.name} (${i.unitLabel}) x ${i.quantity} = ₹${i.price * i.quantity}`)
        .join('\n');

      const farmerEmailBody =
        `Hello ${farmer.name || 'Farmer'},\n\n` +
        `You received a new order (${orderCode}) on Kisaan Basket!\n\n` +
        `Customer: ${customer?.name || 'Customer'}\n` +
        `Delivery Address: ${order.shippingAddress}\n` +
        `Payment Method: ${order.paymentMethod || 'COD'}\n\n` +
        `Your Items:\n${farmerItemsText}\n\n` +
        `Total: ₹${farmerTotal}\n\n` +
        `Log in to your Farmer Dashboard to accept or update this order.`;

      await sendEmail(
        farmer.email,
        `New Order Received (${orderCode}) — ₹${farmerTotal}`,
        farmerEmailBody
      );

      await sendSms(
        farmer.phone,
        `Kisaan Basket: New Order ${orderCode} (₹${farmerTotal}) from ${customer?.name || 'Customer'}. Check your Farmer Dashboard.`
      );
    }
  } catch (err) {
    console.error('notifyOrderPlaced error:', err.message);
  }
};

// 2. NOTIFY CUSTOMER WHEN FARMER UPDATES ORDER STATUS
const notifyOrderStatusUpdate = async (order, newStatus) => {
  try {
    const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;
    const customer = await User.findById(order.customerId).select('name email phone');

    console.log('DEBUG NOTIFY STATUS UPDATE:', {
      orderCode,
      newStatus,
      customerEmail: customer?.email || 'MISSING',
      customerPhone: customer?.phone || 'MISSING',
    });

    if (customer) {
      const statusMessages = {
        ACCEPTED: 'Your order has been accepted by the farmer and is being prepared.',
        SHIPPED: 'Great news! Your fresh produce has been shipped and is on its way.',
        DELIVERED: 'Your order has been delivered. Thank you for supporting local farmers!',
        REJECTED: 'Sorry, your order was rejected by the farmer. Any stock has been restored.',
        CANCELLED: 'Your order has been cancelled.',
      };

      const note =
        statusMessages[newStatus] || `Your order status is now ${newStatus}.`;

      const emailBody =
        `Hello ${customer.name || 'Customer'},\n\n` +
        `Update for your Kisaan Basket order ${orderCode}:\n\n` +
        `Current Status: ${newStatus}\n` +
        `${note}\n\n` +
        `Total Amount: ₹${order.totalAmount}\n` +
        `Delivery Address: ${order.shippingAddress}`;

      await sendEmail(
        customer.email,
        `Order ${orderCode} is now ${newStatus} — Kisaan Basket`,
        emailBody
      );

      await sendSms(
        customer.phone,
        `Kisaan Basket: Your order ${orderCode} status is now ${newStatus}. ${note}`
      );
    }

    // Also notify Farmer(s) via Email & SMS when an order is cancelled
    if (newStatus === 'CANCELLED') {
      const itemsByFarmer = {};
      for (const item of order.items || []) {
        if (!item.farmerId) continue;
        const fId = String(item.farmerId);
        if (!itemsByFarmer[fId]) itemsByFarmer[fId] = [];
        itemsByFarmer[fId].push(item);
      }

      for (const [farmerId, farmerItems] of Object.entries(itemsByFarmer)) {
        const farmer = await User.findById(farmerId).select('name email phone');
        if (!farmer) continue;

        const cancelledItemsText = farmerItems
          .map((i) => `- ${i.name} (${i.unitLabel}) x ${i.quantity} = ₹${i.price * i.quantity}`)
          .join('\n');

        const farmerEmailBody =
          `Hello ${farmer.name || 'Farmer'},\n\n` +
          `Order ${orderCode} has been cancelled${
            order.cancellationReason ? ` (Reason: ${order.cancellationReason})` : ''
          }.\n\n` +
          `Cancelled Items (stock restored):\n${cancelledItemsText}\n\n` +
          `Please check your Farmer Dashboard Notifications for details.`;

        await sendEmail(
          farmer.email,
          `Order Cancelled (${orderCode}) — Kisaan Basket`,
          farmerEmailBody
        );

        await sendSms(
          farmer.phone,
          `Kisaan Basket: Order ${orderCode} was cancelled${
            order.cancellationReason ? ` (${order.cancellationReason})` : ''
          }. Stock has been restored.`
        );
      }
    }
  } catch (err) {
    console.error('notifyOrderStatusUpdate error:', err.message);
  }
};

// 3. NOTIFY FARMER WHEN STOCK FALLS BELOW THRESHOLD
const notifyFarmerLowStock = async (farmer, productName, unitLabel, currentStock, threshold) => {
  try {
    if (!farmer) return;
    const subject = `Low Stock Alert: ${productName} (${unitLabel}) — Kisaan Basket`;
    const body =
      `Hello ${farmer.name || 'Farmer'},\n\n` +
      `Your product "${productName}" (${unitLabel}) is running low on stock.\n` +
      `Current Stock: ${currentStock}\n` +
      `Configured Alert Threshold: ${threshold}\n\n` +
      `Please update your inventory in the Farmer Dashboard.`;

    await sendEmail(farmer.email, subject, body);
  } catch (err) {
    console.error('notifyFarmerLowStock error:', err.message);
  }
};

module.exports = {
  notifyOrderPlaced,
  notifyOrderStatusUpdate,
  notifyFarmerLowStock,
};