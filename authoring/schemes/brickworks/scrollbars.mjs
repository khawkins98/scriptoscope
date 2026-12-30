// Brickworks scroll bars: a grey channel sunk on its top/left, blue 1×1 plate
// arrow buttons with white arrowheads, and a red 2×1 brick thumb seen from
// above with its two studs. Flat colours and whole-pixel glyphs only.
//
// Slicing rules and resource ids: addScrollbars (tools/theme-author/control-families.js).
// The track may only vary ACROSS the bar.
import { Raster, barRaster, scrollTracks, addScrollbars } from '../../../tools/theme-author/index.js';
import { BRICK, OUTLINE } from './palette.mjs';

const B = BRICK.blue, RED = BRICK.red;
const SB = {
  line: OUTLINE,        // hairline facing the content, and the arrow dividers
  sunk: '#999999',      // the channel's sunk top/left line
  track: '#cccccc',
  inactive: { line: '#999999', sunk: '#cccccc', track: '#eeeeee' },
};

function paintTrack(b, cross, along, look = SB) {
  b.fill(0, 0, cross, along, look.track);
  b.fill(0, 0, 1, along, look.line);
  b.fill(1, 0, 1, along, look.sunk);
}

/** A whole-pixel arrowhead centred on (cu, cv) pointing to low v (dir -1) or high v (+1). */
function arrowhead(b, cu, cv, dir, big, color) {
  const rows = big ? [1, 3, 5, 7] : [1, 3, 5];
  const v0 = cv + Math.floor(rows.length / 2) * dir; // the tip
  rows.forEach((w, i) => b.fill(cu - (w - 1) / 2, v0 - i * dir, w, 1, color));
}

/** A blue 1×1 plate arrow button over v0..v0+d. `end` low: divider after it; high: divider before it. */
function paintArrow(b, t, v0, d, end, cap, dir, look) {
  const fv0 = end === 'low' ? v0 : v0 + 1;
  const fv1 = v0 + d - (end === 'low' || cap ? 1 : 0); // exclusive
  const pressed = look === 'pressed';
  const face = pressed ? { hi: B.deep, base: B.deep, lo: B.lo } : B;
  b.fill(1, fv0, t - 1, fv1 - fv0, face.base);
  b.fill(1, fv0, t - 1, 1, face.hi).fill(1, fv0, 1, fv1 - fv0, face.hi);
  b.fill(t - 1, fv0, 1, fv1 - fv0, face.lo).fill(1, fv1 - 1, t - 1, 1, face.lo);
  b.fill(0, v0, 1, d, SB.line);
  b.fill(0, end === 'low' ? v0 + d - 1 : v0, t, 1, SB.line);
  if (cap) b.fill(0, v0 + d - 1, t, 1, SB.line);
  const ink = look === 'off' ? B.hi : pressed ? B.hi : '#ffffff';
  arrowhead(b, Math.floor((1 + t) / 2), Math.floor((fv0 + fv1 - 1) / 2), dir, t >= 14, ink);
}

// A stud on the thumb, seen from above: lit upper-left arc, shaded lower-right.
const THUMB_STUD = ['.oooo.', 'ohhhbo', 'ohbbdo', 'ohbbdo', 'obdddo', '.oooo.'];
const THUMB_STUD_SMALL = ['.oo.', 'ohbo', 'obdo', '.oo.'];

/** A red 2×1 brick seen from above: opaque, the track painted into its sides, two studs on its face. */
function thumbImage(horizontal, t, pressed, ghost = false) {
  const small = t <= 11;
  const along = small ? 16 : 24;
  const b = barRaster(horizontal, t, along);
  const u0 = 2, u1 = t - 2; // brick columns across (inclusive)
  const w = u1 - u0 + 1, h = along - 2;
  if (ghost) {
    b.fill(u0, 1, w, h, RED.hi);
    b.fill(u0, 1, w, 1, RED.base).fill(u0, along - 2, w, 1, RED.base).fill(u0, 1, 1, h, RED.base).fill(u1, 1, 1, h, RED.base);
    return b.r;
  }
  paintTrack(b, t, along);
  const face = pressed ? { hi: RED.lo, base: RED.lo, lo: RED.deep } : RED;
  b.fill(u0, 1, w, h, face.base);
  b.fill(u0 + 1, 2, w - 2, 1, face.hi).fill(u0 + 1, 2, 1, h - 2, face.hi);
  b.fill(u1 - 1, 2, 1, h - 2, face.lo).fill(u0 + 1, along - 3, w - 2, 1, face.lo);
  b.fill(u0, 1, w, 1, OUTLINE).fill(u0, along - 2, w, 1, OUTLINE).fill(u0, 1, 1, h, OUTLINE).fill(u1, 1, 1, h, OUTLINE);
  const sprite = small ? THUMB_STUD_SMALL : THUMB_STUD, sw = sprite.length;
  const cu = u0 + Math.floor((w - sw) / 2);
  const studs = small ? [3, 9] : [4, 14];
  const look = { o: OUTLINE, h: pressed ? RED.base : RED.hi, b: face.base, d: RED.deep };
  for (const v of studs) sprite.forEach((row, dv) => [...row].forEach((ch, du) => { if (ch !== '.') b.dot(cu + du, v + dv, look[ch]); }));
  return b.r;
}

function littleArrows(look, part = 'both') {
  const W = 13, H = 23, split = 11;
  const r = new Raster(W, H);
  const inactive = look === 'inactive';
  const half = (y0, y1, up, isPressed) => {
    const face = inactive ? { hi: '#ffffff', base: '#eeeeee', lo: '#cccccc' } : isPressed ? { hi: B.deep, base: B.deep, lo: B.lo } : B;
    r.fillRect(0, y0, W, y1 - y0, face.base);
    r.hline(1, y0 + 1, W - 2, face.hi).vline(1, y0 + 1, y1 - y0 - 2, face.hi);
    r.vline(W - 2, y0 + 1, y1 - y0 - 2, face.lo).hline(1, y1 - 2, W - 2, face.lo);
    r.strokeRect(0, y0, W, y1 - y0, inactive ? '#999999' : OUTLINE);
    const ink = inactive ? '#cccccc' : isPressed ? B.hi : '#ffffff';
    const cy = Math.floor((y0 + y1 - 1) / 2);
    [1, 3, 5].forEach((w, i) => r.hline(6 - (w - 1) / 2, up ? cy - 1 + i : cy + 1 - i, w, ink));
  };
  if (part !== 'down') half(0, split + 1, true, look === 'pressed' && part === 'up');
  if (part !== 'up') half(split, H, false, look === 'pressed' && part === 'down');
  r.set(0, 0, null).set(W - 1, 0, null).set(0, H - 1, null).set(W - 1, H - 1, null);
  return r;
}

export function build(add) {
  addScrollbars(add, {
    tracks: scrollTracks({ paintTrack, paintArrow, inactive: SB.inactive }), thumb: thumbImage, littleArrows,
  });
}
