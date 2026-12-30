// Castle sliders, tabs (+ tab panes), bevel buttons and popup pieces. Slicing rules and resource ids are in
// tools/theme-author/control-families.js; the art is hard-edged pixel work:
//
//   slider track  a 5px iron rail, lit on its top row
//   slider thumb  a heater shield (blue field, gold chevron) whose point
//                 marks the value; a shield boss for non-directional sliders
//   tabs          stone merlons: square-shouldered plates, lit top row and
//                 left column, shaded right column; the front tab is the
//                 lighter stone and opens into the pane
//   bevel buttons a dressed stone plate, pushed in when on
//   popups        an oak plank with a gold arrow (classic only)
import {
  Raster, addSliders, SLIDER_THUMB, addTabs, addBevelButtons, addPopupButtons, bevelButtonFace, popupPlate, popupArrows,
} from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

// ── 1. Sliders ─────────────────────────────────────────────────────────────
const SLIDER = { k: 2, trackH: 5, thumbW: SLIDER_THUMB.width, cell: SLIDER_THUMB.cell };

const RAIL = {
  normal: ['#333333', '#666666', '#444444', '#444444', '#333333'],
  pressed: ['#333333', '#ffcc33', '#444444', '#444444', '#333333'],
  inactive: ['#999999', '#cccccc', '#bbbbbb', '#bbbbbb', '#999999'],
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

// A 13×16 heater shield pointing down: straight for 8 rows, then a stepped point.
function shieldRows() {
  const span = (y) => (y < 8 ? [0, 12] : [[0, 12], [1, 11], [1, 11], [2, 10], [3, 9], [4, 8], [5, 7], [6, 6]][y - 8]);
  return Array.from({ length: 16 }, (_, y) => span(y));
}
const SLIDER_CHEVRON = ['......#......', '.....###.....', '....##.##....', '...##...##...', '..##.....##..'];

const SHIELD_LOOK = {
  inactive: { rim: '#999999', field: '#bbbbbb', lit: '#dddddd', shade: '#aaaaaa', ink: null },
  normal: { rim: '#333333', field: '#336699', lit: '#6699cc', shade: '#003366', ink: '#ffcc33' },
  pressed: { rim: '#333333', field: '#ffcc33', lit: '#ffff99', shade: '#cc9900', ink: '#336699' },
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
        if (edge) r.set(x + 1, y, '#cc9900');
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
  if (L.ink) r.sprite(1, 3, SLIDER_CHEVRON, { '#': L.ink });
  return r;
}

// A 13px shield boss for non-directional sliders: rim, lit crescent, gold centre.
function bossCell(cell) {
  const { thumbW: w, cell: h } = SLIDER;
  const r = new Raster(w, h);
  const cx = 7, cy = 8, R = 6.5;
  const inDisc = (x, y, rad) => (x - cx) ** 2 + (y - cy) ** 2 <= rad * rad;
  const L = cell === 3 ? null : SHIELD_LOOK[['inactive', 'normal', 'pressed'][cell]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (!inDisc(x, y, R)) continue;
    const edge = !inDisc(x - 1, y, R) || !inDisc(x + 1, y, R) || !inDisc(x, y - 1, R) || !inDisc(x, y + 1, R);
    if (!L) { if (edge) r.set(x, y, '#cc9900'); continue; }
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
// merlon's lit top row and shaded sides work and nothing finer would. Every
// face is light enough for the web to pick a black label.
function merlonTab(size, look) {
  const { c } = size, w = 2 * c + 1, h = look.front ? size.front : size.rear;
  const r = new Raster(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y === 0 && (x === 0 || x === w - 1)) continue;            // stepped shoulders
    let col = look.face;
    if (x === 0 || x === w - 1 || y === 0) col = look.edge;
    else if (y === 1) col = x === w - 2 ? look.lo : look.hi;
    else if (x === 1) col = look.hi;
    else if (x === w - 2) col = look.lo;
    else if (y === 4 && look.joint) col = look.joint;              // the merlon's bed joint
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
  inactive: { face: '#cccccc', hi: '#dddddd', lo: '#bbbbbb', edge: '#999999', text: '#999999' },
  normal: { face: front ? '#aaaaaa' : '#999999', hi: '#cccccc', lo: '#777777', edge: '#333333', joint: '#888888', text: '#333333' },
  pressed: { face: front ? '#999999' : '#888888', hi: '#777777', lo: '#aaaaaa', edge: '#333333', text: '#333333' },
});

/** Tab pane edge, label colours by state. */
const PANE = { inactive: ['#999999', '#999999'], active: ['#333333', '#333333'] };
function tabPane(state) {
  const [edge, text] = PANE[state];
  return new Raster(13, 13).fillRect(1, 0, 11, 13, edge).fillRect(0, 1, 13, 11, edge)
    .fillRect(1, 1, 11, 11, '#ffffcc').hline(1, 1, 11, '#ffffff').set(6, 6, text);
}

// ── 3. Bevel buttons: a dressed stone plate; "on" is the plate pushed in ────
const STONE = C.active, QUIET = C.inactive, OAK = C.wood;
const BEVEL = {
  on: {
    pressed: { face: '#777777', hi: STONE.outline, lo: STONE.plate, outline: STONE.outline, text: '#ffffff' },
    normal: { face: STONE.stone[1], hi: STONE.mortar, lo: STONE.plateHi, outline: STONE.outline, text: '#000000' },
    inactive: { face: QUIET.plate, hi: QUIET.plateLo, lo: QUIET.plateHi, outline: QUIET.outline, text: QUIET.outline },
  },
  off: {
    pressed: { face: STONE.stone[0], hi: STONE.mortar, lo: STONE.plateHi, outline: STONE.outline, text: '#000000' },
    normal: { face: STONE.plate, hi: STONE.plateHi, lo: STONE.plateLo, outline: STONE.outline, text: '#000000' },
    inactive: { face: '#cccccc', hi: QUIET.plateHi, lo: QUIET.plate, outline: QUIET.plateLo, text: QUIET.plateLo },
  },
};

// ── 4. Popup menu buttons: an oak plank with a gold arrow (classic only) ────
const POPUP = {
  inactive: { face: OAK.disabledFace, hi: OAK.disabledGrain, lo: OAK.disabledLo, outline: OAK.disabledEdge, text: OAK.disabledText, glyph: OAK.disabledText },
  normal: { face: OAK.face, hi: OAK.grain, lo: OAK.lo, outline: OAK.edge, text: OAK.text, glyph: STONE.gold },
  pressed: { face: OAK.pressedFace, hi: OAK.pressedGrain, lo: '#330000', outline: OAK.edge, text: OAK.pressedText, glyph: STONE.gold },
};

export function build(add) {
  addSliders(add, {
    cap: SLIDER.k, trackHeight: SLIDER.trackH, track: trackArt,
    thumb: (kind, cell) => (kind === 'round' ? bossCell(cell) : shieldCell(cell)),
    tick: (tier) => (tier === 'inactive' ? '#999999' : '#333333'),
  });
  addTabs(add, { face: (size, tier, front) => merlonTab(size, { ...tabLooks(front)[tier], front }), pane: tabPane });
  addBevelButtons(add, { side: 2, face: (size, on, tier) => bevelButtonFace(size, BEVEL[on ? 'on' : 'off'][tier], 2) });
  addPopupButtons(add, { piece: (part, width, tier) => popupPlate(part, width, POPUP[tier], 2), glyph: (w, h, tier) => popupArrows(w, h, POPUP[tier].glyph) });
}
