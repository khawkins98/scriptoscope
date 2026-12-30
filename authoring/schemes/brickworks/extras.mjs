// Brickworks extra control families: progress bar (+ indeterminate steps),
// sliders, tabs, list headers, disclosure triangles, the grow box, bevel
// buttons and popup pieces.
// Slicing rules and resource ids are in tools/theme-author/control-families.js.
// Flat colours, whole pixels.
//
//   progress  a grey channel filled with a row of green 1×1 bricks: the fill's
//             middle tiles (tileFill), so every
//             8px brick and its seam repeat. Indeterminate: green and yellow
//             bricks walking along the channel.
//   sliders   a grey plate track; the thumb is a yellow round stud (the
//             title-bar widget's disc) or a stud with a point.
//   tabs      1×2 bricks with a stud standing on each top corner: the front
//             tab yellow, rear tabs grey.
//   headers   Finder list headers: white tiles with a grey seam.
//   disclosure triangles in the outline brown, red when pressed.
//   grow box  the grey wheel (classic only: the web draws the frame's own wheel).
//   bevel buttons smooth white tiles, yellow when on.
//   popups    a yellow tile with a red arrow (classic only).
import {
  Raster, addProgress, addSliders, SLIDER_THUMB, addTabs, TAB_SIZES, addListHeaders, addDisclosures,
  addGrowBoxes, addBevelButtons, addPopupButtons, bevelButtonFace, popupPlate, popupArrows,
} from '../../../tools/theme-author/index.js';
import { BRICK, BODY, OUTLINE, INK } from './palette.mjs';
import { DISC, WHEEL } from './sprites.mjs';

const R = BRICK.red, Y = BRICK.yellow, GR = BRICK.green;
const QUIET_GREEN = { hi: '#99cc99', base: '#669966', lo: '#336633' };

// ── 1. Progress bar (14 rows; frame c = s = 3; inner 8 rows) ──────────────
const BAR = { width: 8, height: 14, corner: 3, inner: 8, brick: 8 };
const LOOK = {
  active: { outline: OUTLINE, sunk: '#999999', channel: '#cccccc', fill: GR, seam: GR.deep, walk: [GR, Y] },
  inactive: { outline: '#999999', sunk: '#cccccc', channel: '#eeeeee', fill: QUIET_GREEN, seam: '#336633', walk: [QUIET_GREEN, { hi: '#ffffcc', base: '#cccc66', lo: '#999966' }] },
};

function progressFrame(p) {
  const { width: W, height: H } = BAR;
  const r = new Raster(W, H).fillRect(0, 0, W, H, p.channel);
  r.hline(1, 1, W - 2, p.sunk).vline(1, 1, H - 2, p.sunk);
  r.strokeRect(0, 0, W, H, p.outline);
  for (const [x, y] of [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]]) r.set(x, y, null);
  return r;
}

/** One brick row, 8 rows tall: a lit top row, a shaded bottom row and right column, a dark seam. */
function brickRow(r, x0, w, b, seam) {
  r.fillRect(x0, 0, w - 1, BAR.inner, b.base).hline(x0, 0, w - 1, b.hi).hline(x0, BAR.inner - 1, w - 1, b.lo).vline(x0 + w - 2, 1, BAR.inner - 1, b.lo);
  return r.vline(x0 + w - 1, 0, BAR.inner, seam);
}

// The fill: 1px cap | one 8px brick (tiled) | 1px cap.
function progressFill(p) {
  const r = new Raster(BAR.brick + 2, BAR.inner);
  r.vline(0, 0, BAR.inner, p.seam);
  brickRow(r, 1, BAR.brick, p.fill, p.seam);
  return r.vline(BAR.brick + 1, 0, BAR.inner, p.seam);
}
const progressTrack = (p) => new Raster(3, BAR.inner).fillRect(0, 0, 3, BAR.inner, p.channel);

// Indeterminate, step 0: green and yellow bricks (period 16) that walk along the channel.
const PAT = 16;
function walkers(p) {
  const row = new Raster(PAT, BAR.inner);
  brickRow(row, 0, 8, p.walk[0], p.seam);
  brickRow(row, 8, 8, p.walk[1], p.seam);
  const r = new Raster(PAT, PAT);
  for (let y = 0; y < PAT; y++) for (let x = 0; x < PAT; x++) r.set(x, y, row.get(x, y % BAR.inner));
  return r;
}

