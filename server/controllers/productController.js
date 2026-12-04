const mongoose = require('mongoose');
const Product = require('../models/Product');
const Category = require('../models/Category');
const {
  recordStockLogs,
  syncProductAvailabilityAndAlerts,
} = require('../utils/inventoryHelper');
const { buildFarmMapForFarmers } = require('../utils/farmInfoHelper');

const getUserId = (user) => user?.id || user?._id || user?.userId;

const translateText = async (text, targetLang) => {
  if (!text) return '';
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.trim()
    )}&langpair=en|${targetLang}`;
    const res = await fetch(url);
    const data = await res.json();
    return data?.responseData?.translatedText || text;
  } catch (err) {
    console.error(`Translation failed (${targetLang}):`, err.message);
    return text;
  }
};

const validateVariants = (variants) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return 'At least one product variant is required.';
  }
  for (const v of variants) {
    if (!v.unitLabel || !String(v.unitLabel).trim()) {
      return 'Each variant must have a unit label.';
    }
    if (!Number.isFinite(Number(v.price)) || Number(v.price) < 0) {
      return 'Variant price cannot be negative.';
    }
    if (!Number.isFinite(Number(v.stock)) || Number(v.stock) < 0) {
      return 'Variant stock cannot be negative.';
    }
  }
  return null;
};

// GET ALL VISIBLE PRODUCTS IN VISIBLE CATEGORIES (Public Marketplace)
exports.getProducts = async (req, res) => {
  try {
    const hiddenCategories = await Category.find({ isVisible: false }).select('name');
    const hiddenNames = hiddenCategories.map(
      (c) => new RegExp(`^${c.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
    );

    const query = { isVisible: { $ne: false } };
    if (hiddenNames.length > 0) {
      query.category = { $nin: hiddenNames };
    }

    const products = await Product.find(query)
      .populate('farmerId', 'name email phone farmName farmAddress')
      .sort({ createdAt: -1 })
      .lean();

    const farmMap = await buildFarmMapForFarmers(
      products.map((p) => p.farmerId?._id || p.farmerId)
    );

    const enriched = products.map((p) => {
      const fId = String(p.farmerId?._id || p.farmerId || '');
      return {
        ...p,
        farmDetails: farmMap.get(fId) || null,
      };
    });

    res.status(200).json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET PUBLICLY VISIBLE CATEGORIES
