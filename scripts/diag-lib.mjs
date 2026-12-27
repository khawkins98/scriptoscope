// Shared helpers for the headless diagnostic tools (render + audit):
// PNG codec wrappers, cicn→PixelBuffer loading, and window-type resolution.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PixelBuffer } from '../dist/scriptoscope.js';
import { decodePng as decodePngBytes } from './lib/png-decode.mjs';
export { encodePng } from './lib/png-encode.mjs';

/** Decode an 8-bit PNG → {width,height,rgba} with a Uint8ClampedArray view. */
export function decodePng(buf) {
  const { width, height, rgba } = decodePngBytes(buf);
  return { width, height, rgba: new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength) };
}

/** Load a theme's cicn PNG (relative path from theme.json) into a PixelBuffer. */
export function loadCicn(themeDir, asset) {
  const { width, height, rgba } = decodePng(readFileSync(resolve(themeDir, asset)));
  return new PixelBuffer(width, height, rgba);
}

/** Resolve a window type by key, else the document window, else the first with
 *  a renderable active chrome + top recipe. Returns {key, wt} or null. */
export function resolveWindow(manifest, key) {
  const wts = manifest.windowTypes || {};
  if (key) return wts[key] ? { key, wt: wts[key] } : null;
  if (wts['document-window']?.chrome?.active) return { key: 'document-window', wt: wts['document-window'] };
  const e = Object.entries(wts).find(([, w]) => w.edges?.top?.length && w.chrome?.active);
  return e ? { key: e[0], wt: e[1] } : null;
}
