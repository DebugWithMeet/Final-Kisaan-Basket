const mongoose = require('mongoose');
const Invoice = require('../models/Invoice');
const Order = require('../models/Order');
const User = require('../models/User');
const { resolveOrderPaymentStatus } = require('../utils/paymentStatusHelper');
const { buildFarmMapForFarmers } = require('../utils/farmInfoHelper');

const buildInvoiceNumber = (order, attempt = 0) => {
  const d = new Date(order.createdAt || Date.now());
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const suffix = String(order._id).slice(-6).toUpperCase();
  return attempt === 0
    ? `INV-${y}${m}${day}-${suffix}`
    : `INV-${y}${m}${day}-${suffix}-${attempt}`;
};

// GENERATE INVOICE FOR ELIGIBLE ORDER (Customer for own order, or Admin)
exports.generateInvoice = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ message: 'Invalid order ID.' });
    }

    const order = await Order.findById(req.params.orderId);
    if (!order) {
      return res.status(404).json({ message: 'Order not found.' });
    }

    const ownerId = order.customerId ? String(order.customerId) : '';
    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    if (!isAdmin && ownerId !== String(req.user.userId)) {
      return res.status(403).json({
        message: 'Not authorized to generate an invoice for this order.',
      });
    }

    const currentStatus = (order.status || 'PENDING').toUpperCase();
    if (['CANCELLED', 'REJECTED'].includes(currentStatus)) {
      return res.status(400).json({
        message: 'Invoices cannot be generated for cancelled or rejected orders.',
      });
    }

    const existing = await Invoice.findOne({ orderId: order._id });
    if (existing) {
      return res.status(400).json({
        message: 'Invoice already exists for this order.',
        invoice: existing,
      });
    }

    const customer = order.customerId
      ? await User.findById(order.customerId).select('name email phone').lean()
      : null;

    const farmMap = await buildFarmMapForFarmers(
      (order.items || []).map((item) => item.farmerId)
    );

    const items = (order.items || []).map((item) => {
      const qty = Math.max(1, Number(item.quantity) || 1);
      const rawPrice = Number(item.price);
      const unitPrice = Number.isFinite(rawPrice) && rawPrice >= 0 ? rawPrice : 0;
      const fId = item.farmerId ? String(item.farmerId) : '';
      const farm = fId ? farmMap.get(fId) : null;
      return {
        productId: item.productId || undefined,
        farmerId: item.farmerId || undefined,
        farmerName: item.farmerName || farm?.farmerName || '',
        farmName: item.farmName || farm?.farmName || '',
        farmAddress: item.farmAddress || farm?.farmAddress || '',
        name: (item.name || 'Produce Item').trim(),
        unitLabel: item.unitLabel || '',
        quantity: qty,
        unitPrice,
        itemTotal: unitPrice * qty,
      };
    });

    const subtotal = items.reduce((sum, i) => sum + i.itemTotal, 0);
    const rawTotal = Number(order.totalAmount);
    const finalPayableAmount =
      Number.isFinite(rawTotal) && rawTotal >= 0 ? rawTotal : subtotal;
    const deliveryCharges = Math.max(0, finalPayableAmount - subtotal);
    const discountAmount = Math.max(0, subtotal - finalPayableAmount);
    const taxAmount = 0; // No tax rates configured in current business rules

    let invoice = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        invoice = await Invoice.create({
          invoiceNumber: buildInvoiceNumber(order, attempt),
          orderId: order._id,
          customerId: order.customerId || req.user.userId,
          invoiceDate: new Date(),
          orderDate: order.createdAt || new Date(),
          customerDetails: {
            name: customer?.name || 'Customer',
            email: customer?.email || '',
            phone: customer?.phone || '',
            shippingAddress: order.shippingAddress || '',
          },
          businessDetails: {
            name: 'Farm Basket (Kisaan Basket)',
            tagline: 'Direct Farm-to-Home Fresh Produce Marketplace',
            supportEmail: 'support@kisaanbasket.com',
          },
          items,
          subtotal,
          deliveryCharges,
          discountAmount,
          taxAmount,
          finalPayableAmount,
          paymentMethod: order.paymentMethod || 'COD',
          paymentId: order.paymentId || null,
          paymentStatus: resolveOrderPaymentStatus(order),
          orderStatus: currentStatus,
        });
        break;
      } catch (createErr) {
        if (createErr.code === 11000) {
          const dupOrder = await Invoice.findOne({ orderId: order._id });
          if (dupOrder) {
            return res.status(400).json({
              message: 'Invoice already exists for this order.',
              invoice: dupOrder,
            });
          }
          // Otherwise collision was on invoiceNumber; retry with incremented suffix
          if (attempt === 2) throw createErr;
        } else {
          throw createErr;
        }
      }
    }

    res.status(201).json({
      message: 'Invoice generated successfully.',
      invoice,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN CUSTOMER'S INVOICES
exports.getMyInvoices = async (req, res) => {
  try {
    const invoices = await Invoice.find({ customerId: req.user.userId }).sort({
      invoiceDate: -1,
    });
    res.status(200).json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL INVOICES (Admin Only)
exports.getAllInvoicesAdmin = async (req, res) => {
  try {
    const invoices = await Invoice.find()
      .populate('customerId', 'name email phone')
      .sort({ invoiceDate: -1 });
    res.status(200).json(invoices);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET SINGLE INVOICE BY ORDER ID (Customer for own order, or Admin)
exports.getInvoiceByOrder = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.orderId)) {
      return res.status(400).json({ message: 'Invalid order ID.' });
    }
    const invoice = await Invoice.findOne({ orderId: req.params.orderId });
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found for this order.' });
    }

    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    if (!isAdmin && String(invoice.customerId) !== String(req.user.userId)) {
      return res.status(403).json({ message: 'Not authorized to view this invoice.' });
    }

    res.status(200).json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET SINGLE INVOICE BY INVOICE ID (Customer for own invoice, or Admin)
exports.getInvoiceById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid invoice ID.' });
    }
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found.' });
    }

    const isAdmin = (req.user?.role || '').toUpperCase() === 'ADMIN';
    if (!isAdmin && String(invoice.customerId) !== String(req.user.userId)) {
      return res.status(403).json({ message: 'Not authorized to view this invoice.' });
    }

    res.status(200).json(invoice);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
