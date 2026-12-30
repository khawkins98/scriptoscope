// Midnight 2027 menus (classic Kaleidoscope; the web runtime doesn't draw
// menus) and the scheme's picker icon (a firework over the night, art.mjs).
// The resource ids and the slicing rules are in tools/theme-author/control-families.js.
//
//   menu bar      the night bar: a lit top row, flat navy, a gold rule, white text
//   selected      a gold block with a shade row, navy text
//   menus         white in a navy rim, with a gold rail along the top
import { Raster, openFace, sampleFace, addMenus, MENU_BAR_HEIGHT, encodeIconFamily } from '../../../tools/theme-author/index.js';
import { schemeIcon } from './art.mjs';

const M = {
  barLit: '#003366', bar: '#000033', barShade: '#cc9933', barEdge: '#000022', barText: '#ffffff',
  body: '#ffffff', rim: '#000033', rail: '#ffcc33', railLit: '#ffffcc', text: '#000033',
  sel: '#ffcc33', selGold: '#cc9933', selText: '#000033', divider: '#cccccc',
};

// ── Menu bar ─────────────────────────────────────────────────────────────
const BAR_C = MENU_BAR_HEIGHT / 2;
function barArt(width) {
  const r = new Raster(width, MENU_BAR_HEIGHT).fillRect(0, 0, width, MENU_BAR_HEIGHT, M.bar);
  r.hline(0, 0, width, M.barLit).hline(0, MENU_BAR_HEIGHT - 2, width, M.barShade).hline(0, MENU_BAR_HEIGHT - 1, width, M.barEdge);
  return r;
}
const menuBarFace = () => sampleFace(openFace(barArt(2 * BAR_C), BAR_C), BAR_C, M.bar, M.barText);
function menuBarSelected() {
  const r = barArt(2 * BAR_C);
  r.fillRect(0, 1, 2 * BAR_C, MENU_BAR_HEIGHT - 3, M.sel).hline(0, MENU_BAR_HEIGHT - 3, 2 * BAR_C, M.selGold);
  return sampleFace(openFace(r, BAR_C), BAR_C, M.sel, M.selText);
}
function grabber(pressed) {
  const r = barArt(6);
  if (pressed) r.fillRect(0, 1, 6, MENU_BAR_HEIGHT - 3, M.sel);
  for (let y = 5; y <= 14; y += 3) r.set(2, y, pressed ? M.selText : '#336699').set(3, y + 1, pressed ? M.selText : '#ffcc33');
  return r;
}

// ── Pull-down and solo menus ─────────────────────────────────────────────
const MENU_C = 4;
function menuBackground(rounded) {
  const n = 2 * MENU_C, art = new Raster(n, n).fillRect(0, 0, n, n, M.rim);
  art.fillRect(1, 1, n - 2, n - 2, M.body);
  // The gold rail along the top (pull-downs hang from the bar; solo menus too).
  art.hline(1, 1, n - 2, M.rail);
  if (rounded) for (const [x, y] of [[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1]]) art.set(x, y, null);
  else for (const [x, y] of [[0, n - 1], [n - 1, n - 1]]) art.set(x, y, null);
  return sampleFace(openFace(art, MENU_C), MENU_C, M.body, M.text);
}
const ITEM_C = 4;
function menuSelected() {
  const n = 2 * ITEM_C, art = new Raster(n, n).fillRect(0, 0, n, n, M.sel);
  art.hline(0, n - 1, n, M.selGold);
  return sampleFace(openFace(art, ITEM_C), ITEM_C, M.sel, M.selText);
}
const DIV_C = 6;
function divider() {
  const W = 2 * DIV_C + 2, r = new Raster(W, 2).fillRect(0, 0, W, 2, M.body);
  return r.hline(4, 0, W - 8, M.divider);
}

export function build(add) {
  addMenus(add, {
    bar: menuBarFace(), barSelected: menuBarSelected(), background: menuBackground, selected: menuSelected(), divider: divider(), grabber,
    menuSide: 2, itemCorner: ITEM_C,
  });
  for (const res of encodeIconFamily(-16455, { large: schemeIcon(32), small: schemeIcon(16), name: 'Kaleidoscope Scheme Icon', dither4: false })) add(res.type, res.id, res.data, res.name);
}
