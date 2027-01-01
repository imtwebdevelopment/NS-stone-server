import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateProductFreeDelivery } from './deliveryService.js';

test('does not grant free delivery when a product has it disabled', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 2,
        lineTotal: 5000,
        freeDeliveryEnabled: false,
        freeDeliveryMinOrder: 1000
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, false);
  assert.equal(result.freeDeliveryApplied, false);
  assert.equal(result.amountForFreeDelivery, null);
  assert.equal(result.freeDeliveryMinOrder, null);
});

test('grants free delivery for the whole cart when one enabled product qualifies even if other products do not', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 3000,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1999
      },
      {
        productId: 'p2',
        quantity: 1,
        lineTotal: 3000,
        freeDeliveryEnabled: false,
        freeDeliveryMinOrder: null
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, true);
  assert.equal(result.freeDeliveryApplied, true);
  assert.equal(result.amountForFreeDelivery, 0);
  assert.equal(result.items.find(item => item.productId === 'p1').qualified, true);
  assert.equal(result.items.find(item => item.productId === 'p2').qualified, false);
});

test('reports the smallest product shortfall when enabled products are below threshold and other products are ineligible', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 1500,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 2000
      },
      {
        productId: 'p2',
        quantity: 1,
        lineTotal: 500,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1000
      },
      {
        productId: 'p3',
        quantity: 1,
        lineTotal: 4000,
        freeDeliveryEnabled: false,
        freeDeliveryMinOrder: null
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, true);
  assert.equal(result.freeDeliveryApplied, false);
  assert.equal(result.amountForFreeDelivery, 500);
  assert.deepEqual(
    result.items.map(item => item.amountForFreeDelivery),
    [500, 500, null]
  );
});

test('applies free delivery when every cart product is eligible and meets its threshold', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 2500,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1999
      },
      {
        productId: 'p2',
        quantity: 2,
        lineTotal: 1200,
        freeDeliveryEnabled: true,
        freeDeliveryThreshold: 1000
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, true);
  assert.equal(result.freeDeliveryApplied, true);
  assert.equal(result.amountForFreeDelivery, 0);
  assert.equal(result.freeDeliveryMinOrder, null);
  assert.equal(result.items.length, 2);
  assert.equal(result.items.every(item => item.qualified), true);
});

test('reports the smallest shortfall when enabled products are below threshold', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 1500,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 2000
      },
      {
        productId: 'p2',
        quantity: 1,
        lineTotal: 800,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1200
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, true);
  assert.equal(result.freeDeliveryApplied, false);
  assert.equal(result.amountForFreeDelivery, 400);
  assert.deepEqual(
    result.items.map(item => item.amountForFreeDelivery),
    [500, 400]
  );
});

test('merges duplicate lines for the same product before checking its threshold', () => {
  const result = calculateProductFreeDelivery({
    items: [
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 1200,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1999
      },
      {
        productId: 'p1',
        quantity: 1,
        lineTotal: 900,
        freeDeliveryEnabled: true,
        freeDeliveryMinOrder: 1999
      }
    ]
  });

  assert.equal(result.freeDeliveryEligible, true);
  assert.equal(result.freeDeliveryApplied, true);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].lineTotal, 2100);
  assert.equal(result.freeDeliveryMinOrder, 1999);
});
