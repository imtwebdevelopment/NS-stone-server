import sharp from 'sharp';

const DATA_URI_REGEX = /^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i;

const createHttpError = (message, status = 400) => {
  const err = new Error(message);
  err.status = status;
  return err;
};

/**
 * Replace any existing file extension with .webp.
 */
export const toWebpFilename = (originalName, fallbackBase = 'image') => {
  const base = String(originalName || '').trim() || fallbackBase;
  const withoutExt = base.replace(/\.[^/.]+$/, '') || fallbackBase;
  return `${withoutExt}.webp`;
};

/**
 * Convert an image Buffer of any sharp-supported format (PNG, JPEG, GIF, AVIF, TIFF, SVG, WebP, etc.)
 * into a compressed WebP Buffer, resizing down proportionally if larger than maxDimension.
 */
export const convertBufferToWebP = async (
  buffer,
  { maxWidth = 1600, maxHeight = 1600, quality = 82 } = {}
) => {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw createHttpError('No image data provided', 400);
  }
  try {
    const { data, info } = await sharp(buffer, { limitInputPixels: 268402689 })
      .rotate()
      .resize({
        width: maxWidth,
        height: maxHeight,
        fit: 'inside',
        withoutEnlargement: true
      })
      .webp({ quality })
      .toBuffer({ resolveWithObject: true });

    return {
      buffer: data,
      mimeType: 'image/webp',
      size: data.length,
      width: info.width,
      height: info.height
    };
  } catch (err) {
    throw createHttpError(`Unsupported or invalid image file: ${err.message}`, 400);
  }
};

/**
 * Convert a base64 image data URI to a WebP data URI. Non-data-URI URLs and empty values pass through unchanged.
 */
export const convertDataUriToWebP = async (value, options) => {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = DATA_URI_REGEX.exec(trimmed);
  if (!match) return trimmed;

  const inputBuffer = Buffer.from(match[2], 'base64');
  const { buffer } = await convertBufferToWebP(inputBuffer, options);
  return `data:image/webp;base64,${buffer.toString('base64')}`;
};

/**
 * Convert a variant image object ({ data, contentType }) to WebP base64.
 */
export const convertVariantImageToWebP = async (imageObj, options) => {
  if (!imageObj) return imageObj;
  if (typeof imageObj === 'string') {
    return convertDataUriToWebP(imageObj, options);
  }
  if (typeof imageObj !== 'object' || !imageObj.data) return imageObj;

  const rawData = String(imageObj.data).trim();
  if (!rawData) return imageObj;

  const dataUriMatch = DATA_URI_REGEX.exec(rawData);
  const inputBuffer = Buffer.from(dataUriMatch ? dataUriMatch[2] : rawData, 'base64');
  const { buffer } = await convertBufferToWebP(inputBuffer, {
    maxWidth: 1200,
    maxHeight: 1200,
    quality: 82,
    ...options
  });

  return {
    ...imageObj,
    data: buffer.toString('base64'),
    contentType: 'image/webp'
  };
};
