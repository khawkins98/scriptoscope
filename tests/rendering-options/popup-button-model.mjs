// Independent composer for docs/spec/engine/popup-button.md. Written from that contract and the
// shared face rules in qd-primitives.md, never from the runtime: it imports only the loader's
// resource decoders, and nothing from src/. Row IDs in comments are the contract's.
import { parseResourceFork } from '../../tools/theme-loader/resource-fork.js';
import { decodeCicn, readCicnIndexed } from '../../tools/theme-loader/decoders/cicn.js';
import { decodeCinf } from '../../tools/theme-loader/decoders/cinf.js';
import { decodePpat } from '../../tools/theme-loader/decoders/ppat.js';
import { macRgbToSrgb } from '../../tools/theme-loader/mac-gamma.js';

export const STATES = ['disabled', 'normal', 'pressed'];
export const IDS = {
  disabled: { text: -8208, arrow: -8205, glyph: -8199, onePiece: -8224 },
  normal: { text: -8207, arrow: -8204, glyph: -8198, onePiece: -8223 },
  pressed: { text: -8206, arrow: -8203, glyph: -8197, onePiece: -8222 },
};
/** The scheme leaves this input undefined, so no pixels can be expected. */
export class Unspecified extends Error {}

const display = rgb16 => macRgbToSrgb(rgb16.map(v => v >> 8));
/** Displayed colors of decoded pixels, whatever their mask. */
function colorsOf(rgba, width) {
  const colors = Array.from({ length: rgba.length / 4 }, (_, i) => macRgbToSrgb(rgba.subarray(i * 4, i * 4 + 3)));
  return (x, y) => colors[y * width + x];
}

/** Resources by type and signed ID. The first occurrence wins. */
export function readScheme(fork) {
  const entries = parseResourceFork(fork), first = (type, id) => entries.find(e => e.type === type && e.id === id)?.data;
  const cache = new Map();
  const once = (type, id, read) => {
    const key = `${type}:${id}`;
    if (!cache.has(key)) { const data = first(type, id); cache.set(key, data ? read(data) : null); }
    return cache.get(key);
  };
  return {
    cicn: id => once('cicn', id, data => {
      const { width, height, rgba, sampleKdefRgb16: raw } = decodeCicn(data, { retainKdefColorSampler: true });
      return { width, height, raw, stored: colorsOf(rgba, width), deep: readCicnIndexed(data).pmap.pixelSize > 1,
        opaque: (x, y) => rgba[(y * width + x) * 4 + 3] === 255 };
    }),
    cinf: id => once('cinf', id, decodeCinf),
    ppat: id => once('ppat', id, data => {
      const { width, height, rgba } = decodePpat(data);
      return { width, height, at: colorsOf(rgba, width) };
    }),
  };
}

/** The geometry this contract adds. Mutation checks replace single entries. */
export const RULES = {
  // Selection
  isSplit: (scheme, ids) => !!scheme.cicn(ids.text) && !!scheme.cinf(ids.text),                              // R1
  isOnePiece: icon => icon?.width === 30 && icon.height === 15,                                              // R2
  hasArrow: (scheme, ids) => !!scheme.cicn(ids.arrow) && !!scheme.cinf(ids.arrow),                           // R4
  // Split button
  order: ['arrow', 'text', 'glyph'],                                                                         // P1-P3
  arrow: W => [W - 22, W],                                                                                   // P1
  text: W => [0, W - 21],                                                                                    // P2
  glyph: (W, H, w, h) => [W - 22 + Math.floor((22 - w) / 2), Math.floor((H - h) / 2)],                       // P3
  origin: () => [0, 0],              // pattern coordinates start at the control's corner
  // One-piece button
  column: (x, W) => x < 4 ? x : x < W - 22 ? 3 : x < W - 19 ? x - (W - 22) + 8 : x < W - 4 ? 11 : x - (W - 4) + 26, // Q1-Q5
  row: (y, H) => y < 4 ? y : y < H - 4 ? 4 : y - (H - 4) + 11,                                                 // Q6-Q8
  arrowBlock: (W, H) => ({ x: 14, y: 5, w: 10, h: 6, left: W - 16, top: 5 + Math.floor((H - 15) / 2) }),       // Q9
  replace: true,                     // Q9: a clear arrow pixel clears the frame below it
};

