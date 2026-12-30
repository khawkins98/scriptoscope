// Midnight 2027 window frames: the concept's title bar, at the concept's own
// size. A navy night with twinkles and confetti; the gold-and-pink burst
// breaks out of the bar's top edge beside a foil title plate; "2027" stands
// on the gold rule under the cyan burst in the right corner; thin navy sides,
// and a clock at midnight in the bottom-right corner.
//
// Geometry comes from the toolkit's frameLayout (per-edge cell lists):
//
//   top (document)   cornerL 1 | burst 10 | bar 11 | capL 6 | plate 5 | capR 6 | bar 8 | cornerR 1 (2027, zoom, collapse)
//   top (modal)      the same with a plain left corner and no widgets
//   top (utility)    cornerL 1 | bar 11 | capL 6 | plate 5 | capR 6 | bar 8 | cornerR 1 (the cyan burst)
//   top (untitled)   cornerL 1 | bar 11 | crest 1 | bar 8 | cornerR 1  (the burst on dialogs, a watch on alerts)
//   left / right     sky 8 | twinkle 1 | sky 8                          (body rows only)
//   bottom           cornerBL 1 | skip 0 | sky 11 | mid 1 | sky 8 | cornerBR 1  (the clock on documents)
//
// Why these codes (docs/authoring-exotic-frames.md):
//   - The burst is code 10 (R6, R12): drawn once, never tiled, dropped whole
//     when a window is too narrow for it. The year is part of the fixed right
//     corner, so every document and modal keeps it.
//   - The bar tiles are 48px, one period of sky, painted in one phase across
//     the template so neighbouring cells join.
//   - The plate (code 5) is 2px, one colour per row (lint checks it); its
//     bevelled ends live in the code-6 caps, which leave with the title.
//   - The bottom's spare width is a code-0 skip (R9), never a wide fixed cell:
//     fixed cells that add up to more than the window run off its left corner.
import { Raster, frameLayout } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';
import { place, spriteSize, disc, WIDGET, twinkle, fleck } from './art.mjs';

const TILE = 48;            // one period of stars and confetti
const MID = 24;             // the bottom's one twinkle
const CAP = 7;
const PLATE_H = 19;         // edge to edge

// barTop: the bar's first row (above it only ornaments); bar: its height,
// with the gold rule and a dark row last.
const G = {
  doc: { barTop: 12, bar: 42, cornerL: 24, cornerR: 67, burst: true, year: true, side: 9, bottomH: 22 },
  modal: { barTop: 12, bar: 42, cornerL: 8, cornerR: 62, burst: true, year: true, side: 9, bottomH: 14 },
  util: { barTop: 6, bar: 25, cornerL: 22, cornerR: 31, side: 7, bottomH: 9 },
  plain: { barTop: 24, bar: 28, cornerL: 14, cornerR: 14, crest: 49, side: 9, bottomH: 14 },
};
const CLOCK_CORNER = 26, CORNER = 12; // bottom corners
// Plain sky round one twinkle. Every row here also stores a full-width row of
// empty content, so tall side cells cost memory in classic and buy nothing.
const SIDE_TILE = 1, SIDE_TWINKLE = 8;

const top = (g) => g.barTop + g.bar;
/** The plate's first row, a little above the bar's middle as in the concept. */
const plateTop = (g) => g.barTop + Math.floor((g.bar - 3 - PLATE_H) / 2);

