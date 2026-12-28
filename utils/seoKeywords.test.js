import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSeoKeywords,
  normalizeSeoKeywords,
  resolveProductSeoKeywords
} from './seoKeywords.js';

test('generateSeoKeywords builds deduplicated keywords from product name and context', () => {
  const keywords = generateSeoKeywords({
    name: 'Dr. Fixit Pidifin 2K',
    brand: 'Dr. Fixit',
    categoryName: 'Waterproofing Chemicals',
    subcategory: '2K Coating'
  });

  assert.ok(keywords.includes('Dr. Fixit Pidifin 2K'));
  assert.ok(keywords.includes('Dr. Fixit Pidifin 2K price'));
  assert.ok(keywords.includes('buy Dr. Fixit Pidifin 2K online'));
  assert.ok(keywords.includes('Waterproofing Chemicals'));
  assert.ok(keywords.includes('NS Stone Chemicals'));
  // Brand already exists inside name so duplicate "<brand> <name>" must not be duplicated
  assert.ok(!keywords.includes('Dr. Fixit Dr. Fixit Pidifin 2K'));
});

test('generateSeoKeywords returns empty string when product name is blank', () => {
  assert.equal(generateSeoKeywords({ name: '   ', brand: 'Fosroc' }), '');
});

test('normalizeSeoKeywords trims spaces and deduplicates case-insensitively', () => {
  assert.equal(
    normalizeSeoKeywords(' tile adhesive , Tile Adhesive , epoxy grout , '),
    'tile adhesive, epoxy grout'
  );
});

test('resolveProductSeoKeywords falls back to generated keywords when blank', () => {
  const resolved = resolveProductSeoKeywords({
    seoKeywords: '   ',
    name: 'FOAM ROLL',
    category: 'floor-covering-materials'
  });
  assert.ok(resolved.includes('FOAM ROLL'));
  assert.ok(resolved.includes('floor covering materials'));

  const custom = resolveProductSeoKeywords({
    seoKeywords: 'custom keyword 1, custom keyword 2',
    name: 'FOAM ROLL'
  });
  assert.equal(custom, 'custom keyword 1, custom keyword 2');
});
