const mongoose = require('mongoose');
const ProcurementBill = require('../models/ProcurementBill');
const Order = require('../models/Order');
const User = require('../models/User');
const { buildFarmMapForFarmers } = require('../utils/farmInfoHelper');

const getUserId = (user) => user?.userId || user?.id || user?._id;

const buildBillNumber = (seedDate = Date.now(), attempt = 0) => {
  const d = new Date(seedDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const rand = Math.floor(100000 + Math.random() * 900000);
  return attempt === 0
    ? `BILL-${y}${m}${day}-${rand}`
    : `BILL-${y}${m}${day}-${rand}-${attempt}`;
};

// CREATE FARMER PROCUREMENT BILL (Admin Only — requires explicit agreed procurement rates)
exports.createProcurementBill = async (req, res) => {
  try {
    const {
      farmerId,
      orderId = null,
      procurementDate,
      items,
      qualityDeductions = 0,
      otherCharges = 0,
      payoutStatus = 'PENDING',
      paymentDate = null,
      paymentReference = '',
      notes = '',
    } = req.body;

    if (!farmerId || !mongoose.Types.ObjectId.isValid(farmerId)) {
      return res.status(400).json({ message: 'Valid farmerId is required.' });
    }

    const farmerUser = await User.findById(farmerId).select('role name').lean();
    if (!farmerUser || (farmerUser.role || '').toUpperCase() !== 'FARMER') {
      return res.status(404).json({ message: 'Farmer account not found.' });
    }

    if (orderId) {
      if (!mongoose.Types.ObjectId.isValid(orderId)) {
        return res.status(400).json({ message: 'Invalid orderId.' });
      }
      const order = await Order.findById(orderId).lean();
      if (!order) {
        return res.status(404).json({ message: 'Related order not found.' });
      }
      const suppliedInOrder = (order.items || []).some(
        (i) => String(i.farmerId) === String(farmerId)
      );
      if (!suppliedInOrder) {
        return res.status(400).json({
          message: 'This farmer did not supply any items in the specified order.',
        });
      }

      const existing = await ProcurementBill.findOne({ orderId, farmerId });
      if (existing) {
        return res.status(400).json({
          message: 'A procurement bill already exists for this farmer and order.',
          bill: existing,
        });
      }
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        message: 'At least one supplied product item with an agreed procurement rate is required.',
      });
    }

    const sanitizedItems = [];
    for (const rawItem of items) {
      const name = typeof rawItem.name === 'string' ? rawItem.name.trim() : '';
      const qty = Number(rawItem.quantity);
      const rate = Number(rawItem.agreedRate);

      if (!name) {
        return res.status(400).json({ message: 'Each procurement item requires a product name.' });
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({
          message: `Invalid quantity for "${name}". Quantity must be greater than 0.`,
        });
      }
      if (
        rawItem.agreedRate === '' ||
        rawItem.agreedRate === null ||
        rawItem.agreedRate === undefined ||
        !Number.isFinite(rate) ||
        rate < 0
      ) {
        return res.status(400).json({
          message: `An agreed procurement rate (>= 0) is required for "${name}".`,
        });
      }

      sanitizedItems.push({
        productId:
          rawItem.productId && mongoose.Types.ObjectId.isValid(rawItem.productId)
            ? rawItem.productId
            : null,
        name,
        unitLabel: typeof rawItem.unitLabel === 'string' ? rawItem.unitLabel.trim() : '',
        quantity: qty,
        agreedRate: rate,
        itemTotal: Number((qty * rate).toFixed(2)),
      });
    }

    const deductionsNum = Number(qualityDeductions) || 0;
    const otherChargesNum = Number(otherCharges) || 0;
    if (deductionsNum < 0 || otherChargesNum < 0) {
      return res.status(400).json({
        message: 'Deductions and other charges cannot be negative.',
      });
    }

    const grossAmount = Number(
      sanitizedItems.reduce((sum, i) => sum + i.itemTotal, 0).toFixed(2)
    );
    const netPayableAmount = Math.max(
      0,
      Number((grossAmount - deductionsNum - otherChargesNum).toFixed(2))
    );

    const normalizedPayout = (payoutStatus || 'PENDING').toUpperCase();
    if (!['PENDING', 'PAID'].includes(normalizedPayout)) {
      return res.status(400).json({ message: 'Payout status must be PENDING or PAID.' });
    }

    const farmMap = await buildFarmMapForFarmers([farmerId]);
    const farm = farmMap.get(String(farmerId));

    let bill = null;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        bill = await ProcurementBill.create({
          billNumber: buildBillNumber(procurementDate || Date.now(), attempt),
          farmerId,
          farmerName: farm?.farmerName || farmerUser.name,
          farmerEmail: farm?.farmerEmail || '',
          farmerPhone: farm?.farmerPhone || '',
          farmName: farm?.farmName || '',
          farmAddress: farm?.farmAddress || '',
          procurementDate: procurementDate ? new Date(procurementDate) : new Date(),
          orderId: orderId || null,
          orderCode: orderId ? `KB/${String(orderId).slice(-6).toUpperCase()}` : '',
          items: sanitizedItems,
          grossAmount,
          qualityDeductions: deductionsNum,
          otherCharges: otherChargesNum,
          netPayableAmount,
          payoutStatus: normalizedPayout,
          paymentDate:
            normalizedPayout === 'PAID'
              ? paymentDate
                ? new Date(paymentDate)
                : new Date()
              : null,
          paymentReference:
            normalizedPayout === 'PAID' && typeof paymentReference === 'string'
              ? paymentReference.trim().slice(0, 120)
              : '',
          notes: typeof notes === 'string' ? notes.trim().slice(0, 400) : '',
          createdBy: getUserId(req.user) || null,
        });
        break;
      } catch (err) {
        if (err.code === 11000) {
          if (orderId) {
            const dup = await ProcurementBill.findOne({ orderId, farmerId });
            if (dup) {
              return res.status(400).json({
                message: 'A procurement bill already exists for this farmer and order.',
                bill: dup,
              });
            }
          }
          if (attempt === 2) throw err;
        } else {
          throw err;
        }
      }
    }

    res.status(201).json({
      message: 'Procurement bill created successfully.',
      bill,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL PROCUREMENT BILLS (Admin Only)
exports.getAllProcurementBillsAdmin = async (req, res) => {
  try {
    const bills = await ProcurementBill.find().sort({ procurementDate: -1, createdAt: -1 });
    res.status(200).json(bills);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET LOGGED-IN FARMER'S OWN PROCUREMENT BILLS ONLY
exports.getMyProcurementBills = async (req, res) => {
  try {
    const farmerId = getUserId(req.user);
    if (!farmerId) {
      return res.status(401).json({ message: 'Unauthorized.' });
    }
    const bills = await ProcurementBill.find({ farmerId }).sort({
      procurementDate: -1,
      createdAt: -1,
    });
    res.status(200).json(bills);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET SINGLE PROCUREMENT BILL (Admin or Owning Farmer Only)
exports.getProcurementBillById = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid bill ID.' });
    }
    const bill = await ProcurementBill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: 'Procurement bill not found.' });
    }

    const role = (req.user?.role || '').toUpperCase();
    const userId = getUserId(req.user);
    if (role !== 'ADMIN' && String(bill.farmerId) !== String(userId)) {
      return res.status(403).json({
        message: 'Not authorized to view another farmer’s procurement bill.',
      });
    }

    res.status(200).json(bill);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE PAYOUT STATUS (Admin Only)
exports.updateProcurementPayout = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: 'Invalid bill ID.' });
    }
    const bill = await ProcurementBill.findById(req.params.id);
    if (!bill) {
      return res.status(404).json({ message: 'Procurement bill not found.' });
    }

    const { payoutStatus, paymentDate, paymentReference } = req.body;
    const normalized = (payoutStatus || '').toUpperCase();
    if (!['PENDING', 'PAID'].includes(normalized)) {
      return res.status(400).json({ message: 'Payout status must be PENDING or PAID.' });
    }

    bill.payoutStatus = normalized;
    if (normalized === 'PAID') {
      bill.paymentDate = paymentDate ? new Date(paymentDate) : new Date();
      bill.paymentReference =
        typeof paymentReference === 'string'
          ? paymentReference.trim().slice(0, 120)
          : bill.paymentReference;
    } else {
      bill.paymentDate = null;
      bill.paymentReference = '';
    }

    await bill.save();
    res.status(200).json({
      message: `Procurement bill marked as ${normalized}.`,
      bill,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
