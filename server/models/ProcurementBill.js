const mongoose = require('mongoose');

const procurementItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    name: { type: String, required: true, trim: true },
    unitLabel: { type: String, default: '', trim: true },
    quantity: { type: Number, required: true, min: 1 },
    agreedRate: { type: Number, required: true, min: 0 },
    itemTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const procurementBillSchema = new mongoose.Schema(
  {
    billNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    farmerName: { type: String, default: 'Farmer', trim: true },
    farmerEmail: { type: String, default: '', trim: true },
    farmerPhone: { type: String, default: '', trim: true },
    farmName: { type: String, default: '', trim: true },
    farmAddress: { type: String, default: '', trim: true },
    procurementDate: {
      type: Date,
      default: Date.now,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      default: null,
      index: true,
    },
    orderCode: {
      type: String,
      default: '',
      trim: true,
    },
    items: {
      type: [procurementItemSchema],
      validate: [(arr) => Array.isArray(arr) && arr.length > 0, 'At least one procurement item is required.'],
    },
    grossAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    qualityDeductions: {
      type: Number,
      default: 0,
      min: 0,
    },
    otherCharges: {
      type: Number,
      default: 0,
      min: 0,
    },
    netPayableAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    payoutStatus: {
      type: String,
      enum: ['PENDING', 'PAID'],
      default: 'PENDING',
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    paymentReference: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
      maxlength: 400,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

// Prevent duplicate procurement bills for the same order + farmer combination
procurementBillSchema.index(
  { orderId: 1, farmerId: 1 },
  {
    unique: true,
    partialFilterExpression: { orderId: { $type: 'objectId' } },
  }
);

module.exports = mongoose.model('ProcurementBill', procurementBillSchema);
