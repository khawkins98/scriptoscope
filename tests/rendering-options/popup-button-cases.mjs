// Inputs for the closed pop-up button checks: authored resource forks, the shipped schemes and a
// font whose glyphs are whole pixels. Expectations come from popup-button-model.mjs or literals.
import { readFileSync } from 'node:fs';
import { forkOf } from '../resource-provenance/fixtures.mjs';
import { indexedCicn, indexedPattern } from './owned-control-fixture.mjs';
import { encodeCinf } from '../../tools/theme-author/index.js';
import { enumerateForks, selectFork } from '../control-availability/source.mjs';
import { parseResourceFork } from '../../tools/theme-loader/resource-fork.js';
import { decodeCinf } from '../../tools/theme-loader/decoders/cinf.js';
import { macRgbToSrgb } from '../../tools/theme-loader/mac-gamma.js';
import { IDS, STATES } from './popup-button-model.mjs';

export { forkOf };
const ROOT = new URL('../../', import.meta.url);
const point = ([x, y]) => ({ x, y });

// ── Resources ────────────────────────────────────────────────────────────────
/** Rows of [r, g, b, a] from a function of x and y. A clear pixel keeps its stored color. */
export const art = (width, height, paint) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => paint(x, y)));
/** Every pixel has its own color, up to the 256 an icon can hold. `hole(x, y)` clears the mask. */
export const unique = (width, height, tag, hole = () => false) => art(width, height, (x, y) =>
  [x * 8 + 6, y % Math.floor(256 / width) * 9 + 6, tag, hole(x, y) ? 0 : 255]);
export const flat = (width, height, rgb) => art(width, height, () => [...rgb, 255]);
export const cicn = (id, rows, { name = '', colors } = {}) => {
  const data = indexedCicn(rows);
  if (colors) editColors(data, rows, colors);
  return { type: 'cicn', id, name, data };
};
/** `colors(entries)` edits the 16-bit color table: `[{ value, rgb16 }]`. */
function editColors(data, rows, colors) {
  const table = 82 + Math.ceil(rows[0].length / 16) * 4 * rows.length, view = new DataView(data.buffer), n = view.getUint16(table + 6) + 1;
  const at = i => table + 8 + i * 8, entries = Array.from({ length: n }, (_, i) => ({ value: i, rgb16: [2, 4, 6].map(o => view.getUint16(at(i) + o)) }));
  colors(entries);
  entries.forEach(({ value, rgb16 }, i) => [value, ...rgb16].forEach((v, k) => view.setUint16(at(i) + k * 2, v)));
}
export const cinf = (id, { c, s, tile = 0, mode = 0, body = 0, bg = [0, 0], text = [0, 0], emboss = [0, 0] }) => ({ type: 'cinf', id,
  data: encodeCinf({ cornerSize: c, sideThickness: s, tileSides: tile, patternAnchor: mode, bgPatternId: body, bgPixel: point(bg), textPixel: point(text), embossPixel: point(emboss) }) });
export const ppat = (id, rows) => ({ type: 'ppat', id, data: indexedPattern(rows) });

const everyState = make => STATES.flatMap(state => make(IDS[state], state));

