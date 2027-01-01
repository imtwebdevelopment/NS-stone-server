import assert from 'node:assert/strict';
import test from 'node:test';
import {
  parseProductPricing,
  parseProductBestPriceTiers,
  getBestPriceForQuantity,
  parseProductFreeDelivery,
  withOriginalPrice
} from './productPricing.js';

test('calculates discounts and treats an equal or zero discount as no discount', () => {
  assert.deepEqual(parseProductPricing(2500, 2000), {
    originalPrice: 2500,
    price: 2500,
    discountPrice: 2000,
    discountPercentage: 20
  });
  assert.equal(parseProductPricing(2500, 2500).discountPrice, null);
  assert.equal(parseProductPricing(2500, 0).discountPercentage, null);
});

test('rejects invalid and over-regular prices', () => {
  assert.throws(() => parseProductPricing(0, null), /positive number/);
  assert.throws(() => parseProductPricing(-10, null), /non-negative number/);
  assert.throws(() => parseProductPricing(100, 101), /cannot be greater/);
});

test('normalizes legacy price fields without dropping the supplied percentage', () => {
  assert.deepEqual(withOriginalPrice({
    price: 35,
    discountPrice: 30,
    discountPercentage: 15
  }), {
    price: 35,
    originalPrice: 35,
    discountPrice: 30,
    discountPercentage: 15,
    discount: 15
  });
});

test('normalizes best price tiers and derives the lowest price summary', () => {
  assert.deepEqual(parseProductBestPriceTiers(
    [{ units: '30', price: '160' }, { units: '10', price: '180' }],
    200
  ), {
    bestPriceTiers: [
      { units: 10, price: 180 },
      { units: 30, price: 160 }
    ],
    bestPrice: 160,
    bestPriceUnits: 30
  });
  assert.deepEqual(parseProductBestPriceTiers(undefined, 200, {
    bestPrice: '185',
    bestPriceUnits: '5'
  }), {
    bestPriceTiers: [{ units: 5, price: 185 }],
    bestPrice: 185,
    bestPriceUnits: 5
  });
  assert.deepEqual(parseProductBestPriceTiers([], 200), {
    bestPriceTiers: [],
    bestPrice: null,
    bestPriceUnits: null
  });
});

test('rejects duplicate units and best prices above the selling price', () => {
  assert.throws(() => parseProductBestPriceTiers(
    [{ units: '10', price: '180' }, { units: '10', price: '170' }],
    200
  ), /unique Units/);
  assert.throws(() => parseProductBestPriceTiers(
    [{ units: '10', price: '210' }],
    200
  ), /cannot be greater than the selling price/);
});

test('applies the lowest applicable best price tier for a quantity', () => {
  const product = {
    bestPriceTiers: [
      { units: 10, price: 180 },
      { units: 30, price: 160 }
    ]
  };
  assert.equal(getBestPriceForQuantity(product, 9, 200), 200);
  assert.equal(getBestPriceForQuantity(product, 10, 200), 180);
  assert.equal(getBestPriceForQuantity(product, 29, 200), 180);
  assert.equal(getBestPriceForQuantity(product, 30, 200), 160);
  assert.equal(getBestPriceForQuantity({ bestPrice: 185, bestPriceUnits: 5 }, 5, 200), 185);
});

test('uses combination-specific best price tiers and falls back to product tiers', () => {
  const product = {
    bestPriceTiers: [{ units: 10, price: 180 }]
  };
  const variant = {
    bestPriceTiers: [
      { units: 5, price: 450 },
      { units: 10, price: 400 }
    ]
  };
  assert.equal(getBestPriceForQuantity(product, 4, 500, variant), 500);
  assert.equal(getBestPriceForQuantity(product, 5, 500, variant), 450);
  assert.equal(getBestPriceForQuantity(product, 10, 500, variant), 400);
  assert.equal(getBestPriceForQuantity(product, 10, 500, { bestPriceTiers: [] }), 180);
  assert.equal(getBestPriceForQuantity(product, 10, 500), 180);
});

test('parses product-wise free delivery settings', () => {
  assert.deepEqual(parseProductFreeDelivery({
    freeDeliveryEnabled: false,
    freeDeliveryMinOrder: 1999
  }), { freeDeliveryEnabled: false, freeDeliveryMinOrder: null });
  assert.deepEqual(parseProductFreeDelivery({
    freeDeliveryEnabled: true,
    freeDeliveryMinOrder: '1999'
  }), { freeDeliveryEnabled: true, freeDeliveryMinOrder: 1999 });
  assert.deepEqual(parseProductFreeDelivery({
    freeDeliveryEnabled: true,
    freeDeliveryThreshold: 2500
  }), { freeDeliveryEnabled: true, freeDeliveryMinOrder: 2500 });
  assert.throws(() => parseProductFreeDelivery({
    freeDeliveryEnabled: true,
    freeDeliveryMinOrder: ''
  }), /threshold price is required/);
  assert.throws(() => parseProductFreeDelivery({
    freeDeliveryEnabled: true,
    freeDeliveryMinOrder: -1
  }), /non-negative number/);
});
