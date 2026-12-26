import { onAssetUrlReleased } from '../tools/theme-loader/assetLifecycle.js';
import { PixelBuffer } from './pixelBuffer.js';

const MAX_EXTERNAL_CACHE = 512;
const cache = new Map<string, Promise<PixelBuffer>>();
let externalCount = 0;

function deleteCacheEntry(url: string): void {
  if (cache.delete(url) && !url.startsWith('blob:')) externalCount--;
}

// A pending decode may still finish for its caller, but it must not keep a
// disposed theme alive in this shared cache. Completion never reinserts it.
onAssetUrlReleased((url) => { deleteCacheEntry(url); });

async function loadImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

/** Size-only consumers must also work when cross-origin pixels are unreadable. */
export async function rasterDimensions(url: string): Promise<{ width: number; height: number }> {
  const image = await loadImage(url);
  return { width: image.naturalWidth, height: image.naturalHeight };
}

/**
 * Load a cicn PNG into a PixelBuffer. Canvas is used ONLY to decode the
 * source image into raw RGBA — all compositing happens in PixelBuffer.
 * Results are cached per URL.
 */
export function loadCicnBuffer(url: string): Promise<PixelBuffer> {
  const hit = cache.get(url);
  if (hit) {
    if (!url.startsWith('blob:')) {
      cache.delete(url);
      cache.set(url, hit);
    }
    return hit;
  }
  const p = (async () => {
    const img = await loadImage(url);
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('loadCicnBuffer: no 2d context');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0);
    const id = ctx.getImageData(0, 0, w, h);
    return new PixelBuffer(w, h, id.data);
  })().catch((error: unknown) => {
    if (cache.get(url) === p) deleteCacheEntry(url);
    throw error;
  });
  if (!url.startsWith('blob:')) {
    while (externalCount >= MAX_EXTERNAL_CACHE) {
      let evicted = false;
      for (const key of cache.keys()) {
        if (!key.startsWith('blob:')) { deleteCacheEntry(key); evicted = true; break; }
      }
      if (!evicted) break;
    }
    externalCount++;
  }
  cache.set(url, p);
  return p;
}
