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

/**
 * Each state's art gets its own colour, so a decoded resource says which state
 * it was drawn for. The expected ids are written out from the family specs
 * (docs/spec/engine/, corpus-corroborated-ids.md), not taken from the builder.
 */
const labelled = () => {
  const keys = [], channel = [0, 0x55, 0xaa, 0xff];
  const paint = (key) => {
    let i = keys.indexOf(key);
    if (i < 0) i = keys.push(key) - 1;
    assert.ok(i < 64, 'four levels per channel');
    return `#${[i & 3, (i >> 2) & 3, i >> 4].map((v) => channel[v].toString(16).padStart(2, '0')).join('')}`;
  };
  const read = ({ rgba }) => {
    const at = rgba.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
    const level = (v) => channel.reduce((best, c, i) => (Math.abs(c - v) < Math.abs(channel[best] - v) ? i : best), 0);
    return keys[level(rgba[at]) + 4 * level(rgba[at + 1]) + 16 * level(rgba[at + 2])];
  };
  return { paint, read, art: (w, h, key) => flat(w, h, paint(key)) };
};
const assertStates = (build, expected, type = 'cicn') => {
  const label = labelled(), { find } = collect((add) => build(add, label));
  const decode = type === 'cicn' ? decodeCicn : decodePpat;
  const got = Object.fromEntries(Object.keys(expected).map((id) => [id, label.read(decode(find(type, Number(id)).data))]));
  assert.deepEqual(got, expected);
};

test('push buttons, rings and checkables: which id shows which state', () => {
  assertStates((add, { art }) => kit.addPushButtons(add, { face: (t) => art(8, 8, t), faceCinf: () => ({}), ring: (t) => art(8, 8, `${t} ring`), ringCinf: {} }),
    { '-10240': 'inactive', '-10239': 'normal', '-10238': 'pressed', '-10232': 'inactive ring', '-10231': 'normal ring' });
  assertStates((add, { art }) => kit.addCheckables(add, (kind, value, tier) => art(12, 12, `${['box', 'radio'][kind]} ${['off', 'on', 'mixed'][value]} ${['disabled', 'normal', 'pressed'][tier]}`)), {
    '-9504': 'box off disabled', '-9503': 'box off normal', '-9502': 'box off pressed', '-9501': 'box on disabled', '-9500': 'box on normal', '-9499': 'box on pressed',
    '-9498': 'box mixed disabled', '-9497': 'box mixed normal', '-9496': 'box mixed pressed',
    '-9492': 'radio off disabled', '-9491': 'radio off normal', '-9490': 'radio off pressed', '-9489': 'radio on disabled', '-9488': 'radio on normal', '-9487': 'radio on pressed',
    '-9486': 'radio mixed disabled', '-9485': 'radio mixed normal', '-9484': 'radio mixed pressed',
  });
});

test('scroll bars and sliders: which id shows which state', () => {
  assertStates((add, { art }) => kit.addScrollbars(add, {
    tracks: { track: (h, t, look, double) => art(4, 4, `${h ? 'h' : 'v'} ${look}${double ? ' double' : ''} ${t}`), inactive: (h, t) => art(4, 4, `${h ? 'h' : 'v'} inactive ${t}`) },
    thumb: (h, t, pressed, ghost) => art(t, t, `${h ? 'h' : 'v'} thumb ${ghost ? 'ghost' : pressed ? 'pressed' : 'normal'} ${t}`),
    littleArrows: (look, part) => art(4, 4, `little ${look} ${part ?? ''}`.trim()),
  }), {
    '-8288': 'h inactive 16', '-8287': 'h off 16', '-8286': 'h normal 16', '-8285': 'h pressed 16', '-8283': 'h off double 16', '-8282': 'h normal double 16', '-8281': 'h pressed double 16',
    '-8280': 'v inactive 16', '-8279': 'v off 16', '-8278': 'v normal 16', '-8277': 'v pressed 16', '-8275': 'v off double 16', '-8274': 'v normal double 16', '-8273': 'v pressed double 16',
    '-8270': 'h inactive 11', '-8268': 'h normal 11', '-8262': 'v inactive 11', '-8260': 'v normal 11',
    '-10208': 'v thumb normal 16', '-10207': 'v thumb pressed 16', '-10206': 'h thumb normal 16', '-10205': 'h thumb pressed 16',
    '-8252': 'v thumb normal 11', '-8251': 'v thumb pressed 11', '-8250': 'h thumb normal 11', '-8249': 'h thumb pressed 11',
    '-8272': 'v thumb ghost 16', '-8271': 'h thumb ghost 16', '-8254': 'v thumb ghost 11', '-8253': 'h thumb ghost 11',
    '-10048': 'little inactive', '-10047': 'little normal', '-10046': 'little pressed up', '-10045': 'little pressed down',
  });
  assertStates((add, { art, paint }) => kit.addSliders(add, { cap: 1, trackHeight: 4, track: (t) => art(3, 4, t), tick: (t) => paint(`${t} tick`), thumb: () => art(15, 16, 'thumb') }), {
    '-10144': 'inactive', '-10143': 'normal', '-10142': 'pressed', '-10140': 'inactive tick', '-10139': 'normal tick',
    '-10132': 'inactive', '-10131': 'normal', '-10130': 'pressed', '-10128': 'inactive', '-10127': 'normal', '-10126': 'pressed',
  });
});

