import assert from 'node:assert/strict';
import test from 'node:test';
import { getDiscountedPrice, hasValidOffer, hasValidProductPricing } from './offers';

test('calculates offer prices to cents', () => {
  assert.equal(getDiscountedPrice(80, 15), 68);
  assert.equal(getDiscountedPrice(10, 33), 6.7);
});

test('validates complete offers and rejects stale or out-of-range discounts', () => {
  assert.equal(hasValidOffer({ price: 68, originalPrice: 80, discountPercent: 15 }), true);
  assert.equal(hasValidOffer({ price: 69, originalPrice: 80, discountPercent: 15 }), false);
  assert.equal(hasValidOffer({ price: 80, originalPrice: 80, discountPercent: 0 }), false);
  assert.equal(hasValidOffer({ price: 1, originalPrice: 100, discountPercent: 100 }), false);
});

test('allows products without an offer but requires complete offer data otherwise', () => {
  assert.equal(hasValidProductPricing({ price: 25 }), true);
  assert.equal(hasValidProductPricing({ price: 20, originalPrice: 25 }), false);
});
