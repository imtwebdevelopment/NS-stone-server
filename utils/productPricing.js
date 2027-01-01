export const optionalNumber = (value, label, { integer = false } = {}) => {
  if (value === null || value === undefined || (typeof value === 'string' && value.trim() === '')) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || (integer && !Number.isInteger(number))) {
    const error = new Error(`${label} must be a non-negative ${integer ? 'integer' : 'number'}`);
    error.status = 400;
    throw error;
  }
  return number;
};

export const parseProductPricing = (originalPriceInput, discountPriceInput) => {
  const originalPrice = optionalNumber(originalPriceInput, 'Product Price');
  if (originalPrice === null || originalPrice <= 0) {
    const error = new Error('Product Price is required and must be a positive number');
    error.status = 400;
    throw error;
  }

  let discountPrice = optionalNumber(discountPriceInput, 'Discount Price');
  if (discountPrice !== null && discountPrice > originalPrice) {
    const error = new Error('Discount Price cannot be greater than Product Price');
    error.status = 400;
    throw error;
  }

  if (discountPrice === 0 || discountPrice === originalPrice) discountPrice = null;
  const discountPercentage = discountPrice === null
    ? null
    : Math.round(((originalPrice - discountPrice) / originalPrice) * 100);

  return { originalPrice, price: originalPrice, discountPrice, discountPercentage };
};

const validateBestPriceTier = (unitsInput, priceInput, maxSellingPriceInput, label) => {
  const units = optionalNumber(unitsInput, `${label} Units`, { integer: true });
  const price = optionalNumber(priceInput, `${label} Best Price`);
  if (units === null || units <= 0) {
    const error = new Error(`${label}: Units must be a positive whole number`);
    error.status = 400;
    throw error;
  }
  if (price === null || price <= 0) {
    const error = new Error(`${label}: Best Price must be a positive number`);
    error.status = 400;
    throw error;
  }
  const maxPrice = Number(maxSellingPriceInput);
  if (Number.isFinite(maxPrice) && maxPrice > 0 && price > maxPrice) {
    const error = new Error(`${label}: Best Price cannot be greater than the selling price`);
    error.status = 400;
    throw error;
  }
  return { units, price };
};

export const parseProductBestPriceTiers = (
  tiersInput,
  maxSellingPriceInput,
  legacySingle = {}
) => {
  let normalized = [];

  if (Array.isArray(tiersInput)) {
    normalized = tiersInput
      .map((tier, index) => {
        const unitsRaw = tier?.units ?? tier?.minQty ?? tier?.minQuantity;
        const priceRaw = tier?.price ?? tier?.bestPrice ?? tier?.unitPrice;
        const unitsEmpty = unitsRaw === null || unitsRaw === undefined || unitsRaw === '';
        const priceEmpty = priceRaw === null || priceRaw === undefined || priceRaw === '';
        if (unitsEmpty && priceEmpty) return null;
        const label = `Best Price option ${index + 1}`;
        if (unitsEmpty || priceEmpty) {
          const error = new Error(`${label}: enter both Units and Best Price`);
          error.status = 400;
          throw error;
        }
        return validateBestPriceTier(unitsRaw, priceRaw, maxSellingPriceInput, label);
      })
      .filter(Boolean);
  } else {
    const bestPrice = optionalNumber(legacySingle.bestPrice, 'Best Price');
    const bestPriceUnits = optionalNumber(legacySingle.bestPriceUnits, 'Units', { integer: true });
    if (bestPrice === null) {
      if (bestPriceUnits !== null) {
        const error = new Error('Units can only be set when Best Price is provided');
        error.status = 400;
        throw error;
      }
    } else {
      normalized = [validateBestPriceTier(
        bestPriceUnits,
        bestPrice,
        maxSellingPriceInput,
        'Best Price'
      )];
    }
  }

  normalized.sort((a, b) => a.units - b.units);
  const seenUnits = new Set();
  for (const tier of normalized) {
    if (seenUnits.has(tier.units)) {
      const error = new Error(`Duplicate Units value: ${tier.units}. Each Best Price option must use a unique Units quantity`);
      error.status = 400;
      throw error;
    }
    seenUnits.add(tier.units);
  }

  if (normalized.length === 0) {
    return { bestPriceTiers: [], bestPrice: null, bestPriceUnits: null };
  }

  const bestTier = normalized.reduce((best, current) =>
    current.price < best.price || (current.price === best.price && current.units < best.units)
      ? current
      : best
  );
  return {
    bestPriceTiers: normalized,
    bestPrice: bestTier.price,
    bestPriceUnits: bestTier.units
  };
};