test('tabs, bevel buttons and popups: which id shows which state', () => {
  const text = { x: 0, y: 0 };
  assertStates((add, { art }) => kit.addTabs(add, {
    face: (size, tier, front) => ({ art: art(16, front ? size.front : size.rear, `${size.name} ${front ? 'front' : 'rear'} ${tier}`), text }), pane: (state) => art(13, 13, `pane ${state}`),
  }), {
    '-9976': 'SSF rear inactive', '-9975': 'SSF rear normal', '-9974': 'SSF rear pressed', '-9973': 'SSF front inactive', '-9972': 'SSF front normal', '-9971': 'SSF front pressed', '-9970': 'pane inactive', '-9969': 'pane active',
    '-9984': 'LSF rear inactive', '-9983': 'LSF rear normal', '-9982': 'LSF rear pressed', '-9981': 'LSF front inactive', '-9980': 'LSF front normal', '-9979': 'LSF front pressed', '-9978': 'pane inactive', '-9977': 'pane active',
  });
  const bevels = {};
  for (const [base, size] of [[10171, 16], [10162, 20], [10153, 24]]) ['on pressed', 'on normal', 'on inactive', 'off pressed', 'off normal', 'off inactive'].forEach((s, i) => { bevels[-(base + i)] = `${size} ${s}`; });
  assertStates((add, { art }) => kit.addBevelButtons(add, { side: 2, face: (size, on, tier) => ({ art: art(size, size, `${size} ${on ? 'on' : 'off'} ${tier}`), text }) }), bevels);
  assertStates((add, { art }) => kit.addPopupButtons(add, { piece: (part, w, tier) => art(w, 16, `${part} ${tier}`), glyph: (w, h, tier) => art(w, h, `glyph ${w} ${tier}`) }), {
    '-8208': 'text inactive', '-8207': 'text normal', '-8206': 'text pressed', '-8205': 'arrow inactive', '-8204': 'arrow normal', '-8203': 'arrow pressed', '-8202': 'both inactive', '-8201': 'both normal', '-8200': 'both pressed',
    '-8199': 'glyph 11 inactive', '-8198': 'glyph 11 normal', '-8197': 'glyph 11 pressed', '-8196': 'glyph 9 inactive', '-8195': 'glyph 9 normal', '-8194': 'glyph 9 pressed',
  });
});

test('menus, progress and Finder pieces: which id shows which state', () => {
  assertStates((add, { art }) => kit.addMenus(add, {
    bar: art(20, 20, 'bar'), barSelected: art(20, 20, 'bar selected'), background: (solo) => art(10, 10, solo ? 'solo' : 'pull-down'), selected: art(8, 8, 'item selected'),
    divider: art(14, 2, 'divider'), grabber: (pressed) => art(8, 8, pressed ? 'grabber pressed' : 'grabber'), menuSide: 2, itemCorner: 2,
  }), {
    '-12240': 'bar', '-12239': 'bar', '-12238': 'bar selected', '-12237': 'pull-down', '-12236': 'item selected', '-12235': 'divider',
    '-12234': 'solo', '-12233': 'item selected', '-12232': 'divider', '-12231': 'grabber', '-12230': 'grabber pressed',
  });
  const progress = (add, { art }) => kit.addProgress(add, { corner: 1, fillCap: 1, ...Object.fromEntries(['frame', 'fill', 'track'].map((part) => [part, (s) => art(8, 8, `${part} ${s}`)])), indeterminate: (s) => art(8, 8, `step ${s}`) });
  assertStates(progress, { '-10080': 'frame active', '-10079': 'fill active', '-10078': 'track active', '-10077': 'frame inactive', '-10076': 'fill inactive', '-10075': 'track inactive' });
  assertStates(progress, { '-10080': 'step active', '-10073': 'step active', '-10072': 'step inactive', '-10065': 'step inactive' }, 'ppat');
  assertStates((add, { art }) => {
    kit.addListHeaders(add, (s) => art(12, 12, `header ${s}`));
    kit.addDisclosures(add, (angle, tier) => art(12, 12, `${angle} ${tier}`));
    kit.addGrowBoxes(add, (s) => art(16, 16, `grow ${s}`));
  }, {
    '-9568': 'header inactive', '-9567': 'header active',
    '-10112': '0 inactive', '-10111': '0 normal', '-10110': '0 pressed', '-10109': '22.5 normal', '-10108': '45 normal', '-10107': '67.5 normal',
    '-10104': '90 inactive', '-10103': '90 normal', '-10102': '90 pressed', '-10101': '67.5 normal', '-10100': '45 normal', '-10099': '22.5 normal',
    '-14334': 'grow inactive', '-14333': 'grow active', '-14310': 'grow inactive', '-14309': 'grow active',
  });
});

