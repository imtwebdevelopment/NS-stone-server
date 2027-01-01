import Warehouse from '../models/Warehouse.js';
import ServiceablePincode from '../models/ServiceablePincode.js';
import DeliveryZone from '../models/DeliveryZone.js';
import DeliverySettings from '../models/DeliverySettings.js';

const INDIAN_PINCODE_REGEX = /^[1-9][0-9]{5}$/;

const DEFAULT_DELIVERY_SETTINGS = {
  key: 'default',
  defaultDeliveryCharge: 150,
  freeDeliveryMinOrder: 1999,
  defaultEstimatedDelivery: 'Delivery in 2–5 days',
  allowUnlistedPincodes: true
};

const DEFAULT_WAREHOUSE = {
  name: 'Bengaluru Central Hub',
  address: '100 Feet Road, Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
  latitude: 12.9716,
  longitude: 77.5946,
  serviceableRadiusKm: 2500,
  processingTimeMins: 15,
  isActive: true
};

const DELIVERY_RULES = [
  { maxKm: 5, label: 'Delivery in 30–60 mins' },
  { maxKm: 10, label: 'Delivery in 60–90 mins' },
  { maxKm: 20, label: 'Delivery in 2–3 hours' },
  { maxKm: 40, label: 'Same day / Next day' },
  { maxKm: 100, label: 'Delivery in 1–2 days' },
  { maxKm: Infinity, label: 'Delivery in 2–5 days' }
];

const geocodeCache = new Map();

export const calculateRoadDistanceKm = (lat1, lon1, lat2, lon2) => {
  const toRad = deg => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightKm = R * c;
  // Apply 1.25x road-factor for realistic road distance
  return Math.round(straightKm * 1.25 * 10) / 10;
};

export const getEstimatedDeliveryForDistance = distanceKm => {
  const rule = DELIVERY_RULES.find(r => distanceKm <= r.maxKm);
  return rule ? rule.label : 'Delivery in 2–5 days';
};

export const geocodeIndianPincode = async pincode => {
  if (geocodeCache.has(pincode)) {
    return geocodeCache.get(pincode);
  }

  let city = '';
  let state = '';
  let latitude = null;
  let longitude = null;

  // 1. Fetch City/State from India Post API
  try {
    const postRes = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
      signal: AbortSignal.timeout(4000)
    });
    if (postRes.ok) {
      const postData = await postRes.json();
      const postOffice = postData?.[0]?.PostOffice?.[0];
      if (postOffice) {
        city = postOffice.District || postOffice.Block || '';
        state = postOffice.State || '';
      }
    }
  } catch (e) {}

  // 2. Fetch coordinates from OpenStreetMap Nominatim
  try {
    const nomRes = await fetch(
      `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(pincode)}&country=India&format=json&limit=1`,
      {
        headers: { 'User-Agent': 'NSStoneChemicals/1.0' },
        signal: AbortSignal.timeout(4000)
      }
    );
    if (nomRes.ok) {
      const nomData = await nomRes.json();
      if (Array.isArray(nomData) && nomData[0]) {
        latitude = Number(nomData[0].lat);
        longitude = Number(nomData[0].lon);
      }
    }
  } catch (e) {}

  const result = {
    pincode,
    city: city || (pincode.startsWith('560') ? 'Bengaluru' : ''),
    state: state || (pincode.startsWith('560') ? 'Karnataka' : ''),
    latitude: Number.isFinite(latitude) ? latitude : (pincode.startsWith('560') ? 12.9716 : null),
    longitude: Number.isFinite(longitude) ? longitude : (pincode.startsWith('560') ? 77.5946 : null)
  };

  if (result.latitude !== null && result.longitude !== null) {
    geocodeCache.set(pincode, result);
  }
  return result;
};

export const ensureDefaultWarehouse = async () => {
  if (Warehouse.db?.readyState !== 1) return [DEFAULT_WAREHOUSE];
  const count = await Warehouse.countDocuments();
  if (count === 0) {
    await Warehouse.create(DEFAULT_WAREHOUSE);
  }
  return Warehouse.find({ isActive: true }).lean();
};

