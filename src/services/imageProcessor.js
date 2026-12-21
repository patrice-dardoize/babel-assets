import { DEFAULT_CONFIG } from '../config.js';

/**
 * Convert a human-readable label into a clean URL/API-safe slug.
 */
export function slugify(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/**
 * Format byte counts into human-readable strings (e.g. 245.3 KB, 1.4 MB).
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Convert a Blob to a base64 string (without data URL prefix).
 */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to encode image blob as base64'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Resize an ImageBitmap to exact targetWidth x targetHeight (center-cropped cover) and encode as WebP.
 */
async function renderWebpVariant(bitmap, targetWidth, targetHeight, quality, allowUpscale = true) {
  const srcW = bitmap.width;
  const srcH = bitmap.height;
  const width = allowUpscale ? targetWidth : Math.min(targetWidth, srcW);
  const height = targetHeight
    ? Math.max(1, Math.round((targetHeight / targetWidth) * width))
    : Math.max(1, Math.round((srcH / srcW) * width));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is not available');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Center-crop (cover) to preserve exact target aspect ratio (e.g. 16:9) without distortion
  const srcAspect = srcW / srcH;
  const dstAspect = width / height;
  let sx = 0;
  let sy = 0;
  let sw = srcW;
  let sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
    sx = (srcW - sw) / 2;
  } else if (srcAspect < dstAspect) {
    sh = srcW / dstAspect;
    sy = (srcH - sh) / 2;
  }
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, width, height);

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Browser failed to encode WebP'))),
      'image/webp',
      quality
    );
  });

  const base64 = await blobToBase64(blob);
  const previewUrl = URL.createObjectURL(blob);

  return {
    width,
    height,
    format: 'webp',
    sizeBytes: blob.size,
    blob,
    base64,
    previewUrl
  };
}

/**
 * Generate all configured WebP dimension variants (4k, fullhd, thumbnail) from an input File.
 */
export async function generateWebpVariants(file, { allowUpscale = true } = {}) {
  const bitmap = await createImageBitmap(file);
  try {
    const source = {
      width: bitmap.width,
      height: bitmap.height,
      sizeBytes: file.size,
      name: file.name
    };

    const variants = {};
    for (const dim of DEFAULT_CONFIG.dimensions) {
      variants[dim.key] = await renderWebpVariant(
        bitmap,
        dim.width,
        dim.height,
        dim.quality,
        allowUpscale
      );
    }

    return { source, variants };
  } finally {
    bitmap.close();
  }
}

/**
 * Release object URLs created for generated previews.
 */
export function revokeVariantPreviews(variants) {
  if (!variants) return;
  Object.values(variants).forEach((v) => {
    if (v?.previewUrl) {
      try { URL.revokeObjectURL(v.previewUrl); } catch { /* ignore */ }
    }
  });
}
