// Midnight 2027 scroll bars, at the concept's size: a lighter navy channel,
// flat navy arrow plates with gold arrowheads, and the concept's pocket watch
// for the thumb (sprites/watch.png).
//
// Slicing rules and resource ids: addScrollbars (tools/theme-author/control-families.js).
// The track may only vary ACROSS the bar.
//
// All whole pixels. Light from the upper left: plates are lit on their
// top/left.
import { Raster, barRaster, scrollTracks, addScrollbars } from '../../../tools/theme-author/index.js';
import { place } from './art.mjs';

const SB = {
  line: '#000022',      // hairline facing the content, the arrow dividers, outlines
  groove: '#000033',    // the channel's shaded near wall
  track: '#181a50',     // channel floor
  far: '#000033',       // the wall by the frame
  plate: '#000033', plateHi: '#333366', plateLo: '#000022',
  pressedPlate: '#ffcc66', pressedHi: '#ffffcc', pressedLo: '#996600',
  ink: '#ffcc33', inkOff: '#666699', inkPressed: '#000033',
  // The small watch, too small for the sprite: gold case, white face, navy hand.
  case: '#ffcc66', caseHi: '#ffffcc', caseLo: '#cc9933', rim: '#996633',
  face: '#ffffee', hand: '#000033',
  pressedCase: '#cc9933', pressedCaseHi: '#ffcc33', pressedFace: '#ffffcc',
  ghost: '#ffcc66', ghostFill: '#333366',
  inactive: { line: '#333366', groove: '#666699', track: '#666699', far: '#9999cc' },
};

function paintTrack(b, cross, along, look = SB) {
  b.fill(0, 0, cross, along, look.track);
  b.fill(0, 0, 1, along, look.line);
  b.fill(1, 0, 1, along, look.groove);
  b.fill(cross - 1, 0, 1, along, look.far);
}

/** Arrowheads pointing to the low end (up / left); flipped along v for the high end. */
const HEAD = {
  big: ['...#...', '..###..', '.#####.', '#######'],
  small: ['..#..', '.###.', '#####'],
};

function paintArrow(b, t, v0, d, end, cap, dir, look) {
  const divider = end === 'low' ? v0 + d - 1 : v0;
  const faceV0 = end === 'low' ? v0 : v0 + 1;
  const faceV1 = v0 + d - (end === 'low' || cap ? 1 : 0); // exclusive
  const pressed = look === 'pressed';
  const face = pressed ? SB.pressedPlate : SB.plate, hi = pressed ? SB.pressedHi : SB.plateHi, lo = pressed ? SB.pressedLo : SB.plateLo;
  b.fill(1, faceV0, t - 1, faceV1 - faceV0, face);
  // Bevel in screen terms: lit top and left, shaded bottom and right. In bar
  // terms (u across, v along) that is lit at low u and low v either way.
  b.fill(1, faceV0, t - 1, 1, hi); b.fill(1, faceV0, 1, faceV1 - faceV0, hi);
  b.fill(1, faceV1 - 1, t - 1, 1, lo); b.fill(t - 1, faceV0 + 1, 1, faceV1 - faceV0 - 1, lo);
  b.fill(0, v0, 1, d, SB.line);
  b.fill(0, divider, t, 1, SB.line);
  if (cap) b.fill(0, v0 + d - 1, t, 1, SB.line);
  const ink = look === 'off' ? SB.inkOff : pressed ? SB.inkPressed : SB.ink;
  const head = t >= 14 ? HEAD.big : HEAD.small, hw = head[0].length, hh = head.length;
  const u0 = 1 + Math.floor((t - 1 - hw) / 2), vMid = Math.floor((faceV0 + faceV1 - hh) / 2);
  head.forEach((row, i) => {
    const v = dir < 0 ? vMid + i : vMid + hh - 1 - i;
    for (let k = 0; k < hw; k++) if (row[k] === '#') b.dot(u0 + k, v, ink);
  });
}

/** The whole watch stands on the vertical bar; the horizontal bar is only tall enough for its face. */
const WATCH = { vertical: { crop: [0, 0, 15, 20], along: 22 }, horizontal: { crop: [0, 5, 15, 15], along: 17 } };

/**
 * The pocket watch. Opaque, with the track painted under it, and upright in
 * screen space on both bars. Ghost (drag outline): the case only.
 */
