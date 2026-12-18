import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildProductListCacheKey,
  getCachedImage,
  getCachedJson,
  invalidateCatalogCache,
  sendCachedImage,
  sendCachedJson,
  setCachedImage,
  setCachedJson
} from './catalogCache.js';

const createMockRes = () => {
  const headers = {};
  let statusCode = 200;
  let body = null;
  let ended = false;
  const res = {
    headers,
    get statusCode() { return statusCode; },
    get body() { return body; },
    get ended() { return ended; },
    setHeader(k, v) { headers[k.toLowerCase()] = v; return res; },
    status(code) { statusCode = code; return res; },
    send(payload) { body = payload; return res; },
    end() { ended = true; return res; },
    redirect(code, url) { statusCode = code; headers.location = url; return res; }
  };
  return res;
};

test('caches JSON with pre-compressed gzip and invalidates cleanly', () => {
  invalidateCatalogCache();
  const payload = { products: Array.from({ length: 40 }, (_, i) => ({ id: i, name: `Item ${i}` })) };
  setCachedJson('products:test', payload, 60_000);
  const hit = getCachedJson('products:test');
  assert.ok(hit);
  assert.ok(Buffer.isBuffer(hit.gzipBuffer));

  const resGzip = createMockRes();
  sendCachedJson({ headers: { 'accept-encoding': 'gzip' } }, resGzip, hit);
  assert.equal(resGzip.statusCode, 200);
  assert.equal(resGzip.headers['content-encoding'], 'gzip');
  assert.ok(resGzip.headers.etag);

  const res304 = createMockRes();
  sendCachedJson({ headers: { 'if-none-match': hit.etag } }, res304, hit);
  assert.equal(res304.statusCode, 304);
  assert.equal(res304.ended, true);

  invalidateCatalogCache();
  assert.equal(getCachedJson('products:test'), null);
});

test('caches image buffers and redirects and builds deterministic list keys', () => {
  invalidateCatalogCache();
  setCachedImage('product:1', { contentType: 'image/webp', buffer: Buffer.from('webpdata') });
  const imgEntry = getCachedImage('product:1');
  assert.ok(imgEntry);
  const imgRes = createMockRes();
  sendCachedImage({ headers: {} }, imgRes, imgEntry);
  assert.equal(imgRes.statusCode, 200);
  assert.equal(imgRes.headers['content-type'], 'image/webp');
  assert.equal(imgRes.body.toString(), 'webpdata');

  setCachedImage('product:2', { redirectUrl: '/api/categories/abc/image' });
  const redirRes = createMockRes();
  sendCachedImage({ headers: {} }, redirRes, getCachedImage('product:2'));
  assert.equal(redirRes.statusCode, 302);
  assert.equal(redirRes.headers.location, '/api/categories/abc/image');

  const k1 = buildProductListCacheKey({ limit: '50', fields: 'card' });
  const k2 = buildProductListCacheKey({ limit: '500', fields: 'summary' });
  assert.notEqual(k1, k2);
});
