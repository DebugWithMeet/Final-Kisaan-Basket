const mongoose = require('mongoose');

const farmProfileSchema = new mongoose.Schema(
  {
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    farmName: { type: String, required: true, trim: true },
    farmAddress: { type: String, required: true, trim: true },
    landArea: { type: Number, required: true, min: 0.01 },
    landAreaUnit: { type: String, enum: ['ACRE', 'HECTARE', 'BIGHA'], default: 'ACRE' },
    verificationStatus: { type: String, enum: ['PENDING', 'VERIFIED', 'REJECTED'], default: 'PENDING' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('FarmProfile', farmProfileSchema);