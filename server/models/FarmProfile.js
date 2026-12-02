const mongoose = require('mongoose');

const farmProfileSchema = new mongoose.Schema(
  {
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    farmName: { type: String, required: true, trim: true },
    farmAddress: { type: String, required: true, trim: true },
    farmDescription: { type: String, trim: true, default: '' },
    contactPhone: { type: String, trim: true, default: '' },
    contactEmail: { type: String, trim: true, default: '' },
    landArea: { type: Number, required: true, min: 0.01 },
    landAreaUnit: { type: String, enum: ['ACRE', 'HECTARE', 'BIGHA'], default: 'ACRE' },
    verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING' },
    rejectionReason: { type: String, trim: true, default: '' },
    verifiedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    lowStockThreshold: { type: Number, default: 5, min: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FarmProfile', farmProfileSchema);