const STOPWORDS = new Set([
  'a', 'an', 'the', 'and', 'or', 'for', 'with', 'in', 'on', 'of', 'to', 'by', 'from', 'is', 'at'
]);

const MAX_SEO_KEYWORDS = 25;

const cleanText = value => String(value ?? '').replace(/\s+/g, ' ').trim();

const formatCategoryLabel = value => {
  const cleaned = cleanText(value);
  if (!cleaned) return '';
  if (!cleaned.includes(' ') && cleaned.includes('-')) {
    return cleaned.replace(/-+/g, ' ').trim();
  }
  return cleaned;
};

const pushUniqueKeyword = (list, seen, candidate) => {
  const normalized = cleanText(candidate).replace(/^,+|,+$/g, '').trim();
  if (!normalized) return;
  const key = normalized.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  list.push(normalized);
};

/**
 * Normalize a comma-separated SEO keywords string by trimming entries and
 * removing case-insensitive duplicates while preserving original order.
 */
export const normalizeSeoKeywords = value => {
  if (Array.isArray(value)) {
    const out = [];
    const seen = new Set();
    for (const item of value) {
      pushUniqueKeyword(out, seen, item);
    }
    return out.join(', ');
  }

  const raw = String(value ?? '').trim();
  if (!raw) return '';

  const out = [];
  const seen = new Set();
  for (const part of raw.split(',')) {
    pushUniqueKeyword(out, seen, part);
  }
  return out.join(', ');
};

/**
 * Generate relevant comma-separated SEO keywords from a product name and
 * optional catalog context (brand, category, subcategory).
 */
export const generateSeoKeywords = ({
  name = '',
  brand = '',
  categoryName = '',
  category = '',
  subcategory = ''
} = {}) => {
  const productName = cleanText(name);
  if (!productName) return '';

  const brandName = cleanText(brand);
  const categoryLabel = formatCategoryLabel(categoryName || category);
  const subcategoryLabel = formatCategoryLabel(subcategory);

  const keywords = [];
  const seen = new Set();

  pushUniqueKeyword(keywords, seen, productName);

  if (brandName && !productName.toLowerCase().includes(brandName.toLowerCase())) {
    pushUniqueKeyword(keywords, seen, `${brandName} ${productName}`);
  }

  if (categoryLabel && !productName.toLowerCase().includes(categoryLabel.toLowerCase())) {
    pushUniqueKeyword(keywords, seen, `${productName} ${categoryLabel}`);
  }

  pushUniqueKeyword(keywords, seen, `${productName} price`);
  pushUniqueKeyword(keywords, seen, `buy ${productName} online`);
  pushUniqueKeyword(keywords, seen, `${productName} supplier`);

  if (brandName) {
    pushUniqueKeyword(keywords, seen, brandName);
  }
  if (categoryLabel) {
    pushUniqueKeyword(keywords, seen, categoryLabel);
  }
  if (subcategoryLabel) {
    pushUniqueKeyword(keywords, seen, subcategoryLabel);
  }

  const rawTokens = productName
    .split(/[\s/|()[\],]+/)
    .map(token => token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').trim())
    .filter(token => token && !STOPWORDS.has(token.toLowerCase()));
  const searchTokens = rawTokens.filter(token => token.length >= 2);
  const numericTokens = rawTokens.filter(token => /\d/.test(token));
  const brandTokens = brandName
    ? brandName
      .split(/[\s/|()[\],]+/)
      .map(token => token.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '').trim())
      .filter(token => token.length >= 2 && !STOPWORDS.has(token.toLowerCase()))
    : [];

  // Brand + model number combinations (e.g. "MYK 335") are common search terms.
  for (const brandToken of brandTokens) {
    for (const numericToken of numericTokens) {
      if (keywords.length >= MAX_SEO_KEYWORDS - 1) break;
      if (brandToken.toLowerCase() === numericToken.toLowerCase()) continue;
      pushUniqueKeyword(keywords, seen, `${brandToken} ${numericToken}`);
    }
  }

  // Keep adjacent meaningful word pairs so "MYK 335" style search terms work.
  for (let index = 0; index < rawTokens.length - 1; index += 1) {
    if (keywords.length >= MAX_SEO_KEYWORDS - 1) break;
    const left = rawTokens[index];
    const right = rawTokens[index + 1];
    if (left.length < 2 || right.length < 2) continue;
    const combined = `${left} ${right}`;
    if (combined.length <= 48) {
      pushUniqueKeyword(keywords, seen, combined);
    }
  }

  for (const token of searchTokens) {
    if (keywords.length >= MAX_SEO_KEYWORDS - 1) break;
    pushUniqueKeyword(keywords, seen, token);
  }

  pushUniqueKeyword(keywords, seen, 'NS Stone Chemicals');

  return keywords.slice(0, MAX_SEO_KEYWORDS).join(', ');
};

/**
 * Resolve final SEO keywords on product creation or updates: preserve explicit
 * normalized keywords when provided, or auto-generate when empty.
 */
export const resolveProductSeoKeywords = ({
  seoKeywords,
  name,
  brand,
  categoryName,
  category,
  subcategory
} = {}) => {
  const normalized = normalizeSeoKeywords(seoKeywords);
  if (normalized) return normalized;
  return generateSeoKeywords({ name, brand, categoryName, category, subcategory });
};
