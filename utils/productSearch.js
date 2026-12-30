const cleanText = value => String(value ?? '').replace(/\s+/g, ' ').trim();

const normalizeSearchText = value =>
  cleanText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const splitAlphaNumeric = token => {
  const parts = token.match(/[a-z]+|\d+/g) || [token];
  return parts.length > 1 ? parts : [token];
};

/**
 * Split a search query into independent tokens. Each token must match at
 * least one product field, allowing queries like "MYK 335" to match
 * "MYK LATICRETE 335 ..." even when the words are not adjacent.
 */
export const tokenizeSearchQuery = query => {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  const tokens = [];
  const seen = new Set();
  const add = token => {
    if (!token || seen.has(token)) return;
    seen.add(token);
    tokens.push(token);
  };
  for (const rawToken of normalized.split(' ')) {
    splitAlphaNumeric(rawToken).forEach(add);
  }
  return tokens;
};

const getVariantSearchText = product =>
  (Array.isArray(product?.variants) ? product.variants : [])
    .map(variant => [
      variant?.name,
      variant?.sku,
      ...(Array.isArray(variant?.attributes)
        ? variant.attributes.map(attr => attr?.label ?? attr?.value ?? attr?.name ?? '')
        : [])
    ].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ');

export const buildProductSearchText = product =>
  normalizeSearchText([
    product?.name,
    product?.brandName,
    product?.brand,
    product?.categoryName,
    product?.category,
    product?.subcategory,
    product?.sku,
    product?.seoKeywords,
    product?.shortDescription,
    product?.description,
    getVariantSearchText(product)
  ].filter(Boolean).join(' '));

export const matchesProductSearch = (product, query) => {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;
  const haystack = buildProductSearchText(product);
  return tokens.every(token => haystack.includes(token));
};

export const scoreProductSearch = (product, query) => {
  const normalizedQuery = normalizeSearchText(query);
  const tokens = tokenizeSearchQuery(query);
  if (!normalizedQuery || tokens.length === 0) return 0;
  const haystack = buildProductSearchText(product);
  if (!tokens.every(token => haystack.includes(token))) return -1;

  const name = normalizeSearchText(product?.name);
  const brand = normalizeSearchText(product?.brandName || product?.brand);
  const sku = normalizeSearchText(product?.sku);
  const keywords = normalizeSearchText(product?.seoKeywords);
  const nameWords = name.split(' ').filter(Boolean);

  let score = 0;
  if (name === normalizedQuery) score += 1000;
  if (sku && sku === normalizedQuery.replace(/\s+/g, '')) score += 900;
  if (name.startsWith(normalizedQuery)) score += 400;
  if (tokens.every(token => name.includes(token))) score += 260;
  if (tokens.every(token => nameWords.some(word => word.startsWith(token)))) score += 220;
  if (name.includes(normalizedQuery)) score += 160;
  if (tokens.some(token => nameWords.some(word => word.startsWith(token)))) score += 90;
  if (tokens.every(token => `${name} ${brand}`.includes(token))) score += 60;
  if (keywords && keywords.includes(normalizedQuery)) score += 30;
  // Prefer shorter names when several products match the same tokens.
  score -= Math.min(20, Math.max(0, nameWords.length - 1));
  return score;
};

const MONGO_SEARCH_FIELDS = [
  'name',
  'brand',
  'category',
  'subcategory',
  'sku',
  'seoKeywords',
  'shortDescription',
  'description',
  'variants.name'
];

/**
 * Build a Mongo query that requires every query token to appear in at least
 * one searchable product field. Punctuation and spacing differences between
 * the query and product name are ignored.
 */
export const buildMongoProductSearch = query => {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return null;
  const clauses = tokens.map(token => {
    const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    return {
      $or: MONGO_SEARCH_FIELDS.map(field => ({ [field]: regex }))
    };
  });
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
};