// ── 2. Sliders ───────────────────────────────────────────────────────────────
// Each thumb is a hard-edged sprite, so its mask is exactly its silhouette.
const SLIDER = { k: 2, trackH: 5, thumbW: SLIDER_THUMB.width, cell: SLIDER_THUMB.cell };
const TRACK = {
  inactive: { edge: '#999999', hi: '#eeeeee', base: '#eeeeee', lo: '#cccccc' },
  normal: { edge: OUTLINE, hi: '#cccccc', base: '#999999', lo: '#666666' },
  pressed: { edge: OUTLINE, hi: '#999999', base: '#666666', lo: '#666666' },
};
const KNOB = {
  inactive: { o: '#999999', h: '#ffffff', b: '#eeeeee', l: '#cccccc' },
  normal: { o: OUTLINE, h: Y.hi, b: Y.base, l: Y.lo },
  pressed: { o: OUTLINE, h: Y.lo, b: Y.lo, l: Y.base },
};
// A stud with a point, pointing down into the tick band.
const POINTER = [...DISC.slice(0, 9),
  '.obbbbbbbblo.',
  '..obbbbbblo..',
  '...obbbblo...',
  '....obblo....',
  '.....olo.....',
  '......o......',
  '.............'];

function trackArt(t) {
  const { k, trackH } = SLIDER, w = 2 * k + 1;
  const r = new Raster(w, trackH).fillRect(0, 0, w, trackH, t.base);
  r.hline(0, 1, w, t.hi).hline(0, trackH - 2, w, t.lo);
  r.hline(0, 0, w, t.edge).hline(0, trackH - 1, w, t.edge).vline(0, 0, trackH, t.edge).vline(w - 1, 0, trackH, t.edge);
  return r.set(0, 0, null).set(w - 1, 0, null).set(0, trackH - 1, null).set(w - 1, trackH - 1, null);
}

function thumbCell(kind, cell) {
  const { thumbW: w, cell: h } = SLIDER;
  const out = new Raster(w, h);
  const art = kind === 'round' ? DISC : POINTER, y = kind === 'round' ? 1 : 0;
  if (cell === 3) return out.sprite(1, y, art.map((row) => row.replace(/[hbl]/g, '.')), { o: Y.lo });
  const tier = ['inactive', 'normal', 'pressed'][cell];
  return out.sprite(1, y, art, KNOB[tier]);
}

// ── 3. Tabs ──────────────────────────────────────────────────────────────────
// Only the side columns are copied whole, so the studs live there (one per top
// corner), each column is 1px wider than usual, and the face between is flat
// and sampled below the lit row. Bottoms stay open (the tab rests on the pane).
const TAB_LAYOUT = TAB_SIZES.map((size) => ({ ...size, c: size.c + 1, bgY: size.s + 2 }));
const STUD_ROWS = 4;
const TAB_STUD = ['.oooo.', 'ohhhho', 'ohbbbo', 'ohbblo'];

function tabFace(size, look) {
  const { c } = size, w = 2 * c + 1, h = look.front ? size.front : size.rear;
  const top = STUD_ROWS;
  const r = new Raster(w, h).fillRect(0, top, w, h - top, look.base);
  r.hline(1, top + 1, w - 2, look.hi).vline(w - 2, top + 1, h - top - 1, look.lo);
  r.hline(0, top, w, look.edge).vline(0, top, h - top, look.edge).vline(w - 1, top, h - top, look.edge);
  r.set(0, top, null).set(w - 1, top, null);
  for (const sx of [1, w - 7]) r.sprite(sx, 0, TAB_STUD, { o: look.edge, h: look.hi, b: look.base, l: look.lo });
  // Hidden label colour on the first transparent pixel in column 0.
  let ty = 0;
  while (r.get(0, ty)) ty++;
  r.swatch(0, ty, look.text);
  return { art: r, text: { x: 0, y: ty } };
}

/** Tab looks by tier; the front tab is the selected one. */
const tabLooks = (front) => ({
  inactive: { hi: '#ffffff', base: '#eeeeee', lo: '#cccccc', edge: '#999999', text: '#999999' },
  normal: front ? { hi: Y.hi, base: Y.base, lo: Y.lo, edge: OUTLINE, text: INK } : { hi: '#eeeeee', base: '#cccccc', lo: '#999999', edge: OUTLINE, text: INK },
  pressed: front ? { hi: Y.base, base: Y.lo, lo: Y.deep, edge: OUTLINE, text: INK } : { hi: '#cccccc', base: '#999999', lo: '#666666', edge: OUTLINE, text: INK },
});

function tabPane(state) {
  const [edge, text] = state === 'active' ? [OUTLINE, INK] : ['#999999', '#999999'];
  return new Raster(13, 13).fillRect(0, 0, 13, 13, BODY).strokeRect(0, 0, 13, 13, edge).set(6, 6, text);
}

// ── 4. Finder list headers ──
function header(h) {
  const r = new Raster(12, 12).fillRect(0, 0, 12, 12, h.bg);
  r.hline(0, 0, 11, h.hi).vline(11, 0, 11, h.divider).hline(0, 11, 12, h.bottom);
  r.set(5, 5, h.text);
  return r;
}

