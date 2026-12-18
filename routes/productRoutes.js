import express from 'express';
import {
  getProducts,
  getCategoryFilters,
  getProductsByCategory,
  getFeaturedProducts,
  getProductImage,
  getProductById,
  getAdminProductById,
  createProduct,
  updateProduct,
  updateProductPrice,
  updateProductStock,
  bulkUpdateProductsPricingStock,
  updateProductDescription,
  deleteProduct
} from '../controllers/productController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

const noStore = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

const catalogCacheControl = (req, res, next) => {
  if (req.query.activeOnly === 'false' || req.query.fields === 'admin') {
    res.set('Cache-Control', 'no-store');
  } else {
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  }
  next();
};

const adminAwareProductList = handler => (req, res, next) => {
  if (req.query.activeOnly !== 'false' && req.query.fields !== 'admin') {
    return handler(req, res, next);
  }
  return protect(req, res, () =>
    adminOnly(req, res, () => handler(req, res, next))
  );
};

router.get('/', catalogCacheControl, adminAwareProductList(getProducts));
router.get('/filters', catalogCacheControl, getCategoryFilters);
router.get('/category/:category', catalogCacheControl, adminAwareProductList(getProductsByCategory));
router.get('/featured', catalogCacheControl, getFeaturedProducts);
router.get('/admin/:id', noStore, protect, adminOnly, getAdminProductById);
router.get('/:id/image', getProductImage);
router.get('/:id', catalogCacheControl, getProductById);

// Admin endpoints
router.post('/', protect, adminOnly, createProduct);
router.patch('/bulk-pricing-stock', protect, adminOnly, bulkUpdateProductsPricingStock);
router.put('/:id', protect, adminOnly, updateProduct);
router.patch('/:id/price', protect, adminOnly, updateProductPrice);
router.patch('/:id/stock', protect, adminOnly, updateProductStock);
router.patch('/:id/description', protect, adminOnly, updateProductDescription);
router.delete('/:id', protect, adminOnly, deleteProduct);

export default router;