test('art of the wrong size is refused, not sliced wrongly', () => {
  const build = (fn) => () => collect(fn), text = { x: 0, y: 0 };
  const slider = { cap: 2, trackHeight: 5, track: () => flat(5, 5), tick: () => RED, thumb: () => flat(15, 16) };
  assert.throws(build((add) => kit.addSliders(add, { ...slider, thumb: () => flat(15, 20) })), /thumb cell 0: art is 15×20, expected 15×16/);
  assert.throws(build((add) => kit.addSliders(add, { ...slider, track: () => flat(4, 5) })), /needs 5 rows and a middle column/);
  assert.throws(build((add) => kit.addScrollbars(add, { tracks: { track: () => flat(4, 4), inactive: () => flat(4, 4) }, thumb: () => flat(9, 9), littleArrows: () => flat(4, 4) })), /thumb is 9px across a 16px bar/);
  assert.throws(build((add) => kit.addBevelButtons(add, { side: 2, face: () => ({ art: flat(16, 16), text }) })), /Normal Bevel Button On Pressed: art is 16×16, expected 20×20/);
  assert.throws(build((add) => kit.addTabs(add, { face: () => ({ art: flat(16, 21), text }), pane: () => flat(13, 13) })), /SSF Disabled Front Tab: art is 16×21, expected 16×22/);
  assert.throws(build((add) => kit.addGrowBoxes(add, () => flat(15, 16))), /addGrowBoxes: Inactive Grow Box/);
});

test('the showcase lists finished schemes only, credited from their metadata', async (t) => {
  const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { firstPartySchemes } = await import('../../scripts/lib/first-party-schemes.mjs');
  const root = mkdtempSync(join(tmpdir(), 'schemes-'));
  t.after(() => rmSync(root, { recursive: true }));
  const good = readFileSync(new URL('../../authoring/schemes/castle/scheme.rsrc', import.meta.url));
  const put = (dir, files) => { mkdirSync(join(root, dir)); for (const [f, data] of Object.entries(files)) writeFileSync(join(root, dir, f), data); };
  put('done', { 'meta.json': '{"name":"Done","author":{"name":"A. Uthor","year":2025}}', 'scheme.rsrc': good });
  put('nameless', { 'meta.json': '{}', 'scheme.rsrc': good });
  put('unbuilt', { 'meta.json': '{"name":"Unbuilt"}' });
  put('iconless', { 'meta.json': '{"name":"Iconless"}', 'scheme.rsrc': kit.writeResourceFork([{ type: 'cicn', id: 1, data: new Uint8Array(4) }]) });
  put('broken', { 'meta.json': '{', 'scheme.rsrc': good });
  const warnings = [];
  assert.deepEqual(firstPartySchemes({ root, warn: (m) => warnings.push(m) }), [
    { dir: 'done', name: 'Done', author: 'A. Uthor', year: 2025 }, { dir: 'nameless', name: 'nameless', author: undefined, year: undefined },
  ]);
  assert.deepEqual(warnings.map((w) => w.match(/skipping (\w+)/)[1]), ['broken', 'iconless'], 'broken files are reported; unfinished folders are not');
  assert.deepEqual(firstPartySchemes().length, 5);
});

test('pickerIconFork refuses a scheme with no icon', async () => {
  const { pickerIconFork } = await import('./picker-icon.js');
  assert.throws(() => pickerIconFork(kit.writeResourceFork([{ type: 'cicn', id: 1, data: new Uint8Array(4) }])), /no icon family -16455/);
});