export const getOrCreateDeliverySettings = async () => {
  if (DeliverySettings.db?.readyState !== 1) {
    return { ...DEFAULT_DELIVERY_SETTINGS };
  }
  let settings = await DeliverySettings.findOne({ key: 'default' }).lean();
  if (!settings) {
    try {
      const created = await DeliverySettings.create(DEFAULT_DELIVERY_SETTINGS);
      settings = created.toObject();
    } catch {
      settings = await DeliverySettings.findOne({ key: 'default' }).lean();
    }
  }
  return settings || { ...DEFAULT_DELIVERY_SETTINGS };
};

const toNonNegativeNumberOrNull = value => {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) && num >= 0 ? num : null;
};

const roundCurrency = value => Math.round((Number(value) || 0) * 100) / 100;

export const calculateProductFreeDelivery = ({ items = [] } = {}) => {
  const groups = new Map();
  const safeItems = Array.isArray(items) ? items : [];

  safeItems.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;

    const quantity = Number(item.quantity);
    let lineTotal = toNonNegativeNumberOrNull(item.lineTotal ?? item.subtotal);
    if (lineTotal === null) {
      const unitPrice = toNonNegativeNumberOrNull(item.price ?? item.unitPrice);
      lineTotal = unitPrice !== null && Number.isFinite(quantity) && quantity > 0
        ? roundCurrency(unitPrice * quantity)
        : 0;
    }

    const productKey = String(item.productId || item.id || item.product || '').trim() || `line-${index}`;
    const enabledInput = item.freeDeliveryEnabled;
    const enabled = enabledInput === true || enabledInput === 'true';
    const threshold = toNonNegativeNumberOrNull(
      item.freeDeliveryMinOrder ?? item.freeDeliveryThreshold
    );
    const existing = groups.get(productKey);

    const lineEnabled = enabled && threshold !== null;
    if (existing) {
      existing.lineTotal = roundCurrency(existing.lineTotal + lineTotal);
      if (!existing.enabled && lineEnabled) {
        existing.enabled = true;
        existing.threshold = threshold;
      }
    } else {
      groups.set(productKey, {
        productId: productKey,
        lineTotal,
        enabled: lineEnabled,
        threshold: lineEnabled ? threshold : null
      });
    }
  });

  const productGroups = [...groups.values()];
  if (productGroups.length === 0) {
    return {
      freeDeliveryEligible: false,
      freeDeliveryApplied: false,
      freeDeliveryMinOrder: null,
      amountForFreeDelivery: null,
      items: []
    };
  }

  // Any product with free delivery enabled can unlock free delivery for the
  // entire cart once its own line total reaches its configured threshold.
  const eligibleGroups = productGroups.filter(group =>
    group.enabled && group.threshold !== null
  );
  const freeDeliveryEligible = eligibleGroups.length > 0;

  const amountsNeeded = productGroups.map(group =>
    group.enabled && group.threshold !== null
      ? Math.max(0, roundCurrency(group.threshold - group.lineTotal))
      : null
  );
  const eligibleShortfalls = amountsNeeded.filter(amount => amount !== null);
  const freeDeliveryApplied = eligibleShortfalls.some(amount => amount === 0);
  const smallestShortfall = eligibleShortfalls.length > 0
    ? Math.min(...eligibleShortfalls)
    : null;
  const amountForFreeDelivery = freeDeliveryEligible
    ? (freeDeliveryApplied ? 0 : smallestShortfall)
    : null;
  const freeDeliveryMinOrder = freeDeliveryEligible && productGroups.length === 1
    ? productGroups[0].threshold
    : null;

  return {
    freeDeliveryEligible,
    freeDeliveryApplied,
    freeDeliveryMinOrder,
    amountForFreeDelivery,
    items: productGroups.map((group, index) => ({
      productId: group.productId,
      lineTotal: group.lineTotal,
      freeDeliveryEnabled: group.enabled,
      freeDeliveryMinOrder: group.threshold,
      qualified: group.enabled && group.threshold !== null && group.lineTotal >= group.threshold,
      amountForFreeDelivery: amountsNeeded[index]
    }))
  };
};

