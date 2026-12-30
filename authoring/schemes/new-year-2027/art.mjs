// Midnight 2027's ornaments. The bursts, the year, the corner clock and the
// pocket watch are the concept's own pixels (concept/extract-assets.mjs →
// sprites/*.png, one image pixel per art pixel): place them, never scale or
// redraw them. The widget discs, twinkles and confetti are drawn here in the
// same foil.
import { readFileSync } from 'node:fs';
import { Raster } from '../../../tools/theme-author/index.js';
import { decodePng } from '../../../scripts/lib/png-decode.mjs';
import { C } from './palette.mjs';

const hex = (rgb) => `#${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

const SPRITES = Object.fromEntries(['burst', 'cyan-burst', 'year', 'clock', 'watch'].map((name) => {
  const image = decodePng(readFileSync(new URL(`./sprites/${name}.png`, import.meta.url)));
  for (let i = 3; i < image.rgba.length; i += 4) if (image.rgba[i] !== 0 && image.rgba[i] !== 255) throw new Error(`${name}: sprites need a hard mask`);
  return [name, image];
}));
export const spriteSize = (name) => ({ w: SPRITES[name].width, h: SPRITES[name].height });

/** Inactive windows show the same pixels in silver: luminance only, lifted toward the slate. */
const silver = ([r, g, b]) => { const v = 96 + 0.55 * (0.3 * r + 0.59 * g + 0.11 * b); return [v, v, v + 6]; };
/** Pressed: the foil a step darker. */
const pressedFoil = ([r, g, b]) => [r * 0.85, g * 0.78, b * 0.6];

/**
 * Place a sprite with its top-left at (x, y).
 * @param {'active'|'inactive'|'pressed'} state
 * @param {[number, number, number, number]} [crop]  x, y, w, h inside the sprite
 */
export function place(r, name, x, y, state = 'active', crop) {
  const { width, height, rgba } = SPRITES[name];
  const [cx, cy, w, h] = crop ?? [0, 0, width, height];
  for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) {
    const i = ((cy + dy) * width + cx + dx) * 4;
    if (!rgba[i + 3]) continue;
    const rgb = [...rgba.subarray(i, i + 3)];
    r.set(x + dx, y + dy, hex(state === 'inactive' ? silver(rgb) : state === 'pressed' ? pressedFoil(rgb) : rgb));
  }
  return r;
}

// ── Title-bar discs ───────────────────────────────────────────────────────

export const WIDGET = 15;
const RING = [
  '.....#####.....',
  '...##.....##...',
  '..#.........#..',
  '.#...........#.',
  '.#...........#.',
  '#.............#',
  '#.............#',
  '#.............#',
  '#.............#',
  '#.............#',
  '.#...........#.',
  '.#...........#.',
  '..#.........#..',
  '...##.....##...',
  '.....#####.....',
];
const GLYPHS = {
  close: ['#.....#', '##...##', '.##.##.', '..###..', '.##.##.', '##...##', '#.....#'],
  zoom: ['#######', '#.....#', '#.....#', '#.....#', '#.....#', '#.....#', '#######'],
  collapse: ['.......', '.......', '.......', '#######', '.......', '.......', '.......'],
};
const inRing = (x, y) => { const row = RING[y]; return x >= row.indexOf('#') && x <= row.lastIndexOf('#'); };

/** A foil ring round the night sky with a foil glyph; pressed fills it with foil. */
export function disc(r, b, role, state, pressed = false) {
  const p = C[state];
  // Foil catches the light at the top and darkens toward the bottom.
  const foil = (y) => p.foil[Math.min(p.foil.length - 1, Math.floor((y / WIDGET) * p.foil.length))];
  for (let y = 0; y < WIDGET; y++) for (let x = 0; x < WIDGET; x++) {
    if (RING[y][x] === '#') r.set(b.x + x, b.y + y, foil(y));
    else if (inRing(x, y)) r.set(b.x + x, b.y + y, pressed ? p.gold : p.disc);
  }
  GLYPHS[role].forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '#') r.set(b.x + 4 + x, b.y + 4 + y, pressed ? p.sky : foil(y + 4));
  }));
  return r;
}

// ── Sky ──────────────────────────────────────────────────────────────────

/** The concept's four-point star: a bright centre, dimmer arms. */
export function twinkle(r, x, y, p) {
  return r.set(x, y, p.spark).set(x - 1, y, p.starHi).set(x + 1, y, p.starHi).set(x, y - 1, p.star).set(x, y + 1, p.star);
}

/** A confetti fleck: two bright pixels on the diagonal and a dimmer tail. */
export function fleck(r, x, y, dir, hi, lo) {
  return r.set(x, y, hi).set(x + dir, y - 1, hi).set(x + 2 * dir, y - 1, lo);
}

/** The scheme's icon: the burst over the night, in a dark rounded square. */
export function schemeIcon(size) {
  const p = C.active, r = new Raster(size, size), big = size >= 32;
  r.fillRect(1, 0, size - 2, size, p.outline).fillRect(0, 1, size, size - 2, p.outline);
  r.fillRect(1, 1, size - 2, size - 2, p.sky);
  // The middle of the burst; the small icon keeps every other ray pixel's neighbourhood by cropping closer.
  const n = size - 2, { w, h } = spriteSize('burst');
  place(r, 'burst', 1, 1, 'active', [Math.floor((w - n) / 2), Math.floor((h - n) / 2), n, n]);
  if (big) r.hline(1, size - 2, size - 2, p.goldLo);
  return r;
}
