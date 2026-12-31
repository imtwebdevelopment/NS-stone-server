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
  sku: 'MYK-LAT-335-20KG',
  seoKeywords: 'MYK 335, LATICRETE 335, 335',
  variants: [
    {
      name: 'Super Flex 20 kg',
      sku: 'MYK335-20',
      modelNumber: '335SF',
      attributes: [{ name: 'Pack Size', value: '20 kg' }]
    }
  ]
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

test('matches starting, middle, ending, numeric and variant fragments', () => {
  assert.equal(matchesProductSearch(myk335, 'myk'), true);
  assert.equal(matchesProductSearch(myk335, 'latic'), true);
  assert.equal(matchesProductSearch(myk335, 'hesive'), true);
  assert.equal(matchesProductSearch(myk335, '35'), true);
  assert.equal(matchesProductSearch(myk335, '20kg'), true);
  assert.equal(matchesProductSearch(myk335, 'rfle'), true);
  assert.equal(matchesProductSearch(myk335, '335sf'), true);
  assert.equal(matchesProductSearch(myk335, 'pack size'), true);
});

test('ranks exact and prefix matches above partial matches', () => {
  const exact = { ...myk335, name: 'MYK 335' };
  const prefix = { ...myk335, name: 'MYK 335 ADHESIVE' };
  const middle = { ...myk335, name: 'SUPER MYK 335 ADHESIVE' };
  assert.ok(scoreProductSearch(exact, 'MYK 335') > scoreProductSearch(prefix, 'MYK 335'));
  assert.ok(scoreProductSearch(prefix, 'MYK 335') > scoreProductSearch(middle, 'MYK 335'));
});

test('ranks the exact model match above unrelated partial matches', () => {
  const other = { name: 'MYK LATICRETE 325 HIGH FLEX TILE ADHESIVE', brand: 'MYK LATICRETE' };
  assert.ok(scoreProductSearch(myk335, 'MYK 335') > scoreProductSearch(other, 'MYK 335'));
  assert.ok(scoreProductSearch(other, 'MYK 335') < 0);
});

test('builds a Mongo condition that requires every token and matches partial text', () => {
  const condition = buildMongoProductSearch('MYK 335');
  assert.equal(Array.isArray(condition.$and), true);
  assert.equal(condition.$and.length, 2);
  const nameClause = condition.$and[0].$or.find(item => item.name?.$regex);
  assert.equal(nameClause.name.$regex, 'm[^A-Za-z0-9]*y[^A-Za-z0-9]*k');
  assert.equal(condition.$and[0].$or.some(item => item.name?.$regex === 'm[^A-Za-z0-9]*y[^A-Za-z0-9]*k'), true);
  assert.equal(condition.$and[1].$or.some(item => item.name?.$regex === '3[^A-Za-z0-9]*3[^A-Za-z0-9]*5'), true);
  assert.equal(condition.$and[0].$or.some(item => item['variants.modelNumber']), true);
  assert.equal(condition.$and[0].$or.some(item => item['attributes.options.label']), true);
  const pattern = new RegExp(nameClause.name.$regex, 'i');
  assert.equal(pattern.test('MYK LATICRETE'), true);
  assert.equal(pattern.test('M.Y.K'), true);

  const boundaryCondition = buildMongoProductSearch('rfle');
  const boundaryPattern = new RegExp(
    boundaryCondition.$or.find(item => item.name?.$regex).name.$regex,
    'i'
  );
  assert.equal(boundaryPattern.test('SUPER FLEX'), true);
  assert.equal(boundaryPattern.test('REFILLABLE'), false);
});
