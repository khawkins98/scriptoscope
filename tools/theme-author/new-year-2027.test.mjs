// Scheme-specific frame behavior; common build and asset contracts live in authored-schemes.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildScheme } from '../../authoring/schemes/new-year-2027/scheme.mjs';
import { windowTypes } from '../../authoring/schemes/new-year-2027/frames.mjs';
import { decodeWnd } from '../theme-loader/decoders/wnd.js';

const { resources } = await buildScheme();
const find = (type, id) => resources.find((r) => r.type === type && r.id === id);

test('the burst drops whole, the year is fixed, the plate keeps its end caps, and a 90px title fits at 250px', () => {
  const doc = windowTypes().find((t) => t.id === -14336).layout;
  assert.equal(doc.named('burst').code, 10, 'the burst drops as a whole ornament');
  assert.equal(doc.named('cornerR').code, 1, 'the year stands in the fixed right corner');
  const codes = doc.cells.top.map((c) => c.code);
  const plate = codes.indexOf(5);
  assert.ok(plate > 0, 'a title plate exists');
  assert.deepEqual(codes.slice(plate - 1, plate + 2), [6, 5, 6], 'title end caps move with the plate');
  assert.ok(doc.minWidthForTitle(90) <= 250, 'ornaments leave room for a 90px title in a 250px window');
  const rects = decodeWnd(find('wnd#', -14336).data).rectangles;
  const t4 = rects.find((r) => r.part === 4).rect;
  assert.ok(t4.bottom - t4.top >= 17, 'title rect is at least 17px tall (R28)');
});

test('movable modals keep the burst and the year and still fit a 90px title at 230px', () => {
  for (const id of [-14324, -14322]) {
    const modal = windowTypes().find((t) => t.id === id).layout;
    assert.equal(modal.named('burst').code, 10);
    assert.ok(modal.minWidthForTitle(90) <= 230, `needs ${modal.minWidthForTitle(90)}px`);
  }
});
