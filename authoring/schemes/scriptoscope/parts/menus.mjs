import {
  Raster, encodePpat, encodeIconFamily, encodeClut, encodeHeaderClut, openFace, sampleFace, addMenus,
  MENU_BAR_HEIGHT, addFinderColours,
} from '../../../../tools/theme-author/index.js';
import { C } from '../palette.mjs';

const M = {
  bar: C.paper,
  barSheen: C.white,
  barLine: C.shade,
  barText: C.text,
  menuBody: C.white,
  menuEdge: C.outline,
  menuText: C.text,
  divider: C.shade,
  grip: C.deep,
  gripLight: C.white,
};

// ── Menu bar ──────────────────────────────────────────────────────────────
// c = s = 10 on a 20 px bar: the whole bar is corners and top/bottom bands, so
const BAR_C = MENU_BAR_HEIGHT / 2;

function barArt(width) {
  const r = new Raster(width, MENU_BAR_HEIGHT);
  r.fillRect(0, 0, width, MENU_BAR_HEIGHT - 1, M.bar).hline(0, 0, width, M.barSheen);
  r.hline(0, MENU_BAR_HEIGHT - 1, width, M.barLine);
  return r;
}

function menuBarFace() {
  return sampleFace(openFace(barArt(2 * BAR_C), BAR_C), BAR_C, M.bar, M.barText);
}

/** Selected menu title: an accent pill on the bar, white text. */
function menuBarSelected(fill) {
  const r = barArt(2 * BAR_C);
  r.fillRect(0, 1, 2 * BAR_C, MENU_BAR_HEIGHT - 2, fill);
  return sampleFace(openFace(r, BAR_C), BAR_C, fill, '#ffffff');
}

/** Application menu grabber (Mac OS 8 application switcher), 6×20. */
function grabber(pressed) {
  const r = barArt(6);
  if (pressed) r.fillRect(0, 1, 6, MENU_BAR_HEIGHT - 2, C.accent);
  for (let y = 5; y <= 14; y += 3) {
    r.set(2, y, pressed ? C.white : M.grip).set(3, y, pressed ? C.white : M.grip);
    r.set(3, y + 1, pressed ? C.accentDeep : M.gripLight);
  }
  return r;
}

// ── Pull-down and solo menus ──────────────────────────────────────────────
// The background face carries the 1 px frame (it is drawn 1 px outside the
// items). Pull-downs hang square from the bar and round their bottom corners;
// solo (pop-up / contextual) menus round all four.
const MENU_C = 4;

function menuBackground(corners) {
  const n = 2 * MENU_C;
  const art = new Raster(n, n);
  art.fillRect(0, 0, n, n, M.menuBody);
  const cut = { tl: [0, 0, 1, 1], tr: [n - 1, 0, -1, 1], bl: [0, n - 1, 1, -1], br: [n - 1, n - 1, -1, -1] };
  for (const k of corners) {
    const [x, y, dx, dy] = cut[k];
    art
      .set(x, y, null)
      .set(x + dx, y, null)
      .set(x, y + dy, null);
  }
  art.outlineEdges(0, 0, n, n, M.menuEdge);
  return sampleFace(openFace(art, MENU_C), MENU_C, M.menuBody, M.menuText);
}

// Selected item: an accent pill inside the item rectangle, on the menu body.
const ITEM_C = 6;
function menuSelected() {
  const n = 2 * ITEM_C;
  const art = new Raster(n, n).fillRect(0, 0, n, n, C.accent);
  return sampleFace(openFace(art, ITEM_C), ITEM_C, C.accent, '#ffffff');
}

// Divider: a hairline with 4 px margins, drawn at its own 2 px height.
const DIV_C = 6;
function divider() {
  const W = 2 * DIV_C + 2,
    r = new Raster(W, 2).fillRect(0, 0, W, 2, M.menuBody);
  r.hline(4, 0, W - 8, M.divider);
  return r;
}

// ── Desktop pattern ───────────────────────────────────────────────────────
// Solid neutral uses one exact stored system-palette entry.
function desktopPattern() {
  return new Raster(8, 8).fillRect(0, 0, 8, 8, '#cccccc');
}

// Original picker icon: six site-mark tiles, rotated -8 degrees with binary masks.
export function schemeIcon(size, colors = C.mark) {
  const r = new Raster(size, size),
    scale = size / 32,
    angle = (8 * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  // site-shell.css: 21px square, three columns/two rows, 2px gaps.
  const width = (21 - 4) / 3, height = (21 - 2) / 2;
  const stepX = width + 2, stepY = height + 2;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size / 2) / scale,
        dy = (y + 0.5 - size / 2) / scale;
      const u = dx * cos - dy * sin + 10.5,
        v = dx * sin + dy * cos + 10.5;
      const col = Math.floor(u / stepX),
        row = Math.floor(v / stepY);
      if (u >= 0 && u < 21 && v >= 0 && v < 21 && u % stepX < width && v % stepY < height)
        r.set(x, y, colors[row * 3 + col]);
    }
  return r;
}

export function build(add, { C }) {
  addMenus(add, {
    bar: menuBarFace(),
    barSelected: menuBarSelected(C.accent),
    background: (solo) => menuBackground(solo ? ['tl', 'tr', 'bl', 'br'] : ['bl', 'br']),
    selected: menuSelected(),
    divider: divider(),
    grabber,
    menuSide: 1,
    itemCorner: ITEM_C,
  });

  // Patterns.
  add('ppat', 17, encodePpat(desktopPattern(), { gamma: false }), 'Desktop Pattern');
  add('ppat', 42, encodePpat(new Raster(8, 8).fillRect(0, 0, 8, 8, C.body)), 'Utility Pattern');

  addFinderColours(add, {
    desktop: [C.white, C.text, 42],
    iconView: [C.body, C.text, 42],
    listView: [C.body, C.text, 42],
    sortColumn: [C.paper, C.text, 42],
    divider: [C.shade, C.text, 42],
  });

  // Header colour tables (part codes: frame, fill, text, tinges, bevels).
  const A = C.active,
    I = C.inactive;
  add(
    'clut',
    -14336,
    encodeHeaderClut({
      frame: C.ink,
      fill: C.paper,
      text: A.title,
      lightTinge: C.white,
      darkTinge: C.shade,
      lightBevel: C.white,
      darkBevel: C.shade,
    }),
    'Active Header',
  );
  add(
    'clut',
    -14335,
    encodeHeaderClut({
      frame: C.deep,
      fill: C.paper,
      text: I.title,
      lightTinge: C.white,
      darkTinge: C.shade,
      lightBevel: C.white,
      darkBevel: C.shade,
    }),
    'Inactive Header',
  );
  const ramp = [C.white, C.paper, C.shade, C.accentLight, C.deep, C.accent, C.accentDeep, C.ink];
  add('clut', 300, encodeClut(ramp.map((color, value) => ({ value, color }))), 'Slider & Focus Ring Colors');

  // The icon Kaleidoscope's scheme picker shows.
  for (const res of encodeIconFamily(-16455, {
    large: schemeIcon(32),
    small: schemeIcon(16),
    name: 'Kaleidoscope Scheme Icon',
    dither4: false,
  })) {
    add(res.type, res.id, res.data, res.name);
  }
}
