// Midnight 2027 progress bars, Finder/list headers, disclosure triangles and
// grow boxes. Slicing rules and resource ids are in tools/theme-author/control-families.js:
//
//   progress      a sunk navy channel; the fill is champagne rising (gold
//                 rows under a pale lit row); indeterminate is confetti
//                 stripes (gold, pink, cyan) sliding over navy
//   list header   a navy rail with gold separators
//   disclosure    small navy arrowheads, hard-edged
//   grow box      the clock at midnight
import { Raster, sdTriangle, addProgress, addListHeaders, addDisclosures, addGrowBoxes } from '../../../tools/theme-author/index.js';
import { place } from './art.mjs';
import { C } from './palette.mjs';

const P = {
  active: {
    outline: '#000022', shade: '#000022', floor: '#000033', lip: '#003366',
    lit: '#ffffcc', gold: '#ffcc33', goldLo: '#cc9933', bronze: '#996600', pink: '#ff66cc', cyan: '#33ccff',
  },
  inactive: {
    outline: '#333366', shade: '#333366', floor: '#666699', lip: '#9999cc',
    lit: '#eeeeee', gold: '#cccccc', goldLo: '#aaaaaa', bronze: '#999999', pink: '#bbbbbb', cyan: '#aaaaaa',
  },
  header: {
    active: { lit: '#003366', face: '#000033', lo: '#000022', iron: '#cc9933', ironHi: '#ffcc33', text: '#ffffff' },
    inactive: { lit: '#9999cc', face: '#666699', lo: '#333366', iron: '#999999', ironHi: '#cccccc', text: '#eeeeee' },
  },
  disclosure: { normal: '#000033', pressed: '#cc9933', inactive: '#9999cc' },
};

// ── 1. Progress bar (CDEF 5; docs/spec/engine/progress.md) ──
// 20 rows: a 3px frame round 14 inner rows. The fill repeats an 8px champagne
// segment (tileFill); the track stretches one navy column.
const BAR = { width: 14, height: 20, corner: 3, inner: 14, cap: 3 };

function progressFrame(p) {
  const { width: W, height: H } = BAR;
  const r = new Raster(W, H).fillRect(1, 0, W - 2, H, p.outline).fillRect(0, 1, W, H - 2, p.outline);
  r.fillRect(1, 1, W - 2, H - 2, p.floor);
  r.hline(1, 1, W - 2, p.shade).vline(1, 1, H - 2, p.shade);    // sunk: shade on the top/left walls
  r.hline(2, H - 2, W - 3, p.lip).vline(W - 2, 2, H - 3, p.lip); // lit far lips
  return r;
}

/** Champagne segments: lit upper faces, foil reflection, shaded feet and dark separators. */
function progressFill(p) {
  const period = 8, w = 2 * BAR.cap + period, h = BAR.inner;
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x - BAR.cap) % period + period) % period;
    const rows = y < 2 ? p.lit : y < 5 ? p.gold : y < 8 ? p.lit : y < h - 2 ? p.gold : p.goldLo;
    r.set(x, y, u === 0 ? p.floor : u === 1 ? p.lit : u === period - 1 ? p.bronze : rows);
  }
  return r;
}

const progressTrack = (p) => new Raster(3, BAR.inner).fillRect(0, 0, 3, BAR.inner, p.floor).hline(0, 0, 3, p.shade);

// Indeterminate, step 0: confetti stripes (gold, pink, cyan) slanting across navy, period 16.
const PAT = 16;
function barberBase(p) {
  const r = new Raster(PAT, PAT);
  for (let y = 0; y < PAT; y++) for (let x = 0; x < PAT; x++) {
    const u = (x + y) % PAT;
    r.set(x, y, u < 3 ? p.gold : u >= 5 && u < 8 ? p.pink : u >= 10 && u < 13 ? p.cyan : p.floor);
  }
  return r;
}

// ── 2. List headers ──
// A navy rail: lit top row, a gold rule on the right edge (the column divider), shade below.
function header(h) {
  const r = new Raster(12, 12).fillRect(0, 0, 12, 12, h.face);
  r.hline(0, 0, 12, h.lit);
  r.vline(10, 0, 11, h.ironHi).vline(11, 0, 11, h.iron);
  r.hline(0, 11, 12, h.lo);
  r.set(5, 5, h.text);
  return r;
}

// ── 3. Disclosure triangles: no matte, so every edge is a hard pixel edge ──
function disclosure(angleDeg, color) {
  const S = 12, cx = 6, cy = 6;
  const tri = [[3.2, 0], [-3, -4.2], [-3, 4.2]];
  const th = (angleDeg * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  const rot = tri.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  const mid = (i) => (Math.min(...rot.map((p) => p[i])) + Math.max(...rot.map((p) => p[i]))) / 2;
  const [mx, my] = [mid(0), mid(1)];
  const pts = rot.map(([x, y]) => [cx + x - mx, cy + y - my]);
  return new Raster(S, S).paintCoverage(0, 0, S, S, (x, y) => sdTriangle(x, y, pts) <= 0, color);
}

// ── 4. Grow box: the clock at midnight on a navy square ──
function growBox(state) {
  const p = C[state];
  const r = new Raster(16, 16).fillRect(0, 0, 16, 16, p.outline).fillRect(1, 1, 14, 14, p.sky);
  return place(r, 'watch', 0, 0, state, [0, 4, 15, 16]);
}

export function build(add) {
  addProgress(add, {
    corner: BAR.corner, fillCap: BAR.cap, tileFill: true,
    frame: (state) => progressFrame(P[state]), fill: (state) => progressFill(P[state]),
    track: (state) => progressTrack(P[state]), indeterminate: (state) => barberBase(P[state]),
  });
  addListHeaders(add, (state) => header(P.header[state]));
  addDisclosures(add, (angle, tier) => disclosure(angle, P.disclosure[tier]));
  addGrowBoxes(add, growBox);
}
