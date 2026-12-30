import mongoose from 'mongoose';
import Coupon, { calculateCouponDiscount, isCouponExpired } from '../models/Coupon.js';

const normalizeCouponPayload = body => {
  const code = String(body.code || '').trim().toUpperCase();
  const title = String(body.title || '').trim();
  const description = String(body.description || '').trim();
  const discountType = body.discountType === 'percentage' ? 'percentage' : 'flat';
  const discountValue = Number(body.discountValue);
  const minOrderAmount = body.minOrderAmount === '' || body.minOrderAmount == null
    ? 0
    : Number(body.minOrderAmount);
  const maxDiscount = body.maxDiscount === '' || body.maxDiscount == null
    ? null
    : Number(body.maxDiscount);
  const expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;
  const isActive = body.isActive !== false;

  return {
    code,
    title,
    description,
    discountType,
    discountValue,
    minOrderAmount,
    maxDiscount,
    expiresAt,
    isActive
  };
};

const validateCouponPayload = payload => {
  if (!payload.code || !/^[A-Z0-9_-]{3,30}$/.test(payload.code)) {
    return 'Coupon code must be 3–30 characters using only letters, numbers, underscores, or hyphens.';
  }
  if (!Number.isFinite(payload.discountValue) || payload.discountValue <= 0) {
    return 'Discount value must be a positive number.';
  }
  if (payload.discountType === 'percentage' && payload.discountValue > 100) {
    return 'Percentage discount cannot exceed 100%.';
  }
  if (!Number.isFinite(payload.minOrderAmount) || payload.minOrderAmount < 0) {
    return 'Minimum order amount must be 0 or greater.';
  }
  if (payload.maxDiscount != null && (!Number.isFinite(payload.maxDiscount) || payload.maxDiscount <= 0)) {
    return 'Maximum discount cap must be a positive number.';
  }
  if (payload.expiresAt && Number.isNaN(payload.expiresAt.getTime())) {
    return 'Invalid expiry date.';
  }
  return '';
};

// @desc    Get active, non-expired coupons (public for display in cart)
// @route   GET /api/coupons
export const getActiveCoupons = async (_req, res) => {
  try {
    const now = new Date();
    const coupons = await Coupon.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }]
    })
      .sort({ minOrderAmount: 1, createdAt: -1 })
      .lean();
    return res.json(coupons);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to load coupons' });
  }
};

// @desc    Validate & calculate coupon discount (logged-in users only)
// @route   POST /api/coupons/validate
export const validateCoupon = async (req, res) => {
  try {
    const cleanCode = String(req.body?.code || '').trim().toUpperCase();
    const cartTotal = Math.max(0, Number(req.body?.cartTotal) || 0);

    if (!cleanCode) {
      return res.status(400).json({ valid: false, message: 'Please select or enter a coupon code.' });
    }

    const coupon = await Coupon.findOne({ code: cleanCode }).lean();
    if (!coupon || !coupon.isActive) {
      return res.status(400).json({ valid: false, message: 'Invalid or inactive coupon code.' });
    }

    if (isCouponExpired(coupon)) {
      return res.status(400).json({ valid: false, message: 'This coupon has expired.' });
    }

    if (cartTotal < (Number(coupon.minOrderAmount) || 0)) {
      return res.status(400).json({
        valid: false,
        message: `Add ₹${Math.ceil(coupon.minOrderAmount - cartTotal).toLocaleString('en-IN')} more to use ${coupon.code} (minimum order ₹${Number(coupon.minOrderAmount).toLocaleString('en-IN')}).`
      });
    }

    const discount = calculateCouponDiscount(coupon, cartTotal);
    return res.json({
      valid: true,
      code: coupon.code,
      coupon,
      discount,
      message: `Coupon ${coupon.code} applied! You saved ₹${discount.toLocaleString('en-IN')}.`
    });
  } catch (error) {
    return res.status(500).json({ valid: false, message: error.message || 'Coupon validation failed.' });
  }
};

// @desc    Get all coupons (Admin)
// @route   GET /api/coupons/admin
export const getAllCouponsAdmin = async (_req, res) => {
  try {
    const coupons = await Coupon.find({}).sort({ minOrderAmount: 1, createdAt: -1 }).lean();
    return res.json(coupons);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to load coupons' });
  }
};

// @desc    Create a new coupon (Admin)
// @route   POST /api/coupons
export const createCoupon = async (req, res) => {
  try {
    const payload = normalizeCouponPayload(req.body);
    const validationError = validateCouponPayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const existing = await Coupon.findOne({ code: payload.code }).lean();
    if (existing) {
      return res.status(409).json({ message: `A coupon with code ${payload.code} already exists.` });
    }

    const coupon = await Coupon.create(payload);
    return res.status(201).json(coupon);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Coupon code already exists.' });
    }
    return res.status(500).json({ message: error.message || 'Failed to create coupon' });
  }
};

// @desc    Update a coupon (Admin)
// @route   PUT /api/coupons/:id
export const updateCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid coupon ID' });
    }

    const payload = normalizeCouponPayload(req.body);
    const validationError = validateCouponPayload(payload);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const duplicate = await Coupon.findOne({ code: payload.code, _id: { $ne: id } }).lean();
    if (duplicate) {
      return res.status(409).json({ message: `Another coupon with code ${payload.code} already exists.` });
    }

    const updated = await Coupon.findByIdAndUpdate(id, payload, { new: true, runValidators: true });
    if (!updated) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    return res.json(updated);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({ message: 'Coupon code already exists.' });
    }
    return res.status(500).json({ message: error.message || 'Failed to update coupon' });
  }
};

// @desc    Delete a coupon (Admin)
// @route   DELETE /api/coupons/:id
export const deleteCoupon = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: 'Invalid coupon ID' });
    }

    const deleted = await Coupon.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Coupon not found' });
    }
    return res.json({ success: true, id });
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to delete coupon' });
  }
};
