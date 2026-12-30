// The shared scheme assembler, raster helpers and control-family builders on
// small made-up art. What a real scheme builds is in authored-schemes.test.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as kit from './index.js';
import { decodeCicn } from '../theme-loader/decoders/cicn.js';
import { decodeCinf } from '../theme-loader/decoders/cinf.js';
import { decodePpat } from '../theme-loader/decoders/ppat.js';

const { Raster } = kit;
const RED = '#cc0000', BLUE = '#0000cc', WHITE = '#ffffff';
const flat = (w, h, c = RED) => new Raster(w, h).fillRect(0, 0, w, h, c);
/** Run one builder and index what it added. */
const collect = (build) => {
  const { resources, addFrom } = kit.resourceCollector();
  build(addFrom('art.mjs'));
  return { resources, find: (type, id) => resources.find((r) => r.type === type && r.id === id) };
};
const ids = (resources, type) => resources.filter((r) => r.type === type).map((r) => r.id).sort((a, b) => a - b);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test('a resource id added twice names both owners', () => {
  const { addFrom } = kit.resourceCollector();
  addFrom('a.mjs')('cicn', -1, new Uint8Array(1));
  addFrom('b.mjs')('cinf', -1, new Uint8Array(1)); // another type may share the id
  assert.throws(() => addFrom('b.mjs')('cicn', -1, new Uint8Array(1)), /cicn -1 is added by both a\.mjs and b\.mjs/);
});

const layoutOf = (widgets) => kit.frameLayout({
  topH: 20, sideL: 2, sideR: 2, bottomH: 2, widgets,
  top: [{ code: 1, w: 40 }, { code: 6, w: 2 }, { name: 'plate', code: 5, w: 1 }, { code: 6, w: 2 }, { code: 8, w: 4 }],
  bottom: [{ code: 1, w: 45 }, { code: 8, w: 4 }], left: [{ code: 8, w: 8 }], right: [{ code: 8, w: 8 }],
  title: { cell: 'plate', top: 2, bottom: 19 },
});

test('assembleScheme cuts each pressed strip from its own window, then adds the parts in order', () => {
  const box = (x, w) => ({ x, y: 4, w, h: 10 });
  const windows = [
    { id: -14336, name: 'Document Window', layout: layoutOf({ close: box(2, 10), zoom: box(14, 10), collapse: box(26, 10) }) },
    { id: -14304, name: 'Titled Utility Window', layout: layoutOf({ close: box(2, 8) }) },
  ];
  const spec = {
    name: 'Test', version: { major: 1, minor: 2 }, windows,
    paintFrame: ({ layout }, state) => flat(layout.width, layout.height, state === 'active' ? RED : BLUE),
    pressedStrip: (strip, activeFrame) => kit.pressedStripFrom({ strip, activeFrame, draw: (_, r, b) => r.fillRect(b.x, b.y, b.w, b.h, WHITE) }),
    parts: { 'one.mjs': { build: (add) => add('cicn', 1, new Uint8Array(1)) }, 'two.mjs': { build: (add) => add('cicn', 2, new Uint8Array(1)) } },
  };
  const { resources } = kit.assembleScheme(spec);
  const cicn = (id) => decodeCicn(resources.find((r) => r.type === 'cicn' && r.id === id).data);
  assert.equal(cicn(-14330).width, 30, 'document strip: three widgets');
  assert.equal(cicn(-14298).width, 8, 'utility strip: its one widget');
  assert.deepEqual(resources.map((r) => `${r.type} ${r.id}`), ['vers 1', 'Colr 129', 'wnd# -14336', 'cicn -14336', 'cicn -14335',
    'wnd# -14304', 'cicn -14304', 'cicn -14303', 'cicn -14330', 'cicn -14298', 'cicn 1', 'cicn 2']);
  assert.notDeepEqual(cicn(-14336).rgba, cicn(-14335).rgba, 'inactive at id, active at id + 1');
  assert.throws(() => kit.assembleScheme({ ...spec, windows: windows.slice(0, 1) }), /no window type -14304/);
});

test('raster helpers: transpose, flip and roll keep every pixel', () => {
  const r = flat(3, 2).set(2, 0, BLUE);
  const at = (raster, x, y) => raster.get(x, y).slice(0, 3);
  const blue = at(r, 2, 0);
  assert.deepEqual(at(kit.transpose(r), 0, 2), blue);
  assert.deepEqual(at(kit.flipY(r), 2, 1), blue);
  assert.deepEqual(at(kit.rolled(r, 1), 0, 0), blue, 'wraps');
  assert.deepEqual(at(kit.rolled(r, -2), 0, 0), blue, 'rolls left too');
  assert.deepEqual(kit.transpose(kit.transpose(r)).rgba, r.rgba);
});

test('hiddenPixel finds a transparent pixel or says there is none', () => {
  assert.deepEqual(kit.hiddenPixel(flat(2, 4).set(0, 2, null)), { x: 0, y: 2 });
  assert.throws(() => kit.hiddenPixel(flat(2, 4)), /no transparent pixel in column 0/);
});