export const calculateDeliveryQuote = async ({ pincode, subtotal = 0, items = [] } = {}) => {
  const cleanPincode = String(pincode || '').trim();

  if (!INDIAN_PINCODE_REGEX.test(cleanPincode)) {
    return {
      serviceable: false,
      pincode: cleanPincode,
      city: '',
      state: '',
      distanceKm: null,
      estimatedDelivery: '',
      deliveryMessage: '',
      zoneId: null,
      zoneName: '',
      baseDeliveryCharge: 0,
      freeDeliveryMinOrder: null,
      freeDeliveryApplied: false,
      deliveryCharge: 0,
      amountForFreeDelivery: null,
      message: 'Please enter a valid 6-digit Indian pincode.'
    };
  }

  const settings = await getOrCreateDeliverySettings();

  // Check explicit ServiceablePincode override in DB first (including inactive/disabled records)
  let dbPincode = null;
  if (ServiceablePincode.db?.readyState === 1) {
    dbPincode = await ServiceablePincode.findOne({ pincode: cleanPincode })
      .populate('zone')
      .lean();

    if (dbPincode && (!dbPincode.isActive || !dbPincode.isServiceable)) {
      return {
        serviceable: false,
        pincode: cleanPincode,
        city: dbPincode.city || '',
        state: dbPincode.state || '',
        distanceKm: null,
        estimatedDelivery: '',
        deliveryMessage: dbPincode.deliveryMessage || '',
        zoneId: dbPincode.zone?._id ? String(dbPincode.zone._id) : null,
        zoneName: dbPincode.zone?.name || '',
        baseDeliveryCharge: 0,
        freeDeliveryMinOrder: null,
        freeDeliveryApplied: false,
        deliveryCharge: 0,
        amountForFreeDelivery: null,
        message: 'Currently unavailable at your location.'
      };
    }
  }

  if (!dbPincode && settings.allowUnlistedPincodes === false) {
    return {
      serviceable: false,
      pincode: cleanPincode,
      city: '',
      state: '',
      distanceKm: null,
      estimatedDelivery: '',
      deliveryMessage: '',
      zoneId: null,
      zoneName: '',
      baseDeliveryCharge: 0,
      freeDeliveryMinOrder: null,
      freeDeliveryApplied: false,
      deliveryCharge: 0,
      amountForFreeDelivery: null,
      message: 'Currently unavailable at your location.'
    };
  }

  const geo = await geocodeIndianPincode(cleanPincode);
  const city = dbPincode?.city || geo.city;
  const state = dbPincode?.state || geo.state;

  if (!dbPincode && !city && geo.latitude === null) {
    return {
      serviceable: false,
      pincode: cleanPincode,
      city: '',
      state: '',
      distanceKm: null,
      estimatedDelivery: '',
      deliveryMessage: '',
      zoneId: null,
      zoneName: '',
      baseDeliveryCharge: 0,
      freeDeliveryMinOrder: null,
      freeDeliveryApplied: false,
      deliveryCharge: 0,
      amountForFreeDelivery: null,
      message: 'Currently unavailable at your location.'
    };
  }

  const warehouses = await ensureDefaultWarehouse();
  if (!warehouses || warehouses.length === 0) {
    return {
      serviceable: false,
      pincode: cleanPincode,
      city,
      state,
      distanceKm: null,
      estimatedDelivery: '',
      deliveryMessage: '',
      zoneId: null,
      zoneName: '',
      baseDeliveryCharge: 0,
      freeDeliveryMinOrder: null,
      freeDeliveryApplied: false,
      deliveryCharge: 0,
      amountForFreeDelivery: null,
      message: 'Currently unavailable at your location.'
    };
  }

  let nearest = null;
  let minDistance = Infinity;

  if (geo.latitude !== null && geo.longitude !== null) {
    for (const wh of warehouses) {
      const dist = calculateRoadDistanceKm(wh.latitude, wh.longitude, geo.latitude, geo.longitude);
      if (dist <= (wh.serviceableRadiusKm || 2500) && dist < minDistance) {
        minDistance = dist;
        nearest = wh;
      }
    }
  } else {
    nearest = warehouses[0];
    minDistance = cleanPincode.startsWith('560') ? 4.5 : 150;
  }

  if (!nearest && !dbPincode) {
    return {
      serviceable: false,
      pincode: cleanPincode,
      city,
      state,
      distanceKm: null,
      estimatedDelivery: '',
      deliveryMessage: '',
      zoneId: null,
      zoneName: '',
      baseDeliveryCharge: 0,
      freeDeliveryMinOrder: null,
      freeDeliveryApplied: false,
      deliveryCharge: 0,
      amountForFreeDelivery: null,
      message: 'Currently unavailable at your location.'
    };
  }

  const activeZone = dbPincode?.zone && dbPincode.zone.isActive !== false ? dbPincode.zone : null;

  // Priority 1: Pincode-specific deliveryCharge
  // Priority 2: Assigned DeliveryZone deliveryCharge
  // Priority 3: Global DeliverySettings defaultDeliveryCharge
  const pincodeCharge = toNonNegativeNumberOrNull(dbPincode?.deliveryCharge);
  const zoneCharge = toNonNegativeNumberOrNull(activeZone?.deliveryCharge);
  const globalCharge = toNonNegativeNumberOrNull(settings?.defaultDeliveryCharge) ?? 0;
  const baseDeliveryCharge =
    pincodeCharge !== null
      ? pincodeCharge
      : zoneCharge !== null
        ? zoneCharge
        : globalCharge;

  // Free delivery is product-specific. Global/pincode/zone freeDeliveryMinOrder
  // fields are intentionally ignored; an enabled product must meet its own
  // threshold, after which free delivery applies to the entire cart.
  const productFreeDelivery = calculateProductFreeDelivery({ items });
  const {
    freeDeliveryEligible,
    freeDeliveryApplied,
    freeDeliveryMinOrder,
    amountForFreeDelivery
  } = productFreeDelivery;
  const deliveryCharge = freeDeliveryApplied ? 0 : baseDeliveryCharge;

  const estimatedDelivery =
    dbPincode?.estimatedDelivery ||
    activeZone?.estimatedDelivery ||
    (Number.isFinite(minDistance) ? getEstimatedDeliveryForDistance(minDistance) : settings.defaultEstimatedDelivery) ||
    'Delivery in 2–5 days';

  const fallbackHubName = nearest?.name || warehouses[0]?.name || 'Bengaluru Central Hub';
  const distanceLabel = Number.isFinite(minDistance) ? ` (~${minDistance} km)` : '';

  return {
    serviceable: true,
    pincode: cleanPincode,
    city: city || nearest?.city || '',
    state: state || nearest?.state || '',
    distanceKm: Number.isFinite(minDistance) ? minDistance : null,
    warehouseName: fallbackHubName,
    estimatedDelivery,
    deliveryMessage: dbPincode?.deliveryMessage || `Dispatched from ${fallbackHubName}${distanceLabel}`,
    zoneId: activeZone?._id ? String(activeZone._id) : null,
    zoneName: activeZone?.name || '',
    baseDeliveryCharge,
    freeDeliveryEligible,
    freeDeliveryMinOrder,
    freeDeliveryApplied,
    deliveryCharge,
    amountForFreeDelivery,
    freeDeliveryItems: productFreeDelivery.items
  };
};

export const calculateDeliveryForPincode = async pincode => {
  return calculateDeliveryQuote({ pincode, subtotal: 0 });
};
