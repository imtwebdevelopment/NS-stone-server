import mongoose from 'mongoose';
import ServiceablePincode from '../models/ServiceablePincode.js';
import DeliveryZone from '../models/DeliveryZone.js';
import DeliverySettings from '../models/DeliverySettings.js';
import { calculateDeliveryQuote, getOrCreateDeliverySettings } from '../services/deliveryService.js';

const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

const DEFAULT_SEED_PINCODES = [
  {
    pincode: '560001',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '560002',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '560035',
    city: 'Bengaluru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 60 mins',
    deliveryMessage: 'Express dispatch available from our Bengaluru hub.',
    isActive: true
  },
  {
    pincode: '570001',
    city: 'Mysuru',
    state: 'Karnataka',
    isServiceable: true,
    estimatedDelivery: 'Delivery by Tomorrow',
    deliveryMessage: 'Next-day Karnataka regional delivery.',
    isActive: true
  },
  {
    pincode: '400001',
    city: 'Mumbai',
    state: 'Maharashtra',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 2–3 Days',
    deliveryMessage: 'Standard pan-India courier delivery.',
    isActive: true
  },
  {
    pincode: '110001',
    city: 'New Delhi',
    state: 'Delhi',
    isServiceable: true,
    estimatedDelivery: 'Delivery in 5–7 Days',
    deliveryMessage: 'Standard pan-India courier delivery.',
    isActive: true
  }
];

const ensureDefaultPincodes = async () => {
  if (ServiceablePincode.db?.readyState !== 1) return;
  const count = await ServiceablePincode.countDocuments();
  if (count === 0) {
    await ServiceablePincode.insertMany(DEFAULT_SEED_PINCODES);
  }
};

// @desc    Check pincode serviceability
// @route   GET /api/pincodes/check/:pincode
export const checkPincode = async (req, res) => {
  try {
    const pincode = String(req.params.pincode || '').trim();
    if (!INDIAN_PINCODE_REGEX.test(pincode)) {
      return res.status(400).json({
        serviceable: false,
        pincode,
        message: 'Please enter a valid 6-digit Indian pincode.'
      });
    }

    const subtotal = Number(req.query.subtotal) || 0;
    const result = await calculateDeliveryQuote({ pincode, subtotal });
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to check pincode' });
  }
};

// @desc    Calculate delivery quote for pincode and product subtotal
// @route   POST /api/pincodes/quote
export const quoteDelivery = async (req, res) => {
  try {
    const pincode = String(req.body?.pincode || '').trim();
    const subtotal = Number(req.body?.subtotal) || 0;
    const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 100) : [];
    const result = await calculateDeliveryQuote({ pincode, subtotal, items });
    if (!INDIAN_PINCODE_REGEX.test(pincode)) {
      return res.status(400).json(result);
    }
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to calculate delivery quote' });
  }
};

// @desc    Get all configured pincodes (Admin)
// @route   GET /api/pincodes
export const getAllPincodes = async (req, res) => {
  try {
    if (ServiceablePincode.db?.readyState !== 1) {
      return res.json(DEFAULT_SEED_PINCODES);
    }
    await ensureDefaultPincodes();
    const list = await ServiceablePincode.find({})
      .populate('zone', 'name deliveryCharge freeDeliveryMinOrder estimatedDelivery isActive')
      .sort({ pincode: 1 })
      .lean();
    return res.json(list);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const parseNullableNonNegativeNumber = value => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) return NaN;
  return num;
};

