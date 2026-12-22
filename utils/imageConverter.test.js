import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import {
  convertBufferToWebP,
  convertDataUriToWebP,
  convertVariantImageToWebP,
  toWebpFilename
} from './imageConverter.js';

const makePngBuffer = () =>
  sharp({
    create: {
      width: 64,
      height: 64,
      channels: 4,
      background: { r: 22, g: 163, b: 74, alpha: 1 }
    }
  })
    .png()
    .toBuffer();

const makeJpegBuffer = () =>
  sharp({
    create: {
      width: 80,
      height: 40,
      channels: 3,
      background: { r: 30, g: 41, b: 59 }
    }
  })
    .jpeg()
    .toBuffer();

test('converts PNG and JPEG buffers to WebP', async () => {
  const pngBuf = await makePngBuffer();
  const resPng = await convertBufferToWebP(pngBuf);
  assert.equal(resPng.mimeType, 'image/webp');
  assert.equal(resPng.buffer.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(resPng.buffer.subarray(8, 12).toString('ascii'), 'WEBP');

  const jpgBuf = await makeJpegBuffer();
  const resJpg = await convertBufferToWebP(jpgBuf);
  assert.equal(resJpg.mimeType, 'image/webp');
  assert.equal(resJpg.buffer.subarray(8, 12).toString('ascii'), 'WEBP');
});

test('converts base64 data URI and variant image objects to WebP and passes URLs through', async () => {
  const pngBuf = await makePngBuffer();
  const pngDataUri = `data:image/png;base64,${pngBuf.toString('base64')}`;

  const convertedUri = await convertDataUriToWebP(pngDataUri);
  assert.ok(convertedUri.startsWith('data:image/webp;base64,'));

  const passthroughUrl = await convertDataUriToWebP('/api/images/abc.webp');
  assert.equal(passthroughUrl, '/api/images/abc.webp');

  const convertedVariant = await convertVariantImageToWebP({
    data: pngBuf.toString('base64'),
    contentType: 'image/png'
  });
  assert.equal(convertedVariant.contentType, 'image/webp');
  const outBuf = Buffer.from(convertedVariant.data, 'base64');
  assert.equal(outBuf.subarray(8, 12).toString('ascii'), 'WEBP');
});

test('normalizes filenames to .webp and rejects invalid buffers', async () => {
  assert.equal(toWebpFilename('banner.PNG'), 'banner.webp');
  assert.equal(toWebpFilename('my.product.jpg'), 'my.product.webp');
  assert.equal(toWebpFilename('', 'brand'), 'brand.webp');

  await assert.rejects(
    () => convertBufferToWebP(Buffer.from('not-an-image')),
    err => err.status === 400
  );
});
