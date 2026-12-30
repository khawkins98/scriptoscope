// Scriptoscope control family: sliders, tabs (+ tab panes), bevel / small-button-bar
// buttons and popup menu buttons.
//
// How each piece is drawn decides how it may be painted (see the notes per
// section). In short: anything the engine stretches from ONE source column or
// row, or fills with one sampled colour, must be flat along that axis — no
// dither, no gradient across it. Everything is hard pixel art anyway, in the
//
// Text fields are deliberately absent: no corpus scheme ships edit-text art and
// the runtime draws fields with CSS (src/declarative/field.ts header comment);
// classic Kaleidoscope leaves them to the Appearance Manager.

import {
  Raster, hiddenPixel, addSliders, SLIDER_THUMB, addTabs, addBevelButtons, addPopupButtons,
} from '../../../../tools/theme-author/index.js';

// Family colours, all from the shared palette (palette.mjs). Everything here
// is drawn on whole pixels with hard edges, like the frames: the slider groove
const K = (C) => ({
  groove: {
    normal: { top: C.ink, fill: C.deep },
    pressed: { top: C.ink, fill: C.deep },
    inactive: { top: C.deep, fill: C.shade },
  },
  tab: {
    normal: { rim: C.ink, hi: C.enamelHi, face: C.enamel, lo: C.black },
    pressed: { rim: C.ink, hi: C.accent, face: C.accentDeep, lo: C.black },
    inactive: { rim: C.shade, hi: C.paper, face: C.paper, lo: C.paper },
  },
  ghost: C.accent,
  tick: { normal: C.deep, inactive: C.shade },
});

// ── helpers ────────────────────────────────────────────────────────────────

// Signed distance to a rounded rectangle (negative inside), for the popup pieces.
const sdRoundRect = (x0, y0, x1, y1, rad) => (px, py) => {
  const cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  const qx = Math.abs(px - cx) - ((x1 - x0) / 2 - rad),
    qy = Math.abs(py - cy) - ((y1 - y0) / 2 - rad);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
};

// ── 1. Sliders ─────────────────────────────────────────────────────────────
// docs/spec/engine/slider.md (CDEF 3), src/engine/tables/slider.ts.
//   base −10144 horizontal / −10128 vertical; group g = 0 points down/right,
//   1 up/left, 2 non-directional; gb = base + 6g.
//   gb+0/1/2 track cicn + same-id cinf (inactive / normal / pressed, TR3–TR4),
//   gb+3 thumb strip (TH1), gb+4/5 tick (inactive / normal, TK4; groups 0–1 only:
//   for group 2 those ids belong to other families).
// The control rect is erased to the window background first (O4, BG6: white),
// so every edge here blends with white (C.body).
//
// Track (§5.5): caps of k = cinf byte 0 copied 1:1, the middle is ONE source
// column (byte 2 = 0) stretched as per-row lines (BL4). So the middle column
// may vary down the track (an inset gradient) but never along it.
// Thumb (§5.2–5.3): 4 cells of 16 rows (horizontal) stacked: 0 inactive,
// 1 normal, 2 pressed, 3 ghost. Copied 1:1, masked, over the track, so its
// edge pixels are blended with what lies under them in that row.
// c = byte 0 of cinf gb also insets the thumb's travel (ID6, §5.2).
const SLIDER = { k: 2, trackH: 8, thumbW: SLIDER_THUMB.width, cell: SLIDER_THUMB.cell };

/** Fine neutral rail with dark end stops; its one middle column stays uniform. */
function trackArt(t) {
  const { k, trackH } = SLIDER;
  const width = 2 * k + 1;
  return new Raster(width, trackH)
    .hline(0, 3, width, t.top).hline(0, 4, width, t.fill)
    .vline(0, 0, trackH, t.top).vline(width - 1, 0, trackH, t.top);
}

const TAB13 = [
  '.###########.',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '#...........#',
  '.###########.',
];

