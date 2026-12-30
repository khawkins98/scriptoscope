// Bonn — progress bars, Finder/list headers, disclosure triangles and grow boxes.
// Slicing rules and resource ids are in tools/theme-author/control-families.js.
// The art: a sandstone channel filled with the Rhine, a barge moving along it
// for the indeterminate bar, sandstone list headers with mortar separators, and
// a mooring bollard for the grow box.
//
// Not shipped: placards (no corpus scheme authors one and no id is known,
// docs/spec/scheme-factory-vs-corpus.md) and the utility-window grow boxes
// -14317/-14313 (corroborated only on corner-sprite schemes).
import {
  Raster, sdTriangle, addProgress, addListHeaders, addDisclosures, addGrowBoxes, roundRectMask, paintBevel,
} from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active;

// Family colours, Bonn.
const P = {
  active: {
    outline: A.outline, troughShade: A.stoneLo, trough: A.stone, troughLit: A.stoneHi,
    water: A.water, waterLo: A.waterLo, foam: A.foam, barge: A.sky, bargeLit: A.lamp,
  },
  inactive: {
    outline: '#999999', troughShade: '#cccccc', trough: '#dddddd', troughLit: '#eeeeee',
    water: '#aaaaaa', waterLo: '#999999', foam: '#dddddd', barge: '#777777', bargeLit: '#cccccc',
  },
  header: {
    active: { highlight: A.stoneHi, bg: A.stone, divider: A.mortar, bottom: A.stoneLo, text: A.outline },
    inactive: { highlight: '#ffffff', bg: '#eeeeee', divider: '#cccccc', bottom: '#dddddd', text: '#999999' },
  },
  disclosure: { normal: A.sky, pressed: A.mortar, inactive: '#bbbbbb' },
  grow: {
    active: { edge: A.outline, face: A.stone, hi: A.stoneHi, lo: A.stoneLo, rope: A.mortar },
    inactive: { edge: '#999999', face: '#eeeeee', hi: '#ffffff', lo: '#dddddd', rope: null },
  },
  matte: C.body,
};

// ── 1. Progress bar ──
// 14 rows: a 3px frame round 8 inner rows. Equal corner and side keep the frame
// bands and the inner rect seamless. The fill stretches ONE middle column.
const BAR = { width: 8, height: 14, corner: 3, inner: 8, cap: 3 };

function progressFrame(p) {
  const { width: W, height: H, corner } = BAR;
  // A sunk sandstone channel: shade on the top and left inside the outline, lit at the bottom and right.
  return paintBevel(new Raster(W, H), 0, 0, W, H, roundRectMask(W, H, corner), { outline: p.outline, hi: p.troughShade, lo: p.troughLit, face: p.trough });
}

// Fill: the Rhine, square-ended so it meets the channel flush. Rows only (the
// middle column is stretched): a foam line on the river, then the deep band.
function progressFill(p) {
  const w = 2 * BAR.cap + 1, h = BAR.inner;
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) r.hline(0, y, w, y === 1 ? p.foam : y < 5 ? p.water : p.waterLo);
  return r;
}

const progressTrack = (p) => new Raster(3, BAR.inner).fillRect(0, 0, 3, BAR.inner, p.trough);

// Slice cinf: byte 0 cap width, byte 2 = 0 → single middle column (SLICE5), byte 3 = 0 → tile from the start.

// Indeterminate, step 0: a barge on the Rhine. The tile is 32×8 (power-of-two
// sides), so each step moves the barge 4px right.
const PAT = 32;
const BARGE = [
  '......bb....',
  '.....bLLb...',
  'bbbbbbbbbbbb',
  '.bbbLbbLbbb.',
  '..bbbbbbbb..',
];

function bargeBase(p) {
  const r = new Raster(PAT, 8);
  for (let y = 0; y < 8; y++) r.hline(0, y, PAT, y < 6 ? p.water : p.waterLo);
  for (const x of [18, 26]) r.hline(x, 6, 3, p.water);
  r.hline(20, 3, 4, p.foam);
  r.sprite(3, 1, BARGE, { b: p.barge, L: p.bargeLit });
  r.hline(1, 5, 2, p.foam);                    // the wake
  return r;
}

// ── 2. Finder / list headers ──
function header(h) {
  const r = new Raster(12, 12).fillRect(0, 0, 12, 12, h.bg);
  r.hline(0, 0, 11, h.highlight);  // lit top row
  r.vline(11, 0, 11, h.divider);   // right edge = mortar column divider in list headers
  r.hline(0, 11, 12, h.bottom);    // shade row under the header
  r.set(5, 5, h.text);
  return r;
}

// ── 3. Disclosure triangles ──
function disclosure(angleDeg, color) {
  const S = 12, cx = 6, cy = 6, round = 0.7;
  // Right-pointing, centred on its bounding box so every rotation stays put;
  // shrunk by `round` and re-grown by it for softly rounded corners.
  const tri = [[3.1 - round * 1.6, 0], [-3.1 + round, -4 + round * 1.4], [-3.1 + round, 4 - round * 1.4]];
  const th = (angleDeg * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  const rot = tri.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  // Centre each frame on its own bounding box (grown by `round`), so the
  // in-between frames don't drift towards a corner while rotating.
  const mid = (i) => (Math.min(...rot.map((p) => p[i])) + Math.max(...rot.map((p) => p[i]))) / 2;
  const [mx, my] = [mid(0), mid(1)];
  const pts = rot.map(([x, y]) => [cx + x - mx, cy + y - my]);
  return new Raster(S, S).paintCoverage(0, 0, S, S, (x, y) => sdTriangle(x, y, pts) <= round, color, { matte: P.matte });
}

// ── 4. Grow box ──
function growBox(g) {
  // A sandstone corner block with a bollard: the frame's grow-box corner, small.
  const r = new Raster(16, 16).fillRect(0, 0, 16, 16, g.face);
  r.hline(0, 0, 16, g.edge).vline(0, 0, 16, g.edge).hline(1, 1, 15, g.hi).vline(1, 1, 15, g.hi);
  const B = ['.oooooo.', 'oLssssDo', 'oDDDDDDo', '.oLssDo.', g.rope ? 'rrrrrrrr' : '.oLssDo.', '.oLssDo.', 'oLssssDo', 'oooooooo'];
  r.sprite(5, 5, B, { o: g.edge, L: g.hi, s: g.face, D: g.lo, r: g.rope ?? g.face });
  return r;
}

export function build(add) {
  addProgress(add, {
    corner: BAR.corner, fillCap: BAR.cap,
    frame: (state) => progressFrame(P[state]), fill: (state) => progressFill(P[state]),
    track: (state) => progressTrack(P[state]), indeterminate: (state) => bargeBase(P[state]),
  });
  addListHeaders(add, (state) => header(P.header[state]));
  addDisclosures(add, (angle, tier) => disclosure(angle, P.disclosure[tier]));
  addGrowBoxes(add, (state) => growBox(P.grow[state]));
}
