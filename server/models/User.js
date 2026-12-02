const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
    },
    passwordHash: {
      type: String,
    },
    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
    },
    role: {
      type: String,
      enum: ['CUSTOMER', 'FARMER', 'ADMIN'],
      default: 'CUSTOMER',
    },
    // Optional customer profile details
    alternatePhone: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    bio: { type: String, trim: true, default: '' },

    // Farmer details
    farmName: { type: String, trim: true, default: '' },
    farmAddress: { type: String, trim: true, default: '' },
    landArea: { type: Number, default: 0 },
    landAreaUnit: {
      type: String,
      enum: ['ACRE', 'HECTARE', 'BIGHA'],
      default: 'ACRE',
    },

    resetOtp: { type: String, default: '' },
    resetOtpExpiry: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', userSchema);