exports.getVisibleCategories = async (req, res) => {
  try {
    const categories = await Category.find({ isVisible: { $ne: false } }).sort({
      name: 1,
    });
    res.status(200).json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN FARMER'S PRODUCTS (includes hidden/unavailable products)
exports.getFarmerProducts = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized: Farmer ID missing.' });
    }
    const products = await Product.find({ farmerId }).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET SINGLE PRODUCT BY ID
exports.getProductById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(req.params.id)
      .populate('farmerId', 'name email phone farmName farmAddress')
      .lean();
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    const fId = String(product.farmerId?._id || product.farmerId || '');
    const farmMap = await buildFarmMapForFarmers([fId]);
    res.status(200).json({
      ...product,
      farmDetails: farmMap.get(fId) || null,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CREATE PRODUCT (Auto-translates name to Hindi & Gujarati)
exports.createProduct = async (req, res) => {
  try {
    const { name, category, season, description, imageUrl, variants } = req.body;
    const farmerId = getUserId(req.user);

    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized: Farmer ID missing from token.' });
    }

    if (!name || !category || !variants || variants.length === 0) {
      return res
        .status(400)
        .json({ message: 'Name, category, and at least one variant are required.' });
    }

    const variantErr = validateVariants(variants);
    if (variantErr) {
      return res.status(400).json({ message: variantErr });
    }

    const sanitizedVariants = variants.map((v) => ({
      unitLabel: String(v.unitLabel).trim(),
      price: Number(v.price),
      stock: Math.floor(Number(v.stock) || 0),
    }));

    const totalStock = sanitizedVariants.reduce((sum, v) => sum + v.stock, 0);

    const [nameHi, nameGu] = await Promise.all([
      translateText(name, 'hi'),
      translateText(name, 'gu'),
    ]);

    const product = await Product.create({
      name,
      nameHi,
      nameGu,
      category,
      season: season || 'All Season',
      description: description || '',
      imageUrl: imageUrl || '',
      variants: sanitizedVariants,
      isAvailable: totalStock > 0,
      isVisible: true,
      farmerId,
    });

    await recordStockLogs(
      sanitizedVariants.map((v) => ({
        productId: product._id,
        farmerId,
        productName: product.name,
        unitLabel: v.unitLabel,
        previousStock: 0,
        newStock: v.stock,
        changeAmount: v.stock,
        reason: 'PRODUCT_CREATED',
        note: 'Initial product listing',
      }))
    );

    await syncProductAvailabilityAndAlerts(product);

    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE PRODUCT
exports.updateProduct = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const currentUserId = getUserId(req.user)?.toString();
    if (
      product.farmerId.toString() !== currentUserId &&
      (req.user.role || '').toUpperCase() !== 'ADMIN'
    ) {
      return res.status(403).json({ message: 'Not authorized to edit this product.' });
    }

    const prevVariantStocks = {};
    (product.variants || []).forEach((v) => {
      prevVariantStocks[v.unitLabel] = Number(v.stock) || 0;
    });

    if (req.body.variants !== undefined) {
      const variantErr = validateVariants(req.body.variants);
      if (variantErr) {
        return res.status(400).json({ message: variantErr });
      }
      product.variants = req.body.variants.map((v) => ({
        unitLabel: String(v.unitLabel).trim(),
        price: Number(v.price),
        stock: Math.floor(Number(v.stock) || 0),
      }));
    }

    if (req.body.name && req.body.name.trim() !== product.name) {
      const [nameHi, nameGu] = await Promise.all([
        translateText(req.body.name, 'hi'),
        translateText(req.body.name, 'gu'),
      ]);
      product.name = req.body.name.trim();
      product.nameHi = nameHi;
      product.nameGu = nameGu;
    }

    if (req.body.category !== undefined) product.category = req.body.category;
    if (req.body.season !== undefined) product.season = req.body.season;
    if (req.body.description !== undefined) product.description = req.body.description;
    if (req.body.imageUrl !== undefined) product.imageUrl = req.body.imageUrl;
    if (typeof req.body.isVisible === 'boolean') product.isVisible = req.body.isVisible;

    const totalStock = (product.variants || []).reduce(
      (sum, v) => sum + (Number(v.stock) || 0),
      0
    );
    if (totalStock <= 0) {
      product.isAvailable = false;
    } else if (typeof req.body.isAvailable === 'boolean') {
      product.isAvailable = req.body.isAvailable;
    } else if (
      Object.values(prevVariantStocks).reduce((a, b) => a + b, 0) === 0 &&
      totalStock > 0
    ) {
      product.isAvailable = true;
    }

    await product.save();

    if (req.body.variants !== undefined) {
      const logEntries = [];
      for (const v of product.variants) {
        const oldVal = prevVariantStocks[v.unitLabel] ?? 0;
        const newVal = Number(v.stock) || 0;
        if (oldVal !== newVal) {
          logEntries.push({
            productId: product._id,
            farmerId: product.farmerId,
            productName: product.name,
            unitLabel: v.unitLabel,
            previousStock: oldVal,
            newStock: newVal,
            changeAmount: newVal - oldVal,
            reason: 'MANUAL_UPDATE',
            note: 'Updated via Edit Product',
          });
        }
      }
      await recordStockLogs(logEntries);
      await syncProductAvailabilityAndAlerts(product);
    }

    res.status(200).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE PRODUCT
exports.deleteProduct = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID.' });
    }
    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    const currentUserId = getUserId(req.user)?.toString();
    if (
      product.farmerId.toString() !== currentUserId &&
      (req.user.role || '').toUpperCase() !== 'ADMIN'
    ) {
      return res.status(403).json({ message: 'Not authorized to delete this product.' });
    }

    await product.deleteOne();
    res.status(200).json({ message: 'Product deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Aliases to match existing route imports
exports.getAllProducts = exports.getProducts;
exports.getMyProducts = exports.getFarmerProducts;
exports.addProduct = exports.createProduct;
