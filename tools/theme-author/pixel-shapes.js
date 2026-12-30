// Whole-pixel shapes for controls: a rounded rectangle or disc as a hard mask
// (no blended edges, docs/authoring-visual-design.md §2.2), painted as a 1px
// outline, a lit ring on the top and left, a shaded ring on the bottom and
// right, and a flat face. Light from the upper left. The bevel-button and
// popup pieces below are those shapes cut the way control-families.js slices
// them, so a scheme only has to choose colours and a corner radius.
import { Raster } from './raster.js';
import { hiddenPixel } from './raster-ops.js';

/** Corner cuts for radius R: how many pixels each of the first rows loses (R 4 → [2, 1]). */
function cornerCuts(R) {
  const out = [];
  for (let row = 0; row < R; row++) {
    const dy = R - row - 0.5;
    const c = Math.round(R - Math.sqrt(Math.max(0, R * R - dy * dy)));
    if (c <= 0) break;
    out.push(c);
  }
  return out;
}

/** Mask of a w×h rounded rectangle with corner radius R; `corners` picks which are rounded. */
export function roundRectMask(w, h, R, corners = 'tl tr bl br') {
  const c = cornerCuts(R);
  return (x, y) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const top = y < c.length, bottom = h - 1 - y < c.length;
    const left = x < Math.max(0, ...c), right = w - 1 - x < Math.max(0, ...c);
    if (top && left && corners.includes('tl') && x < c[y]) return false;
    if (top && right && corners.includes('tr') && w - 1 - x < c[y]) return false;
    if (bottom && left && corners.includes('bl') && x < c[h - 1 - y]) return false;
    if (bottom && right && corners.includes('br') && w - 1 - x < c[h - 1 - y]) return false;
    return true;
  };
}

/** Mask of a disc of diameter d (pixel-centre test). */
export function discMask(d) {
  const r = d / 2;
  return (x, y) => (x + 0.5 - r) ** 2 + (y + 0.5 - r) ** 2 <= r * r + 0.3;
}

/**
 * Paint `mask` (in local coordinates, w×h) at (x0, y0): outline on the edge
 * ring, `hi` on the next ring where it faces up or left, `lo` where it faces
 * down or right, `face` inside. Any colour may be null to skip that ring
 * (it then takes the next one's colour).
 */
export function paintBevel(r, x0, y0, w, h, mask, { outline, hi, lo, face }) {
  const edge = (x, y) => mask(x, y) && !(mask(x - 1, y) && mask(x + 1, y) && mask(x, y - 1) && mask(x, y + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!mask(x, y)) continue;
    let c = face;
    if (edge(x, y)) c = outline ?? face;
    else if (hi && (edge(x, y - 1) || edge(x - 1, y))) c = hi;
    else if (lo && (edge(x, y + 1) || edge(x + 1, y))) c = lo;
    r.set(x0 + x, y0 + y, c);
  }
  return r;
}

/**
 * One bevel-button face for addBevelButtons.
 * @param {number} size
 * @param {{ outline: string, hi: string|null, lo: string|null, face: string, text: string }} look
 * @param {number} [radius]  at least 2: the label colour hides in a cut corner
 */
export function bevelButtonFace(size, look, radius = 3) {
  const art = paintBevel(new Raster(size, size), 0, 0, size, size, roundRectMask(size, size, radius), look);
  const text = hiddenPixel(art);
  return { art: art.swatch(text.x, text.y, look.text), text };
}

/**
 * One popup-button piece for addPopupButtons: 16 rows, the plate on rows 2–13.
 * The text piece runs off its right side and the arrow piece off its left, so
 * the two join without a seam.
 * @param {'text'|'arrow'|'both'} part
 * @param {{ outline: string, hi: string|null, lo: string|null, face: string, text: string, glyph: string }} look
 */
export function popupPlate(part, width, look, radius = 4) {
  const h = 16, top = 2, rows = 12, off = 6; // off: how far an open end runs off the piece
  const x0 = part === 'arrow' ? -off : 2, w = (part === 'text' ? width + off : width - 2) - x0;
  const full = paintBevel(new Raster(w, rows), 0, 0, w, rows, roundRectMask(w, rows, radius), look);
  const r = new Raster(width, h);
  for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) { const c = full.get(x, y); if (c) r.set(x + x0, y + top, c); }
  return r.swatch(part === 'arrow' ? width - 1 : 0, 8, part === 'text' ? look.text : look.glyph);
}

/** The popup glyph: up and down arrowheads on whole pixels, 5px wide (3px in the small size), centred. */
export function popupArrows(width, height, ink) {
  const r = new Raster(width, height), n = width >= 11 ? 3 : 2;
  const cx = Math.floor(width / 2), cy = Math.floor(height / 2);
  for (let i = 0; i < n; i++) {
    r.fillRect(cx - i, cy - n + i - 1, 2 * i + 1, 1, ink);          // up: tip first
    r.fillRect(cx - (n - 1 - i), cy + 1 + i, 2 * (n - 1 - i) + 1, 1, ink);
  }
  return r;
}