/** One 15×16 thumb cell: the tab, with a 3px point under it for directional sliders. */
function thumbCell(kind, cell, k) {
  const { thumbW: w, cell: h } = SLIDER;
  const out = new Raster(w, h);
  const tier = cell === 0 ? 'inactive' : cell === 1 ? 'normal' : 'pressed';
  const look = cell === 3 ? null : k.tab[tier];
  const x0 = 1,
    y0 = kind === 'round' ? 1 : 0;
  for (let y = 0; y < 13; y++) {
    const row = TAB13[y],
      a = row.indexOf('#'),
      b = row.lastIndexOf('#');
    for (let x = a; x <= b; x++) {
      const rim = row[x] === '#';
      if (!look) {
        if (rim) out.set(x0 + x, y0 + y, k.ghost);
        continue;
      } // ghost: an accent outline, clear inside
      let c = look.face;
      if (rim) c = look.rim;
      else if ((TAB13[y - 1]?.[x] === '#' || row[x - 1] === '#') && x + y < 12) c = look.hi;
      else if ((TAB13[y + 1]?.[x] === '#' || row[x + 1] === '#') && x + y > 12) c = look.lo;
      out.set(x0 + x, y0 + y, c);
    }
  }
  if (look && tier !== 'inactive') for (const x of [5, 7, 9]) out.vline(x, y0 + 4, 5, '#e8c975');
  if (kind === 'pointer') {
    const c = look ? look.rim : k.ghost;
    out
      .set(x0 + 5, 13, c)
      .set(x0 + 6, 13, look ? look.lo : null)
      .set(x0 + 7, 13, c)
      .set(x0 + 6, 14, c);
    if (look) out.set(x0 + 6, 12, look.lo);
  }
  return out;
}

// cinf: byte 0 = cap k (and the thumb inset c), byte 1 is never read by CDEF 3
// (CF2; corpus stores the cross size), byte 2 = 0 one middle column, byte 3 = 0 start-anchored.

// ── 2. Tabs and tab panes ──────────────────────────────────────────────────
// docs/spec/engine/tab.md (CDEF 8), src/engine/families/tab.ts.
//   small (SSF) −9976 + state, large (LSF) −9984 + state; state 0 disabled,
//   1 normal, 2 pressed, +3 when the tab is the selected one (ST1–ST5, V1–V2).
//   Each needs a same-id cinf or nothing is painted (V3).
// Body (B1–B5): the left and right c columns are copied 1:1 at full height;
// the top and bottom s rows are ONE middle column repeated as lines (C1); the
// centre is one colour sampled at bgPixel. So the face is flat between rows s
// and H − s, and only the per-row colour of the middle column may vary.
// The web facade (§5) asks for −9975 / −9972 (small) first and picks a black or
// white label by the face's luminance; label size is round(0.42 × height),
// so both small tabs (21 / 22 px) land on 9 px and both large on 10 px.
// Bottoms stay open: the tab rests on the pane edge (CSS in the browser).

function tabFace(size, look) {
  const { c } = size,
    w = 2 * c + 1,
    h = look.front ? size.front : size.rear;
  // A square tab with 2-1 stair top corners; the bottom stays open (it rests on the pane).
  const r = new Raster(w, h).fillRect(0, 0, w, h, look.face);
  r.set(0, 0, null)
    .set(1, 0, null)
    .set(w - 1, 0, null)
    .set(w - 2, 0, null)
    .set(0, 1, null)
    .set(w - 1, 1, null);
  const edge = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!r.get(x, y)) continue;
      const out = (px, py) => px < 0 || px >= w || py < 0 || (py < h && !r.get(px, py));
      if (out(x - 1, y) || out(x + 1, y) || out(x, y - 1)) edge.push([x, y]);
    }
  for (const [x, y] of edge) r.set(x, y, look.edge);
  // Light from the top left: the inner top row(s) carry the accent or the sheen.
  const band = look.accent
    ? [
        [1, look.accent],
        [2, look.accent],
      ]
    : [[1, look.top]];
  for (const [y, col] of band)
    for (let x = 1; x < w - 1; x++) if (!edge.some(([ex, ey]) => ex === x && ey === y)) r.set(x, y, col);
  const t = hiddenPixel(r);
  r.swatch(t.x, t.y, look.text); // label colour for classic Kaleidoscope (C3)
  return { art: r, text: t };
}

/** Tab looks by tier; the front tab is the selected one. */
const tabLooks = (C, front) => ({
  inactive: { face: front ? C.white : C.paper, edge: C.shade, accent: front ? C.shade : null, top: C.shade, text: C.textOff },
  normal: { face: front ? C.white : C.paper, edge: C.outline, accent: front ? C.accent : null, top: C.shade, text: C.text },
  pressed: { face: C.shade, edge: C.outline, accent: front ? C.accentDeep : null, top: C.deep, text: C.text },
});

