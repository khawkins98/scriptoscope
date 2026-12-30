// Bonn's Finder icons: a sandstone folder with the city rule (yellow over red) along
// its foot and a cherry blossom on the tab; the Trash is a green park bin, with
// blossom spilling out when full.
import { Raster, addFinderIcons } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active;
const BLOSSOM = { 32: ['.##.##.', '#######', '##.o.##', '.#ooo#.', '##.o.##', '#######', '.##.##.'], 16: ['.#.', '#o#', '.#.'] };
const blossom = (r, x, y, size) => r.sprite(x, y, BLOSSOM[size], { '#': A.blossom, o: A.blossomLo });

function folder(size) {
  const r = new Raster(size, size), big = size === 32;
  const [x, w, tab, back, front, bottom] = big ? [1, 30, 5, 9, 13, 28] : [1, 14, 2, 4, 6, 14];
  // The back leaf and its tab, then the lit front leaf.
  r.fillRect(x, back, w, bottom - back, A.stoneLo).fillRect(x + 1, tab, big ? 13 : 6, back - tab, A.stoneLo);
  r.outlineEdges(0, 0, size, size, A.outline);
  r.fillRect(x, front, w, bottom - front, A.stone).strokeRect(x, front, w, bottom - front, A.outline);
  r.hline(x + 1, front + 1, w - 2, A.stoneHi);
  if (big) {
    r.vline(x + 1, front + 1, bottom - front - 2, A.stoneHi);
    r.hline(x + 1, bottom - 4, w - 2, A.yellow).hline(x + 1, bottom - 3, w - 2, A.yellow).hline(x + 1, bottom - 2, w - 2, A.red);
    blossom(r, 22, 7, 32);
  } else {
    r.hline(x + 1, bottom - 2, w - 2, A.red);
    blossom(r, 11, 3, 16);
  }
  return r;
}

function trash(size, full) {
  const r = new Raster(size, size);
  if (size === 32) {
    if (full) {
      // A heap of blossom, with the lid pushed off.
      r.fillRoundRect(7, 4, 18, 12, 6, A.blossom).outlineEdges(0, 0, 32, 32, A.outline);
      for (const [x, y] of [[11, 6], [16, 8], [20, 7], [13, 10], [9, 9], [18, 5]]) r.set(x, y, A.blossomLo).set(x + 1, y, A.blossomHi);
    } else {
      r.fillRect(13, 3, 6, 3, A.outline).fillRect(14, 4, 4, 2, A.skyHi);
      r.fillRect(6, 5, 20, 5, A.sky).strokeRect(6, 5, 20, 5, A.outline).hline(7, 6, 18, A.skyHi);
    }
    for (let y = 9; y < 30; y++) {
      const inset = Math.floor((y - 9) / 8), x = 7 + inset, w = 18 - 2 * inset;
      r.hline(x, y, w, A.sky).set(x + 1, y, A.skyHi).set(x + w - 2, y, A.skyLo).set(x, y, A.outline).set(x + w - 1, y, A.outline);
      if (y > 14 && y < 27) for (const rib of [12, 16, 20]) r.set(rib, y, A.skyLo).set(rib - 1, y, A.skyHi);
    }
    r.hline(9, 29, 14, A.outline).hline(7, 9, 18, A.outline);
    r.hline(8, 11, 16, A.yellow).hline(8, 12, 16, A.red);
  } else {
    if (full) r.fillRoundRect(3, 1, 10, 7, 3, A.blossom).outlineEdges(0, 0, 16, 16, A.outline).set(6, 3, A.blossomLo).set(9, 4, A.blossomLo);
    else r.hline(6, 1, 4, A.outline).fillRect(3, 2, 10, 3, A.sky).strokeRect(3, 2, 10, 3, A.outline).hline(4, 3, 8, A.skyHi);
    r.fillRect(4, 5, 8, 10, A.sky).strokeRect(4, 5, 8, 10, A.outline).vline(5, 7, 7, A.skyHi).vline(8, 8, 5, A.skyLo).hline(5, 6, 6, A.red);
  }
  return r;
}

/** The scheme's shield: a black cross on white over the red field, inspired by the city's arms. */
const SHIELD = {
  32: ['###########', '#wwwwXwwww#', '#wwwwXwwww#', '#wXXXXXXXw#', '#wwwwXwwww#', '#rrrrrrrrr#', '#rryyyyyrr#', '.#rryyyrr#.', '..#rrrrr#..', '...##r##...', '.....#.....'],
  16: ['#######', '#wwXww#', '#wXXXw#', '#rrrrr#', '.#ryr#.', '..###..'],
};
const system = (size) => new Raster(SHIELD[size][0].length, SHIELD[size].length)
  .sprite(0, 0, SHIELD[size], { '#': A.outline, w: A.arms.white, X: A.arms.cross, r: A.arms.red, y: A.arms.gold });

export function build(add) {
  addFinderIcons(add, { folder, trash, system, ink: A.red, emblemAt: { 32: [16, 19.5], 16: [8, 9.5] } });
}