export const parseProductFreeDelivery = (input = {}) => {
  const enabledInput = input?.freeDeliveryEnabled;
  const enabled = enabledInput === true || enabledInput === 'true' || enabledInput === 1;
  if (!enabled) {
    return { freeDeliveryEnabled: false, freeDeliveryMinOrder: null };
  }

  const rawThreshold = input?.freeDeliveryMinOrder ?? input?.freeDeliveryThreshold;
  if (
    rawThreshold === null ||
    rawThreshold === undefined ||
    (typeof rawThreshold === 'string' && rawThreshold.trim() === '')
  ) {
    const error = new Error('Free delivery threshold price is required when free delivery is enabled');
    error.status = 400;
    throw error;
  }

  const freeDeliveryMinOrder = optionalNumber(rawThreshold, 'Free delivery threshold price');
  return { freeDeliveryEnabled: true, freeDeliveryMinOrder };
};

const getBestPriceTiersFromSource = source => {
  const rawTiers = Array.isArray(source?.bestPriceTiers) ? source.bestPriceTiers : [];
  const normalized = rawTiers
    .map(tier => ({
      units: Number(tier?.units ?? tier?.minQty ?? tier?.minQuantity),
      price: Number(tier?.price ?? tier?.bestPrice ?? tier?.unitPrice)
    }))
    .filter(tier => Number.isSafeInteger(tier.units) && tier.units > 0 && Number.isFinite(tier.price) && tier.price > 0)
    .sort((a, b) => a.units - b.units);
  if (normalized.length > 0) return normalized;

  const legacyPrice = Number(source?.bestPrice);
  const legacyUnits = Number(source?.bestPriceUnits);
  if (
    source?.bestPrice != null &&
    source.bestPrice !== '' &&
    Number.isFinite(legacyPrice) &&
    legacyPrice > 0 &&
    Number.isSafeInteger(legacyUnits) &&
    legacyUnits > 0
  ) {
    return [{ units: legacyUnits, price: legacyPrice }];
  }
  return [];
};

export const getProductBestPriceTiers = product => getBestPriceTiersFromSource(product);

export const getVariantBestPriceTiers = variant => getBestPriceTiersFromSource(variant);

export const getBestPriceForQuantity = (product, quantity, baseUnitPrice, variant = null) => {
  const base = Number(baseUnitPrice);
  if (!Number.isFinite(base) || base <= 0) return base;
  const qty = Number(quantity);
  if (!Number.isFinite(qty) || qty <= 0) return base;
  const variantTiers = getVariantBestPriceTiers(variant);
  const tiers = variantTiers.length > 0 ? variantTiers : getProductBestPriceTiers(product);
  const applicableTiers = tiers.filter(tier => tier.units <= qty);
  if (applicableTiers.length === 0) return base;
  return Math.min(base, ...applicableTiers.map(tier => tier.price));
};

export const withOriginalPrice = product => {
  const rawOriginalPrice = product.originalPrice ?? product.price;
  const parsedOriginalPrice = Number(rawOriginalPrice);
  const originalPrice = rawOriginalPrice != null &&
    rawOriginalPrice !== '' &&
    Number.isFinite(parsedOriginalPrice) &&
    parsedOriginalPrice > 0
    ? parsedOriginalPrice
    : null;

  const parsedDiscountPrice = Number(product.discountPrice);
  const discountPrice = originalPrice !== null &&
    product.discountPrice != null &&
    product.discountPrice !== '' &&
    Number.isFinite(parsedDiscountPrice) &&
    parsedDiscountPrice > 0 &&
    parsedDiscountPrice < originalPrice
    ? parsedDiscountPrice
    : null;
  const parsedStoredPercentage = Number(product.discountPercentage);
  const discountPercentage = discountPrice === null
    ? null
    : product.discountPercentage != null &&
      Number.isFinite(parsedStoredPercentage) &&
      parsedStoredPercentage > 0 &&
      parsedStoredPercentage <= 100
      ? parsedStoredPercentage
      : Math.round(((originalPrice - discountPrice) / originalPrice) * 100);

  return {
    ...product,
    price: originalPrice,
    originalPrice,
    discountPrice,
    discountPercentage,
    discount: discountPercentage ?? 0
  };
};
