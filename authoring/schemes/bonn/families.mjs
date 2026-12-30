// Bonn control families: sliders, tabs (+ tab panes), bevel buttons and popup
// button pieces. Slicing rules and resource ids are in
// tools/theme-author/control-families.js. The art is Bonn's, drawn on whole
// pixels: the slider track is a strip of the Rhine and its thumb a mooring
// bollard seen from above, tabs and bevel buttons are sandstone blocks (the
// selected tab carries the city rule, red over yellow), popups are sandstone
// with a red arrow glyph.
//
// Text fields are deliberately absent: the runtime draws fields with CSS.

import {
  Raster, hiddenPixel, addSliders, SLIDER_THUMB, addTabs, addBevelButtons, addPopupButtons, roundRectMask,
  paintBevel, bevelButtonFace, popupPlate, popupArrows,
} from '../../../tools/theme-author/index.js';
import { C as P } from './palette.mjs';

const A = P.active;

// Family colours.
const K = {
  track: {
    normal: { edge: A.outline, top: A.water, bottom: A.waterLo },
    pressed: { edge: A.outline, top: A.waterLo, bottom: A.waterLo },
    inactive: { edge: '#999999', top: '#dddddd', bottom: '#cccccc' },
  },
  knob: {
    normal: { edge: A.outline, hi: A.stoneHi, face: A.stone, lo: A.stoneLo, ring: A.mortar },
    pressed: { edge: A.outline, hi: A.mortar, face: A.stoneLo, lo: A.stone, ring: A.outline },
    inactive: { edge: '#999999', hi: '#ffffff', face: '#eeeeee', lo: '#dddddd', ring: null },
  },
  ghost: A.stoneLo,
  tick: { normal: A.mortar, inactive: '#cccccc' },
};

// Signed distances (negative inside) for the shapes below.
const sdRoundRect = (x0, y0, x1, y1, rad) => (px, py) => {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const qx = Math.abs(px - cx) - ((x1 - x0) / 2 - rad), qy = Math.abs(py - cy) - ((y1 - y0) / 2 - rad);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
};
/** Convex polygon, points clockwise in screen space (y down). */
const sdPolygon = (pts) => (px, py) => {
  let d = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
    const len = Math.hypot(bx - ax, by - ay);
    d = Math.max(d, ((px - ax) * (by - ay) - (py - ay) * (bx - ax)) / len);
  }
  return d;
};
const union = (...fs) => (px, py) => Math.min(...fs.map((f) => f(px, py)));

// ── 1. Sliders ─────────────────────────────────────────────────────────────
const SLIDER = { k: 2, trackH: 5, thumbW: SLIDER_THUMB.width, cell: SLIDER_THUMB.cell };

/** The river strip: outline, river, river, deep, outline; rounded ends on a 1px cut. */
function trackArt(t) {
  const { k, trackH } = SLIDER, w = 2 * k + 1;
  return paintBevel(new Raster(w, trackH), 0, 0, w, trackH, roundRectMask(w, trackH, 2), { outline: t.edge, hi: null, lo: t.bottom, face: t.top });
}

/** Thumb masks for one 15×16 cell: the round bollard, or a pointer whose tip is at the bottom. */
function thumbMask(kind) {
  const { thumbW: w, cell: h } = SLIDER;
  if (kind === 'round') return (x, y) => (x + 0.5 - w / 2) ** 2 + (y + 0.5 - h / 2) ** 2 <= 6.6 ** 2;
  const sd = union(sdRoundRect(1, 1, w - 1, 11, 3), sdPolygon([[1.6, 8], [w - 1.6, 8], [w / 2, h - 0.6]]));
  return (x, y) => sd(x + 0.5, y + 0.5) <= 0;
}

function thumbCell(kind, cell) {
  const { thumbW: w, cell: h } = SLIDER;
  const mask = thumbMask(kind);
  const r = new Raster(w, h);
  if (cell === 3) {
    // Ghost (where the thumb is being dragged to): the outline alone, in the shade colour.
    return paintBevel(r, 0, 0, w, h, (x, y) => mask(x, y) && !(mask(x - 1, y) && mask(x + 1, y) && mask(x, y - 1) && mask(x, y + 1)), { outline: K.ghost, face: K.ghost });
  }
  const look = K.knob[cell === 0 ? 'inactive' : cell === 1 ? 'normal' : 'pressed'];
  paintBevel(r, 0, 0, w, h, mask, { outline: look.edge, hi: look.hi, lo: look.lo, face: look.face });
  if (look.ring) {
    // The bollard's head seen from above: a rope ring round a lit cap.
    const cx = 7, cy = kind === 'round' ? 7 : 5;
    r.sprite(cx - 2, cy - 2, ['.rrr.', 'rhhfr', 'rhffr', 'rfffr', '.rrr.'], { r: look.ring, h: look.hi, f: look.face });
  }
  return r;
}

