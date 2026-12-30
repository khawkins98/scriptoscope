// Castle progress bars, Finder/list headers, disclosure triangles and grow
// boxes. Slicing rules and resource ids are in tools/theme-author/control-families.js:
//
//   progress      a sunk channel of dark stone; the fill is the banner
//                 unrolling (red cloth under a gold top row); indeterminate is
//                 gold fringe sliding along red cloth
//   list header   an oak rail with iron separators
//   disclosure    small oak-brown arrowheads, hard-edged
//   grow box      a little portcullis in a stone frame
import { Raster, sdTriangle, addProgress, addListHeaders, addDisclosures, addGrowBoxes } from '../../../tools/theme-author/index.js';

const P = {
  active: {
    outline: '#333333', shade: '#555555', floor: '#666666', lip: '#999999',
    cloth: '#990000', clothLo: '#660000', gold: '#ffcc33', goldLo: '#cc9900',
  },
  inactive: {
    outline: '#999999', shade: '#aaaaaa', floor: '#bbbbbb', lip: '#dddddd',
    cloth: '#999999', clothLo: '#888888', gold: '#cccccc', goldLo: '#bbbbbb',
  },
  header: {
    active: { lit: '#cc9966', face: '#996633', lo: '#663300', iron: '#333333', ironHi: '#666666', text: '#ffffcc' },
    inactive: { lit: '#ffcc99', face: '#cc9966', lo: '#996633', iron: '#999999', ironHi: '#bbbbbb', text: '#663300' },
  },
  disclosure: { normal: '#663300', pressed: '#990000', inactive: '#aaaaaa' },
};

// ── 1. Progress bar (CDEF 5; docs/spec/engine/progress.md) ──
// 14 rows: a 3px frame round 8 inner rows. The fill stretches ONE middle column.
const BAR = { width: 8, height: 14, corner: 3, inner: 8, cap: 3 };

function progressFrame(p) {
  const { width: W, height: H } = BAR;
  const r = new Raster(W, H).fillRect(1, 0, W - 2, H, p.outline).fillRect(0, 1, W, H - 2, p.outline);
  r.fillRect(1, 1, W - 2, H - 2, p.floor);
  r.hline(1, 1, W - 2, p.shade).vline(1, 1, H - 2, p.shade);    // sunk: shade on the top/left walls
  r.hline(2, H - 2, W - 3, p.lip).vline(W - 2, 2, H - 3, p.lip); // lit far lips
  return r;
}

/** The fill: red cloth, a gold top row (the fringe), a dark hem at the leading edge. */
function progressFill(p) {
  const w = 2 * BAR.cap + 1, h = BAR.inner;
  const r = new Raster(w, h).fillRect(0, 0, w, h, p.cloth);
  r.hline(0, 0, w, p.gold).hline(0, 1, w, p.goldLo).hline(0, h - 1, w, p.clothLo);
  r.vline(w - 1, 0, h, p.clothLo).set(w - 1, 0, p.goldLo);
  return r;
}

const progressTrack = (p) => new Raster(3, BAR.inner).fillRect(0, 0, 3, BAR.inner, p.floor).hline(0, 0, 3, p.shade);

// Indeterminate, step 0: gold fringe teeth slanting across red cloth, period 16.
const PAT = 16;
function barberBase(p) {
  const r = new Raster(PAT, PAT);
  for (let y = 0; y < PAT; y++) for (let x = 0; x < PAT; x++) {
    const u = (x + y) % PAT;
    r.set(x, y, u < 5 ? p.gold : u === 5 ? p.goldLo : y % 8 === 7 ? p.clothLo : p.cloth);
  }
  return r;
}

// ── 2. List headers ──
// An oak rail: lit top row, an iron strap on the right edge (the column
// divider), shade below.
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

// ── 4. Grow box: a portcullis in a stone frame ──
const PORTCULLIS = [
  'oooooooooooooooo',
  'oLLLLLLLLLLLLLLo',
  'oLmmmmmmmmmmmmso',
  'oLmimmimmimmimso',
  'oLmimmimmimmimso',
  'oLiiiiiiiiiiiiso',
  'oLmimmimmimmimso',
  'oLmimmimmimmimso',
  'oLiiiiiiiiiiiiso',
  'oLmimmimmimmimso',
  'oLmimmimmimmimso',
  'oLiiiiiiiiiiiiso',
  'oLmimmimmimmimso',
  'oLsisssisssissso',
  'osssssssssssssso',
  'oooooooooooooooo',
];
function growBox(state) {
  const a = state === 'active';
  return new Raster(16, 16).sprite(0, 0, PORTCULLIS, {
    o: a ? '#333333' : '#999999', L: a ? '#cccccc' : '#dddddd', s: a ? '#777777' : '#bbbbbb',
    m: a ? '#333333' : '#cccccc', i: a ? '#999999' : '#bbbbbb',
  });
}

export function build(add) {
  addProgress(add, {
    corner: BAR.corner, fillCap: BAR.cap,
    frame: (state) => progressFrame(P[state]), fill: (state) => progressFill(P[state]),
    track: (state) => progressTrack(P[state]), indeterminate: (state) => barberBase(P[state]),
  });
  addListHeaders(add, (state) => header(P.header[state]));
  addDisclosures(add, (angle, tier) => disclosure(angle, P.disclosure[tier]));
  addGrowBoxes(add, growBox);
}