/** Unlabelled pixels, `{ width, height, data }`, or null when R3 applies. */
export function composePopup(scheme, state, W, H, rules = RULES) {
  const ids = IDS[state], out = canvas(W, H);
  if (rules.isSplit(scheme, ids)) {
    const joined = !rules.hasArrow(scheme, ids);
    for (const part of rules.order) {
      if (part === 'arrow' && !joined) face(out, scheme, ids.arrow, ...rules.arrow(W), H, rules.origin(...rules.arrow(W)));
      if (part === 'text') { const at = joined ? [0, W] : rules.text(W); face(out, scheme, ids.text, ...at, H, rules.origin(...at)); }
      const glyph = part === 'glyph' && scheme.cicn(ids.glyph);                                              // R5
      if (glyph) {
        const [left, top] = rules.glyph(W, H, glyph.width, glyph.height);
        for (let y = 0; y < glyph.height; y++) for (let x = 0; x < glyph.width; x++) masked(out, left + x, top + y, glyph, x, y);
      }
    }
    return out;
  }
  const icon = scheme.cicn(ids.onePiece);
  if (!rules.isOnePiece(icon)) return null;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) masked(out, x, y, icon, rules.column(x, W), rules.row(y, H));
  const { x: sx, y: sy, w, h, left, top } = rules.arrowBlock(W, H);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (rules.replace) clear(out, left + x, top + y);
    masked(out, left + x, top + y, icon, sx + x, sy + y);
  }
  return out;
}

/** Label colors: the text section's samples, or the one-piece button's markers. A null ink means no label (F2). */
export function labelColors(scheme, state) {
  const ids = IDS[state];
  if (RULES.isSplit(scheme, ids)) {
    const icon = scheme.cicn(ids.text), { bgPixel, textPixel, embossPixel } = scheme.cinf(ids.text);
    const text = icon.raw(textPixel.x, textPixel.y);
    if (!text) return { ink: null, shadow: null };
    const background = sample(icon, bgPixel), emboss = sample(icon, embossPixel);
    const absent = !embossPixel.x && !embossPixel.y || emboss[0] === 0x1234 || String(emboss) === String(background);
    return { ink: display(text), shadow: absent ? null : display(emboss) };
  }
  const icon = scheme.cicn(ids.onePiece), marker = (x, y) => icon.opaque(x, y) ? icon.stored(x, y) : null;
  return { ink: marker(7, 7), shadow: marker(6, 7) };
}

