// A small TrueType font drawn from rectangles, so a label has the same whole pixels in every browser.
// At 12 px one unit below is one pixel. The line is 8 above and 3 below the baseline: 11 in all.
//   A  advance 8: a stem and a foot, so a shifted, mirrored or flipped glyph differs
//   B  advance 2: a slab from 9 left of the pen to 60 right of it, 30 above and below the baseline
const EM = 1200, UNIT = 100;
export const ASCENT = 8, DESCENT = 3;
/** Rectangles as [left, bottom, right, top] from the pen and the baseline, y upwards. */
export const GLYPHS = { ' ': { advance: 4, rects: [] },
  A: { advance: 8, rects: [[1, 0, 3, 7], [3, 0, 6, 2]] },
  B: { advance: 2, rects: [[-9, -30, 60, 30]] } };

const bytes = (...items) => { // [size, value] pairs, big-endian; negative values wrap
  const out = [];
  for (const [size, value] of items) for (let i = size - 1; i >= 0; i--) out.push(Math.floor(value / 256 ** i) & 255);
  return out;
};
const u8 = v => [1, v], i16 = v => [2, v], i32 = v => [4, v];
const pad = data => [...data, ...Array(-data.length & 3).fill(0)];

export function pixelFont() {
  const glyphs = [{ code: 0, advance: 4, rects: [] }, ...Object.entries(GLYPHS).map(([char, g]) => ({ code: char.charCodeAt(0), ...g }))];
  const boxes = glyphs.map(({ rects }) => rects.length ? [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...rects.map(r => r[i] * UNIT))) : [0, 0, 0, 0]);
  const outline = ({ rects }, box) => {
    if (!rects.length) return [];
    const points = rects.flatMap(([l, b, r, t]) => [[l, b], [l, t], [r, t], [r, b]]).map(p => p.map(v => v * UNIT));
    const deltas = axis => points.map((p, i) => i16(p[axis] - (i ? points[i - 1][axis] : 0)));
    return pad(bytes(i16(rects.length), ...box.map(i16), ...rects.map((_, i) => i16(i * 4 + 3)), i16(0),
      ...points.map(() => u8(1)), ...deltas(0), ...deltas(1)));
  };
  const outlines = glyphs.map((g, i) => outline(g, boxes[i]));
  const offsets = outlines.reduce((list, o) => [...list, list.at(-1) + o.length], [0]);
  const bounds = [0, 1, 2, 3].map(i => Math[i < 2 ? 'min' : 'max'](...boxes.map(b => b[i])));
  const [ascent, descent, widest] = [ASCENT * UNIT, DESCENT * UNIT, Math.max(...glyphs.map(g => g.advance)) * UNIT];
  const codes = glyphs.slice(1), segments = codes.length + 1;
  const cmap = bytes(...[4, 16 + segments * 8, 0, segments * 2, 8, 2, 0].map(i16), // search values for four segments
    ...codes.map(g => i16(g.code)), i16(0xffff), i16(0), ...codes.map(g => i16(g.code)), i16(0xffff),
    ...codes.map((g, i) => i16(i + 1 - g.code)), i16(1), ...Array(segments).fill(i16(0)));
  const names = ['Popup Pixels', 'Regular', 'Popup Pixels 1', 'Popup Pixels', '1.0', 'PopupPixels'];
  const text = names.map(n => bytes(...[...n].map(c => i16(c.charCodeAt(0)))));
  const tables = {
    'OS/2': bytes(i16(4), i16(widest), i16(400), i16(5), i16(0), ...Array(11).fill(i16(100)), ...Array(10).fill(u8(0)), ...Array(4).fill(i32(0)),
      i32(0x20202020), i16(0x40), i16(32), i16(66), i16(ascent), i16(-descent), i16(0), i16(ascent), i16(descent), i32(1), i32(0), i16(700), i16(700), i16(0), i16(32), i16(1)),
    cmap: [...bytes(i16(0), i16(1), i16(3), i16(1), i32(12)), ...cmap],
    glyf: outlines.flat(),
    head: bytes(i32(0x10000), i32(0x10000), i32(0), i32(0x5f0f3cf5), i16(3), i16(EM), i32(0), i32(0), i32(0), i32(0), ...bounds.map(i16), i16(0), i16(6), i16(2), i16(1), i16(0)),
    hhea: bytes(i32(0x10000), i16(ascent), i16(-descent), i16(0), i16(widest), i16(bounds[0]), i16(-5900), i16(bounds[2]), i16(1), ...Array(7).fill(i16(0)), i16(glyphs.length)),
    hmtx: bytes(...glyphs.flatMap((g, i) => [i16(g.advance * UNIT), i16(boxes[i][0])])),
    loca: bytes(...offsets.map(i32)),
    maxp: bytes(i32(0x10000), i16(glyphs.length), i16(8), i16(2), i16(0), i16(0), i16(2), ...Array(8).fill(i16(0))),
    name: [...bytes(i16(0), i16(names.length), i16(6 + names.length * 12), ...text.flatMap((t, i) => [3, 1, 0x409, i + 1, t.length,
      text.slice(0, i).flat().length].map(i16))), ...text.flat()],
    post: bytes(i32(0x30000), i32(0), i16(-100), i16(100), i32(0), i32(0), i32(0), i32(0), i32(0)),
  };
  const sum = data => pad(data).reduce((total, byte, i) => (total + byte * 256 ** (3 - i % 4)) % 2 ** 32, 0);
  const entries = Object.entries(tables), directory = [], body = [];
  for (const [tag, data] of entries) {
    directory.push(...[...tag].map(c => u8(c.charCodeAt(0))), i32(sum(data)), i32(12 + entries.length * 16 + body.length), i32(data.length));
    body.push(...pad(data));
  }
  const font = [...bytes(i32(0x10000), i16(entries.length), i16(128), i16(3), i16(entries.length * 16 - 128), ...directory), ...body];
  const adjust = font.length - body.length + entries.slice(0, 3).reduce((n, [, data]) => n + pad(data).length, 0) + 8;
  bytes(i32((0xb1b0afba - sum(font) + 2 ** 32) % 2 ** 32)).forEach((byte, i) => { font[adjust + i] = byte; });
  return Uint8Array.from(font);
}

/** Opaque ink of a one-line label as a test of (x, y), for a pen at `x0` and a baseline at `y0`. */
export function ink(label, size, x0, y0) {
  const scale = size / 12, rects = [];
  let pen = x0;
  for (const char of label) {
    for (const [l, b, r, t] of GLYPHS[char].rects) rects.push([pen + l * scale, y0 - t * scale, pen + r * scale, y0 - b * scale]);
    pen += GLYPHS[char].advance * scale;
  }
  return (x, y) => rects.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b);
}
export const advance = (label, size) => [...label].reduce((n, char) => n + GLYPHS[char].advance, 0) * size / 12;
