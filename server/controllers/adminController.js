const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');

// GET ALL USERS, PRODUCTS, AND ORDERS FOR ADMIN OVERVIEW
const getAdminOverview = async (req, res) => {
  try {
    const [users, products, orders] = await Promise.all([
      User.find().select('-password').sort({ createdAt: -1 }),
      Product.find().populate('farmerId', 'name email').sort({ createdAt: -1 }),
      Order.find().populate('customerId', 'name email').sort({ createdAt: -1 }),
    ]);

    res.status(200).json({ users, products, orders });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE USER (Admin)
const deleteUser = async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.status(200).json({ message: 'User deleted successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  getAdminOverview,
  deleteUser,
};