/** Build the frameLayout spec for one window type. */
function spec(geom, { collapsed = false, widgets = 'none' } = {}) {
  const g = G[geom], T = top(g), titled = !g.crest;
  const cells = [
    { name: 'cornerL', code: 1, w: g.cornerL },
    ...(g.burst ? [{ name: 'burst', code: 10, w: spriteSize('burst').w }] : []),
    { name: 'barL', code: 11, w: TILE },
    ...(titled
      ? [{ name: 'capL', code: 6, w: CAP }, { name: 'plate', code: 5, w: 2 }, { name: 'capR', code: 6, w: CAP }]
      : [{ name: 'crest', code: 1, w: g.crest }]),
    { name: 'barR', code: 8, w: TILE },
    { name: 'cornerR', code: 1, w: g.cornerR },
  ];
  const W = cells.reduce((n, c) => n + c.w, 0);
  const side = (pfx) => [
    { name: `${pfx}0`, code: 8, w: SIDE_TILE }, { name: `${pfx}Twinkle`, code: 1, w: SIDE_TWINKLE }, { name: `${pfx}1`, code: 8, w: SIDE_TILE },
  ];
  const endR = geom === 'doc' ? CLOCK_CORNER : CORNER;
  const wy = geom === 'util' ? g.barTop + 5 : g.barTop + 4;
  const box = (x) => ({ x, y: wy, w: WIDGET, h: WIDGET });
  return {
    topH: T, sideL: g.side, sideR: g.side, bottomH: g.bottomH, collapsed,
    top: cells, left: side('L'), right: side('R'),
    bottom: [
      { name: 'cornerBL', code: 1, w: CORNER }, { name: 'skip', code: 0, w: W - CORNER - endR - MID - 2 * TILE },
      { name: 'skyBL', code: 11, w: TILE }, { name: 'mid', code: 1, w: MID }, { name: 'skyBR', code: 8, w: TILE },
      { name: 'cornerBR', code: 1, w: endR },
    ],
    ...(titled ? { title: { cell: 'plate', top: plateTop(g) + 1, bottom: plateTop(g) + PLATE_H - 1 } } : {}),
    widgets: {
      ...(widgets !== 'none' ? { close: box(5) } : {}),
      ...(widgets === 'all' ? { zoom: box(W - 38), collapse: box(W - 20) } : {}),
    },
  };
}

// ── Painting ─────────────────────────────────────────────────────────────

/** Twinkles and confetti for one 48px period, for a bar `rows` tall: [x, share of the height, kind]. */
const SKY = [[6, 0.14, 'twinkle'], [22, 0.05, 'fleckL'], [41, 0.24, 'fleckR'], [12, 0.9, 'fleckR'], [27, 0.8, 'pink'], [43, 0.92, 'twinkle'], [33, 0.36, 'dim']];
function paintSky(r, x0, x1, y0, rows, p) {
  // Only whole motifs, so a tile never starts or ends on a cut star.
  for (let base = Math.floor(x0 / TILE) * TILE; base < x1; base += TILE) for (const [dx, share, kind] of SKY) {
    const x = base + dx, y = y0 + Math.round(share * (rows - 1));
    if (x - 2 < x0 || x + 2 >= x1 || y - 1 < y0 || y + 1 >= y0 + rows) continue;
    if (kind === 'twinkle') twinkle(r, x, y, p);
    else if (kind === 'dim') r.set(x, y, p.star).set(x + 1, y - 1, p.goldLo);
    else if (kind === 'pink') fleck(r, x, y, 1, p.pink, p.pinkLo);
    else fleck(r, x, y, kind === 'fleckR' ? 1 : -1, p.starHi, p.goldLo);
  }
}

/** The bar: night sky from its lit top edge down to the content. */
function paintBar(r, layout, g, p) {
  const W = layout.width;
  r.fillRect(0, g.barTop, W, g.bar, p.sky).hline(1, g.barTop + 1, W - 2, p.frameLit).vline(1, g.barTop + 1, g.bar - 1, p.frameLit);
  // Rounded shoulders: a 2-1 stair.
  for (const [x, y] of [[0, 0], [1, 0], [0, 1]]) r.set(x, g.barTop + y, null).set(W - 1 - x, g.barTop + y, null);
  for (const name of ['barL', 'barR']) {
    const c = layout.named(name);
    paintSky(r, c.x0, c.x1, g.barTop + 3, g.bar - 7, p);
  }
}

/** The foil plate: a bevelled bar of champagne gold, lightest above the middle. */
function paintPlate(r, layout, g, p) {
  const capL = layout.named('capL'), capR = layout.named('capR');
  const y0 = plateTop(g), x0 = capL.x0 + 1, x1 = capR.x1 - 1;
  for (let i = 0; i < PLATE_H; i++) for (let x = x0; x < x1; x++) {
    const end = Math.min(x - x0, x1 - 1 - x);
    if (end === 0 && (i === 0 || i === PLATE_H - 1)) continue;
    let c = p.plateRows[i];
    if (end === 0) c = p.bronze;
    else if (end === 1 && i > 0 && i < PLATE_H - 1) c = x < capL.x1 ? p.plateRows[1] : p.plateRows[PLATE_H - 2];
    r.set(x, y0 + i, c);
  }
}

