// Implementation-owned geometry checks, derived from popup-button.md rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../../tests/helpers/registerTs.mjs';
const { drawPopupOnePiece, popupButtonSize, popupGlyphOrigin, popupLabelPasses, popupOnePieceSource, popupSectionRects } = await import('./popupButton.ts');

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
const pixmap = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });

test('S1, S2: size', () => {
  assert.deepEqual(popupButtonSize(0, 3, 0), { width: 56, height: 15 });
  assert.deepEqual(popupButtonSize(80.4, 20.5, 46), { width: 80, height: 21 });
  assert.deepEqual(popupButtonSize(56, 20, 47), { width: 81, height: 20 });
});

test('P1 to P3, R4: sections and glyph', () => {
  assert.deepEqual(popupSectionRects(60, 20, true), { text: { left: 0, top: 0, right: 39, bottom: 20 }, arrow: { left: 38, top: 0, right: 60, bottom: 20 } });
  assert.equal(popupSectionRects(60, 20, false).text.right, 60);
  assert.deepEqual(popupGlyphOrigin(60, 20, { width: 9, height: 5 }), { x: 44, y: 7 });
  assert.deepEqual(popupGlyphOrigin(60, 20, { width: 23, height: 21 }), { x: 37, y: -1 }, 'floor, not truncation');
});

test('Q1 to Q5: columns', () => {
  const columns = range(0, 55).map(x => popupOnePieceSource(x, 0, 56, 15).x);
  assert.deepEqual(columns, [0, 1, 2, 3, ...Array(30).fill(3), 8, 9, 10, ...Array(15).fill(11), 26, 27, 28, 29]);
});

test('Q6 to Q8: rows', () => {
  const rows = (x, height) => range(0, height - 1).map(y => popupOnePieceSource(x, y, 56, height).y);
  for (const x of [0, 34, 39, 50, 55]) for (const height of [15, 20])
    assert.deepEqual(rows(x, height), [0, 1, 2, 3, ...Array(height - 8).fill(4), 11, 12, 13, 14]);
});

test('Q9: the arrow is one 10 x 6 block', () => {
  for (const [height, top] of [[15, 5], [20, 7], [21, 8]]) {
    const block = [];
    for (let y = 4; y < height - 4; y++) for (let x = 0; x < 56; x++) {
      const from = popupOnePieceSource(x, y, 56, height);
      if (from.y !== 4) block.push([x - 40, y - top, from.x - 14, from.y - 5]);
    }
    assert.deepEqual(block, range(0, 5).flatMap(y => range(0, 9).map(x => [x, y, x, y])));
  }
});

test('one-piece markers color the label only when fully opaque', () => {
  const art = pixmap(30, 15), set = (x, y, rgba) => art.data.set(rgba, (y * art.width + x) * 4);
  set(7, 7, [1, 2, 3, 255]); set(6, 7, [4, 5, 6, 254]); set(29, 14, [7, 8, 9, 128]);
  const out = pixmap(56, 20);
  assert.deepEqual(drawPopupOnePiece(out, art), { ink: { r: 1, g: 2, b: 3, a: 255 }, shadow: null });
  assert.deepEqual([...out.data.slice(-4)], [7, 8, 9, 128], 'transparency is copied');
  assert.equal(out.data.slice(0, -4).some(Boolean), false, 'no marker reaches the result');
});

test('L1 to L4: shadow then ink, one baseline and clip', () => {
  const ink = { r: 0, g: 0, b: 0, a: 255 }, shadow = { r: 255, g: 255, b: 255, a: 255 };
  const passes = popupLabelPasses(60, 20, 'Name', { ascent: 12, descent: 3 }, ink, shadow);
  assert.deepEqual(passes.map(p => [p.color, p.offset.x, p.offset.y]), [[shadow, 1, 1], [ink, 0, 0]]);
  for (const { lines, clip } of passes) {
    assert.deepEqual(lines, [{ text: 'Name', x: 6, baseline: 14 }]);
    assert.deepEqual(clip, { left: 6, top: 0, right: 38, bottom: 20 });
  }
  assert.equal(popupLabelPasses(60, 20, 'Name', { ascent: 12, descent: 3 }, ink, null).length, 1);
});
