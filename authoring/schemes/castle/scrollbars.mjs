// Castle scroll bars: a sunk stone channel, dressed-stone arrow plates with a
// carved arrowhead, and a bound oak barrel for the thumb.
//
// Slicing rules and resource ids: addScrollbars (tools/theme-author/control-families.js).
// The track may only vary ACROSS the bar.
//
// All whole pixels: the arrowheads and the barrel are drawn row by row, no
// anti-aliased strokes (authoring-visual-design §2.2). Light from the upper
// left: the channel's left/top wall is in shade and its far lip lit; plates
// and the barrel are lit on their left/top.
import { Raster, barRaster, scrollTracks, addScrollbars } from '../../../tools/theme-author/index.js';

const SB = {
  line: '#333333',      // hairline facing the content, the arrow dividers, outlines
  groove: '#666666',    // the channel's shaded near wall
  track: '#777777',     // channel floor
  far: '#999999',       // lit far lip
  plate: '#aaaaaa', plateHi: '#cccccc', plateLo: '#777777',
  pressedPlate: '#666666', pressedHi: '#555555', pressedLo: '#888888',
  ink: '#333333', inkOff: '#999999', inkPressed: '#ffcc33',
  oak: '#996633', oakHi: '#cc9966', oakLo: '#663300', oakPressed: '#663300', oakPressedHi: '#996633', oakPressedLo: '#330000',
  hoop: '#333333', hoopHi: '#666666',
  ghost: '#cc9900', ghostFill: '#ffcc99',
  inactive: { line: '#999999', groove: '#aaaaaa', track: '#bbbbbb', far: '#cccccc' },
};

function paintTrack(b, cross, along, look = SB) {
  b.fill(0, 0, cross, along, look.track);
  b.fill(0, 0, 1, along, look.line);
  b.fill(1, 0, 1, along, look.groove);
  b.fill(cross - 1, 0, 1, along, look.far);
}

/** Arrowheads pointing to the low end (up / left); flipped along v for the high end. */
const HEAD = {
  big: ['....#....', '...###...', '..#####..', '.#######.', '#########'],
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

/**
 * The bound barrel: oak staves along the bar, rounded ends on a 1-2 pixel
 * stair, two iron hoops across it. Opaque, with the track painted under it.
 * Ghost (drag outline): the silhouette only.
 */
function thumbImage(horizontal, t, pressed, ghost = false) {
  const small = t <= 11;
  const along = small ? 16 : 23;
  const b = barRaster(horizontal, t, along);
  paintTrack(b, t, along);
  const u0 = 2, u1 = t - 1;                     // the barrel's widest span [u0, u1), clear of the hairline
  const v0 = 1, v1 = along - 1;                 // [v0, v1)
  const span = (v) => {
    const e = Math.min(v - v0, v1 - 1 - v);    // distance from the nearest end
    const cut = e === 0 ? 2 : e === 1 ? 1 : 0; // 1-2 stair at the ends
    return [u0 + cut, u1 - cut];
  };
  const inside = (u, v) => { if (v < v0 || v >= v1) return false; const [a, z] = span(v); return u >= a && u < z; };
  const hoops = small ? [4, along - 5] : [5, along - 6];
  for (let v = v0; v < v1; v++) {
    const [a, z] = span(v);
    for (let u = a; u < z; u++) {
      const edge = !inside(u - 1, v) || !inside(u + 1, v) || !inside(u, v - 1) || !inside(u, v + 1);
      if (ghost) { b.dot(u, v, edge ? SB.ghost : SB.ghostFill); continue; }
      let c;
      if (edge) c = SB.line;
      else if (hoops.includes(v)) c = u <= a + 2 ? SB.hoopHi : SB.hoop;
      else if (hoops.some((h) => v === h + 1)) c = pressed ? SB.oakPressedLo : SB.oakLo; // hoop shadow
      else if (u === a + 1) c = pressed ? SB.oakPressedHi : SB.oakHi;                   // lit stave
      else if (u >= z - 3) c = pressed ? SB.oakPressedLo : SB.oakLo;                    // shaded staves
      else if ((u - u0) % 3 === 0) c = pressed ? SB.oakPressedLo : SB.oakLo;            // stave joints
      else c = pressed ? SB.oakPressed : SB.oak;
      b.dot(u, v, c);
    }
  }
  return b.r;
}

function littleArrows(look, part = 'both') {
  const W = 13, H = 23, split = 11;
  const r = new Raster(W, H);
  const pressed = look === 'pressed', inactive = look === 'inactive';
  const edge = inactive ? '#999999' : SB.line;
  const half = (y0, y1, dir, isPressed) => {
    const h = y1 - y0;
    r.fillRect(1, y0, W - 2, h, edge).fillRect(0, y0 + 1, W, h - 2, edge);
    const face = isPressed ? SB.pressedPlate : inactive ? '#cccccc' : SB.plate;
    const hi = isPressed ? SB.pressedHi : inactive ? '#dddddd' : SB.plateHi, lo = isPressed ? SB.pressedLo : inactive ? '#bbbbbb' : SB.plateLo;
    r.fillRect(1, y0 + 1, W - 2, h - 2, face);
    r.hline(1, y0 + 1, W - 2, hi).vline(1, y0 + 1, h - 2, hi).hline(2, y1 - 2, W - 3, lo).vline(W - 2, y0 + 2, h - 3, lo);
    const ink = isPressed ? SB.inkPressed : inactive ? '#aaaaaa' : SB.ink;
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