// ── Split buttons ────────────────────────────────────────────────────────────
const last = width => x => x === width - 1;
const PATTERN = 900, WIDE = 901, BODY = 902, MISSING = 903;
// Neither tile repeats within itself, and no phase below maps one onto itself.
const patterns = [ppat(PATTERN, unique(16, 8, 201)), ppat(WIDE, unique(8, 16, 222))];
/** One state's artwork: [icon rows, geometry] for both sections, and the glyph's rows. */
const split = (state, text, arrow, glyph) => {
  const ids = IDS[state];
  return [cicn(ids.text, text[0], text[2]), cinf(ids.text, text[1]), cicn(ids.arrow, arrow[0], arrow[2]), cinf(ids.arrow, arrow[1]), cicn(ids.glyph, glyph)];
};
const holes = (x, y) => (x * 2 + y * 3) % 5 === 0;
// The last text column is clear in most cases, so the arrow section's first column shows through.
export const SPLIT = {
  'solid bodies, single and repeated edges': [
    ...split('disabled', [unique(13, 11, 20, last(13)), { c: 3, s: 2, bg: [6, 5] }], [unique(11, 13, 40), { c: 2, s: 3, tile: 1, bg: [5, 6] }], unique(9, 12, 60, holes)),
    ...split('normal', [unique(14, 12, 21), { c: 4, s: 2, tile: 1, bg: [7, 5] }], [unique(12, 10, 41), { c: 3, s: 1, bg: [4, 6] }], unique(10, 11, 61, holes)),
    ...split('pressed', [unique(13, 13, 22, (x, y) => x === 12 && y % 2), { c: 2, s: 5, bg: [6, 6] }], [unique(13, 12, 42, (x, y) => x === 0 && y % 3 === 0), { c: 5, s: 4, tile: 1, bg: [8, 7] }], unique(13, 13, 62, holes)),
  ],
  'patterns from the control and from the near corners': [
    ...split('disabled', [unique(13, 11, 23, last(13)), { c: 3, s: 2, mode: 0, body: PATTERN }], [unique(11, 13, 43), { c: 2, s: 1, mode: 0, body: WIDE }], unique(11, 12, 63, holes)),
    ...split('normal', [unique(14, 12, 24, last(14)), { c: 2, s: 2, tile: 1, mode: 1, body: PATTERN }], [unique(12, 10, 44), { c: 1, s: 1, mode: 1, body: PATTERN }], unique(12, 11, 64, holes)),
    ...split('pressed', [unique(13, 13, 25), { c: 2, s: 1, mode: 2, body: WIDE }], [unique(13, 12, 45), { c: 2, s: 2, tile: 1, mode: 2, body: PATTERN }], unique(9, 9, 65, holes)),
    ...patterns,
  ],
  'patterns from the far corners and from an unlisted mode, glyphs larger than their space': [
    ...split('disabled', [unique(13, 11, 26, last(13)), { c: 3, s: 2, mode: 3, body: PATTERN }], [unique(11, 13, 46), { c: 2, s: 1, mode: 3, body: WIDE }], unique(23, 25, 66, holes)),
    ...split('normal', [unique(14, 12, 27, last(14)), { c: 2, s: 2, tile: 1, mode: 4, body: WIDE }], [unique(12, 10, 47), { c: 1, s: 1, mode: 4, body: PATTERN }], unique(24, 24, 67, holes)),
    ...split('pressed', [unique(13, 13, 28), { c: 2, s: 1, mode: 9, body: PATTERN }], [unique(13, 12, 48), { c: 2, s: 2, tile: 1, mode: 9, body: PATTERN }], unique(1, 1, 68)),
    ...patterns,
  ],
  'missing bodies and raw color samples': [
    // The background comes from a clear pixel. No resource has the requested ID.
    ...split('disabled', [unique(13, 11, 29, (x, y) => x === 12 || x === 6 && y === 5), { c: 3, s: 2, mode: 2, body: MISSING, bg: [6, 5] }], [unique(11, 13, 49), { c: 2, s: 3, body: MISSING, bg: [5, 6] }], unique(9, 12, 69, holes)),
    ...split('normal', [unique(14, 12, 30, last(14)), { c: 4, s: 2, mode: 5, body: MISSING, bg: [7, 5] }], [unique(12, 10, 50, holes), { c: 3, s: 1, mode: 5, body: MISSING, bg: [5, 5] }], unique(10, 11, 70, holes)),
    // The first and last table entries trade values: samples and one-pixel edges follow the kDEF's
    // own table search, whole icon copies follow QuickDraw's.
    ...split('pressed', [art(13, 13, (x, y) => y === 0 ? [240, 20, 60, 255] : [x * 8 + 6, y * 9 + 6, 31, 255]), { c: 3, s: 1, bg: [2, 0] }, { colors: swapEnds }],
      [art(13, 12, (x, y) => y === 11 ? [20, 60, 240, 255] : [x * 8 + 6, y * 9 + 6, 51, 255]), { c: 2, s: 2, bg: [12, 11] }, { colors: swapEnds }], unique(9, 9, 71, holes)),
  ],
  // Disabled has no arrow section, normal has one without its record, pressed has neither section nor glyph.
  'a text section that covers the whole control': [
    cicn(IDS.disabled.text, unique(13, 11, 32, last(13))), cinf(IDS.disabled.text, { c: 3, s: 2, mode: 2, body: PATTERN }), cicn(IDS.disabled.glyph, unique(9, 12, 72, holes)),
    ...split('normal', [unique(14, 12, 33), { c: 4, s: 2, tile: 1, mode: 4, body: WIDE }], [unique(12, 10, 53), { c: 3, s: 1 }], unique(10, 11, 73, holes)).toSpliced(3, 1),
    cicn(IDS.pressed.text, unique(13, 13, 34)), cinf(IDS.pressed.text, { c: 2, s: 1, mode: 0, body: PATTERN }),
    ...patterns,
  ],
};
function swapEnds(entries) { [entries[0].value, entries.at(-1).value] = [entries.at(-1).value, entries[0].value]; }
export const SPLIT_SIZES = [[56, 20], [57, 21], [83, 15], [144, 16], [121, 33]];
/** Bodies that are icons of exactly the inset size at 56 x 20: 35 x 20 inset by 2, and 22 x 20 by 3. Mode 5
 * copies their stored pixels, including those under a clear mask. */