test('openFace adds middle samples without touching the corners', () => {
  const art = flat(8, 8).set(0, 0, BLUE).set(7, 7, BLUE);
  const open = kit.sampleFace(kit.openFace(art, 4), 4, WHITE, BLUE);
  assert.deepEqual([open.width, open.height], [10, 10]);
  assert.deepEqual(open.get(0, 0), art.get(0, 0));
  assert.deepEqual(open.get(9, 9), art.get(7, 7));
  assert.notDeepEqual(open.get(4, 4), open.get(5, 4), 'fill and text samples');
});

test('one bar painter serves both orientations', () => {
  const draw = (horizontal) => kit.barRaster(horizontal, 4, 9).fill(0, 0, 4, 9, RED).dot(1, 6, BLUE).sprite(0, 0, ['#.', '.#'], BLUE).r;
  assert.deepEqual(draw(true).rgba, kit.transpose(draw(false)).rgba);
});

test('sliders: vertical art is the horizontal art turned, and up-pointing thumbs flip cell by cell', () => {
  const colours = [RED, BLUE, WHITE, '#00cc00'];
  const { resources, find } = collect((add) => kit.addSliders(add, {
    cap: 2, trackHeight: 5, track: () => flat(5, 5), tick: () => RED,
    thumb: (kind, cell) => new Raster(15, 16).hline(0, 0, 15, colours[cell]), // marks each cell's top row
  }));
  assert.deepEqual(ids(resources, 'cicn'), [...range(-10144, -10129), ...range(-10128, -10113)]);
  const opaque = (id, x, y) => { const c = decodeCicn(find('cicn', id).data); return c.rgba[(y * c.width + x) * 4 + 3] > 0; };
  for (let cell = 0; cell < 4; cell++) {
    assert.ok(opaque(-10141, 0, cell * 16), `down-pointing cell ${cell}`);
    assert.ok(opaque(-10135, 0, cell * 16 + 15), `up-pointing cell ${cell} is flipped in place`);
    assert.ok(opaque(-10125, cell * 16, 0), `right-pointing cell ${cell}`);
  }
});

test('bevel buttons and popup pieces cover their id ranges, with samples on hidden or face pixels', () => {
  const look = { outline: BLUE, hi: WHITE, lo: RED, face: RED, text: BLUE, glyph: WHITE };
  const { resources, find } = collect((add) => {
    kit.addBevelButtons(add, { side: 2, face: (size) => kit.bevelButtonFace(size, look, 2) });
    kit.addPopupButtons(add, { piece: (part, width) => kit.popupPlate(part, width, look), glyph: (w, h) => kit.popupArrows(w, h, RED) });
  });
  const bevels = [...range(-10176, -10171), ...range(-10167, -10162), ...range(-10158, -10153)];
  assert.deepEqual(ids(resources, 'cicn'), [...bevels, ...range(-8208, -8194)]);
  assert.deepEqual(ids(resources, 'cinf'), [...bevels, ...range(-8208, -8200)], 'glyphs need no slicing');
  for (const id of bevels) {
    const { rgba, width } = decodeCicn(find('cicn', id).data), { textPixel, bgPixel } = decodeCinf(find('cinf', id).data);
    assert.equal(rgba[(textPixel.y * width + textPixel.x) * 4 + 3], 0, 'the label colour is never drawn');
    assert.equal(rgba[(bgPixel.y * width + bgPixel.x) * 4 + 3], 255, 'the fill is the drawn face');
  }
  // The open ends meet: the text piece's last column is the arrow piece's first.
  const column = (r, x) => Array.from({ length: 16 }, (_, y) => r.get(x, y));
  assert.deepEqual(column(kit.popupPlate('text', 14, look), 13), column(kit.popupPlate('arrow', 14, look), 0));
});

test('indeterminate progress steps are one tile rolled an eighth at a time', () => {
  const bar = () => flat(8, 14);
  const { find } = collect((add) => kit.addProgress(add, {
    corner: 3, fillCap: 1, frame: bar, fill: bar, track: bar, indeterminate: () => flat(16, 16).vline(0, 0, 16, BLUE),
  }));
  const step = (k) => decodePpat(find('ppat', -10080 + k).data);
  const column = (p) => range(0, 15).find((x) => p.rgba[x * 4 + 2] > p.rgba[x * 4]);
  assert.deepEqual(range(0, 7).map((k) => column(step(k))), [0, 2, 4, 6, 8, 10, 12, 14]);
});

test('Finder colours point at a pattern only when one is given', () => {
  const { find } = collect((add) => kit.addFinderColours(add, {
    desktop: [WHITE, BLUE], iconView: [WHITE, BLUE, 128], listView: [WHITE, BLUE], sortColumn: [RED, BLUE], divider: [RED, BLUE],
  }));
  assert.deepEqual([-9552, -9551, -9550].map((id) => decodeCinf(find('cinf', id).data).bgPatternId), [0, 128, 0]);
});

test('pickerIconFork refuses a scheme with no icon', async () => {
  const { pickerIconFork } = await import('./picker-icon.js');
  assert.throws(() => pickerIconFork(kit.writeResourceFork([{ type: 'cicn', id: 1, data: new Uint8Array(4) }])), /no icon family -16455/);
});
