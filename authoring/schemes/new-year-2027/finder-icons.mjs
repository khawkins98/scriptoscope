// Midnight 2027's Finder icons: the folder is a navy invitation edged in gold, with a
// spark on its tab; the Trash is a silver ice bucket, with a bottle in it when full.
import { Raster, addFinderIcons } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active, S = C.inactive;

/** A box filled with `face`, rimmed in gold (lit above, shaded below) inside the dark outline. */
function rimmed(r, x, y, w, h, face) {
  r.fillRect(x, y, w, h, face).strokeRect(x, y, w, h, A.outline).strokeRect(x + 1, y + 1, w - 2, h - 2, A.gold);
  return r.hline(x + 1, y + h - 2, w - 2, A.goldLo).vline(x + w - 2, y + 2, h - 3, A.goldLo);
}

function folder(size) {
  const r = new Raster(size, size);
  if (size === 32) {
    rimmed(r, 1, 5, 14, 12, A.skyHi);
    rimmed(r, 1, 9, 30, 19, A.skyHi);
    rimmed(r, 1, 12, 30, 17, A.sky);
    // The spark over the right-hand end.
    r.vline(26, 3, 9, A.gold).hline(22, 7, 9, A.gold).fillRect(25, 6, 3, 3, A.gold).set(26, 7, A.spark);
    return r;
  }
  rimmed(r, 1, 2, 7, 6, A.skyHi);
  rimmed(r, 1, 5, 14, 10, A.sky);
  return r.vline(12, 1, 3, A.gold).hline(11, 2, 3, A.gold);
}

function trash(size, full) {
  const r = new Raster(size, size);
  if (size === 32) {
    if (full) {
      // The bottle leans on the rim: gold foil, then green-dark glass, among ice.
      for (let i = 0; i < 13; i++) r.hline(19 - Math.floor(i / 3), 1 + i, i < 6 ? 5 : 7, A.outline).hline(20 - Math.floor(i / 3), 1 + i, i < 6 ? 3 : 5, i < 6 ? A.gold : A.skyHi);
      r.hline(19, 0, 5, A.outline);
      for (const [x, y] of [[9, 8], [12, 6], [22, 8]]) r.fillRect(x, y, 5, 5, '#ccffff').strokeRect(x, y, 5, 5, S.outline).set(x + 1, y + 1, '#ffffff');
    }
    // Ring handles, the rim, and the tapering bucket.
    for (const x of [2, 26]) r.strokeRect(x, 14, 4, 6, S.outline).strokeRect(x + 1, 15, 2, 4, A.gold);
    for (let y = 13; y < 30; y++) {
      const inset = Math.floor((y - 13) / 5), x = 6 + inset, w = 20 - 2 * inset;
      r.hline(x, y, w, S.gold).fillRect(x + 2, y, 3, 1, '#ffffff').fillRect(x + w - 5, y, 4, 1, S.goldLo);
      r.set(x, y, S.outline).set(x + w - 1, y, S.outline);
    }
    r.fillRect(4, 10, 24, 4, S.goldHi).strokeRect(4, 10, 24, 4, S.outline).hline(5, 12, 22, A.gold);
    if (!full) r.fillRect(6, 9, 20, 2, S.outline);
    r.hline(9, 29, 14, S.outline);
    r.hline(9, 21, 14, A.gold).hline(9, 22, 14, A.goldLo);
  } else {
    if (full) r.fillRect(8, 0, 4, 6, A.outline).fillRect(9, 1, 2, 2, A.gold).fillRect(9, 3, 2, 3, A.skyHi).fillRect(4, 3, 3, 3, '#ccffff');
    else r.hline(3, 4, 10, S.outline);
    r.fillRect(2, 5, 12, 3, S.goldHi).strokeRect(2, 5, 12, 3, S.outline).hline(3, 6, 10, A.gold);
    r.fillRect(3, 8, 10, 7, S.gold).strokeRect(3, 7, 10, 8, S.outline).fillRect(5, 8, 1, 6, '#ffffff').fillRect(10, 8, 2, 6, S.goldLo);
  }
  return r;
}

/** A firework burst: gold rays, pink and cyan sparks. */
const BURST = {
  32: ['.....g.....', '.p...g...c.', '..g..g..g..', '...g.g.g...', '....www....', 'ggggwwwgggg', '....www....', '...g.g.g...', '..g..g..g..', '.c...g...p.', '.....g.....'],
  16: ['p..g..c', '.g.g.g.', '..www..', '.g.g.g.', 'c..g..p'],
};
const system = (size) => new Raster(BURST[size][0].length, BURST[size].length)
  .sprite(0, 0, BURST[size], { g: A.gold, w: A.spark, p: A.pink, c: A.cyan });

export function build(add) {
  addFinderIcons(add, { folder, trash, system, ink: A.gold, emblemAt: { 32: [16, 20.5], 16: [8, 10] } });
}