// cinf: byte 0 = cap k (and the thumb inset c), byte 1 is never read by CDEF 3
// (CF2; corpus stores the cross size), byte 2 = 0 one middle column, byte 3 = 0 start-anchored.

// ── 2. Tabs and tab panes ──────────────────────────────────────────────────
// Bottoms stay open: the tab rests on the pane edge (CSS in the browser).
function tabFace(size, look) {
  const { c } = size, w = 2 * c + 1, h = look.front ? size.front : size.rear;
  // A rounded-top block that runs off the bottom edge (open bottom).
  const mask = roundRectMask(w, h + 4, 4, 'tl tr');
  const r = paintBevel(new Raster(w, h), 0, 0, w, h + 4, mask, { outline: look.edge, hi: look.hi, lo: null, face: look.face });
  if (look.accent) {
    // The city rule inside the top edge: red, then yellow.
    for (let x = 1; x < w - 1; x++) {
      if (mask(x, 0) && r.get(x, 1)) r.set(x, 1, look.accent[0]);
      if (r.get(x, 2)) r.set(x, 2, look.accent[1]);
    }
    r.set(1, 2, look.edge).set(w - 2, 2, look.edge);
  }
  const t = hiddenPixel(r);
  r.swatch(t.x, t.y, look.text); // label colour for classic Kaleidoscope (C3)
  return { art: r, text: t };
}

/** Tab looks by tier; the front tab is the selected one and carries the city rule. */
const tabLooks = (front) => ({
  inactive: { face: '#eeeeee', hi: '#ffffff', edge: '#aaaaaa', accent: null, text: '#999999' },
  normal: { face: front ? A.stone : '#eeeeee', hi: front ? A.stoneHi : '#ffffff', edge: A.outline, accent: front ? [A.red, A.yellow] : null, text: A.outline },
  pressed: { face: A.stoneLo, hi: A.mortar, edge: A.outline, accent: front ? [A.redLo, A.yellow] : null, text: A.outline },
});

function tabPane(state) {
  const [edge, text] = state === 'active' ? [A.outline, '#000000'] : ['#999999', '#999999'];
  return paintBevel(new Raster(13, 13), 0, 0, 13, 13, roundRectMask(13, 13, 3), { outline: edge, hi: null, lo: null, face: P.body }).set(6, 6, text);
}

// ── 3. Bevel buttons: a sandstone block; "on" is the block pushed in ────────
const BEVEL = {
  on: {
    pressed: { face: A.mortar, hi: A.stoneLo, lo: A.stone, outline: A.outline, text: A.stoneHi },
    normal: { face: A.stoneLo, hi: A.mortar, lo: A.stone, outline: A.outline, text: A.outline },
    inactive: { face: '#dddddd', hi: '#cccccc', lo: '#eeeeee', outline: '#999999', text: '#999999' },
  },
  off: {
    pressed: { face: A.stoneLo, hi: A.mortar, lo: A.stone, outline: A.outline, text: A.outline },
    normal: { face: A.stone, hi: A.stoneHi, lo: A.stoneLo, outline: A.outline, text: A.outline },
    inactive: { face: '#eeeeee', hi: '#ffffff', lo: '#dddddd', outline: '#999999', text: '#999999' },
  },
};

// ── 4. Popup menu buttons: sandstone with a red arrow glyph ─────────────────
const POPUP = {
  inactive: { face: '#eeeeee', hi: '#ffffff', lo: '#dddddd', outline: '#999999', text: '#999999', glyph: '#bbbbbb' },
  normal: { face: A.stone, hi: A.stoneHi, lo: A.stoneLo, outline: A.outline, text: A.outline, glyph: A.red },
  pressed: { face: A.stoneLo, hi: A.mortar, lo: A.stone, outline: A.outline, text: A.outline, glyph: A.redLo },
};

export function build(add) {
  addSliders(add, { cap: SLIDER.k, trackHeight: SLIDER.trackH, track: (tier) => trackArt(K.track[tier]), thumb: thumbCell, tick: (tier) => K.tick[tier] });
  addTabs(add, { face: (size, tier, front) => tabFace(size, { ...tabLooks(front)[tier], front }), pane: tabPane });
  addBevelButtons(add, { side: 2, face: (size, on, tier) => bevelButtonFace(size, BEVEL[on ? 'on' : 'off'][tier]) });
  addPopupButtons(add, { piece: (part, width, tier) => popupPlate(part, width, POPUP[tier]), glyph: (w, h, tier) => popupArrows(w, h, POPUP[tier].glyph) });
}
