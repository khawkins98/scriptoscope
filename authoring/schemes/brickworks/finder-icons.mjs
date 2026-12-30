// Brickworks' Finder icons: the folder is a yellow brick with four studs in front of
// a blue one; the Trash is a bin of grey bricks, with loose bricks in it when full.
import { Raster, addFinderIcons } from '../../../tools/theme-author/index.js';
import { BRICK, OUTLINE } from './palette.mjs';

/** A brick face-on, with studs: lit top row and left column, shaded right and bottom. */
function brick(r, x, y, w, h, c, studs = [], [sw, sh] = [4, 2]) {
  for (const sx of studs) r.fillRect(sx, y - sh, sw, sh + 1, OUTLINE).fillRect(sx + 1, y - sh + 1, sw - 2, sh, c.hi);
  r.fillRect(x, y, w, h, c.base).strokeRect(x, y, w, h, OUTLINE);
  if (w > 4 && h > 4) r.hline(x + 1, y + 1, w - 2, c.hi).vline(x + w - 2, y + 2, h - 3, c.lo).hline(x + 1, y + h - 2, w - 2, c.lo);
  return r;
}

function folder(size) {
  const r = new Raster(size, size);
  if (size === 32) {
    brick(r, 1, 6, 15, 10, BRICK.blue, [3, 9], [5, 3]);
    return brick(r, 1, 12, 30, 17, BRICK.yellow, [3, 10, 17, 24], [5, 3]);
  }
  brick(r, 1, 3, 7, 6, BRICK.blue, [2, 5], [2, 1]);
  return brick(r, 1, 6, 14, 9, BRICK.yellow, [2, 5, 8, 11], [3, 1]);
}

function trash(size, full) {
  const r = new Raster(size, size);
  if (size === 32) {
    if (full) {
      brick(r, 8, 5, 9, 7, BRICK.red, [9, 13], [3, 2]);
      brick(r, 15, 4, 9, 8, BRICK.green, [16, 20], [3, 2]);
      brick(r, 11, 8, 10, 5, BRICK.yellow);
    } else r.fillRect(6, 7, 20, 4, BRICK.grey.deep).strokeRect(6, 7, 20, 4, OUTLINE);
    brick(r, 5, 10, 22, 7, BRICK.grey);
    for (const [y, joints] of [[16, [15]], [22, [11, 19]]]) {
      brick(r, 6, y, 20, 7, BRICK.grey);
      for (const x of joints) r.vline(x, y + 1, 5, OUTLINE).vline(x + 1, y + 2, 3, BRICK.grey.hi);
    }
  } else {
    if (full) { brick(r, 4, 2, 5, 4, BRICK.red); brick(r, 7, 1, 5, 5, BRICK.green); } else r.fillRect(3, 3, 10, 3, OUTLINE);
    brick(r, 2, 5, 12, 4, BRICK.grey).hline(3, 6, 10, BRICK.grey.hi);
    brick(r, 3, 8, 10, 4, BRICK.grey);
    brick(r, 3, 11, 10, 4, BRICK.grey);
    r.vline(8, 9, 2, OUTLINE).vline(6, 12, 2, OUTLINE).vline(10, 12, 2, OUTLINE);
  }
  return r;
}

/** A red 2-stud brick, the scheme's own mark. */
function system(size) {
  if (size === 32) return brick(new Raster(13, 11), 0, 3, 13, 8, BRICK.red, [1, 7], [5, 3]);
  const r = new Raster(7, 5);
  r.fillRect(0, 1, 7, 4, BRICK.red.base).strokeRect(0, 1, 7, 4, OUTLINE);
  return r.hline(1, 0, 2, OUTLINE).hline(4, 0, 2, OUTLINE);
}

export function build(add) {
  addFinderIcons(add, { folder, trash, system, ink: BRICK.red.base, emblemAt: { 32: [15.5, 20.5], 16: [8, 10.5] } });
}
