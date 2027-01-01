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

test('does not grant free delivery for mixed carts containing an ineligible product', () => {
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

  assert.equal(result.freeDeliveryEligible, false);
  assert.equal(result.freeDeliveryApplied, false);
  assert.equal(result.amountForFreeDelivery, null);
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

test('reports the combined shortfall when eligible products are below threshold', () => {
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
  assert.equal(result.amountForFreeDelivery, 900);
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
