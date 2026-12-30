// Whole-raster transforms and hidden-sample helpers the control families share.
import { Raster } from './raster.js';

/** Swap x and y (horizontal art → vertical art). Hidden swatches survive. */
export function transpose(src) {
  const out = new Raster(src.height, src.width);
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) {
    const s = (y * src.width + x) * 4, d = (x * out.width + y) * 4;
    out.rgba.set(src.rgba.subarray(s, s + 4), d);
  }
  return out;
}

/** Mirror top↔bottom. */
export function flipY(src) {
  const out = new Raster(src.width, src.height), row = src.width * 4;
  for (let y = 0; y < src.height; y++) out.rgba.set(src.rgba.subarray(y * row, (y + 1) * row), (src.height - 1 - y) * row);
  return out;
}

/** Roll a pattern `dx` pixels right, wrapping (indeterminate progress steps). */
export function rolled(src, dx) {
  const r = new Raster(src.width, src.height);
  for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) r.set(x, y, src.get(((x - dx) % src.width + src.width) % src.width, y));
  return r;
}

/** First transparent pixel in column `x` from row 1 down: a safe home for a hidden swatch. */
export function hiddenPixel(r, x = 0) {
  for (let y = 1; y < r.height; y++) if (!r.get(x, y)) return { x, y };
  throw new Error(`hiddenPixel: no transparent pixel in column ${x} for a hidden swatch`);
}

/**
 * Split a cinf face drawn at 2c × 2c open by two middle rows and columns.
 * The engine copies the c × c corners and fills the middle with one colour, so
 * the new pixels are never drawn: `sampleFace` puts the hidden samples there.
 */
export function openFace(art, c) {
  const W = art.width + 2, H = art.height + 2;
  const from = (v) => (v < c ? v : v < c + 2 ? c - 1 : v - 2);
  const r = new Raster(W, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (from(y) * art.width + from(x)) * 4;
    r.rgba.set(art.rgba.subarray(i, i + 4), (y * W + x) * 4);
  }
  return r;
}

/** Fill and text samples in an opened face's middle; `faceCinf` (control-families.js) points at them. */
export function sampleFace(r, c, fill, text) {
  return r.set(c, c, fill).set(c + 1, c, text).set(c, c + 1, fill).set(c + 1, c + 1, fill);
}

/**
 * A raster addressed in bar coordinates: u across the bar (0 = the side facing
 * the content), v along it, so one painter serves both orientations.
 */
export function barRaster(horizontal, cross, along) {
  const r = horizontal ? new Raster(along, cross) : new Raster(cross, along);
  const box = (u, v, w, h) => (horizontal ? [v, u, h, w] : [u, v, w, h]);
  const b = {
    r,
    fill(u, v, w, h, c) { r.fillRect(...box(u, v, w, h), c); return b; },
    dot(u, v, c) { if (horizontal) r.set(v, u, c); else r.set(u, v, c); return b; },
    round(u, v, w, h, rad, c) { r.fillRoundRect(...box(u, v, w, h), rad, c); return b; },
    /** Pixel art in (u, v): rows[j][i] is the pixel at u0 + i, v0 + j. */
    sprite(u0, v0, rows, c) { rows.forEach((row, j) => [...row].forEach((ch, i) => { if (ch === '#') b.dot(u0 + i, v0 + j, c); })); return b; },
  };
  return b;
}

/** Signed distance to a triangle (negative inside). */
export function sdTriangle(px, py, [a, b, c]) {
  const edge = (p0, p1) => {
    const ex = p1[0] - p0[0], ey = p1[1] - p0[1], vx = px - p0[0], vy = py - p0[1];
    const t = Math.max(0, Math.min(1, (vx * ex + vy * ey) / (ex * ex + ey * ey)));
    const dx = vx - ex * t, dy = vy - ey * t;
    return { d: dx * dx + dy * dy, s: ex * vy - ey * vx };
  };
  const es = [edge(a, b), edge(b, c), edge(c, a)];
  const d = Math.sqrt(Math.min(...es.map((e) => e.d)));
  const inside = es.every((e) => e.s >= 0) || es.every((e) => e.s <= 0);
  return inside ? -d : d;
}
