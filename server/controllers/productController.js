const Product = require('../models/Product');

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

// GET ALL PRODUCTS
exports.getProducts = async (req, res) => {
  try {
    const products = await Product.find()
      .populate('farmerId', 'name email phone')
      .sort({ createdAt: -1 });

    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN FARMER'S PRODUCTS
exports.getFarmerProducts = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    const products = await Product.find({ farmerId }).sort({ createdAt: -1 });
    res.status(200).json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET SINGLE PRODUCT BY ID
exports.getProductById = async (req, res) => {
  try {
    const product = await Product.findById(req.params.id).populate(
      'farmerId',
      'name email phone'
    );
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }
    res.status(200).json(product);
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
      variants,
      farmerId,
    });

    res.status(201).json(product);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE PRODUCT
exports.updateProduct = async (req, res) => {
  try {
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

    if (req.body.name && req.body.name.trim() !== product.name) {
      const [nameHi, nameGu] = await Promise.all([
        translateText(req.body.name, 'hi'),
        translateText(req.body.name, 'gu'),
      ]);
      req.body.nameHi = nameHi;
      req.body.nameGu = nameGu;
    }

    const updated = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    res.status(200).json(updated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE PRODUCT
exports.deleteProduct = async (req, res) => {
  try {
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