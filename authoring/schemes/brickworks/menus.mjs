// Brickworks menus (classic Kaleidoscope only; the web runtime doesn't draw
// menus). The face model and ids are addMenus' in
// tools/theme-author/control-families.js (corpus author labels,
// docs/spec/corpus-corroborated-ids.md):
//
//   cicn+cinf -12240 menu bar · -12239 menu bar item · -12238 selected title
//             -12237 pull-down background · -12236 selected item · -12235 divider
//             -12234 solo menu · -12233 selected solo item · -12232 solo divider
//   cicn      -12231 / -12230 application menu grabber, normal / pressed
//
// Menu faces are cinf faces: c×c corners copied 1:1, the s-thick edge bands
// repeat their first middle column/row, the middle is ONE colour at bgPixel.
// So each face is drawn at its smallest size and split open by two middle
// rows and columns (`opened`), where the hidden samples live. Studs can't
// repeat along a stretched band, so the bar is a plain plate: what makes it
// a brick is the four-step plastic shading (palette.mjs) and the outline.
//
//   menu bar      a yellow plate: lit top row, face, a shaded row and the
//                 warm near-black outline along the bottom
//   selected      a red brick (white text): titles in the bar and menu items
//   menus         a white tile in the outline, rounded 1px at the corners
//   divider       a grey groove between two light rows
//   grabber       two little studs on the yellow plate (red when pressed)
import { Raster, openFace, sampleFace, addMenus, MENU_BAR_HEIGHT } from '../../../tools/theme-author/index.js';
import { BRICK, OUTLINE, INK } from './palette.mjs';

const Y = BRICK.yellow, R = BRICK.red, W = BRICK.white;

// ── Menu bar ─────────────────────────────────────────────────────────────
const BAR_C = MENU_BAR_HEIGHT / 2;
function plate(width, brick) {
  const r = new Raster(width, MENU_BAR_HEIGHT).fillRect(0, 0, width, MENU_BAR_HEIGHT, brick.base);
  return r.hline(0, 0, width, brick.hi).hline(0, MENU_BAR_HEIGHT - 2, width, brick.lo).hline(0, MENU_BAR_HEIGHT - 1, width, OUTLINE);
}
const menuBarFace = () => sampleFace(openFace(plate(2 * BAR_C, Y), BAR_C), BAR_C, Y.base, INK);
const menuBarSelected = () => sampleFace(openFace(plate(2 * BAR_C, R), BAR_C), BAR_C, R.base, '#ffffff');

/** 6×20: two studs, each a lit upper-left arc and a shaded lower-right one. */
function grabber(pressed) {
  const b = pressed ? R : Y, r = plate(6, b);
  for (const y of [4, 10]) r.sprite(1, y, ['.hh.', 'hbbl', 'hbbl', '.ll.'], { h: b.hi, b: b.base, l: b.deep });
  return r;
}

// ── Pull-down and solo menus ─────────────────────────────────────────────
const MENU_C = 4;
function menuBackground(rounded) {
  const n = 2 * MENU_C, art = new Raster(n, n).fillRect(0, 0, n, n, OUTLINE).fillRect(1, 1, n - 2, n - 2, '#ffffff');
  for (const [x, y, top] of [[0, 0, true], [n - 1, 0, true], [0, n - 1, false], [n - 1, n - 1, false]]) {
    if (top && !rounded) continue; // a pull-down hangs square from the bar
    art.set(x, y, null);
  }
  return sampleFace(openFace(art, MENU_C), MENU_C, '#ffffff', INK);
}
const ITEM_C = 4;
function menuSelected() {
  const n = 2 * ITEM_C, art = new Raster(n, n).fillRect(0, 0, n, n, R.base);
  art.hline(0, 0, n, R.hi).hline(0, n - 1, n, R.lo);
  return sampleFace(openFace(art, ITEM_C), ITEM_C, R.base, '#ffffff');
}
const DIV_C = 6;
function divider() {
  const Wd = 2 * DIV_C + 2, r = new Raster(Wd, 2).fillRect(0, 0, Wd, 2, '#ffffff');
  return r.hline(3, 0, Wd - 6, W.deep).hline(3, 1, Wd - 6, W.hi);
}

export function build(add) {
  addMenus(add, {
    bar: menuBarFace(), barSelected: menuBarSelected(), background: menuBackground, selected: menuSelected(), divider: divider(), grabber,
    menuSide: 1, itemCorner: ITEM_C,
  });
}
