import mongoose from 'mongoose';

const couponSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: [true, 'Coupon code is required'],
      unique: true,
      uppercase: true,
      trim: true
    },
    title: {
      type: String,
      trim: true,
      default: ''
    },
    description: {
      type: String,
      trim: true,
      default: ''
    },
    discountType: {
      type: String,
      enum: ['flat', 'percentage'],
      required: true,
      default: 'flat'
    },
    discountValue: {
      type: Number,
      required: [true, 'Discount value is required'],
      min: [0, 'Discount value cannot be negative']
    },
    minOrderAmount: {
      type: Number,
      required: true,
      default: 0,
      min: [0, 'Minimum order amount cannot be negative']
    },
    maxDiscount: {
      type: Number,
      default: null,
      min: [0, 'Maximum discount cannot be negative']
    },
    startsAt: {
      type: Date,
      default: null
    },
    expiresAt: {
      type: Date,
      default: null
    },
    usageLimit: {
      type: Number,
      default: null,
      min: [1, 'Total usage limit must be at least 1']
    },
    perCustomerLimit: {
      type: Number,
      default: null,
      min: [1, 'Per-customer limit must be at least 1']
    },
    isActive: {
      type: Boolean,
      default: true
    }
  },
  { timestamps: true }
);

export const isCouponNotStarted = coupon => {
  if (!coupon?.startsAt) return false;
  return new Date(coupon.startsAt).getTime() > Date.now();
};

export const isCouponExpired = coupon => {
  if (!coupon?.expiresAt) return false;
  return new Date(coupon.expiresAt).getTime() < Date.now();
};

export const calculateCouponDiscount = (coupon, cartTotal) => {
  const total = Math.max(0, Number(cartTotal) || 0);
  if (!coupon || total <= 0) return 0;

  let discount = 0;
  if (coupon.discountType === 'percentage') {
    discount = Math.round((total * (Number(coupon.discountValue) || 0)) / 100);
    if (coupon.maxDiscount != null && Number(coupon.maxDiscount) > 0) {
      discount = Math.min(discount, Number(coupon.maxDiscount));
    }
  } else {
    discount = Number(coupon.discountValue) || 0;
  }

  return Math.max(0, Math.min(discount, total));
};

const Coupon = mongoose.models.Coupon || mongoose.model('Coupon', couponSchema);
export default Coupon;
