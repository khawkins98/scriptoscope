// Castle's Finder icons: the folder is an oak gate, banded in iron, under a stone
// battlement; the Trash is an oak barrel, with scrolls sticking out when full.
import { Raster, addFinderIcons } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active, W = C.wood;

function folder(size) {
  const r = new Raster(size, size);
  const big = size === 32;
  const [x, w, top, wall, gate, bottom] = big ? [1, 30, 4, 8, 12, 28] : [1, 14, 2, 4, 6, 14];
  const [merlon, gap] = big ? [6, 2] : [2, 1];
  // The battlement: merlons, then the wall behind the gate.
  r.fillRect(x, wall, w, bottom - wall, A.stone[0]);
  for (let mx = x; mx < x + w; mx += merlon + gap) r.fillRect(mx, top, Math.min(merlon, x + w - mx), wall - top, A.stone[0]);
  r.outlineEdges(0, 0, size, size, A.outline);
  if (big) for (let mx = x; mx < x + w; mx += merlon + gap) r.hline(mx + 1, top + 1, merlon - 2, A.plateHi);
  r.hline(x + 1, wall + 1, w - 2, A.stoneHi);
  if (big) for (let bx = x + 5; bx < x + w - 1; bx += 7) r.set(bx, wall + 2, A.mortar);
  // The gate: planks and two iron bands.
  r.fillRect(x, gate, w, bottom - gate, W.face).strokeRect(x, gate, w, bottom - gate, A.outline);
  r.hline(x + 1, gate + 1, w - 2, W.grain);
  for (let px = x + (big ? 5 : 4); px < x + w - 1; px += big ? 5 : 4) r.vline(px, gate + 2, bottom - gate - 3, W.lo);
  if (big) for (const y of [gate + 2, bottom - 3]) for (const nx of [x + 2, x + w - 3]) r.set(nx, y, A.outline);
  return r;
}

function trash(size, full) {
  const r = new Raster(size, size);
  if (size === 32) {
    if (full) {
      // Three scrolls, tied in red.
      for (const [x, y] of [[8, 3], [13, 1], [18, 4]]) {
        r.fillRect(x, y, 6, 12, W.text).strokeRect(x, y, 6, 12, A.outline).vline(x + 4, y + 1, 9, W.grain);
        r.hline(x + 1, y + 4, 4, A.clothHi);
      }
    }
    barrel(r, 6, 8, 20, 22, [12, 24]);
    // The open rim.
    r.fillRect(8, 9, 16, 2, full ? W.lo : A.outline);
  } else {
    if (full) for (const [x, y] of [[4, 1], [8, 0]]) r.fillRect(x, y, 4, 6, W.text).strokeRect(x, y, 4, 6, A.outline);
    barrel(r, 3, 4, 10, 11, [6, 11]);
    r.hline(4, 5, 8, A.outline);
  }
  return r;
}

/** Oak staves, bulging by a pixel or two at the middle, with iron hoops at the given rows. */
function barrel(r, x, y, w, h, hoops) {
  const bulge = w > 12 ? 2 : 1;
  for (let i = 0; i < h; i++) {
    const inset = Math.round(bulge * (Math.abs(i - (h - 1) / 2) / (h / 2)) ** 2);
    const left = x + inset, width = w - 2 * inset;
    const hoop = hoops.some((at) => y + i === at || (w > 12 && y + i === at + 1));
    r.hline(left, y + i, width, hoop ? A.iron : W.face);
    r.set(left + 1, y + i, hoop ? A.ironHi : W.grain).set(left + 2, y + i, hoop ? A.ironHi : W.grain);
    r.set(left + width - 2, y + i, hoop ? A.outline : W.lo);
    if (!hoop && w > 12) for (const s of [6, 10, 14]) r.set(x + s, y + i, W.lo);
    r.set(left, y + i, A.outline).set(left + width - 1, y + i, A.outline);
  }
  r.hline(x + bulge, y, w - 2 * bulge, A.outline).hline(x + bulge, y + h - 1, w - 2 * bulge, A.outline);
}

/** The keep: two towers and a gatehouse, in the emblem gold. */
const KEEP = {
  32: ['#.#.#...#.#.#', '#####...#####', '#####...#####', '.###.#.#.###.', '.###########.', '.###########.', '.#####.#####.', '.####...####.', '.####...####.', '.####...####.'],
  16: ['#.#.#.#', '###.###', '#######', '###.###', '###.###'],
};
const system = (size) => new Raster(KEEP[size][0].length, KEEP[size].length).sprite(0, 0, KEEP[size], { '#': A.gold });

export function build(add) {
  addFinderIcons(add, { folder, trash, system, ink: A.gold, emblemAt: { 32: [16, 20], 16: [8, 10] } });
}