function thumbImage(horizontal, t, pressed, ghost = false) {
  const small = t <= 11;
  const { crop, along: full } = WATCH[horizontal ? 'horizontal' : 'vertical'];
  const along = small ? 16 : full;
  const b = barRaster(horizontal, t, along);
  paintTrack(b, t, along);
  if (!small && !ghost) return place(b.r, 'watch', 1, 1 - (horizontal ? 1 : 0), pressed ? 'pressed' : 'active', crop);
  const u0 = 2, u1 = t - 1;                     // the case's span [u0, u1), clear of the hairline
  const v0 = 1, v1 = along - 1;                 // [v0, v1)
  const span = (v) => {
    const e = Math.min(v - v0, v1 - 1 - v);
    const cut = e === 0 ? 2 : e === 1 ? 1 : 0; // 1-2 stair at the ends
    return [u0 + cut, u1 - cut];
  };
  const inside = (u, v) => { if (v < v0 || v >= v1) return false; const [a, z] = span(v); return u >= a && u < z; };
  for (let v = v0; v < v1; v++) {
    const [a, z] = span(v);
    for (let u = a; u < z; u++) {
      const edge = !inside(u - 1, v) || !inside(u + 1, v) || !inside(u, v - 1) || !inside(u, v + 1);
      if (ghost) { b.dot(u, v, edge ? SB.ghost : SB.ghostFill); continue; }
      let c = pressed ? SB.pressedCase : SB.case;
      if (edge) c = SB.rim;
      else if (u === a + 1 || !inside(u, v - 2)) c = pressed ? SB.pressedCaseHi : SB.caseHi;
      else if (u === z - 2 || !inside(u, v + 2)) c = SB.caseLo;
      b.dot(u, v, c);
    }
  }
  if (ghost) return b.r;
  // The face, in screen coordinates: a disc centred on the case.
  const r = b.r, W = r.width, H = r.height;
  const cx = horizontal ? (W - 1) / 2 : (u0 + u1 - 1) / 2, cy = horizontal ? (u0 + u1 - 1) / 2 : (H - 1) / 2;
  const R = 3.6;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - cx, y - cy);
    if (d <= R) r.set(x, y, d > R - 1 ? SB.rim : pressed ? SB.pressedFace : SB.face);
  }
  r.vline(Math.round(cx), Math.round(cy) - 2, 3, SB.hand); // the hands, on 12
  return r;
}

function littleArrows(look, part = 'both') {
  const W = 13, H = 23, split = 11;
  const r = new Raster(W, H);
  const pressed = look === 'pressed', inactive = look === 'inactive';
  const edge = inactive ? '#333366' : SB.line;
  const half = (y0, y1, dir, isPressed) => {
    const h = y1 - y0;
    r.fillRect(1, y0, W - 2, h, edge).fillRect(0, y0 + 1, W, h - 2, edge);
    const face = isPressed ? SB.pressedPlate : inactive ? '#666699' : SB.plate;
    const hi = isPressed ? SB.pressedHi : inactive ? '#9999cc' : SB.plateHi, lo = isPressed ? SB.pressedLo : inactive ? '#333366' : SB.plateLo;
    r.fillRect(1, y0 + 1, W - 2, h - 2, face);
    r.hline(1, y0 + 1, W - 2, hi).vline(1, y0 + 1, h - 2, hi).hline(2, y1 - 2, W - 3, lo).vline(W - 2, y0 + 2, h - 3, lo);
    const ink = isPressed ? SB.inkPressed : inactive ? '#9999cc' : SB.ink;
    const cy = Math.floor((y0 + y1 - 3) / 2);
    HEAD.small.forEach((row, i) => {
      const y = dir < 0 ? cy + i : cy + 2 - i;
      for (let k = 0; k < 5; k++) if (row[k] === '#') r.set(4 + k, y, ink);
    });
  };
  if (part !== 'down') half(0, split + 1, -1, pressed && part === 'up');
  if (part !== 'up') half(split, H, 1, pressed && part === 'down');
  if (part === 'both') r.hline(1, split, W - 2, edge);
  return r;
}

export function build(add) {
  addScrollbars(add, {
    tracks: scrollTracks({ paintTrack, paintArrow, inactive: SB.inactive }), thumb: thumbImage, littleArrows,
  });
}