/** Cut a 2-1 stair off all four corners. */
function cutCorners(r, n) {
  for (const [x, y] of [[0, 0], [1, 0], [0, 1]])
    r.set(x, y, null).set(n - 1 - x, y, null).set(x, n - 1 - y, null).set(n - 1 - x, n - 1 - y, null);
  return r;
}

function tabPane(C, state) {
  const [edge, text] = state === 'active' ? [C.outline, C.text] : [C.shade, C.textOff];
  const pane = cutCorners(new Raster(13, 13).fillRect(0, 0, 13, 13, C.body), 13);
  return pane.outlineEdges(0, 0, 13, 13, edge).set(6, 6, text);
}

// ── 3. Bevel buttons: a rounded outline round a flat fill ──────────────────
// [face, edge, text] by value and tier.
const bevelLooks = (C) => ({
  on: { pressed: [C.accentDeep, C.outline, C.white], normal: [C.accent, C.outline, C.white], inactive: [C.shade, C.deep, C.paper] },
  off: { pressed: [C.shade, C.outline, C.text], normal: [C.white, C.outline, C.text], inactive: [C.paper, C.shade, C.textOff] },
});

function bevelFace([face, edge, label], size) {
  const art = cutCorners(new Raster(size, size).fillRect(0, 0, size, size, face), size);
  art.outlineEdges(0, 0, size, size, edge);
  const text = hiddenPixel(art);
  return { art: art.swatch(text.x, text.y, label), text };
}

// ── 4. Popup menu buttons ──────────────────────────────────────────────────
const popupLooks = (C) => ({
  inactive: { face: C.paper, edge: C.shade, text: C.textOff, box: C.shade, boxEdge: C.deep, glyph: C.paper },
  normal: { face: C.white, edge: C.outline, text: C.text, box: C.accent, boxEdge: C.outline, glyph: C.white },
  pressed: { face: C.shade, edge: C.outline, text: C.text, box: C.accentDeep, boxEdge: C.outline, glyph: C.white },
});

/** `part`: 'text' (left end rounded, open right), 'arrow' (right end rounded, open left) or 'both'. */
function popupPiece(look, part, width) {
  const [face, edge, hidden] = part === 'text' ? [look.face, look.edge, look.text] : [look.box, look.boxEdge, look.glyph];
  const h = 16, top = 2, bottom = 14, radius = 5;
  const x0 = part === 'arrow' ? -radius - 2 : 2, x1 = part === 'text' ? width + radius + 2 : width - 2;
  const r = new Raster(width, h);
  for (const [inset, color] of [[0, edge], [-1, face]])
    r.paintCoverage(0, 0, width, h, (px, py) => sdRoundRect(x0, top, x1, bottom, radius)(px, py) <= inset, color, { samples: 1 });
  return r.swatch(part === 'arrow' ? width - 1 : 0, 8, hidden);
}

// Up and down pixel triangles (the corpus glyph shape), centred, on whole pixels.
const POPUP_GLYPHS = {
  large: [
    '...........',
    '.....#.....',
    '....###....',
    '...#####...',
    '..#######..',
    '...........',
    '...........',
    '..#######..',
    '...#####...',
    '....###....',
    '.....#.....',
    '...........',
  ],
  small: [
    '.........',
    '....#....',
    '...###...',
    '..#####..',
    '.........',
    '.........',
    '..#####..',
    '...###...',
    '....#....',
    '.........',
  ],
};
function popupGlyph(w, h, ink) {
  return new Raster(w, h).sprite(0, 0, POPUP_GLYPHS[w === 11 ? 'large' : 'small'], { '#': ink });
}

export function build(add, { C }) {
  const k = K(C), bevels = bevelLooks(C), popups = popupLooks(C);
  addSliders(add, {
    cap: SLIDER.k,
    trackHeight: SLIDER.trackH,
    track: (tier) => trackArt(k.groove[tier]),
    thumb: (kind, cell) => thumbCell(kind, cell, k),
    tick: (tier) => k.tick[tier],
  });
  addTabs(add, {
    face: (size, tier, front) => tabFace(size, { ...tabLooks(C, front)[tier], front }),
    pane: (state) => tabPane(C, state),
  });
  addBevelButtons(add, { side: 1, face: (size, on, tier) => bevelFace(bevels[on ? 'on' : 'off'][tier], size) });
  addPopupButtons(add, {
    piece: (part, width, tier) => popupPiece(popups[tier], part, width),
    glyph: (w, h, tier) => popupGlyph(w, h, popups[tier].glyph),
  });
}
