import express from 'express';
import {
  checkPincode,
  quoteDelivery,
  getAllPincodes,
  upsertPincode,
  deletePincode,
  getDeliverySettings,
  updateDeliverySettings,
  getDeliveryZones,
  upsertDeliveryZone,
  deleteDeliveryZone
} from '../controllers/pincodeController.js';
import { protect, adminOnly } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/check/:pincode', checkPincode);
router.post('/quote', quoteDelivery);

router.get('/settings', protect, adminOnly, getDeliverySettings);
router.put('/settings', protect, adminOnly, updateDeliverySettings);

router.get('/zones', protect, adminOnly, getDeliveryZones);
router.post('/zones', protect, adminOnly, upsertDeliveryZone);
router.put('/zones/:id', protect, adminOnly, upsertDeliveryZone);
router.delete('/zones/:id', protect, adminOnly, deleteDeliveryZone);

router.get('/', protect, adminOnly, getAllPincodes);
router.post('/', protect, adminOnly, upsertPincode);
router.delete('/:id', protect, adminOnly, deletePincode);

export default router;
