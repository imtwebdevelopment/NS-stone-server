import express from 'express';
import {
  getActiveCoupons,
  validateCoupon,
  getAllCouponsAdmin,
  getCouponUsage,
  createCoupon,
  updateCoupon,
  deleteCoupon
} from '../controllers/couponController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

// Public: list active coupons to display in cart
router.get('/', getActiveCoupons);

// Logged-in users only: validate & apply coupon
router.post('/validate', protect, validateCoupon);

// Admin CRUD
router.get('/admin', protect, adminOnly, getAllCouponsAdmin);
router.get('/:code/usage', protect, adminOnly, getCouponUsage);
router.post('/', protect, adminOnly, createCoupon);
router.put('/:id', protect, adminOnly, updateCoupon);
router.delete('/:id', protect, adminOnly, deleteCoupon);

export default router;
