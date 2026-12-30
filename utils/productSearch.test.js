import test from 'node:test';
import assert from 'node:assert/strict';
import {
  tokenizeSearchQuery,
  matchesProductSearch,
  scoreProductSearch,
  buildMongoProductSearch
} from './productSearch.js';

const myk335 = {
  name: 'MYK LATICRETE 335 SUPER FLEX MULTIPURPOSE FLOOR AND WALL TILE ADHESIVE',
  brand: 'MYK LATICRETE',
  category: 'tile-adhesives-and-epoxy-grouts',
  subcategory: 'Tile Adhesives',
  seoKeywords: 'MYK 335, LATICRETE 335, 335'
};

test('tokenizes spaced, compact and punctuated model queries', () => {
  assert.deepEqual(tokenizeSearchQuery('MYK 335'), ['myk', '335']);
  assert.deepEqual(tokenizeSearchQuery('MYK335'), ['myk', '335']);
  assert.deepEqual(tokenizeSearchQuery('M.Y.K-335.'), ['m', 'y', 'k', '335']);
});

test('matches non-adjacent product words and single-character searches', () => {
  assert.equal(matchesProductSearch(myk335, 'MYK 335'), true);
  assert.equal(matchesProductSearch(myk335, 'myk335'), true);
  assert.equal(matchesProductSearch(myk335, '335 adhesive'), true);
  assert.equal(matchesProductSearch(myk335, 'm'), true);
  assert.equal(matchesProductSearch(myk335, 'MYK 999'), false);
});

test('ranks the exact model match above unrelated partial matches', () => {
  const other = { name: 'MYK LATICRETE 325 HIGH FLEX TILE ADHESIVE', brand: 'MYK LATICRETE' };
  assert.ok(scoreProductSearch(myk335, 'MYK 335') > scoreProductSearch(other, 'MYK 335'));
  assert.ok(scoreProductSearch(other, 'MYK 335') < 0);
});

test('builds a Mongo condition that requires every token', () => {
  const condition = buildMongoProductSearch('MYK 335');
  assert.equal(Array.isArray(condition.$and), true);
  assert.equal(condition.$and.length, 2);
  assert.equal(condition.$and[0].$or.some(item => item.name?.$regex === 'myk'), true);
  assert.equal(condition.$and[1].$or.some(item => item.name?.$regex === '335'), true);
});
