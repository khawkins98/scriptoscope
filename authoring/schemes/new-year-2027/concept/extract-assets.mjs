// Recover Midnight's ornaments from the selected concept, pixel for pixel.
// The concept is pixel art on a 3.742px grid, so each art pixel is read once,
// at its centre: no scaling, redrawing or added detail. Each sprite then gets
// its own small median-cut palette. That removes JPEG noise, and a whole frame
// stays under a cicn's 256 colours without merging pink into gold.
//
// Convert the original JPEG losslessly first, e.g.
//   sips -s format png authoring/schemes/new-year-2027/concept/concept.jpg --out /tmp/concept.png
//   node authoring/schemes/new-year-2027/concept/extract-assets.mjs /tmp/concept.png [output directory]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '../../../../scripts/lib/png-decode.mjs';
import { encodePng } from '../../../../scripts/lib/png-encode.mjs';

const [, , source, out = 'authoring/schemes/new-year-2027/sprites/'] = process.argv;
if (!source) throw new Error('Usage: node authoring/schemes/new-year-2027/concept/extract-assets.mjs <concept converted to PNG> [output directory]');
const im = decodePng(readFileSync(source));
if (im.width !== 1200 || im.height !== 896) throw new Error(`Expected the original 1200×896 concept; received ${im.width}×${im.height}`);

// The grid: art pixel (0, 0) is the active window's top-left region; the
// window's own top edge is art row 12.
const PITCH = 3.742, X0 = 243.908, Y0 = 200.716;

/** One art pixel: the median of 16 samples round its centre (JPEG noise lives at the edges). */
function pixel(ax, ay) {
  const cx = X0 + (ax + 0.5) * PITCH, cy = Y0 + (ay + 0.5) * PITCH, samples = [[], [], []];
  for (let dy = -0.75; dy <= 0.75; dy += 0.5) for (let dx = -0.75; dx <= 0.75; dx += 0.5) {
    const i = (Math.round(cy + dy - 0.5) * im.width + Math.round(cx + dx - 0.5)) * 4;
    samples.forEach((s, k) => s.push(im.rgba[i + k]));
  }
  return samples.map((s) => s.sort((a, b) => a - b)[8]);
}

const light = ([r, g, b]) => 0.3 * r + 0.59 * g + 0.11 * b;
const warm = (c) => light(c) > 62 && (c[0] - c[2] > 24 || c[0] - c[1] > 34);
const gold = (c) => light(c) > 72 && c[0] - c[2] > 40;
const cyan = (c) => light(c) > 60 && c[1] - c[0] > 24;
const disc = (cx, cy, radius) => (x, y) => Math.hypot(x - cx, y - cy) <= radius;

/** Median-cut palette: split the box with the widest weighted channel until there are `size` boxes. */
function medianCut(colours, size) {
  const boxes = [colours];
  const spread = (box) => [0, 1, 2].map((k) => Math.max(...box.map((c) => c[k])) - Math.min(...box.map((c) => c[k])));
  while (boxes.length < size) {
    const scored = boxes.map((box, i) => { const s = spread(box), k = s.indexOf(Math.max(...s)); return { i, k, score: s[k] * Math.sqrt(box.length) }; });
    const { i, k, score } = scored.reduce((a, b) => (b.score > a.score ? b : a));
    if (!score) break;
    const [box] = boxes.splice(i, 1);
    box.sort((a, b) => a[k] - b[k]);
    boxes.push(box.slice(0, box.length >> 1), box.slice(box.length >> 1));
  }
  return boxes.map((box) => [0, 1, 2].map((k) => Math.round(box.reduce((n, c) => n + c[k], 0) / box.length)));
}
const nearest = (c, palette) => palette.reduce((best, q) => {
  const d = 2 * (c[0] - q[0]) ** 2 + 4 * (c[1] - q[1]) ** 2 + 3 * (c[2] - q[2]) ** 2;
  return d < best.d ? { d, q } : best;
}, { d: Infinity }).q;

// Each sprite: its box in art pixels and which of its pixels belong to it
// (x and y count from the box's corner), and its palette size.
const SPRITES = [
  { name: 'burst', colours: 56, box: [24, 0, 49, 51], keep: warm },
  { name: 'cyan-burst', colours: 16, box: [172, 15, 28, 20], keep: cyan },
  { name: 'year', colours: 20, box: [175, 34, 55, 18], keep: gold },
  { name: 'clock', colours: 20, box: [221, 151, 18, 19], keep: (c, x, y) => disc(8.5, 9, 9)(x, y) && y > 0 && y < 18 },
  { name: 'watch', colours: 20, box: [221, 84, 15, 20], keep: (c, x, y) => (disc(7, 12, 7.3)(x, y) && light(c) > (y > 17 ? 50 : 0)) || (y < 6 && x > 3 && x < 11 && light(c) > 70 && c[0] - c[2] > 24) },
];

mkdirSync(out, { recursive: true });
for (const { name, colours, box: [x0, y0, w, h], keep } of SPRITES) {
  const kept = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = pixel(x0 + x, y0 + y);
    if (keep(c, x, y)) kept.push({ i: (y * w + x) * 4, c });
  }
  const palette = medianCut(kept.map(({ c }) => c), colours), rgba = new Uint8Array(w * h * 4);
  for (const { i, c } of kept) rgba.set([...nearest(c, palette), 255], i);
  writeFileSync(join(out, `${name}.png`), encodePng(w, h, rgba));
  console.log(name, w, h, `${palette.length} colours`);
}