// ── 5. Disclosure triangles ──
// The resting and open triangles are hand-placed; the three in-between
// animation frames are rotated, hard-edged (no blend).
const RIGHT = ['X...', 'XX..', 'XXX.', 'XXXX', 'XXX.', 'XX..', 'X...'];
const DOWN = ['XXXXXXX', '.XXXXX.', '..XXX..', '...X...'];
function disclosure(angleDeg, color) {
  const S = 12;
  if (angleDeg === 0) return new Raster(S, S).sprite(4, 2, RIGHT, { X: color });
  if (angleDeg === 90) return new Raster(S, S).sprite(2, 4, DOWN, { X: color });
  const th = (angleDeg * Math.PI) / 180, cos = Math.cos(th), sin = Math.sin(th);
  const tri = [[3.5, 0], [-2.5, -3.5], [-2.5, 3.5]].map(([x, y]) => [6 + x * cos - y * sin, 6 + x * sin + y * cos]);
  const inside = (px, py) => {
    const s = tri.map(([ax, ay], i) => { const [bx, by] = tri[(i + 1) % 3]; return (bx - ax) * (py - ay) - (by - ay) * (px - ax); });
    return s.every((v) => v >= 0) || s.every((v) => v <= 0);
  };
  return new Raster(S, S).paintCoverage(0, 0, S, S, inside, color);
}

// ── 6. Grow box: the grey wheel ──
const HEADER = {
  inactive: { bg: '#eeeeee', hi: '#ffffff', divider: '#cccccc', bottom: '#cccccc', text: '#999999' },
  active: { bg: '#eeeeee', hi: '#ffffff', divider: '#cccccc', bottom: OUTLINE, text: INK },
};
const DISCLOSURE = { inactive: '#999999', normal: OUTLINE, pressed: R.base };

function growBox(state) {
  const look = state === 'active'
    ? { o: OUTLINE, T: '#999999', t: '#666666', s: '#999999', U: '#ffffff', u: '#cccccc', a: '#333333' }
    : { o: '#999999', T: '#cccccc', t: '#cccccc', s: '#cccccc', U: '#ffffff', u: '#eeeeee', a: '#999999' };
  return new Raster(16, 16).sprite(0, 0, WHEEL, look);
}

// ── 7. Bevel buttons: a smooth white tile; "on" is a yellow one ─────────────
const tile = (b, outline = OUTLINE, text = INK) => ({ face: b.base, hi: b.hi, lo: b.lo, outline, text });
const sunk = (b) => ({ face: b.lo, hi: b.deep, lo: b.base, outline: OUTLINE, text: INK });
const OFF_TILE = tile({ hi: '#ffffff', base: '#eeeeee', lo: '#cccccc' }, '#999999', '#999999');
const BEVEL = {
  on: { pressed: sunk(Y), normal: tile(Y), inactive: { ...OFF_TILE, face: '#cccccc', hi: '#999999', lo: '#eeeeee', text: '#666666' } },
  off: { pressed: sunk(BRICK.white), normal: tile(BRICK.white), inactive: OFF_TILE },
};

// ── 8. Popup menu buttons: a yellow tile with a red arrow (classic only) ────
const POPUP = {
  inactive: { ...OFF_TILE, glyph: '#999999' },
  normal: { ...tile(Y), glyph: R.base },
  pressed: { ...sunk(Y), glyph: R.lo },
};

export function build(add) {
  addProgress(add, {
    corner: BAR.corner, fillCap: 1, tileFill: true,
    frame: (state) => progressFrame(LOOK[state]), fill: (state) => progressFill(LOOK[state]),
    track: (state) => progressTrack(LOOK[state]), indeterminate: (state) => walkers(LOOK[state]),
  });
  addSliders(add, { cap: SLIDER.k, trackHeight: SLIDER.trackH, track: (tier) => trackArt(TRACK[tier]), thumb: thumbCell, tick: (tier) => TRACK[tier].edge });
  addTabs(add, { sizes: TAB_LAYOUT, face: (size, tier, front) => tabFace(size, { ...tabLooks(front)[tier], front }), pane: tabPane });
  addListHeaders(add, (state) => header(HEADER[state]));
  addDisclosures(add, (angle, tier) => disclosure(angle, DISCLOSURE[tier]));
  addGrowBoxes(add, growBox);
  addBevelButtons(add, { side: 2, face: (size, on, tier) => bevelButtonFace(size, BEVEL[on ? 'on' : 'off'][tier], 2) });
  addPopupButtons(add, { piece: (part, width, tier) => popupPlate(part, width, POPUP[tier], 2), glyph: (w, h, tier) => popupArrows(w, h, POPUP[tier].glyph) });
}