export const ICON_BODY = [...everyState((ids, state) => split(state, [unique(13, 11, 35, last(13)), { c: 3, s: 2, mode: 5, body: BODY, bg: [6, 5] }],
  [unique(11, 13, 55), { c: 2, s: 3, mode: 5, body: BODY + 1, bg: [5, 6] }], unique(9, 12, 75, holes))),
cicn(BODY, unique(31, 16, 90, holes)), cicn(BODY + 1, unique(16, 14, 91, holes))];

// ── One-piece buttons ────────────────────────────────────────────────────────
export const INK = [250, 3, 5], SHADOW = [3, 250, 5];
const marked = paint => art(30, 15, (x, y) => y === 7 && x === 7 ? [...INK, 255] : y === 7 && x === 6 ? [...SHADOW, 255] : paint(x, y));
// An icon holds 256 colors and has 450 pixels. `normal` tells every column apart and `pressed`
// every row, and together they give each source pixel its own pair of colors.
export const ONE_PIECE = [
  cicn(IDS.disabled.onePiece, marked((x, y) => [x * 8 + 4, y % 8 * 28 + 10, 77, holes(x, y) ? 0 : 255])),
  cicn(IDS.normal.onePiece, marked((x, y) => [x * 8 + 4, y % 8 * 28 + 10, 88, 255])),
  cicn(IDS.pressed.onePiece, marked((x, y) => [x % 16 * 15 + 8, y * 16 + 8, 99, 255])),
];
export const ONE_PIECE_SIZES = [[56, 15], [57, 16], [144, 20], [91, 21], [301, 64], [56, 19]];

// ── Shipped schemes ──────────────────────────────────────────────────────────
/** `[slug, resource fork]` for the 18 shipped schemes and the Reference scheme. */
export async function corpus() {
  const { sources } = JSON.parse(readFileSync(new URL('tests/control-availability/source-choices.json', ROOT)));
  const forks = [];
  for (const choice of sources) {
    const bytes = new Uint8Array(readFileSync(new URL(choice.path, ROOT)));
    forks.push([choice.slug, selectFork(bytes, await enumerateForks(bytes, choice.format), choice).bytes]);
  }
  return [...forks, ['reference', new Uint8Array(readFileSync(new URL('authoring/schemes/scriptoscope/scheme.rsrc', ROOT)))]];
}
/** Only the resources a pop-up button can draw from. Encoding a whole scheme as images takes seconds. */
export function popupResources(fork) {
  const entries = parseResourceFork(fork), ids = new Set(STATES.flatMap(state => Object.values(IDS[state])));
  const bodies = new Set(entries.filter(e => e.type === 'cinf' && ids.has(e.id)).map(e => decodeCinf(e.data).bgPatternId));
  return entries.filter(({ type, id }) => type === 'cinf' ? ids.has(id) : type === 'cicn' ? ids.has(id) || bodies.has(id) : type === 'ppat' && bodies.has(id));
}