// ── Shared control face, qd-primitives.md tables B, P and E ──────────────────
function face(out, scheme, id, left, right, height, [originX, originY]) {
  const icon = scheme.cicn(id), cinf = scheme.cinf(id), width = right - left;
  const { cornerSize: c, sideThickness: s, tileSides, patternAnchor: mode, bgPatternId } = cinf;
  // Body. R1 and R2 are an inset cross, R2 is skipped for equal insets.
  const fill = color => {
    const rects = [[c, s, width - 2 * c, height - 2 * s], ...(c === s ? [] : [[s, c, width - 2 * s, height - 2 * c]])];
    for (const [x0, y0, w, h] of rects) for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(out, left + x, y, color(left + x, y));
  };
  const background = display(sample(icon, cinf.bgPixel)), body = mode === 5 ? scheme.cicn(bgPatternId) : null;
  const pattern = mode === 5 ? null : scheme.ppat(bgPatternId);
  if (body) {                                                                  // B2, scaled by the documented policy
    const w = width - 2 * s, h = height - 2 * s;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const sx = Math.floor(x * body.width / w), sy = Math.floor(y * body.height / h);
      if (body.deep || body.opaque(sx, sy)) put(out, left + s + x, s + y, body.stored(sx, sy));               // I2 I3
    }
  } else if (pattern) {                                                        // B5, F1
    const [px, py] = { 1: [left, 0], 2: [right, 0], 3: [left, height], 4: [right, height] }[mode] ?? [originX, originY];
    fill((x, y) => pattern.at(mod(x - px, pattern.width), mod(y - py, pattern.height)));
  } else fill(() => background);                                               // B3 B6
  // Border. Corners take the cut size, bands start at the uncut corner.
  const cw = Math.min(c, icon.width), ch = Math.min(c, icon.height), sw = Math.min(s, icon.width), sh = Math.min(s, icon.height);
  const corner = (sx, sy, dx, dy) => {
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) masked(out, dx + x, dy + y, icon, sx + x, sy + y);
  };
  const band = (across, vertical, source, target) => {
    const run = (vertical ? height : width) - 2 * c, length = tileSides ? (vertical ? icon.height : icon.width) - 2 * c : 1;
    if (length <= 0) return;
    for (let k = 0; k < run; k++) for (let i = 0; i < across; i++) {
      const at = c + k % length, [x, y] = vertical ? [source + i, at] : [at, source + i];
      if (x >= icon.width || y >= icon.height) throw new Unspecified(`cicn ${id}: band outside the icon`);    // S5
      const [dx, dy] = vertical ? [target + i, c + k] : [left + c + k, target + i];
      // T1 and T2: a one-pixel source along a longer run paints the sampled color.
      if (length === 1 && run > 1) { if (icon.opaque(x, y)) put(out, dx, dy, display(sample(icon, { x, y }))); } else masked(out, dx, dy, icon, x, y);
    }
  };
  corner(0, 0, left, 0);
  corner(icon.width - cw, 0, right - cw, 0);
  band(sh, false, 0, 0);
  corner(0, icon.height - ch, left, height - ch);
  corner(icon.width - cw, icon.height - ch, right - cw, height - ch);
  band(sh, false, icon.height - sh, height - sh);
  band(sw, true, 0, left);
  band(sw, true, icon.width - sw, right - sw);
}

const mod = (a, n) => (a % n + n) % n;
function sample(icon, { x, y }) {
  const rgb16 = icon.raw(x, y);
  if (!rgb16) throw new Unspecified(`color sample outside the icon at ${x},${y}`);                             // S5
  return rgb16;
}
export const canvas = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
export function put({ width, height, data }, x, y, rgb) {
  if (x >= 0 && y >= 0 && x < width && y < height) data.set([...rgb, 255], (y * width + x) * 4);
}
function clear({ width, data }, x, y) { data.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4); }
function masked(out, dx, dy, icon, sx, sy) { if (icon.opaque(sx, sy)) put(out, dx, dy, icon.stored(sx, sy)); }

/** Differing pixels: a count and the first few. A clear pixel's stored color does not matter. */
export function difference(actual, expected) {
  if (!actual || !expected) return actual === expected ? null : `${actual && 'a buffer'} instead of ${expected && 'a buffer'}`;
  if (actual.width !== expected.width || actual.height !== expected.height)
    return `${actual.width}x${actual.height} instead of ${expected.width}x${expected.height}`;
  const show = (data, i) => data[i + 3] ? data.slice(i, i + 4).join() : 'clear';
  const { width, height } = expected, a = actual.data, b = expected.data;
  let count = 0; const first = [];
  for (let i = 0; i < width * height * 4; i += 4) {
    if (a[i + 3] === b[i + 3] && (!b[i + 3] || a[i] === b[i] && a[i + 1] === b[i + 1] && a[i + 2] === b[i + 2])) continue;
    if (++count <= 4) first.push(`(${i / 4 % width},${Math.floor(i / 4 / width)}) ${show(a, i)} not ${show(b, i)}`);
  }
  return count ? `${count} pixels: ${first.join('; ')}` : null;
}
