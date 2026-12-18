import crypto from 'crypto';
import zlib from 'zlib';

const DEFAULT_JSON_TTL_MS = 120_000;
const DEFAULT_IMAGE_TTL_MS = 600_000;
const MAX_JSON_ENTRIES = 120;
const MAX_IMAGE_ENTRIES = 200;

const jsonCache = new Map();
const imageCache = new Map();

const trimOldest = (map, maxSize) => {
  while (map.size > maxSize) {
    const oldestKey = map.keys().next().value;
    if (oldestKey === undefined) break;
    map.delete(oldestKey);
  }
};

const computeEtag = buffer =>
  `"${crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 20)}"`;

/**
 * Retrieve a cached JSON response entry if present and unexpired.
 */
export const getCachedJson = key => {
  const entry = jsonCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    jsonCache.delete(key);
    return null;
  }
  return entry;
};

/**
 * Serialize, pre-compress, and cache a public JSON payload.
 */
export const setCachedJson = (key, data, ttlMs = DEFAULT_JSON_TTL_MS) => {
  const rawBuffer = Buffer.from(JSON.stringify(data), 'utf8');
  const gzipBuffer = rawBuffer.length >= 1024 ? zlib.gzipSync(rawBuffer) : null;
  const entry = {
    rawBuffer,
    gzipBuffer,
    etag: computeEtag(rawBuffer),
    expiresAt: Date.now() + ttlMs
  };
  jsonCache.set(key, entry);
  trimOldest(jsonCache, MAX_JSON_ENTRIES);
  return entry;
};

/**
 * Send a cached JSON entry using ETag validation and pre-compressed gzip when accepted.
 */
export const sendCachedJson = (
  req,
  res,
  entry,
  cacheControl = 'public, max-age=60, stale-while-revalidate=300'
) => {
  res.setHeader('ETag', entry.etag);
  res.setHeader('Cache-Control', cacheControl);
  res.setHeader('Vary', 'Accept-Encoding');

  if (req?.headers?.['if-none-match'] === entry.etag) {
    return res.status(304).end();
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  const acceptEncoding = String(req?.headers?.['accept-encoding'] || '');
  if (entry.gzipBuffer && acceptEncoding.includes('gzip')) {
    res.setHeader('Content-Encoding', 'gzip');
    return res.send(entry.gzipBuffer);
  }
  return res.send(entry.rawBuffer);
};

/**
 * Retrieve a cached decoded image entry or redirect record if unexpired.
 */
export const getCachedImage = key => {
  const entry = imageCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    imageCache.delete(key);
    return null;
  }
  return entry;
};

/**
 * Cache a binary image buffer or redirect target for fast repeated serving.
 */
export const setCachedImage = (key, payload, ttlMs = DEFAULT_IMAGE_TTL_MS) => {
  const entry = {
    ...payload,
    etag: payload.buffer ? computeEtag(payload.buffer) : null,
    expiresAt: Date.now() + ttlMs
  };
  imageCache.set(key, entry);
  trimOldest(imageCache, MAX_IMAGE_ENTRIES);
  return entry;
};

/**
 * Send a cached image response with ETag and browser Cache-Control headers.
 */
export const sendCachedImage = (req, res, entry) => {
  if (entry.redirectUrl) {
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
    return res.redirect(302, entry.redirectUrl);
  }
  res.setHeader('Content-Type', entry.contentType);
  res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  if (entry.etag) {
    res.setHeader('ETag', entry.etag);
    if (req?.headers?.['if-none-match'] === entry.etag) {
      return res.status(304).end();
    }
  }
  return res.send(entry.buffer);
};

/**
 * Clear all cached catalog JSON and image entries after any catalog or stock mutation.
 */
export const invalidateCatalogCache = () => {
  jsonCache.clear();
  imageCache.clear();
};

/**
 * Build a deterministic cache key for public product listing queries.
 */
export const buildProductListCacheKey = query => {
  const keys = [
    'search',
    'category',
    'brand',
    'minPrice',
    'maxPrice',
    'inStock',
    'activeOnly',
    'isFeatured',
    'isBestSeller',
    'variantFilters',
    'sort',
    'fields',
    'page',
    'limit'
  ];
  const normalized = keys.map(k => `${k}=${query?.[k] ?? ''}`).join('&');
  return `products:list:${normalized}`;
};