// @desc    Create or update a pincode (Admin)
// @route   POST /api/pincodes
export const upsertPincode = async (req, res) => {
  try {
    const {
      pincode,
      city,
      state,
      isServiceable = true,
      estimatedDelivery,
      deliveryMessage = '',
      isActive = true,
      zone = null,
      deliveryCharge = null,
      freeDeliveryMinOrder = null
    } = req.body;
    if (!INDIAN_PINCODE_REGEX.test(String(pincode || '').trim())) {
      return res.status(400).json({ message: 'Valid 6-digit Indian pincode is required' });
    }
    if (!city || !state || !estimatedDelivery) {
      return res.status(400).json({ message: 'City, state, and estimated delivery are required' });
    }

    const parsedDeliveryCharge = parseNullableNonNegativeNumber(deliveryCharge);
    const parsedFreeMin = parseNullableNonNegativeNumber(freeDeliveryMinOrder);
    if (Number.isNaN(parsedDeliveryCharge) || Number.isNaN(parsedFreeMin)) {
      return res.status(400).json({ message: 'Delivery charge and free delivery minimum order must be non-negative numbers' });
    }

    let validZoneId = null;
    if (zone) {
      const zoneId = typeof zone === 'object' ? zone._id || zone.id : zone;
      if (!mongoose.isValidObjectId(zoneId)) {
        return res.status(400).json({ message: 'Invalid delivery zone ID' });
      }
      validZoneId = zoneId;
    }

    const saved = await ServiceablePincode.findOneAndUpdate(
      { pincode: String(pincode).trim() },
      {
        pincode: String(pincode).trim(),
        city: String(city).trim(),
        state: String(state).trim(),
        isServiceable: Boolean(isServiceable),
        zone: validZoneId,
        deliveryCharge: parsedDeliveryCharge,
        freeDeliveryMinOrder: parsedFreeMin,
        estimatedDelivery: String(estimatedDelivery).trim(),
        deliveryMessage: String(deliveryMessage || '').trim(),
        isActive: Boolean(isActive)
      },
      { upsert: true, new: true }
    ).populate('zone', 'name deliveryCharge freeDeliveryMinOrder estimatedDelivery isActive');
    return res.json(saved);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Delete a pincode (Admin)
// @route   DELETE /api/pincodes/:id
export const deletePincode = async (req, res) => {
  try {
    await ServiceablePincode.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Pincode removed' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Get global delivery settings (Admin)
// @route   GET /api/pincodes/settings
export const getDeliverySettings = async (req, res) => {
  try {
    const settings = await getOrCreateDeliverySettings();
    return res.json(settings);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Update global delivery settings (Admin)
// @route   PUT /api/pincodes/settings
export const updateDeliverySettings = async (req, res) => {
  try {
    const {
      defaultDeliveryCharge = 0,
      freeDeliveryMinOrder = null,
      defaultEstimatedDelivery = 'Delivery in 2–5 days',
      allowUnlistedPincodes = true
    } = req.body;

    const parsedDefaultCharge = Number(defaultDeliveryCharge);
    if (!Number.isFinite(parsedDefaultCharge) || parsedDefaultCharge < 0) {
      return res.status(400).json({ message: 'Default delivery charge must be a non-negative number' });
    }
    const parsedFreeMin = parseNullableNonNegativeNumber(freeDeliveryMinOrder);
    if (Number.isNaN(parsedFreeMin)) {
      return res.status(400).json({ message: 'Free delivery minimum order must be a non-negative number or blank' });
    }

    const updated = await DeliverySettings.findOneAndUpdate(
      { key: 'default' },
      {
        key: 'default',
        defaultDeliveryCharge: parsedDefaultCharge,
        freeDeliveryMinOrder: parsedFreeMin,
        defaultEstimatedDelivery: String(defaultEstimatedDelivery || 'Delivery in 2–5 days').trim(),
        allowUnlistedPincodes: Boolean(allowUnlistedPincodes)
      },
      { upsert: true, new: true }
    );
    return res.json(updated);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Get all delivery zones (Admin)
// @route   GET /api/pincodes/zones
export const getDeliveryZones = async (req, res) => {
  try {
    if (DeliveryZone.db?.readyState !== 1) {
      return res.json([]);
    }
    const zones = await DeliveryZone.find({}).sort({ name: 1 }).lean();
    return res.json(zones);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Create or update a delivery zone (Admin)
// @route   POST /api/pincodes/zones, PUT /api/pincodes/zones/:id
export const upsertDeliveryZone = async (req, res) => {
  try {
    const {
      name,
      description = '',
      deliveryCharge = 0,
      freeDeliveryMinOrder = null,
      estimatedDelivery = 'Delivery in 2–4 days',
      isActive = true
    } = req.body;

    if (!name || !String(name).trim()) {
      return res.status(400).json({ message: 'Zone name is required' });
    }
    const parsedCharge = Number(deliveryCharge);
    if (!Number.isFinite(parsedCharge) || parsedCharge < 0) {
      return res.status(400).json({ message: 'Zone delivery charge must be a non-negative number' });
    }
    const parsedFreeMin = parseNullableNonNegativeNumber(freeDeliveryMinOrder);
    if (Number.isNaN(parsedFreeMin)) {
      return res.status(400).json({ message: 'Free delivery minimum order must be a non-negative number or blank' });
    }

    const payload = {
      name: String(name).trim(),
      description: String(description || '').trim(),
      deliveryCharge: parsedCharge,
      freeDeliveryMinOrder: parsedFreeMin,
      estimatedDelivery: String(estimatedDelivery || 'Delivery in 2–4 days').trim(),
      isActive: Boolean(isActive)
    };

    const zoneId = req.params.id;
    const saved = zoneId
      ? await DeliveryZone.findByIdAndUpdate(zoneId, payload, { new: true, runValidators: true })
      : await DeliveryZone.create(payload);

    if (!saved) {
      return res.status(404).json({ message: 'Delivery zone not found' });
    }
    return res.json(saved);
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(400).json({ message: 'A delivery zone with this name already exists' });
    }
    return res.status(500).json({ message: error.message });
  }
};

// @desc    Delete a delivery zone (Admin)
// @route   DELETE /api/pincodes/zones/:id
export const deleteDeliveryZone = async (req, res) => {
  try {
    await ServiceablePincode.updateMany({ zone: req.params.id }, { $set: { zone: null } });
    await DeliveryZone.findByIdAndDelete(req.params.id);
    return res.json({ message: 'Delivery zone deleted' });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
