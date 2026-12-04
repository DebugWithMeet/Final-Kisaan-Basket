const mongoose = require('mongoose');

const variantSchema = new mongoose.Schema({
  unitLabel: { type: String, required: true, trim: true },
  price: { type: Number, required: true, min: 0 },
  procurementRate: { type: Number, min: 0, default: null },
  stock: { type: Number, required: true, min: 0, default: 0 },
});

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    nameHi: { type: String, default: '' },
    nameGu: { type: String, default: '' },
    category: { type: String, required: true, trim: true },
    season: { type: String, default: 'All Season', trim: true },
    description: { type: String, default: '', trim: true },
    imageUrl: { type: String, default: '' },
    variants: {
      type: [variantSchema],
      validate: [(arr) => arr.length > 0, 'At least one variant is required'],
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Product', productSchema);