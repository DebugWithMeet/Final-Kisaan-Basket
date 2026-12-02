const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['CUSTOMER', 'FARMER', 'ADMIN', ''],
      default: '',
      index: true,
    },
    type: {
      type: String,
      enum: [
        'ORDER_PLACED',
        'ORDER_STATUS_UPDATED',
        'FARMER_VERIFICATION_REQUEST',
        'FARMER_VERIFICATION_APPROVED',
        'FARMER_VERIFICATION_REJECTED',
        'LOW_STOCK',
        'PRODUCT_UNAVAILABLE',
        'NEW_REVIEW',
        'SYSTEM_EVENT',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    relatedEntityType: {
      type: String,
      enum: ['ORDER', 'FARM_PROFILE', 'PRODUCT', 'REVIEW', 'USER', ''],
      default: '',
    },
    relatedEntityId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    dedupeKey: {
      type: String,
      default: null,
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Notification', notificationSchema);
