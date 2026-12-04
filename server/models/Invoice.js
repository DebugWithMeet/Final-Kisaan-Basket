const mongoose = require('mongoose');

const invoiceItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    farmerName: { type: String, default: '', trim: true },
    farmName: { type: String, default: '', trim: true },
    farmAddress: { type: String, default: '', trim: true },
    name: { type: String, required: true, trim: true },
    unitLabel: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    itemTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      unique: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    invoiceDate: {
      type: Date,
      default: Date.now,
    },
    orderDate: {
      type: Date,
      default: Date.now,
    },
    customerDetails: {
      name: { type: String, default: 'Customer' },
      email: { type: String, default: '' },
      phone: { type: String, default: '' },
      shippingAddress: { type: String, default: '' },
    },
    businessDetails: {
      name: { type: String, default: 'Farm Basket (Kisaan Basket)' },
      tagline: {
        type: String,
        default: 'Direct Farm-to-Home Fresh Produce Marketplace',
      },
      supportEmail: { type: String, default: 'support@kisaanbasket.com' },
    },
    items: [invoiceItemSchema],
    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },
    deliveryCharges: {
      type: Number,
      default: 0,
      min: 0,
    },
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    taxAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    finalPayableAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paymentMethod: {
      type: String,
      default: 'COD',
    },
    paymentId: {
      type: String,
      default: null,
    },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'SUCCESS', 'FAILED'],
      default: 'PENDING',
    },
    orderStatus: {
      type: String,
      default: 'PENDING',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Invoice', invoiceSchema);
