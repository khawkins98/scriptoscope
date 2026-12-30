import '../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raster, encodeCicn, encodeCinf, encodePpat, writeResourceFork } from '../tools/theme-author/index.js';
import { createRasterAssetOwner, bindRasterOwner } from '../tools/theme-loader/rasterAssets.js';

const { readMenuAppearance } = await import('./menuAppearance.ts');
const { loadOwnedKaleidoscopeScheme } = await import('./loadKaleidoscopeScheme.ts');
const { MENU_DIVIDER_ID, MENU_FACE_IDS, MENU_PALETTES, MENU_PALETTE_DIVIDER_ROWS } = await import('./engine/tables/menuAppearance.ts');

const PATTERN = 200;
const cicn = (id, raster) => ({ type: 'cicn', id, data: encodeCicn(raster) });

/** A 5 x 5 face whose center holds the ink sample. */
function face(id, bgPatternId = 0) {
  return [
    cicn(id, new Raster(5, 5).fillRect(0, 0, 5, 5, '#ff0000').set(2, 2, '#0000ff')),
    { type: 'cinf', id, data: encodeCinf({ cornerSize: 1, sideThickness: 1, tileSides: 1, bgPatternId, bgPixel: { x: 0, y: 0 }, textPixel: { x: 2, y: 2 } }) },
  ];
}
/** A palette whose colors all sit under a clear mask. */
function palette({ id, width, height, fill, ink, shadow }) {
  const raster = new Raster(width, height).set(0, height - 1, '#000000').swatch(...fill, '#ffffff').swatch(...ink, '#ff0000').swatch(...shadow, '#0000ff');
  if (id === MENU_PALETTES.bar.id) for (const row of MENU_PALETTE_DIVIDER_ROWS) raster.swatch(...row, '#00ff00');
  return cicn(id, raster);
}
async function load(t, resources, options) {
  const theme = await loadOwnedKaleidoscopeScheme(writeResourceFork(resources.flat()), options);
  t.after(theme.dispose);
  return theme;
}
/** An owned theme over a declared manifest, for states the encoders cannot write. */
function declared(t, chromeElements, assets = []) {
  const owner = createRasterAssetOwner(assets, () => { throw new Error('no image export'); });
  t.after(owner.dispose);
  const source = { manifest: { name: 'Declared', windowTypes: {}, chromeElements, patterns: {} } };
  bindRasterOwner(source, owner);
  return { kind: 'owned-theme', origin: '', source, imageUrl: owner.imageUrl, dispose: owner.dispose };
}

/** Color-only title faces that complete a bar group. */
function labels(sample) {
  return Object.fromEntries([MENU_FACE_IDS.title, MENU_FACE_IDS.selectedTitle].map(id =>
    [id, { asset: 'none', width: 1, height: 1, sourceCicnId: id, sourceCinfId: id, colorSamples: { background: sample, text: sample } }]));
}

test('paired faces return caller-owned artwork with a clear body', async t => {
  const theme = await load(t, [...Object.values(MENU_FACE_IDS).map(id => face(id, PATTERN)),
    { type: 'ppat', id: PATTERN, data: encodePpat(new Raster(8, 8).fillRect(0, 0, 8, 8, '#00ff00')) }]);
  const pending = readMenuAppearance(theme);
  theme.source.manifest.chromeElements = {};
  const { bar, dropdown, divider, issues } = await pending;
  assert.deepEqual(issues, []);
  assert.deepEqual([bar.source, dropdown.source, divider.source], ['artwork', 'artwork', 'none']);
  assert.equal('ink' in bar.surface, false);
  assert.deepEqual(bar.title.ink, [0, 0, 255]);
  const { pixels, corner, side, tile } = bar.title.border;
  assert.deepEqual([corner, side, tile], [1, 1, true]);
  assert.deepEqual(pixels.getPixel(2, 2), [0, 0, 0, 0]);
  assert.deepEqual(pixels.getPixel(2, 0), [255, 0, 0, 255]);
  bar.title.pattern.data.fill(0);
  assert.deepEqual(dropdown.surface.pattern.getPixel(0, 0), [0, 255, 0, 255]);
});

