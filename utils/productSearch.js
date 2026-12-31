const cleanText = value => String(value ?? '').replace(/\s+/g, ' ').trim();

const normalizeSearchText = value =>
  cleanText(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const compactSearchText = value => normalizeSearchText(value).replace(/\s+/g, '');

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
      variant?.modelNumber,
      variant?.description,
      variant?.size,
      variant?.weight,
      variant?.color,
      variant?.colorName,
      ...(Array.isArray(variant?.attributes)
        ? variant.attributes.map(attr => [attr?.name, attr?.label, attr?.value].filter(Boolean).join(' '))
        : [])
    ].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ');

const getAttributeSearchText = product =>
  (Array.isArray(product?.attributes) ? product.attributes : [])
    .map(attribute => [
      attribute?.name,
      ...(Array.isArray(attribute?.options) ? attribute.options.map(option => option?.label) : [])
    ].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ');

const getSpecificationSearchText = product =>
  (Array.isArray(product?.technicalSpecifications) ? product.technicalSpecifications : [])
    .map(spec => [spec?.name, spec?.value].filter(Boolean).join(' '))
    .filter(Boolean)
    .join(' ');

const getAdditionalSearchText = product => [
  ...(Array.isArray(product?.features) ? product.features : []),
  ...(Array.isArray(product?.keyFeatures) ? product.keyFeatures : []),
  ...(Array.isArray(product?.applicationsInfo?.uses) ? product.applicationsInfo.uses : []),
  ...(Array.isArray(product?.faqs) ? product.faqs.map(faq => [faq?.question, faq?.answer].filter(Boolean).join(' ')) : [])
]
  .filter(Boolean)
  .join(' ');

export const buildProductSearchText = product => {
  const normalizedFields = [
    product?.name,
    product?.brandName,
    product?.brand,
    product?.categoryName,
    product?.category,
    product?.subcategory,
    product?.sku,
    product?.seoTitle,
    product?.seoKeywords,
    product?.shortDescription,
    product?.description,
    product?.productOverview,
    product?.applications,
    product?.applicationsInfo?.description,
    getAttributeSearchText(product),
    getVariantSearchText(product),
    getSpecificationSearchText(product),
    getAdditionalSearchText(product)
  ]
    .map(normalizeSearchText)
    .filter(Boolean);
  // Include a compact copy of each field so partial searches can cross
  // spaces/punctuation (e.g. "rfle" matches "SUPER FLEX") without creating
  // artificial matches across different fields.
  const compactFields = normalizedFields.map(field => field.replace(/\s+/g, ''));
  return Array.from(new Set([...normalizedFields, ...compactFields])).join(' ');
};

export const matchesProductSearch = (product, query) => {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return true;
  const haystack = buildProductSearchText(product);
  return tokens.every(token => haystack.includes(token));
};

export const scoreProductSearch = (product, query) => {
  const normalizedQuery = normalizeSearchText(query);
  const compactQuery = normalizedQuery.replace(/\s+/g, '');
  const tokens = tokenizeSearchQuery(query);
  if (!normalizedQuery || tokens.length === 0) return 0;
  const haystack = buildProductSearchText(product);
  if (!tokens.every(token => haystack.includes(token))) return -1;

  const name = normalizeSearchText(product?.name);
  const compactName = compactSearchText(product?.name);
  const brand = normalizeSearchText(product?.brandName || product?.brand);
  const category = normalizeSearchText(product?.categoryName || product?.category);
  const sku = normalizeSearchText(product?.sku);
  const keywords = normalizeSearchText(product?.seoKeywords);
  const nameWords = name.split(' ').filter(Boolean);

  let score = 10;
  if (name === normalizedQuery) score += 1000;
  if (sku && (sku === compactQuery || sku === normalizedQuery)) score += 900;
  if (name.startsWith(normalizedQuery)) score += 450;
  if (compactName.startsWith(compactQuery)) score += 380;
  if (tokens.every(token => nameWords.some(word => word.startsWith(token)))) score += 260;
  if (tokens.every(token => name.includes(token))) score += 220;
  if (name.includes(normalizedQuery)) score += 200;
  if (compactName.includes(compactQuery)) score += 180;
  if (tokens.every(token => compactName.includes(token))) score += 110;
  if (tokens.some(token => nameWords.some(word => word.startsWith(token)))) score += 90;
  if (tokens.every(token => haystack.includes(token))) score += 40;
  if (brand && tokens.every(token => brand.includes(token))) score += 35;
  if (category && tokens.every(token => category.includes(token))) score += 25;
  if (keywords && tokens.every(token => keywords.includes(token))) score += 20;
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
  'seoTitle',
  'seoKeywords',
  'shortDescription',
  'description',
  'productOverview',
  'applications',
  'applicationsInfo.description',
  'applicationsInfo.uses',
  'features',
  'keyFeatures',
  'technicalSpecifications.name',
  'technicalSpecifications.value',
  'faqs.question',
  'faqs.answer',
  'attributes.name',
  'attributes.options.label',
  'variants.name',
  'variants.sku',
  'variants.modelNumber',
  'variants.description',
  'variants.size',
  'variants.weight',
  'variants.color',
  'variants.colorName',
  'variants.attributes.name',
  'variants.attributes.value'
];

const escapeRegexChar = char => char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Allow a token to match letters/digits that are split by spaces or
 * punctuation in the product text, e.g. "rfle" matches "SUPER FLEX".
 */
const buildFlexibleTokenPattern = token =>
  Array.from(token).map(escapeRegexChar).join('[^A-Za-z0-9]*');

/**
 * Build a Mongo query that requires every query token to appear in at least
 * one searchable product field. Matching is case-insensitive and works for
 * the start, middle or end of names, model numbers, SKUs and descriptions.
 * Punctuation and spacing differences between the query and product name are
 * ignored.
 */
export const buildMongoProductSearch = query => {
  const tokens = tokenizeSearchQuery(query);
  if (tokens.length === 0) return null;
  const clauses = tokens.map(token => {
    const regex = { $regex: buildFlexibleTokenPattern(token), $options: 'i' };
    return {
      $or: MONGO_SEARCH_FIELDS.map(field => ({ [field]: regex }))
    };
  });
  return clauses.length === 1 ? clauses[0] : { $and: clauses };
};
