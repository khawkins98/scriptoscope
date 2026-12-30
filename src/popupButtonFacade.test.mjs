// Implementation-owned checks of selection and lifetime, derived from popup-button.md rows.
import '../tests/helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raster, encodeCicn, encodeCinf, writeResourceFork } from '../tools/theme-author/index.js';

const { composePopupButton, composePopupFace } = await import('./popupButtonFacade.ts');
const { loadOwnedKaleidoscopeScheme } = await import('./loadKaleidoscopeScheme.ts');
const { POPUP_BUTTON_IDS } = await import('./engine/tables/popupButton.ts');

const RED = [255, 0, 0, 255], GREEN = [0, 255, 0, 255], BLUE = [0, 0, 255, 255], CLEAR = [0, 0, 0, 0];
const { normal, pressed, disabled } = POPUP_BUTTON_IDS;
const cicn = (id, color, width = 5, height = 5, name) => ({ type: 'cicn', id, ...(name ? { name } : {}), data: encodeCicn(new Raster(width, height).fillRect(0, 0, width, height, color)) });
const cinf = id => ({ type: 'cinf', id, data: encodeCinf({ cornerSize: 1, sideThickness: 1, tileSides: 1, bgPixel: { x: 2, y: 2 }, textPixel: { x: 2, y: 2 } }) });
const section = (id, color) => [cicn(id, color), cinf(id)];
async function load(t, ...resources) {
  return loadFork(t, writeResourceFork(resources.flat()));
}
async function loadFork(t, fork) {
  const theme = await loadOwnedKaleidoscopeScheme(fork);
  t.after(theme.dispose);
  return theme;
}

test('R1, P1 to P3: an ordinary load draws both sections and the glyph', async t => {
  const theme = await load(t, section(normal.text, '#ff0000'), section(normal.arrow, '#00ff00'), cicn(normal.glyph, '#0000ff', 9, 5), cicn(normal.onePiece, '#0000ff', 30, 15));
  const pending = composePopupButton(theme, { minWidth: 60 });
  for (const element of Object.values(theme.source.manifest.chromeElements)) element.asset = 'gone'; // F4
  theme.source.manifest.chromeElements = {};
  const out = await pending;
  assert.deepEqual([out.width, out.height], [60, 20]);
  assert.deepEqual([[38, 10], [39, 10], [44, 7], [52, 11], [53, 11], [59, 19]].map(p => out.getPixel(...p)), [RED, GREEN, BLUE, BLUE, GREEN, GREEN]);
});

test('R2 to R4: fallbacks use the requested state only', async t => {
  const theme = await load(t, section(normal.text, '#ff0000'), cicn(normal.arrow, '#00ff00'),
    cicn(pressed.text, '#ff0000'), cicn(pressed.onePiece, '#0000ff', 30, 15), cicn(disabled.onePiece, '#0000ff', 30, 14));
  assert.deepEqual((await composePopupButton(theme)).getPixel(55, 10), RED, 'arrow section without its record');
  assert.deepEqual((await composePopupButton(theme, { pressed: true })).getPixel(20, 10), BLUE, 'text section without its record');
  assert.equal(await composePopupButton(theme, { pressed: true, disabled: true }), null, 'disabled wins; wrong size');
});

/** A text section whose icon ID occurs twice. The writer refuses that, so the finished fork is patched. */
function duplicatedText(firstName, secondName) {
  const spare = 12345, fork = writeResourceFork([cicn(normal.text, '#ff0000', 5, 5, firstName), cicn(spare, '#00ff00', 5, 5, secondName), cinf(normal.text)]);
  const bytes = new DataView(fork.buffer, fork.byteOffset, fork.byteLength);
  for (let i = 0; i < fork.byteLength - 1; i++) if (bytes.getInt16(i) === spare) bytes.setInt16(i, normal.text);
  return fork;
}

test('R1, R3, R4: an icon that the loader could not decode counts as absent', async t => {
  const broken = id => [{ type: 'cicn', id, data: new Uint8Array(4) }, cinf(id)];
  const theme = await load(t, section(normal.text, '#ff0000'), broken(normal.arrow), broken(normal.glyph),
    broken(pressed.text), cicn(pressed.onePiece, '#0000ff', 30, 15), broken(disabled.text));
  assert.deepEqual((await composePopupButton(theme)).getPixel(55, 10), RED);
  assert.deepEqual((await composePopupButton(theme, { pressed: true })).getPixel(20, 10), BLUE);
  assert.equal(await composePopupButton(theme, { disabled: true }), null);
});

