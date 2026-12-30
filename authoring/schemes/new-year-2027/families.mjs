// Midnight 2027 sliders, tabs (+ tab panes), bevel buttons and popup pieces. Slicing rules and resource ids
// are in tools/theme-author/control-families.js; the art:
//
//   slider track  a 5px navy rail with a gold top row
//   slider thumb  a gold marker pointing at the value, a navy star on it;
//                 a little clock face for non-directional sliders
//   tabs          navy plates with a gold top edge; the front tab is the
//                 lighter navy and opens into a white pane
//   bevel buttons navy in a gold rim, gold when on
//   popups        a navy plate with a gold arrow (classic only)
import {
  Raster, addSliders, SLIDER_THUMB, addTabs, addBevelButtons, addPopupButtons, bevelButtonFace, popupPlate, popupArrows,
} from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

// ── 1. Sliders ─────────────────────────────────────────────────────────────
const SLIDER = { k: 2, trackH: 5, thumbW: SLIDER_THUMB.width, cell: SLIDER_THUMB.cell };

const RAIL = {
  normal: ['#000022', '#ffcc33', '#000033', '#000033', '#000022'],
  pressed: ['#000022', '#ffffcc', '#003366', '#003366', '#000022'],
  inactive: ['#666699', '#cccccc', '#9999cc', '#9999cc', '#666699'],
};

function trackArt(tier) {
  const { k, trackH } = SLIDER, w = 2 * k + 1;
  const rows = RAIL[tier];
  const r = new Raster(w, trackH);
  for (let y = 0; y < trackH; y++) r.hline(0, y, w, rows[y]);
  // Rounded rail ends: the outer corner pixels stepped off.
  for (const x of [0, w - 1]) { r.set(x, 0, null); r.set(x, trackH - 1, null); r.set(x, 1, rows[0]); r.set(x, trackH - 2, rows[0]); }
  return r;
}

// A 13×16 marker pointing down: straight for 8 rows, then a stepped point.
function shieldRows() {
  const span = (y) => (y < 8 ? [0, 12] : [[0, 12], [1, 11], [1, 11], [2, 10], [3, 9], [4, 8], [5, 7], [6, 6]][y - 8]);
  return Array.from({ length: 16 }, (_, y) => span(y));
}
const SLIDER_STAR = ['......#......', '.....###.....', '...#######...', '....#####....', '....##.##....'];

const SHIELD_LOOK = {
  inactive: { rim: '#666699', field: '#cccccc', lit: '#eeeeee', shade: '#aaaaaa', ink: null },
  normal: { rim: '#000022', field: '#ffcc33', lit: '#ffffcc', shade: '#cc9933', ink: '#000033' },
  pressed: { rim: '#000022', field: '#000033', lit: '#003366', shade: '#000022', ink: '#ffcc33' },
};

function shieldCell(cell) {
  const { thumbW: w, cell: h } = SLIDER;
  const r = new Raster(w, h);
  const rows = shieldRows();
  if (cell === 3) {
    // Ghost: the rim only, so the track shows through where the thumb will land.
    rows.forEach(([a, b], y) => {
      for (let x = a; x <= b; x++) {
        const edge = x === a || x === b || y === 0 || y === h - 1 || (rows[y + 1] && (x < rows[y + 1][0] || x > rows[y + 1][1]));
        if (edge) r.set(x + 1, y, '#ffcc33');
      }
    });
    return r;
  }
  const L = SHIELD_LOOK[['inactive', 'normal', 'pressed'][cell]];
  rows.forEach(([a, b], y) => {
    for (let x = a; x <= b; x++) {
      const below = rows[y + 1];
      const edge = x === a || x === b || y === 0 || !below || x < below[0] || x > below[1];
      let c = L.field;
      if (edge) c = L.rim;
      else if (y === 1 || x === a + 1) c = L.lit;
      else if (x === b - 1) c = L.shade;
      r.set(x + 1, y, c);
    }
  });
  if (L.ink) r.sprite(1, 3, SLIDER_STAR, { '#': L.ink });
  return r;
}

// A 13px gold disc for non-directional sliders: rim, lit crescent, navy centre.
function bossCell(cell) {
  const { thumbW: w, cell: h } = SLIDER;
  const r = new Raster(w, h);
  const cx = 7, cy = 8, R = 6.5;
  const inDisc = (x, y, rad) => (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
  const L = cell === 3 ? null : SHIELD_LOOK[['inactive', 'normal', 'pressed'][cell]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inDisc(x, y, R)) continue;
    const edge = !inDisc(x - 1, y, R) || !inDisc(x + 1, y, R) || !inDisc(x, y - 1, R) || !inDisc(x, y + 1, R);
    if (!L) { if (edge) r.set(x, y, '#ffcc33'); continue; }
    let c = L.field;
    if (edge) c = L.rim;
    else if (!inDisc(x - 1, y - 1, R - 1)) c = L.lit;
    else if (!inDisc(x + 1, y + 1, R - 1)) c = L.shade;
    r.set(x, y, c);
  }
  if (L?.ink) r.fillRect(cx - 1, cy - 1, 3, 3, L.ink);
  return r;
}