test('default loads prepare masked palette colors and an explicit list replaces them', async t => {
  const resources = Object.values(MENU_PALETTES).map(palette);
  const { bar, dropdown, divider, issues } = await readMenuAppearance(await load(t, resources));
  const colors = { fill: [255, 255, 255], ink: [255, 0, 0], shadow: [0, 0, 255] };
  assert.deepEqual(bar, { source: 'colors', surface: { fill: colors.fill }, title: colors, selectedTitle: colors });
  assert.deepEqual(dropdown, { source: 'colors', surface: colors, selectedItem: colors });
  assert.deepEqual(divider, { source: 'colors', rows: [[0, 255, 0], [0, 255, 0]] });
  assert.deepEqual(issues, []);
  bar.selectedTitle.fill[0] = bar.title.fill[0] = 7;
  assert.deepEqual([bar.surface.fill, dropdown.selectedItem.fill], [colors.fill, colors.fill]);

  const none = { source: 'none' };
  assert.deepEqual(await readMenuAppearance(await load(t, resources, { iconBlitCicnIds: [] })),
    { bar: none, dropdown: none, divider: none, issues: [] });
});

test('issues follow the resource table whatever order the reads settle in', async t => {
  const element = (id, extra) => ({ asset: 'absent', width: 5, height: 5, sourceCicnId: id, sourceCinfId: id, slice: { corner: 1, side: 1, tile: true }, ...extra });
  const sample = { displayRgb: [1, 2, 3] };
  const theme = declared(t, {
    small: element(MENU_PALETTES.bar.id),
    divider: element(MENU_DIVIDER_ID),
    title: element(MENU_FACE_IDS.title, { bodyPattern: 'gone', asset: 'title', colorSamples: { background: sample, text: sample } }),
    bar: element(MENU_FACE_IDS.bar, { colorSamples: { background: sample } }),
    twin: element(MENU_FACE_IDS.dropdown), other: element(MENU_FACE_IDS.dropdown),
  }, [{ path: 'title', width: 5, height: 5, rgba: new Uint8Array(100) }]);
  const { issues } = await readMenuAppearance(theme);
  assert.deepEqual(issues.map(i => [i.resourceId, i.part, i.reason]), [
    [MENU_FACE_IDS.bar, 'border', 'decode-failed'],
    [MENU_FACE_IDS.title, 'pattern', 'missing'],
    [MENU_FACE_IDS.dropdown, 'face', 'ambiguous'],
    [MENU_DIVIDER_ID, 'divider', 'decode-failed'],
    [MENU_PALETTES.bar.id, 'palette', 'size-mismatch'],
  ]);
  assert.match(issues[0].error.message, /Unknown owned raster/);
});

test('the border keeps its corner squares and side bands only', async t => {
  const sample = { displayRgb: [1, 2, 3] };
  for (const [side, kept] of [
    [0, ['##...##', '##...##', '.......', '.......', '##...##', '##...##']],
    [1, ['#######', '##...##', '#.....#', '#.....#', '##...##', '#######']],
    [2, ['#######', '#######', '##...##', '##...##', '#######', '#######']],
    [3, Array(6).fill('#######')],
    [9, Array(6).fill('#######')],
  ]) {
    const theme = declared(t, { bar: { asset: 'bar', width: 7, height: 6, sourceCicnId: MENU_FACE_IDS.bar, sourceCinfId: MENU_FACE_IDS.bar,
      slice: { corner: 2, side, tile: false }, colorSamples: { background: sample } }, ...labels(sample) },
    [{ path: 'bar', width: 7, height: 6, rgba: new Uint8Array(7 * 6 * 4).fill(255) }]);
    const { pixels } = (await readMenuAppearance(theme)).bar.surface.border;
    assert.deepEqual(Array.from({ length: 6 }, (_, y) => Array.from({ length: 7 }, (_, x) => {
      const pixel = pixels.getPixel(x, y);
      return pixel.every(v => v === 255) ? '#' : pixel.every(v => v === 0) ? '.' : '?';
    }).join('')), kept, `side ${side}`);
  }
});

test('a divider reports the repeat of its middle columns', async t => {
  for (const [width, corner, tile, middle] of [[11, 3, false, 1], [11, 3, true, 5], [5, 3, true, 0]]) {
    const theme = declared(t, { divider: { asset: 'rule', width, height: 1, sourceCicnId: MENU_DIVIDER_ID, sourceCinfId: MENU_DIVIDER_ID, slice: { corner, side: 0, tile } } },
      [{ path: 'rule', width, height: 1, rgba: new Uint8Array(width * 4) }]);
    const { divider } = await readMenuAppearance(theme);
    assert.deepEqual([divider.source, divider.middle], ['artwork', { x: corner, width: middle }]);
  }
});

test('disposal before the result settles rejects', async t => {
  const theme = await load(t, Object.values(MENU_FACE_IDS).map(id => face(id)));
  const pending = readMenuAppearance(theme);
  theme.dispose();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(readMenuAppearance(theme), { name: 'AbortError' });
});
