const bcrypt = require('bcryptjs');
const User = require('../models/User');
const DeliveryAddress = require('../models/DeliveryAddress');

const sanitizeUser = (userDoc) => ({
  id: userDoc._id,
  name: userDoc.name,
  email: userDoc.email,
  phone: userDoc.phone || '',
  alternatePhone: userDoc.alternatePhone || '',
  city: userDoc.city || '',
  bio: userDoc.bio || '',
  roleId: userDoc.roleId,
  role: userDoc.role,
  createdAt: userDoc.createdAt,
});

// GET CUSTOMER PROFILE
exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select(
      '-password -passwordHash -resetOtp -resetOtpExpiry'
    );
    if (!user) {
      return res.status(404).json({ message: 'Customer account not found.' });
    }
    res.status(200).json({ user: sanitizeUser(user) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE CUSTOMER PROFILE (name, phone, and optional details only; role/email immutable)
exports.updateProfile = async (req, res) => {
  try {
    if (
      req.body.role !== undefined ||
      req.body.roleId !== undefined ||
      req.body.email !== undefined
    ) {
      return res.status(403).json({
        message: 'Role, permissions, and registered email cannot be modified.',
      });
    }

    const { name, phone, alternatePhone, city, bio } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Full name is required.' });
    }

    const cleanedPhone = String(phone || '').trim();
    if (!/^[0-9]{10}$/.test(cleanedPhone)) {
      return res.status(400).json({ message: 'Phone number must be exactly 10 digits.' });
    }

    const cleanedAltPhone = String(alternatePhone || '').trim();
    if (cleanedAltPhone && !/^[0-9]{10}$/.test(cleanedAltPhone)) {
      return res.status(400).json({
        message: 'Alternate phone number must be 10 digits.',
      });
    }

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: 'Customer account not found.' });
    }

    user.name = name.trim();
    user.phone = cleanedPhone;
    user.alternatePhone = cleanedAltPhone;
    user.city = typeof city === 'string' ? city.trim() : user.city;
    user.bio = typeof bio === 'string' ? bio.trim().slice(0, 300) : user.bio;

    await user.save();

    res.status(200).json({
      message: 'Profile updated successfully.',
      user: sanitizeUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CHANGE PASSWORD SECURELY
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        message: 'Current password and new password are required.',
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        message: 'New password must be at least 6 characters.',
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        message: 'New password must be different from your current password.',
      });
    }

    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ message: 'Customer account not found.' });
    }

    const storedPassword = user.password || user.passwordHash;
    if (!storedPassword) {
      return res.status(400).json({ message: 'Password record is missing.' });
    }

    const isMatch = await bcrypt.compare(currentPassword, storedPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    res.status(200).json({ message: 'Password updated successfully.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// LIST DELIVERY ADDRESSES
exports.getAddresses = async (req, res) => {
  try {
    const addresses = await DeliveryAddress.find({ userId: req.user.userId }).sort({
      isDefault: -1,
      createdAt: -1,
    });
    res.status(200).json(addresses);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ADD DELIVERY ADDRESS
exports.addAddress = async (req, res) => {
  try {
    const {
      label,
      recipientName,
      phone,
      addressLine,
      city,
      state,
      pincode,
      isDefault,
    } = req.body;

    if (
      !recipientName?.trim() ||
      !phone?.trim() ||
      !addressLine?.trim() ||
      !city?.trim() ||
      !state?.trim() ||
      !pincode?.trim()
    ) {
      return res.status(400).json({ message: 'All address fields are required.' });
    }

    if (!/^[0-9]{10}$/.test(phone.trim())) {
      return res.status(400).json({ message: 'Phone number must be 10 digits.' });
    }

    if (!/^[0-9]{6}$/.test(pincode.trim())) {
      return res.status(400).json({ message: 'Pincode must be 6 digits.' });
    }

    const existingCount = await DeliveryAddress.countDocuments({
      userId: req.user.userId,
    });

    const shouldBeDefault = existingCount === 0 || Boolean(isDefault);
    if (shouldBeDefault) {
      await DeliveryAddress.updateMany(
        { userId: req.user.userId },
        { $set: { isDefault: false } }
      );
    }

    const allowedLabels = ['Home', 'Work', 'Other'];
    const address = await DeliveryAddress.create({
      userId: req.user.userId,
      label: allowedLabels.includes(label) ? label : 'Home',
      recipientName: recipientName.trim(),
      phone: phone.trim(),
      addressLine: addressLine.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      isDefault: shouldBeDefault,
    });

    res.status(201).json({ message: 'Delivery address added.', address });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// EDIT DELIVERY ADDRESS
exports.updateAddress = async (req, res) => {
  try {
    const address = await DeliveryAddress.findOne({
      _id: req.params.id,
      userId: req.user.userId,
    });

    if (!address) {
      return res.status(404).json({ message: 'Delivery address not found.' });
    }

    const {
      label,
      recipientName,
      phone,
      addressLine,
      city,
      state,
      pincode,
      isDefault,
    } = req.body;

    if (
      !recipientName?.trim() ||
      !phone?.trim() ||
      !addressLine?.trim() ||
      !city?.trim() ||
      !state?.trim() ||
      !pincode?.trim()
    ) {
      return res.status(400).json({ message: 'All address fields are required.' });
    }

    if (!/^[0-9]{10}$/.test(phone.trim())) {
      return res.status(400).json({ message: 'Phone number must be 10 digits.' });
    }

    if (!/^[0-9]{6}$/.test(pincode.trim())) {
      return res.status(400).json({ message: 'Pincode must be 6 digits.' });
    }

    if (isDefault) {
      await DeliveryAddress.updateMany(
        { userId: req.user.userId, _id: { $ne: address._id } },
        { $set: { isDefault: false } }
      );
      address.isDefault = true;
    }

    const allowedLabels = ['Home', 'Work', 'Other'];
    address.label = allowedLabels.includes(label) ? label : address.label;
    address.recipientName = recipientName.trim();
    address.phone = phone.trim();
    address.addressLine = addressLine.trim();
    address.city = city.trim();
    address.state = state.trim();
    address.pincode = pincode.trim();

    await address.save();

    res.status(200).json({ message: 'Delivery address updated.', address });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// SET DEFAULT DELIVERY ADDRESS
exports.setDefaultAddress = async (req, res) => {
  try {
    const address = await DeliveryAddress.findOne({
      _id: req.params.id,
      userId: req.user.userId,
    });

    if (!address) {
      return res.status(404).json({ message: 'Delivery address not found.' });
    }

    await DeliveryAddress.updateMany(
      { userId: req.user.userId },
      { $set: { isDefault: false } }
    );

    address.isDefault = true;
    await address.save();

    res.status(200).json({ message: 'Default delivery address updated.', address });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE DELIVERY ADDRESS (permitted when non-default or sole remaining address)
exports.deleteAddress = async (req, res) => {
  try {
    const address = await DeliveryAddress.findOne({
      _id: req.params.id,
      userId: req.user.userId,
    });

    if (!address) {
      return res.status(404).json({ message: 'Delivery address not found.' });
    }

    const totalAddresses = await DeliveryAddress.countDocuments({
      userId: req.user.userId,
    });

    if (address.isDefault && totalAddresses > 1) {
      return res.status(400).json({
        message:
          'Cannot delete the active default address while other addresses exist. Set another address as default first.',
      });
    }

    await address.deleteOne();
    res.status(200).json({ message: 'Delivery address deleted.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