// ── 2. Tabs and tab panes ──────────────────────────────────────────────────
// Only the side columns are copied whole; the face between them is flat, so the
// plate's gold top row and shaded sides work and nothing finer would. The web
// picks a white label on the navy faces and a black one on the pressed gold.
function plateTab(size, look) {
  const { c } = size, w = 2 * c + 1, h = look.front ? size.front : size.rear;
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y === 0 && (x === 0 || x === w - 1)) continue;            // stepped shoulders
    let col = look.face;
    if (x === 0 || x === w - 1 || y === 0) col = look.edge;
    else if (y === 1) col = x === w - 2 ? look.lo : look.hi;
    else if (x === 1) col = look.hi;
    else if (x === w - 2) col = look.lo;
    r.set(x, y, col);
  }
  // The rear tab sits behind the pane: its last row is the pane's edge.
  if (!look.front) r.hline(0, h - 1, w, look.edge);
  const t = { x: c, y: Math.floor(h / 2) + 1 };
  r.set(t.x, t.y, look.text); // the label colour (classic, C3): a middle pixel, never copied
  return { art: r, text: t };
}

/** Tab looks by tier; the front tab is the selected one. */
const tabLooks = (front) => ({
  inactive: { face: '#9999cc', hi: '#cccccc', lo: '#666699', edge: '#666699', text: '#eeeeee' },
  normal: { face: front ? '#003366' : '#000033', hi: '#ffcc33', lo: '#000022', edge: '#000022', text: '#ffffff' },
  pressed: { face: '#ffcc33', hi: '#ffffcc', lo: '#996600', edge: '#000022', text: '#000033' },
});

/** Tab pane edge, label and top rule colours by state. */
const PANE = { inactive: ['#666699', '#666699', '#cccccc'], active: ['#000033', '#000033', '#ffcc33'] };
function tabPane(state) {
  const [edge, text, rule] = PANE[state];
  return new Raster(13, 13).fillRect(1, 0, 11, 13, edge).fillRect(0, 1, 13, 11, edge)
    .fillRect(1, 1, 11, 11, '#ffffff').hline(1, 1, 11, rule).set(6, 6, text);
}

// ── 3. Bevel buttons: navy in a gold rim; "on" is the gold plate ────────────
const B = C.button;
const NAVY = { face: B.face, hi: B.rim, lo: B.rimLo, outline: B.edge, text: B.text };
const GOLD = { face: B.pressedFace, hi: B.pressedLit, lo: B.pressedRim, outline: B.edge, text: B.pressedText };
const SLATE = { face: B.disabledFace, hi: B.disabledRim, lo: B.disabledRim, outline: B.disabledEdge, text: B.disabledText };
const BEVEL = {
  on: {
    pressed: { ...GOLD, face: C.active.goldLo, hi: C.active.bronze, lo: C.active.gold },
    normal: GOLD,
    inactive: { ...SLATE, face: C.inactive.gold, hi: C.inactive.goldHi, lo: C.inactive.goldLo, text: C.inactive.hand },
  },
  off: { pressed: { ...NAVY, face: B.lit }, normal: NAVY, inactive: SLATE },
};

// ── 4. Popup menu buttons: a navy plate with a gold arrow (classic only) ────
const POPUP = {
  inactive: { ...SLATE, glyph: B.disabledText },
  normal: { ...NAVY, glyph: B.rim },
  pressed: { ...GOLD, glyph: B.pressedText },
};

export function build(add) {
  addSliders(add, {
    cap: SLIDER.k, trackHeight: SLIDER.trackH, track: trackArt,
    thumb: (kind, cell) => (kind === 'round' ? bossCell(cell) : shieldCell(cell)),
    tick: (tier) => (tier === 'inactive' ? '#9999cc' : '#000033'),
  });
  addTabs(add, { face: (size, tier, front) => plateTab(size, { ...tabLooks(front)[tier], front }), pane: tabPane });
  addBevelButtons(add, { side: 2, face: (size, on, tier) => bevelButtonFace(size, BEVEL[on ? 'on' : 'off'][tier]) });
  addPopupButtons(add, { piece: (part, width, tier) => popupPlate(part, width, POPUP[tier]), glyph: (w, h, tier) => popupArrows(w, h, POPUP[tier].glyph) });
}
