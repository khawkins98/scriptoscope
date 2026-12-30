// Castle menus (classic Kaleidoscope; the web runtime doesn't draw menus) and
// the scheme's picker icon.
// The resource ids and the slicing rules are in tools/theme-author/control-families.js.
//
//   menu bar      one course of wall: a lit coping row, flat stone, a mortar
//                 line and a dark edge (a battlement can't repeat along a
//                 stretched band, so the merlons stay on the windows)
//   selected      a red banner block with a gold fringe row, parchment text
//   menus         parchment in a dark rim, with an oak rail along the top
import { Raster, openFace, sampleFace, addMenus, MENU_BAR_HEIGHT, encodeIconFamily } from '../../../tools/theme-author/index.js';

const M = {
  barLit: '#cccccc', bar: '#aaaaaa', barShade: '#888888', barEdge: '#333333', barText: '#333333',
  body: '#ffffcc', rim: '#333333', rail: '#996633', railLit: '#cc9966', text: '#333333',
  sel: '#990000', selGold: '#ffcc33', selText: '#ffffcc', divider: '#cccc99',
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
  for (let y = 5; y <= 14; y += 3) r.set(2, y, pressed ? M.selGold : '#666666').set(3, y + 1, pressed ? M.selGold : M.barLit);
  return r;
}

// ── Pull-down and solo menus ─────────────────────────────────────────────
const MENU_C = 4;
function menuBackground(rounded) {
  const n = 2 * MENU_C, art = new Raster(n, n).fillRect(0, 0, n, n, M.rim);
  art.fillRect(1, 1, n - 2, n - 2, M.body);
  // The oak rail along the top (pull-downs hang from the bar; solo menus too).
  art.hline(1, 1, n - 2, M.rail);
  if (rounded) for (const [x, y] of [[0, 0], [n - 1, 0], [0, n - 1], [n - 1, n - 1]]) art.set(x, y, null);
  else for (const [x, y] of [[0, n - 1], [n - 1, n - 1]]) art.set(x, y, null);
  return sampleFace(openFace(art, MENU_C), MENU_C, M.body, M.text);
}
const ITEM_C = 4;
function menuSelected() {
  const n = 2 * ITEM_C, art = new Raster(n, n).fillRect(0, 0, n, n, M.sel);
  art.hline(0, n - 1, n, '#660000');
  return sampleFace(openFace(art, ITEM_C), ITEM_C, M.sel, M.selText);
}
const DIV_C = 6;
function divider() {
  const W = 2 * DIV_C + 2, r = new Raster(W, 2).fillRect(0, 0, W, 2, M.body);
  return r.hline(4, 0, W - 8, M.divider);
}

// ── Scheme icon: a tower with a red roof and a pennant, hand-placed ──────
const ICON32 = [
  '................................',
  '...............kF...............',
  '...............kFFF.............',
  '...............kFFFFF...........',
  '...............kFF..............',
  '...............k................',
  '..............RR................',
  '.............RRRr...............',
  '............RRRRrr..............',
  '...........HRRRRrrr.............',
  '..........HRRRRRrrrr............',
  '.........HRRRRRRRrrrr...........',
  '........HRRRRRRRRRrrrr..........',
  '.......HRRRRRRRRRRRrrrrr........',
  '......HRRRRRRRRRRRRRrrrrr.......',
  '.....rrrrrrrrrrrrrrrrrrrrr......',
  '.......oLaaaaaaaaaaaass.o.......',
  '.......oLaaaaammaaaaass.o.......',
  '.......oLmmmmmmmmmmmmmm.o.......',
  '.......oLbbbbkkbbbbbbss.o.......',
  '.......oLbbbbkkbbbbbbss.o.......',
  '.......oLmmmmkkmmmmmmmm.o.......',
  '.......oLaaaakkaaamaass.o.......',
  '.......oLaaaaaaaaamaass.o.......',
  '.......oLmmmmmmmmmmmmmm.o.......',
  '.......oLbbbmbbbbbbbbss.o.......',
  '.......oLbbbmbbbkkkkbss.o.......',
  '.......oLmmmmmmmkkkkmmm.o.......',
  '.......oLaaaaaaakkkkass.o.......',
  '.......oLaaaaaaakkkkass.o.......',
  '.......oooooooooooooooooo.......',
  '................................',
];
export function icon32() {
  const rows = ICON32.map((row) => row.replace(/(\w)\.o/, '$1$1o')); // the drum's right wall
  return new Raster(32, 32).sprite(0, 0, rows, {
    k: '#333333', F: '#cc3333', R: '#993333', r: '#660000', H: '#cc6666',
    o: '#333333', L: '#cccccc', a: '#aaaaaa', b: '#999999', s: '#777777', m: '#666666',
  });
}
export function icon16() {
  const rows = [
    '................',
    '.......kFF......',
    '.......kF.......',
    '.......RR.......',
    '......RRRr......',
    '.....HRRRrr.....',
    '....HRRRRRrr....',
    '...rrrrrrrrrr...',
    '....oLaaaasso...',
    '....oLmmmmmmo...',
    '....oLbkkbbso...',
    '....oLbkkbbso...',
    '....oLmmmmmmo...',
    '....oLaaaasso...',
    '....oooooooo....',
    '................',
  ];
  return new Raster(16, 16).sprite(0, 0, rows, {
    k: '#333333', F: '#cc3333', R: '#993333', r: '#660000', H: '#cc6666',
    o: '#333333', L: '#cccccc', a: '#aaaaaa', b: '#999999', s: '#777777', m: '#666666',
  });
}

export function build(add) {
  addMenus(add, {
    bar: menuBarFace(), barSelected: menuBarSelected(), background: menuBackground, selected: menuSelected(), divider: divider(), grabber,
    menuSide: 2, itemCorner: ITEM_C,
  });
  for (const res of encodeIconFamily(-16455, { large: icon32(), small: icon16(), name: 'Kaleidoscope Scheme Icon', dither4: false })) add(res.type, res.id, res.data, res.name);
}