/** Lets label code run without a browser. */
function stubCanvas(t, measured = new Set(), drawn = []) {
  const context = { measureText: text => { measured.add(text); return { width: text.length * 10, fontBoundingBoxAscent: 12, fontBoundingBoxDescent: 3 }; },
    beginPath() {}, rect() {}, clip() {}, fillText: text => drawn.push(text),
    getImageData: (x, y, width, height) => ({ data: new Uint8ClampedArray(width * height * 4) }) };
  const previous = globalThis.document;
  t.after(() => { globalThis.document = previous; });
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
}

test('PS3a: a label without ink is reported, and the public result keeps its face', async t => {
  stubCanvas(t);
  const outside = { type: 'cinf', id: pressed.text, data: encodeCinf({ cornerSize: 1, sideThickness: 1, tileSides: 1, bgPixel: { x: 2, y: 2 }, textPixel: { x: 9, y: 9 } }) };
  const theme = await load(t, section(normal.text, '#ff0000'), cicn(pressed.text, '#ff0000'), outside,
    { type: 'cicn', id: disabled.onePiece, data: encodeCicn(new Raster(30, 15).fillRect(0, 0, 30, 15, '#0000ff').set(7, 7, null)) });
  const missing = async options => (await composePopupFace(theme, options)).labelMissing;
  assert.equal(await missing({ label: 'Name' }), false, 'ink in the background color is still ink');
  for (const state of [{ pressed: true }, { disabled: true }]) {
    assert.equal(await missing({ ...state, label: 'Name' }), true);
    assert.equal(await missing({ ...state, label: '' }), false, 'an empty label needs no ink');
    assert.equal((await composePopupButton(theme, { ...state, label: 'Name' })).width, 4 * 10 + 34);
  }
});

test('L1: a carriage return with its line feed is one space', async t => {
  const theme = await load(t, section(normal.text, '#ff0000')), measured = new Set(), drawn = [];
  stubCanvas(t, measured, drawn);
  assert.equal((await composePopupButton(theme, { label: 'By\r\nname' })).width, 7 * 10 + 34);
  assert.deepEqual([[...measured], [...new Set(drawn)]], [['By name'], ['By name']]);
});

test('own theme only, and the first icon with an ID', async t => {
  const base = await load(t, section(normal.text, '#0000ff'), section(normal.arrow, '#0000ff'));
  const theme = await loadFork(t, duplicatedText('first', 'second'));
  assert.equal(Object.values(theme.source.manifest.chromeElements).filter(e => e.sourceCicnId === normal.text).length, 2);
  const empty = await load(t, cicn(1, '#ff0000'));
  theme.base = empty.base = base;
  assert.deepEqual((await composePopupButton(theme)).getPixel(50, 10), RED);
  assert.equal(await composePopupButton(empty), null);
});

test('F2: a section that shares its asset with another icon rejects', async t => {
  await assert.rejects(composePopupButton(await loadFork(t, duplicatedText('same', 'same'))), /ambiguous-asset-path/);
});

test('S3, F2, F3, F5: rejections and ownership', async t => {
  const theme = await load(t, section(normal.text, '#ff0000'), cicn(pressed.text, '#ff0000'), { type: 'cinf', id: pressed.text, data: new Uint8Array(4) });
  for (const options of [{ minWidth: NaN }, { height: Infinity }, { fontSize: 5 }, { fontSize: NaN }])
    await assert.rejects(composePopupButton(theme, options), RangeError);
  await assert.rejects(composePopupButton(theme, { pressed: true }), /short cinf header/);
  const first = await composePopupButton(theme);
  first.data.fill(0);
  assert.deepEqual(first.getPixel(5, 5), CLEAR);
  assert.deepEqual((await composePopupButton(theme)).getPixel(5, 5), RED);
  const pending = composePopupButton(theme);
  theme.dispose();
  await assert.rejects(pending, { name: 'AbortError' });
  await assert.rejects(composePopupButton(theme), { name: 'AbortError' });
});