/** A shipped scheme without its closed pop-up buttons, for checks of the push button face behind a select. */
export async function withoutPopup(slug) {
  const ids = new Set(STATES.flatMap(state => Object.values(IDS[state]))), [, fork] = (await corpus()).find(([name]) => name === slug);
  return forkOf(parseResourceFork(fork).filter(({ type, id }) => !(type === 'cicn' && ids.has(id))));
}

// ── Flat artwork, one color for each piece ───────────────────────────────────
const ROLES = ['text', 'arrow', 'glyph', 'onePiece'];
const stored = (state, role, base) => [STATES.indexOf(state) * 80 + 40, ROLES.indexOf(role) * 60 + 30, base ? 220 : 20];
/** What a display color was painted from, such as `normal text` or `base pressed glyph`. */
export const paintedFrom = new Map([false, true].flatMap(base => STATES.flatMap(state => ROLES.map(role =>
  [String(macRgbToSrgb(stored(state, role, base))), `${base ? 'base ' : ''}${state} ${role}`]))));
/** One state's flat pieces. A section is `true`, or `'bare'` without its record. `onePiece` may be a size. */
export function pieces(state, { text, arrow, glyph, onePiece }, { base = false, name = () => '' } = {}) {
  const ids = IDS[state], icon = (role, w, h) => cicn(ids[role], flat(w, h, stored(state, role, base)), { name: name(state, role) });
  const section = (role, use) => use ? [icon(role, 9, 9), ...(use === 'bare' ? [] : [cinf(ids[role], { c: 2, s: 1, bg: [4, 4] })])] : [];
  return [...section('text', text), ...section('arrow', arrow), ...(glyph ? [icon('glyph', 10, 10)] : []), ...(onePiece ? [icon('onePiece', ...(onePiece === true ? [30, 15] : onePiece))] : [])];
}

// ── Label colors ─────────────────────────────────────────────────────────────
const wide = rgb => rgb.map(v => v * 257);
/** Flat sections whose three samples sit where nothing is painted from. The text sample is a clear
 * pixel, and the arrow section has other colors. `colors` are the text section's 16-bit samples. */
export function labelled(state, { bg = wide([200, 180, 40]), text = wide([20, 60, 140]), emboss = wide([240, 90, 200]), textAt = [5, 4], embossAt = [6, 4] } = {}) {
  const ids = IDS[state], at = { bg: [4, 4], text: textAt, emboss: embossAt };
  const spots = [[1, 1, 1], [2, 2, 2], [3, 3, 3]]; // replaced by the 16-bit samples
  const rows = art(9, 9, (x, y) => [...(y === 4 && x > 3 && x < 7 ? spots[x - 4] : [90, 120, 60]), y === 4 && x === 5 ? 0 : 255]);
  const colors = entries => [bg, text, emboss].forEach((rgb16, i) => { entries.find(e => e.rgb16[0] === spots[i][0] * 257).rgb16 = rgb16; });
  return [cicn(ids.text, rows, { colors }), cinf(ids.text, { c: 2, s: 1, ...at }),
    cicn(ids.arrow, art(9, 9, (x, y) => [x * 20 + 30, y * 20 + 30, 150, 255])), cinf(ids.arrow, { c: 2, s: 1, bg: [4, 4], text: [5, 5], emboss: [6, 6] }), cicn(ids.glyph, unique(9, 9, 74, holes))];
}
/** A one-piece button. A cleared marker still stores its color. */
export const markers = (state, { ink = true, shadow = true } = {}) => [cicn(IDS[state].onePiece, art(30, 15, (x, y) =>
  y === 7 && x === 7 ? [...INK, ink ? 255 : 0] : y === 7 && x === 6 ? [...SHADOW, shadow ? 255 : 0] : [x * 8 + 4, y % 8 * 28 + 10, 77, 255]))];
export { wide };
