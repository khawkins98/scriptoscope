// Bonn menus: the menu bar is the title bar's sandstone with its city rule
// (yellow over red) along the bottom; pull-down and pop-up menus are white
// panels with the dark sandstone outline; the selected title and item are the
// city red with cream text. Plus the application-menu grabber.
//
// Menu faces repeat ONE middle column/row (addMenus in the toolkit), so nothing
// can tile along the bar: the blossom branch the brief asks for isn't
// expressible, and the bar keeps the title bar's rows instead.
import { Raster, openFace, sampleFace, addMenus, MENU_BAR_HEIGHT } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active;
const BAR_C = MENU_BAR_HEIGHT / 2;

/** The bar's rows: lit, sandstone, then the city rule and the outline. */
function barRows(width, fill = A.stone, lit = A.stoneHi) {
  const r = new Raster(width, MENU_BAR_HEIGHT).fillRect(0, 0, width, MENU_BAR_HEIGHT, fill);
  r.hline(0, 0, width, lit);
  r.hline(0, MENU_BAR_HEIGHT - 4, width, A.stoneLo).hline(0, MENU_BAR_HEIGHT - 3, width, A.yellow).hline(0, MENU_BAR_HEIGHT - 2, width, A.red).hline(0, MENU_BAR_HEIGHT - 1, width, A.outline);
  return r;
}

const menuBarFace = () => sampleFace(openFace(barRows(2 * BAR_C), BAR_C), BAR_C, A.stone, A.outline);
const menuBarSelected = () => sampleFace(openFace(barRows(2 * BAR_C, A.red, A.red), BAR_C), BAR_C, A.red, A.title);

/** Application menu grabber, 6×20: three mortar notches on the bar. */
function grabber(pressed) {
  const r = barRows(6, pressed ? A.stoneLo : A.stone, pressed ? A.mortar : A.stoneHi);
  for (let y = 4; y <= 12; y += 4) r.set(2, y, A.mortar).set(3, y, A.mortar).set(3, y + 1, A.stoneHi);
  return r;
}

// Pull-down (square top, it hangs from the bar) and solo menus: a white panel
// with the outline, drawn 1px outside the items. Corners on a 1px cut.
const MENU_C = 4;
function menuBackground(rounded) {
  const n = 2 * MENU_C;
  const art = new Raster(n, n).fillRect(0, 0, n, n, A.outline).fillRect(1, 1, n - 2, n - 2, C.body);
  // A 2px shade on the right and bottom edges inside the outline would stretch
  // with the bands; keep it to the outline and cut the rounded corners.
  for (const [x, y, top] of [[0, 0, true], [n - 1, 0, true], [0, n - 1, false], [n - 1, n - 1, false]]) {
    if (top && !rounded) continue;
    art.set(x, y, null);
  }
  return sampleFace(openFace(art, MENU_C), MENU_C, C.body, '#000000');
}

// Selected item: the city red across the item, a dark bottom row.
const ITEM_C = 6;
function menuSelected() {
  const n = 2 * ITEM_C;
  const art = new Raster(n, n).fillRect(0, 0, n, n, A.red).hline(0, n - 1, n, A.redLo);
  return sampleFace(openFace(art, ITEM_C), ITEM_C, A.red, A.title);
}

// Divider: a sandstone line with 4px margins.
const DIV_C = 6;
function divider() {
  const W = 2 * DIV_C + 2, r = new Raster(W, 2).fillRect(0, 0, W, 2, C.body);
  r.hline(4, 0, W - 8, A.stoneLo);
  return r;
}

export function build(add) {
  addMenus(add, {
    bar: menuBarFace(), barSelected: menuBarSelected(), background: menuBackground, selected: menuSelected(), divider: divider(), grabber,
    menuSide: 1, itemCorner: ITEM_C,
  });
}