/** Sides and bottom: navy with a lit outer edge; the content sits in a gold rule. */
function paintBody(r, layout, g, p) {
  const { width: W, height: H, content: A } = layout;
  r.fillRect(0, A.top, W, H - A.top, p.sky).vline(1, A.top, H - A.top - 1, p.frameLit);
  for (const [name, x] of [['LTwinkle', 4], ['RTwinkle', W - 5]]) {
    const c = layout.named(name), y = c.x0 + Math.floor(c.w / 2);
    if (g.side >= 9) twinkle(r, x, y, p); else r.set(x - 1, y, p.starHi);
  }
  if (g.side >= 9) twinkle(r, layout.named('mid').x0 + MID / 2, A.bottom + 1 + Math.ceil((g.bottomH - 3) / 2), p);
  for (const [x, y] of [[0, 0], [1, 0], [0, 1]]) r.set(x, H - 1 - y, null).set(W - 1 - x, H - 1 - y, null);
}

/** The gold rule round the content, with the dark line the concept sets inside it. */
function paintRule(r, layout, p) {
  const { content: A } = layout;
  const box = (d, c) => {
    const x0 = A.left - d, x1 = A.right + d - 1, y0 = A.top - d, y1 = layout.collapsed ? null : A.bottom + d - 1;
    r.hline(x0, y0, x1 - x0 + 1, c);
    if (y1 === null) return;
    r.hline(x0, y1, x1 - x0 + 1, c).vline(x0, y0, y1 - y0 + 1, c).vline(x1, y0, y1 - y0 + 1, c);
  };
  box(2, p.rule); box(1, p.outline);
}

/** Paint one frame image for a window type in a state ('active' | 'inactive'). */
export function paintFrame(t, state) {
  const { layout, kind, geom } = t, g = G[geom], p = C[state];
  const { width: W, content: A, collapsed } = layout;
  const r = new Raster(W, layout.height);
  paintBar(r, layout, g, p);
  if (!collapsed) paintBody(r, layout, g, p);
  r.fillRect(A.left, A.top, A.right - A.left, A.bottom - A.top, null);
  r.outlineEdges(0, 0, W, layout.height, p.outline);
  paintRule(r, layout, p);
  if (layout.titled) paintPlate(r, layout, g, p);

  const right = layout.named('cornerR');
  if (g.burst) place(r, 'burst', layout.named('burst').x0, 0, state);
  if (g.year) {
    // The numerals stand on the gold rule; the cyan burst goes off behind them.
    const x = right.x0 + 2, y = layout.top - 2 - spriteSize('year').h;
    place(r, 'cyan-burst', x - 2, y - 19, state);
    place(r, 'year', x, y, state);
  }
  if (geom === 'util') place(r, 'cyan-burst', right.x0, 1, state);
  if (geom === 'plain') {
    const c = layout.named('crest');
    if (kind === 'alert') place(r, 'watch', c.x0 + 17, g.barTop - 12, state);
    else place(r, 'burst', c.x0, 0, state);
  }
  if (geom === 'doc' && !collapsed) place(r, 'clock', W - 21, A.bottom + 2, state);
  for (const [role, box] of Object.entries(layout.widgets)) disc(r, box, role, state);
  // R2/R8, R18: a tiled cell repeats its source as drawn, so stray art in the plate would repeat along the window.
  try { layout.lint(r); } catch (err) { throw new Error(`new-year-2027: ${t.name} (${state}): ${err.message}`); }
  // Hidden swatches: title text at (A.left, A.top), shadow at the pixel to its right (TC2).
  r.swatch(A.left, A.top, p.title);
  r.swatch(A.left + 1, A.top, p.titleShadow);
  return r;
}

/** Window type table: wnd# id → description. Active frame = id + 1. */
export function windowTypes() {
  const t = (id, name, kind, opts) => {
    const geom = kind === 'alert' || kind === 'dialog' ? 'plain' : kind;
    return { id, name, kind, geom, layout: frameLayout(spec(geom, opts)) };
  };
  return [
    t(-14336, 'Document Window', 'doc', { widgets: 'all' }),
    t(-14332, 'Collapsed Document Window', 'doc', { widgets: 'all', collapsed: true }),
    t(-14328, 'Dialog', 'dialog'),
    t(-14326, 'Alert', 'alert'),
    t(-14324, 'Movable Modal', 'modal'),
    t(-14322, 'Movable Alert', 'modal'),
    t(-14304, 'Titled Utility Window', 'util', { widgets: 'close' }),
    t(-14300, 'Collapsed Titled Utility Window', 'util', { widgets: 'close', collapsed: true }),
  ];
}
