const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Role = require('../models/Roles');
const FarmProfile = require('../models/FarmProfile');
const nodemailer = require('nodemailer');
const { notifyAdmins } = require('../utils/inAppNotificationService');

const router = express.Router();

// REGISTER NEW USER (Customer / Farmer)
router.post('/register', async (req, res) => {
  try {
    const {
      name,
      email,
      phone,
      password,
      role,
      roleName,
      farmName,
      farmAddress,
      landArea,
      landAreaUnit,
    } = req.body;

    if (!name || !email || !phone || !password) {
      return res.status(400).json({ message: 'Please fill all required fields.' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await User.findOne({ email: normalizedEmail });
    if (existingUser) {
      return res.status(400).json({ message: 'Email is already registered.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const incomingRole = (roleName || role || 'CUSTOMER').toUpperCase();
    const userRole = ['CUSTOMER', 'FARMER'].includes(incomingRole)
      ? incomingRole
      : 'CUSTOMER';

    // Fetch matching roleId from the Role collection
    const roleDoc = await Role.findOne({
      $or: [{ name: userRole }, { roleName: userRole }],
    });

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: phone.trim(),
      password: hashedPassword,
      roleId: roleDoc ? roleDoc._id : undefined,
      role: userRole,
      farmName: userRole === 'FARMER' ? (farmName || '').trim() : '',
      farmAddress: userRole === 'FARMER' ? (farmAddress || '').trim() : '',
      landArea: userRole === 'FARMER' ? Number(landArea) || 0 : 0,
      landAreaUnit: userRole === 'FARMER' ? landAreaUnit || 'ACRE' : 'ACRE',
    });

    if (userRole === 'FARMER') {
      const farmProfile = await FarmProfile.create({
        ownerUserId: user._id,
        farmName: (farmName || '').trim() || `${user.name}'s Farm`,
        farmAddress: (farmAddress || '').trim() || 'Not provided',
        landArea: Number(landArea) > 0 ? Number(landArea) : 1,
        landAreaUnit: ['ACRE', 'HECTARE', 'BIGHA'].includes(landAreaUnit)
          ? landAreaUnit
          : 'ACRE',
        contactPhone: user.phone,
        contactEmail: user.email,
        verificationStatus: 'PENDING',
      });

      await notifyAdmins({
        type: 'FARMER_VERIFICATION_REQUEST',
        title: `New Farmer Verification Request: ${farmProfile.farmName}`,
        message: `${user.name} (${user.email}) registered a new farmer account awaiting verification.`,
        relatedEntityType: 'FARM_PROFILE',
        relatedEntityId: farmProfile._id,
        dedupeKeyPrefix: `farm_verify_request:${farmProfile._id}`,
        onlyIfNoUnread: true,
      });
    }

    res.status(201).json({
      message: 'Registration successful! You can now login.',
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleId: user.roleId,
        role: userRole,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// LOGIN USER (Customer / Farmer / Admin)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }

    // Populate roleId from the Role collection
    const user = await User.findOne({ email: email.toLowerCase().trim() }).populate(
      'roleId'
    );

    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const storedPassword = user.password || user.passwordHash;
    if (!storedPassword) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const isMatch = await bcrypt.compare(password, storedPassword);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    // Resolve role from populated Role document (fallback to user.role)
    const resolvedRole = (
      user.roleId?.name ||
      user.roleId?.roleName ||
      user.role ||
      'CUSTOMER'
    ).toUpperCase();

    const token = jwt.sign(
      { userId: user._id, role: resolvedRole },
      process.env.JWT_SECRET || 'kisaan_basket_secret',
      { expiresIn: '7d' }
    );

    res.status(200).json({
      message: 'Login successful!',
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        roleId: user.roleId?._id || user.roleId,
        role: resolvedRole,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// 1. SEND OTP TO EMAIL
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    if (!email) {
      return res.status(400).json({ message: 'Please enter your registered email.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ message: 'No account found with this email.' });
    }

    // Generate 6-digit OTP valid for 10 minutes
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetOtp = otp;
    user.resetOtpExpiry = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    await transporter.sendMail({
      from: `"Kisaan Basket" <${process.env.EMAIL_USER}>`,
      to: user.email,
      subject: 'Kisaan Basket — Password Reset OTP',
      html: `
        <div style="font-family: Arial, sans-serif; padding: 16px;">
          <h2 style="color: #2e7d32;">Kisaan Basket Password Reset</h2>
          <p>Hi ${user.name},</p>
          <p>Use the OTP below to reset your password. It is valid for <strong>10 minutes</strong>:</p>
          <h1 style="letter-spacing: 6px; color: #1b5e20;">${otp}</h1>
          <p>If you did not request this, you can safely ignore this email.</p>
        </div>
      `,
    });

    res.status(200).json({ message: 'OTP sent to your email address.' });
  } catch (error) {
    res.status(500).json({ message: 'Failed to send OTP: ' + error.message });
  }
});

// 2. VERIFY OTP & RESET PASSWORD
router.post('/reset-password', async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    if (!email || !otp || !newPassword) {
      return res.status(400).json({ message: 'Email, OTP, and new password are required.' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const user = await User.findOne({ email: email.toLowerCase().trim() });
    if (!user) {
      return res.status(404).json({ message: 'User not found.' });
    }

    if (!user.resetOtp || user.resetOtp !== otp.trim()) {
      return res.status(400).json({ message: 'Invalid OTP.' });
    }

    if (!user.resetOtpExpiry || user.resetOtpExpiry < new Date()) {
      return res.status(400).json({ message: 'OTP has expired. Please request a new one.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetOtp = '';
    user.resetOtpExpiry = undefined;
    await user.save();

    res.status(200).json({ message: 'Password reset successful! You can now login.' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

module.exports = router;