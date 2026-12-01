const nodemailer = require('nodemailer');
const User = require('../models/User');

// Configure Gmail transporter
const getMailTransporter = () => {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS,
    },
  });
};

// Optional Twilio SMS sender
const sendSms = async (toPhone, bodyText) => {
  if (
    !process.env.TWILIO_ACCOUNT_SID ||
    !process.env.TWILIO_AUTH_TOKEN ||
    !process.env.TWILIO_PHONE_NUMBER ||
    !toPhone
  ) {
    return;
  }

  // Format 10-digit Indian mobile numbers to +91XXXXXXXXXX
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
};

// Main function called after an order is created
const notifyFarmersNewOrder = async (order, customerName = 'A customer') => {
  try {
    // Group order items by farmerId
    const itemsByFarmer = {};
    for (const item of order.items) {
      const fId = String(item.farmerId);
      if (!itemsByFarmer[fId]) itemsByFarmer[fId] = [];
      itemsByFarmer[fId].push(item);
    }

    const transporter = getMailTransporter();
    const orderCode = `KB/${String(order._id).slice(-6).toUpperCase()}`;

    for (const [farmerId, farmerItems] of Object.entries(itemsByFarmer)) {
      const farmer = await User.findById(farmerId).select('name email phone');
      if (!farmer) continue;

      const farmerTotal = farmerItems.reduce(
        (sum, i) => sum + i.price * i.quantity,
        0
      );

      const itemLines = farmerItems
        .map((i) => `- ${i.name} (${i.unitLabel}) x ${i.quantity} = ₹${i.price * i.quantity}`)
        .join('\n');

      const messageText =
        `Hello ${farmer.name || 'Farmer'},\n\n` +
        `You received a new order (${orderCode}) on Kisaan Basket!\n\n` +
        `Customer: ${customerName}\n` +
        `Delivery Address: ${order.shippingAddress}\n` +
        `Payment Method: ${order.paymentMethod || 'COD'}\n\n` +
        `Items Ordered:\n${itemLines}\n\n` +
        `Total for your items: ₹${farmerTotal}\n\n` +
        `Please log in to your Farmer Dashboard to accept or update this order.`;

      // 1. Send Email
      if (transporter && farmer.email) {
        try {
          await transporter.sendMail({
            from: `"Kisaan Basket" <${process.env.EMAIL_USER}>`,
            to: farmer.email,
            subject: `New Order Received (${orderCode}) — ₹${farmerTotal}`,
            text: messageText,
          });
          console.log(`Order email sent to farmer: ${farmer.email}`);
        } catch (emailErr) {
          console.error('Farmer email failed:', emailErr.message);
        }
      }

      // 2. Send SMS (if Twilio is configured & farmer has a phone number)
      if (farmer.phone) {
        try {
          const smsText = `Kisaan Basket: New Order ${orderCode} (₹${farmerTotal}) from ${customerName}. Check your Farmer Dashboard to accept.`;
          await sendSms(farmer.phone, smsText);
          console.log(`Order SMS sent to farmer: ${farmer.phone}`);
        } catch (smsErr) {
          console.error('Farmer SMS failed:', smsErr.message);
        }
      }
    }
  } catch (err) {
    console.error('notifyFarmersNewOrder error:', err.message);
  }
};

module.exports = { notifyFarmersNewOrder };