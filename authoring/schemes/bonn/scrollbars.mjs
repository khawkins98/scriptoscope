// Bonn scroll bars, after the concept: a sandstone track with a mortar
// groove, the arrows are sandstone plates with whole-pixel red
// arrowheads (red stays small: it is the title's colour), and the thumb is a
// sandstone block with three carved grip dots. Pressed arrows sink to the
// shade colour.
//
// Slicing rules and resource ids: addScrollbars (tools/theme-author/control-families.js).
// The track may only vary ACROSS the bar.
import { Raster, barRaster, scrollTracks, addScrollbars, roundRectMask, paintBevel } from '../../../tools/theme-author/index.js';
import { C } from './palette.mjs';

const A = C.active;
const SB = {
  line: A.outline,      // hairline facing the content, and the arrow dividers
  // The channel across the bar: sandstone, as in the concept, shaded on the
  // side by the content and lit on the far side, with a mortar groove.
  channel: (u, t) => (u === 1 ? A.stoneLo : u === 2 ? A.mortar : u === t - 1 ? A.stoneHi : A.stone),
  face: A.stone, faceHi: A.stoneHi, faceLo: A.stoneLo,
  arrow: A.red, arrowOff: A.stoneLo,
  pressedFace: A.stoneLo, pressedHi: A.mortar, pressedLo: A.stone, pressedArrow: A.redLo,
  thumb: A.stone, thumbHi: A.stoneHi, thumbLo: A.stoneLo,
  thumbPressed: A.stoneLo, thumbPressedHi: A.mortar, thumbPressedLo: A.stone,
  thumbEdge: A.outline, grip: A.mortar, gripPressed: A.outline,
  inactive: { line: '#999999', channel: (u) => (u === 1 ? '#cccccc' : '#eeeeee') },
};

function paintTrack(b, cross, along, look = SB) {
  for (let u = 0; u < cross; u++) b.fill(u, 0, 1, along, u === 0 ? look.line : look.channel(u, cross));
}

/**
 * A whole-pixel arrowhead pointing to the low (-1) or high (+1) end: rows of
 * 1, 3, 5 (… `rows`) pixels, centred on column `cu` and the face's middle.
 */
function arrowhead(b, cu, v0, v1, dir, rows, color) {
  const start = v0 + ((v1 - v0 - rows) >> 1);
  for (let i = 0; i < rows; i++) {
    const half = dir < 0 ? i : rows - 1 - i;          // the tip row is 1px
    b.fill(cu - half, start + i, 2 * half + 1, 1, color);
  }
}

function paintArrow(b, t, v0, d, end, cap, dir, look) {
  const divider = end === 'low' ? v0 + d - 1 : v0;
  const faceV0 = end === 'low' ? v0 : v0 + 1;
  const faceV1 = v0 + d - (end === 'low' || cap ? 1 : 0);
  const pressed = look === 'pressed';
  const [face, hi, lo] = pressed ? [SB.pressedFace, SB.pressedHi, SB.pressedLo] : [SB.face, SB.faceHi, SB.faceLo];
  // A raised sandstone button: lit top and left, shaded bottom and right.
  b.fill(1, faceV0, t - 1, faceV1 - faceV0, face);
  b.fill(1, faceV0, 1, faceV1 - faceV0, hi);
  b.fill(1, faceV0, t - 1, 1, hi);
  b.fill(t - 1, faceV0, 1, faceV1 - faceV0, lo);
  b.fill(1, faceV1 - 1, t - 1, 1, lo);
  b.fill(0, v0, 1, d, SB.line);
  b.fill(0, divider, t, 1, SB.line);
  if (cap) b.fill(0, v0 + d - 1, t, 1, SB.line);
  const ink = look === 'off' ? SB.arrowOff : pressed ? SB.pressedArrow : SB.arrow;
  // Centre on the face inside the bevel (u 2 … t-2).
  arrowhead(b, (t >> 1), faceV0 + 1, faceV1 - 1, dir, t >= 14 ? 3 : 2, ink);
}

/** Sandstone thumb with three carved grip dots; opaque, with the track painted into its sides. */
function thumbImage(horizontal, t, pressed, ghost = false) {
  const small = t <= 11;
  const along = small ? 16 : 23;
  const b = barRaster(horizontal, t, along);
  paintTrack(b, t, along);
  // The block, across u 2 … t-2, along v 1 … along-2 (drawn in bar coordinates via a scratch raster).
  const w = t - 3, h = along - 2;
  const block = new Raster(w, h);
  const [face, hi, lo] = pressed ? [SB.thumbPressed, SB.thumbPressedHi, SB.thumbPressedLo] : [SB.thumb, SB.thumbHi, SB.thumbLo];
  if (ghost) paintBevel(block, 0, 0, w, h, roundRectMask(w, h, 3), { outline: SB.thumbEdge, hi: null, lo: null, face: null });
  else paintBevel(block, 0, 0, w, h, roundRectMask(w, h, 3), { outline: SB.thumbEdge, hi, lo, face });
  for (let v = 0; v < h; v++) for (let u = 0; u < w; u++) { const c = block.get(u, v); if (c) b.fill(2 + u, 1 + v, 1, 1, c); }
  if (!ghost) {
    const cu = 2 + (w >> 1), cv = 1 + (h >> 1);
    // Three dark grip dots, each with a lit pixel below right (a carved notch).
    for (const dv of [-3, 0, 3]) {
      b.fill(cu, cv + dv, 1, 1, pressed ? SB.gripPressed : SB.grip);
      b.fill(cu + 1, cv + dv + 1, 1, 1, pressed ? SB.pressedLo : A.stoneHi);
    }
  }
  return b.r;
}

/** Little arrows: two sandstone half-plates with whole-pixel red arrowheads. */
function littleArrows(look, part = 'both') {
  const W = 13, H = 23, split = 11;
  const r = new Raster(W, H);
  const pressed = look === 'pressed', inactive = look === 'inactive';
  const edge = inactive ? '#999999' : SB.line;
  const half = (y0, y1, dir, isPressed, corners) => {
    const h = y1 - y0;
    const [face, hi, lo] = isPressed ? [SB.pressedFace, SB.pressedHi, SB.pressedLo]
      : inactive ? ['#eeeeee', '#ffffff', '#dddddd'] : [SB.face, SB.faceHi, SB.faceLo];
    paintBevel(r, 0, y0, W, h, roundRectMask(W, h, 3, corners), { outline: edge, hi, lo, face });
    const ink = isPressed ? SB.pressedArrow : inactive ? '#bbbbbb' : SB.arrow;
    const rows = 3, top = y0 + ((h - rows) >> 1);
    for (let i = 0; i < rows; i++) {
      const k = dir < 0 ? i : rows - 1 - i;
      r.fillRect(6 - k, top + i, 2 * k + 1, 1, ink);
    }
  };
  if (part !== 'down') half(0, split + 1, -1, pressed && part === 'up', 'tl tr');
  if (part !== 'up') half(split, H, 1, pressed && part === 'down', 'bl br');
  return r;
}

export function build(add) {
  addScrollbars(add, {
    tracks: scrollTracks({ paintTrack, paintArrow, inactive: SB.inactive }), thumb: thumbImage, littleArrows,
  });
}
