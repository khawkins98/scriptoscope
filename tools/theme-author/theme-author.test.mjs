// Round-trip tests: everything the authoring encoders write must decode back
// to the same values through the runtime's own decoders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeResourceFork } from './resource-fork-writer.js';
import { buildPalette, encodeCicn } from './encode-cicn.js';
import { encodeWnd, encodeCinf, encodeColr } from './encode-records.js';
import { Raster } from './raster.js';
import { srgbChannelToMac } from './color.js';
import { parseResourceFork } from '../theme-loader/resource-fork.js';
import { readCicnIndexed, decodeCicn } from '../theme-loader/decoders/cicn.js';
import { decodeWnd } from '../theme-loader/decoders/wnd.js';
import { decodeCinf } from '../theme-loader/decoders/cinf.js';
import { decodeColr } from '../theme-loader/decoders/colr.js';
import { macChannelToSrgb } from '../theme-loader/mac-gamma.js';
import { checkScheme, drawnBytes, FRAME_BYTES_LIMIT } from './check-scheme.js';
import { windowLayout } from './window-layout.js';

test('resource fork round-trips types, ids, names and bytes', () => {
  const input = [
    { type: 'wnd#', id: -14336, name: 'Document Window', data: Uint8Array.of(1, 2, 3) },
    { type: 'cicn', id: -14335, data: Uint8Array.of(9) },
    { type: 'cicn', id: -14336, name: 'Inactive', data: new Uint8Array(0) },
  ];
  const parsed = parseResourceFork(writeResourceFork(input));
  assert.equal(parsed.length, 3);
  for (const r of input) {
    const got = parsed.find((p) => p.type === r.type && p.id === r.id);
    assert.ok(got, `${r.type} ${r.id} missing`);
    assert.equal(got.name, r.name ?? '');
    assert.deepEqual([...got.data], [...r.data]);
  }
});

test('resources load purgeable into the system heap unless a scheme says otherwise', () => {
  const data = new Uint8Array(4);
  const parsed = parseResourceFork(writeResourceFork([
    { type: 'cicn', id: 1, data }, { type: 'wnd#', id: 1, data }, { type: 'cicn', id: 2, data, attributes: 0 },
  ]));
  assert.deepEqual(parsed.map((r) => [r.type, r.id, r.attributes]), [['cicn', 1, 0x60], ['cicn', 2, 0], ['wnd#', 1, 0x60]]);
});

test('checkScheme warns when an image is kept out of the system heap', () => {
  const at = (id, attributes) => ({ type: 'cicn', id, data: encodeCicn(new Raster(4, 4).fillRect(0, 0, 4, 4, '#336699')), attributes });
  const heap = (resources) => checkScheme(resources).warnings.filter((w) => /system-heap/.test(w));
  assert.deepEqual(heap([at(1, undefined), at(2, 0x60), at(3, 0x40)]), []);
  assert.match(heap([at(1, 0), at(2, 0x20), at(3, 0x60)]).join(), /2 cicn\(s\) .*\(1, 2\)/);
});

test('resource fork rejects duplicates and bad type codes', () => {
  const d = new Uint8Array(0);
  assert.throws(() => writeResourceFork([{ type: 'cicn', id: 1, data: d }, { type: 'cicn', id: 1, data: d }]), /duplicate/);
  assert.throws(() => writeResourceFork([{ type: 'cic', id: 1, data: d }]), /4 characters/);
  assert.throws(() => writeResourceFork([
    { type: 'TEST', id: 1, data: d }, { type: 'ŔEST', id: 1, data: d },
  ]), /byte values/);
  const byteType = parseResourceFork(writeResourceFork([{ type: 'ÿEST', id: 1, data: d }]));
  assert.equal(byteType[0].type, 'ÿEST', 'Latin-1 byte codes remain valid');
});

test('resource fork bounds name offsets before they wrap or become the no-name sentinel', () => {
  const named = (id, length) => ({ type: 'TEST', id, name: String(id).padEnd(length, 'x'), data: new Uint8Array() });
  const resources = Array.from({ length: 255 }, (_, id) => named(id, 255));
  resources.push(named(255, 253), named(256, 4)); // last name starts at 65534
  const parsed = parseResourceFork(writeResourceFork(resources));
  assert.equal(parsed.at(-1).name, resources.at(-1).name);
  assert.throws(() => writeResourceFork([...resources, named(257, 4)]), /name offset/);

  resources[255] = named(255, 254); // last name would start at the 65535 sentinel
  assert.throws(() => writeResourceFork(resources), /name offset/);
  resources[255] = named(255, 255); // last name would wrap to offset zero
  assert.throws(() => writeResourceFork(resources), /name offset/);
});

test('cicn round-trips pixels, mask and chooses the smallest depth', () => {
  const r = new Raster(5, 3);
  r.fillRect(0, 0, 5, 3, '#ffffff').set(1, 1, '#ff0000').set(4, 2, null);
  const parsed = readCicnIndexed(encodeCicn(r, { gamma: false }));
  assert.equal(parsed.pmap.width, 5);
  assert.equal(parsed.pmap.pixelSize, 1, 'two colours fit in 1 bit');
  const decoded = decodeCicn(encodeCicn(r, { gamma: false }));
  const px = (x, y) => [...decoded.rgba.subarray((y * 5 + x) * 4, (y * 5 + x) * 4 + 4)];
  assert.deepEqual(px(1, 1), [255, 0, 0, 255]);
  assert.deepEqual(px(0, 0), [255, 255, 255, 255]);
  assert.equal(px(4, 2)[3], 0, 'transparent pixel stays masked');
});

test('cicn depth grows with palette size and rejects > 256 colours', () => {
  const r = new Raster(20, 1);
  for (let x = 0; x < 20; x++) r.set(x, 0, [x * 10, 0, 0]);
  assert.equal(readCicnIndexed(encodeCicn(r)).pmap.pixelSize, 8);
  const big = new Raster(300, 1);
  for (let x = 0; x < 300; x++) big.set(x, 0, [x & 0xff, x >> 8, 7]);
  assert.throws(() => encodeCicn(big, { gamma: false }), /300 colours .* the limit is 256.*fitPalette/);
});

test('palette indexing merges stored colours and retains hidden swatches in first-seen order', () => {
  const raster = new Raster(5, 1);
  raster.rgba.set(Uint8Array.of(
    255, 0, 0, 0,   // fully transparent RGB does not enter the palette
    0, 0, 0, 255,   // index zero must be reused
    1, 1, 1, 255,   // inverse gamma maps this to black too
    255, 255, 255, 1, // hidden swatch keeps its colour, without a mask bit
    0, 0, 0, 255,
  ));
  const gamma = buildPalette(raster);
  assert.deepEqual(gamma.palette, [[0, 0, 0], [255, 255, 255]]);
  assert.deepEqual([...gamma.indices], [0, 0, 0, 1, 0]);
  assert.deepEqual([...gamma.mask], [0, 1, 1, 0, 1]);
  assert.equal(gamma.depth, 1);
  const raw = buildPalette(raster, { gamma: false });
  assert.deepEqual(raw.palette, [[0, 0, 0], [1, 1, 1], [255, 255, 255]]);
  assert.deepEqual([...raw.indices], [0, 0, 1, 2, 0]);
  assert.equal(raw.depth, 2);
});

test('gamma pre-compensation survives the loader brightening within ±1', () => {
  for (let v = 0; v < 256; v++) {
    assert.ok(Math.abs(macChannelToSrgb(srgbChannelToMac(v)) - v) <= 1, `channel ${v}`);
  }
});

test('wnd#, cinf and Colr round-trip', () => {
  const wnd = {
    rectangles: [{ part: 0, rect: { top: 22, left: 1, bottom: 40, right: 99 } }],
    topSide: [{ part: 0, border: 10 }, { part: 8, border: 11 }],
    bottomSide: [],
    leftSide: [{ part: 0, border: 22 }, { part: 8, border: 23 }],
    rightSide: [{ part: 0, border: 22 }, { part: 8, border: 23 }],
  };
  assert.deepEqual(decodeWnd(encodeWnd(wnd)), wnd);

  const cinf = { cornerSize: 4, sideThickness: 3, tileSides: 0, patternAnchor: 0, bgPatternId: -1,
    bgPixel: { x: 5, y: 6 }, textPixel: { x: 7, y: -8 }, embossPixel: { x: 0, y: 1 } };
  const got = decodeCinf(encodeCinf(cinf));
  for (const k of Object.keys(cinf)) assert.deepEqual(got[k], cinf[k], k);

  const colr = decodeColr(encodeColr({ hasAccentColors: true }));
  assert.equal(colr.minimumKVersion, 0x20);
  assert.equal(colr.hasAccentColors, true);
  assert.equal(colr.extraBytes.length, 11);
});

// ── Authoring checks: each rule must be able to fire ──

// Grey frame, transparent content row, black title swatch at (1, 20).
const frame = (w, h) => {
  const r = new Raster(w, h).fillRect(0, 0, w, h, '#888888').fillRect(1, 20, w - 2, 1, null);
  return encodeCicn(h > 20 ? r.swatch(1, 20, '#000000') : r);
};
const layout = () => windowLayout({ titleBar: 20, leftFixed: 20, rightFixed: 20, bottom: 4,
  widgets: { close: { x: 4, y: 4, w: 10, h: 10 } } });
function scheme(mutate = (l) => l) {
  const l = mutate(layout());
  return [
    { type: 'wnd#', id: -14336, data: encodeWnd(l.wnd) },
    { type: 'cicn', id: -14336, data: frame(l.width, l.height) },
    { type: 'cicn', id: -14335, data: frame(l.width, l.height) },
  ];
}

test('windowLayout output passes the checks', () => {
  const { errors, warnings } = checkScheme(scheme());
  assert.deepEqual(errors, []);
  // The fixture has a close box but no pressed strip; only that warning is expected.
  assert.deepEqual(warnings.filter((w) => !/cicn -14330/.test(w)), []);
});

test('check: widget inside a growing cell is an error', () => {
  const { errors } = checkScheme(scheme((l) => {
    l.wnd.rectangles[1].rect = { top: 4, left: 20, bottom: 14, right: 22 }; // over the code-11/5 cells
    return l;
  }));
  assert.ok(errors.some((e) => /close box .* stretches or collapses/.test(e)), errors.join('\n'));
});

test('check: art outside the recipe span is flagged', () => {
  const { warnings } = checkScheme(scheme((l) => { l.wnd.topSide = l.wnd.topSide.slice(1, -1); return l; }));
  assert.ok(warnings.some((w) => /outside its recipe/.test(w)), warnings.join('\n'));
});

test('check: a side with no growing cell is flagged', () => {
  const { warnings } = checkScheme(scheme((l) => { l.wnd.leftSide = l.wnd.leftSide.map((s) => ({ ...s, part: 1 })); return l; }));
  assert.ok(warnings.some((w) => /left side has no growing cell/.test(w)), warnings.join('\n'));
});

test('check: missing frame image, mismatched sizes, missing content rect', () => {
  const base = scheme();
  assert.ok(checkScheme(base.filter((r) => r.id !== -14336 || r.type !== 'cicn')).errors.some((e) => /missing frame cicn/.test(e)));
  const resized = base.map((r) => (r.type === 'cicn' && r.id === -14335 ? { ...r, data: frame(10, 10) } : r));
  assert.ok(checkScheme(resized).errors.some((e) => /must be the same size/.test(e)));
  const noBody = scheme((l) => { l.wnd.rectangles = l.wnd.rectangles.filter((x) => x.part !== 0); return l; });
  assert.ok(checkScheme(noBody).errors.some((e) => /no content rectangle/.test(e)));
});

test('check: push face without a same-id cinf is flagged', () => {
  const face = encodeCicn(new Raster(8, 8).fillRect(0, 0, 8, 8, '#ffffff'));
  const { warnings } = checkScheme([{ type: 'cicn', id: -10239, data: face }]);
  assert.ok(warnings.some((w) => /no cinf -10239/.test(w)));
  assert.ok(warnings.some((w) => /no pressed face/.test(w)));
});

test('check: widget in a code-15 cell (collapses when the widget is present) is an error', () => {
  const { errors } = checkScheme(scheme((l) => {
    l.wnd.topSide = l.wnd.topSide.map((s, i) => (i === 1 ? { ...s, part: 15 } : s)); // left fixed cell → code 15
    return l;
  }));
  assert.ok(errors.some((e) => /close box .* code-15/.test(e)), errors.join('\n'));
});

test('Raster.blit keeps hidden swatches', () => {
  const src = new Raster(2, 1).swatch(1, 0, '#123456');
  const dst = new Raster(3, 1).blit(src, 1, 0);
  assert.equal(dst.rgba[2 * 4 + 3], 1);
  assert.deepEqual([...dst.rgba.subarray(8, 11)], [0x12, 0x34, 0x56]);
});

test('Raster.blit rejects off-grid offsets before changing any pixel', () => {
  const source = new Raster(1, 1).fillRect(0, 0, 1, 1, '#ff0000');
  const target = new Raster(2, 1).fillRect(0, 0, 2, 1, '#111111');
  const before = target.rgba.slice();
  for (const [x, y] of [[0.5, 0], [0, 0.5], [-0.5, 0], [NaN, 0], [0, Infinity]]) {
    assert.throws(() => target.blit(source, x, y), /not on the grid/);
    assert.deepEqual(target.rgba, before);
  }
  target.blit(source, -1, 0); // Integer clipping still works.
  assert.deepEqual(target.rgba, before);
  target.blit(source, 1, 0);
  assert.deepEqual([...target.rgba.subarray(4)], [255, 0, 0, 255]);
});

// ── Red-team regressions ──

test('check: the remaining window rules can each fire', () => {
  const blank = encodeCicn(new Raster(4, 4));
  assert.ok(checkScheme([{ type: 'cicn', id: 1, data: blank }]).warnings.some((w) => /every pixel is transparent/.test(w)));
  const noActive = scheme().filter((r) => !(r.type === 'cicn' && r.id === -14335));
  assert.ok(checkScheme(noActive).warnings.some((w) => /no active frame cicn -14335/.test(w)));
  const past = scheme((l) => { l.wnd.topSide.at(-1).border = l.width + 3; return l; });
  assert.ok(checkScheme(past).warnings.some((w) => /top side ends at .* past the/.test(w)));
  const outside = scheme((l) => { l.wnd.rectangles[1].rect = { top: 4, left: 4, bottom: 14, right: l.width + 9 }; return l; });
  assert.ok(checkScheme(outside).errors.some((e) => /part 1 .* lies outside/.test(e)));
  const shortBar = scheme((l) => { l.wnd.rectangles[0].rect.top = 5; return l; });
  assert.ok(checkScheme(shortBar).warnings.some((w) => /content top is 5/.test(w)));
  const oneCheckbox = [{ type: 'cicn', id: -9504, data: encodeCicn(new Raster(4, 4).fillRect(0, 0, 4, 4, '#000')) }];
  assert.ok(checkScheme(oneCheckbox).warnings.some((w) => /17 of 18 checkbox\/radio cicns are missing/.test(w)));
});

test('check: an empty or inside-out content rectangle is an error', () => {
  const { errors } = checkScheme(scheme((l) => { l.wnd.rectangles[0].rect = { top: 20, left: 5, bottom: 21, right: 4 }; return l; }));
  assert.ok(errors.some((e) => /content rectangle .* empty or inside out/.test(e)), errors.join('\n'));
});

test('check: face and ring cinf sample points and corner size are validated', () => {
  const face = encodeCicn(new Raster(10, 10).fillRect(0, 0, 10, 10, '#ffffff'));
  const bad = encodeCinf({ cornerSize: 6, sideThickness: 1, bgPixel: { x: 12, y: 3 }, textPixel: { x: 1, y: 1 } });
  const res = [-10240, -10239, -10238, -10231].flatMap((id) => [{ type: 'cicn', id, data: face }, { type: 'cinf', id, data: bad }]);
  const { warnings } = checkScheme(res);
  assert.ok(warnings.some((w) => /push button \(cinf -10239\): bgPixel \(12, 3\) is outside the 10x10 image/.test(w)), warnings.join('\n'));
  assert.ok(warnings.some((w) => /push button \(cinf -10239\): cornerSize 6 is more than half/.test(w)));
  assert.ok(warnings.some((w) => /default ring \(cinf -10231\): bgPixel/.test(w)));
  const good = encodeCinf({ cornerSize: 4, sideThickness: 1, bgPixel: { x: 5, y: 5 }, textPixel: { x: 0, y: 1 } });
  const ok = checkScheme(res.map((r) => (r.type === 'cinf' ? { ...r, data: good } : r))).warnings;
  assert.ok(!ok.some((w) => /outside the|cornerSize/.test(w)), ok.join('\n'));
});

test('windowLayout rejects specs that encode but draw wrong', () => {
  const base = { titleBar: 20, leftFixed: 20, rightFixed: 20, bottom: 4 };
  assert.doesNotThrow(() => windowLayout(base));
  // Title rect would be inside out and the colour sample above the image.
  assert.throws(() => windowLayout({ ...base, titleBar: 4 }), /titleBar 4 is too short/);
  // Content rect would be inside out (left 5, right 4).
  assert.throws(() => windowLayout({ ...base, leftFixed: 3, rightFixed: 3, side: 5 }), /side \(5\) must be/);
  assert.throws(() => windowLayout({ ...base, leftFixed: 0, rightFixed: 0 }), /side \(1\) must be/);
  assert.throws(() => windowLayout({ ...base, titleBar: 16.5 }), /titleBar must be a whole number/);
  assert.throws(() => windowLayout({ ...base, bottom: -1 }), /bottom must be/);
  // A widget straddling the fixed region and the growing title cells.
  assert.throws(() => windowLayout({ ...base, widgets: { close: { x: 14, y: 4, w: 10, h: 10 } } }), /widget close .* wholly inside/);
  assert.throws(() => windowLayout({ ...base, widgets: { zoom: { x: 4, y: 14, w: 10, h: 10 } } }), /widget zoom .* top frame/);
  assert.doesNotThrow(() => windowLayout({ ...base, widgets: { close: { x: 4, y: 4, w: 10, h: 10 }, zoom: { x: 30, y: 4, w: 10, h: 10 } } }));
  // Untitled frames may carry widgets in their top frame band.
  assert.doesNotThrow(() => windowLayout({ titleBar: 0, top: 14, leftFixed: 14, rightFixed: 14, bottom: 4, widgets: { close: { x: 3, y: 3, w: 8, h: 8 } } }));
});

test('Raster: fractional coordinates throw instead of corrupting neighbours', () => {
  assert.throws(() => new Raster(5, 3).set(1.5, 1, '#fff'), /not on the grid/);
  assert.throws(() => new Raster(5, 3).fillRect(0.5, 0, 2, 2, '#fff'), /not on the grid/);
  assert.throws(() => new Raster(2.5, 3), /invalid size/);
  assert.throws(() => new Raster(4, 4).sprite(0, 0, '##', { '#': '#fff' }), /rows must be an array/);
  // Off-raster pixels are still silently dropped.
  assert.doesNotThrow(() => new Raster(2, 2).fillRect(-3, -3, 10, 10, '#fff'));
});

test('Raster: corner radius is capped at half the shape', () => {
  const opaque = (r) => { let n = 0; for (let i = 3; i < r.rgba.length; i += 4) n += r.rgba[i] ? 1 : 0; return n; };
  const huge = new Raster(6, 4).fillRect(0, 0, 6, 4, '#fff').clipRounded(0, 0, 6, 4, 50);
  const half = new Raster(6, 4).fillRect(0, 0, 6, 4, '#fff').clipRounded(0, 0, 6, 4, 2);
  assert.deepEqual(huge.rgba, half.rgba);
  assert.ok(opaque(huge) > 8, 'a pill, not just the middle rows');
  assert.deepEqual(new Raster(6, 4).fillRoundRect(0, 0, 6, 4, 50, '#fff').rgba, new Raster(6, 4).fillRoundRect(0, 0, 6, 4, 2, '#fff').rgba);
});

test('MacBinary output carries type/creator and unwraps to the same fork', async () => {
  const { writeMacBinary, crc16xmodem } = await import('./macbinary.js');
  const { detectContainer, unwrapToResourceFork } = await import('../theme-loader/containers.js');
  const fork = writeResourceFork([{ type: 'Colr', id: 129, data: encodeColr() }]);
  const bin = writeMacBinary({ name: 'Scriptoscope reference', resourceFork: fork });
  assert.equal(detectContainer(bin), 'macbinary');
  assert.deepEqual([...unwrapToResourceFork(bin)], [...fork]);
  assert.equal(String.fromCharCode(...bin.subarray(65, 73)), 'ColrAcid');
  assert.equal((bin[73] << 8) | bin[101], 0x0400, 'kHasCustomIcon, as every corpus scheme file');
  const plain = writeMacBinary({ name: 'Scriptoscope reference', resourceFork: fork, finderFlags: 0 });
  assert.equal(plain[73] | plain[101], 0);
  assert.equal((bin[124] << 8) | bin[125], crc16xmodem(bin.subarray(0, 124)));
  assert.equal(crc16xmodem(new TextEncoder().encode('123456789')), 0x31c3); // CRC-16/XMODEM check value
  assert.throws(() => writeMacBinary({ name: 'a:b', resourceFork: fork }), /file name/);
  for (const field of ['type', 'creator']) {
    assert.throws(() => writeMacBinary({ name: 'Test', resourceFork: fork, [field]: 'ŔEST' }), /byte values/);
  }
});

test('png-decode reads what png-encode writes, and palette PNGs from claude-pxl', async () => {
  const { encodePng } = await import('../../scripts/lib/png-encode.mjs');
  const { decodePng } = await import('../../scripts/lib/png-decode.mjs');
  const { readFileSync } = await import('node:fs');
  const rgba = new Uint8Array(5 * 3 * 4).map((_, i) => (i * 37) & 0xff);
  const back = decodePng(encodePng(5, 3, rgba));
  assert.equal(back.width, 5);
  assert.deepEqual([...back.rgba], [...rgba]);
  // A committed claude-pxl sprite: an indexed (colour type 3) PNG with tRNS.
  const sprite = decodePng(readFileSync(new URL('./fixtures/pxl-checkbox-indexed.png', import.meta.url)));
  assert.deepEqual([sprite.width, sprite.height], [14, 14]);
  assert.equal(sprite.rgba[3], 0, 'corner pixel is transparent');
  assert.throws(() => decodePng(Buffer.from('not a png')), /not a PNG/);
});

test('png-decode preserves RGB and greyscale colour-key transparency', async () => {
  const { decodePng } = await import('../../scripts/lib/png-decode.mjs');
  // Independent Pillow PNGs: three 8-bit pixels, with only the exact key transparent.
  const fixtures = [
    { mode: 'RGB', png: 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAIAAACUgoPjAAAABnRSTlMA/wAAAP+JwC+QAAAAEklEQVR4nGP8z/CfgeE/IwMjABQEAwF6zwrCAAAAAElFTkSuQmCC', rgba: [255, 0, 255, 0, 255, 0, 254, 255, 0, 0, 255, 255] },
    { mode: 'L', png: 'iVBORw0KGgoAAAANSUhEUgAAAAMAAAABCAAAAAA+i0toAAAAAnRSTlMA/1uRIrUAAAAMSURBVHicY/j/jwEABP0B/k4gerEAAAAASUVORK5CYII=', rgba: [255, 255, 255, 0, 254, 254, 254, 255, 0, 0, 0, 255] },
  ];
  for (const { mode, png, rgba } of fixtures) {
    const decoded = decodePng(Buffer.from(png, 'base64'));
    assert.deepEqual([decoded.width, decoded.height], [3, 1], mode);
    assert.deepEqual([...decoded.rgba], rgba, mode);
  }
});

test('Raster.fromRgba snaps soft alpha so edges never become hidden swatches', () => {
  const rgba = Uint8Array.from([10, 20, 30, 255, 10, 20, 30, 40, 10, 20, 30, 200, 0, 0, 0, 0]);
  const { raster, snapped } = Raster.fromRgba(4, 1, rgba);
  assert.equal(snapped, 2);
  assert.deepEqual([3, 7, 11, 15].map((i) => raster.rgba[i]), [255, 0, 255, 0]);
  assert.throws(() => Raster.fromRgba(3, 1, rgba), /expected 12 bytes/);
});

test('encodePpat round-trips an indexed pattern and rejects bad sizes and transparency', async () => {
  const { encodePpat } = await import('./encode-ppat.js');
  const { decodePpat } = await import('../theme-loader/decoders/ppat.js');
  const r = new Raster(8, 8);
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) r.set(x, y, (x + y) % 2 ? '#e6ebf2' : '#ffffff');
  const d = decodePpat(encodePpat(r, { gamma: false }));
  assert.deepEqual([d.width, d.height], [8, 8]);
  assert.deepEqual([...d.rgba.subarray(4, 8)], [0xe6, 0xeb, 0xf2, 255]);
  assert.throws(() => encodePpat(new Raster(6, 8).fillRect(0, 0, 6, 8, '#fff')), /powers of two/);
  assert.throws(() => encodePpat(new Raster(8, 8)), /transparent/);
});

test('smooth shapes blend edges with the pixel underneath or the matte, and stay 1-bit', () => {
  const r = new Raster(12, 12).fillCircleSmooth(6, 6, 6, '#000000', { matte: '#ffffff' });
  const alphas = new Set(); const greys = new Set();
  for (let i = 0; i < r.rgba.length; i += 4) { alphas.add(r.rgba[i + 3]); if (r.rgba[i + 3]) greys.add(r.rgba[i]); }
  assert.deepEqual([...alphas].sort((a, b) => a - b), [0, 255], 'mask stays 1-bit');
  assert.ok([...greys].some((v) => v > 0 && v < 255), 'edge pixels are blended toward the matte');
  assert.equal(r.rgba[(6 * 12 + 6) * 4], 0, 'the centre is solid');
  // Without a matte an edge over transparency stays hard.
  const hard = new Raster(12, 12).fillCircleSmooth(6, 6, 6, '#000000');
  for (let i = 0; i < hard.rgba.length; i += 4) if (hard.rgba[i + 3]) assert.equal(hard.rgba[i], 0);
  // Over an opaque pixel it blends with that pixel.
  const over = new Raster(4, 4).fillRect(0, 0, 4, 4, '#ffffff').strokeLineSmooth(0, 2, 4, 2, 1, '#000000');
  assert.ok(over.rgba[(1 * 4 + 1) * 4] < 255 && over.rgba[(1 * 4 + 1) * 4] > 0);
});

test('ditheredGradient uses at most `levels` colours and both ends', async () => {
  const { ditheredGradient } = await import('./raster.js');
  const r = new Raster(16, 16).fillRect(0, 0, 16, 16, ditheredGradient(0, 16, [[0, '#000000'], [1, '#ffffff']], { levels: 4 }));
  const seen = new Set();
  for (let i = 0; i < r.rgba.length; i += 4) seen.add(r.rgba[i]);
  assert.ok(seen.size <= 4, `${seen.size} colours`);
  assert.ok(seen.has(0) && seen.has(255));
});

test('check: same-id cinf families and progress geometry', () => {
  const face = encodeCicn(new Raster(8, 8).fillRect(0, 0, 8, 8, '#ffffff'));
  const { warnings } = checkScheme([{ type: 'cicn', id: -12240, data: face }, { type: 'cicn', id: -9984, data: face }]);
  assert.ok(warnings.some((w) => /cicn -12240 \(menu image\) has no cinf/.test(w)));
  assert.ok(warnings.some((w) => /cicn -9984 \(tab\) has no cinf/.test(w)));
  const bad = checkScheme([{ type: 'cicn', id: -10080, data: face }, { type: 'cinf', id: -10080, data: encodeCinf({ cornerSize: 4, sideThickness: 2 }) }]);
  assert.ok(bad.warnings.some((w) => /cornerSize 4 > sideThickness 2/.test(w)));
});

test('two Scriptoscope reference parts adding the same id is an error naming both files', async () => {
  const { mkdtempSync, mkdirSync, cpSync, writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { pathToFileURL } = await import('node:url');
  // Keep the fixture at the same depth for relative imports, outside scheme discovery.
  const root = new URL('../../authoring/schemes/', import.meta.url);
  const fixtures = new URL('../../.tmp/theme-author/', import.meta.url);
  mkdirSync(fixtures, { recursive: true });
  const dir = mkdtempSync(join(fixtures.pathname, '.clash-'));
  try {
    for (const f of ['scheme.mjs', 'palette.mjs']) cpSync(new URL(`scriptoscope/${f}`, root), join(dir, f));
    cpSync(new URL('scriptoscope/parts', root), join(dir, 'parts'), { recursive: true });
    writeFileSync(join(dir, 'parts', 'zz-clash.mjs'), "export function build(add) { add('Colr', 129, new Uint8Array(16)); }\n");
    const { buildScheme: build } = await import(pathToFileURL(join(dir, 'scheme.mjs')).href);
    await assert.rejects(build(), /Colr 129 is added by both scheme\.mjs and parts\/zz-clash\.mjs/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('check: a cinf whose text and background sample the same colour is flagged', () => {
  const pane = encodeCicn(new Raster(13, 13).fillRect(0, 0, 13, 13, '#ffffff'));
  const same = checkScheme([{ type: 'cicn', id: -9977, data: pane }, { type: 'cinf', id: -9977, data: encodeCinf({ cornerSize: 4, sideThickness: 4, bgPixel: { x: 4, y: 4 }, textPixel: { x: 6, y: 6 } }) }]);
  assert.ok(same.warnings.some((w) => /cinf -9977: textPixel and bgPixel both sample/.test(w)), same.warnings.join('\n'));
});

test('check: windows with widgets but no pressed-widget strip are flagged', () => {
  const without = checkScheme(scheme());
  assert.ok(without.warnings.some((w) => /cicn -14330/.test(w)));
  const strip = encodeCicn(new Raster(30, 10).fillRect(0, 0, 30, 10, '#888888'));
  const withStrip = checkScheme([...scheme(), { type: 'cicn', id: -14330, data: strip }]);
  assert.ok(!withStrip.warnings.some((w) => /cicn -14330/.test(w)));
});

test('summary: classic extras say whether utility windows with widgets have a -14298 strip', () => {
  const util = scheme().map((r) => ({ ...r, id: r.id === -14336 ? -14304 : r.id === -14335 ? -14303 : r.id }));
  const extras = (res) => checkScheme(res).summary.find((l) => l.startsWith('classic extras'));
  assert.match(extras(util), /cicn -14298\) no/);
  assert.match(extras([...util, { type: 'cicn', id: -14298, data: frame(10, 10) }]), /cicn -14298\) yes/);
  assert.doesNotMatch(extras(scheme()), /-14298/, 'no utility windows, no line');
});

test('frame images past the classic size limit are reported and warned about', async () => {
  // Timed in Kaleidoscope 2.3.1: 138x234 redrew in 0.5 s and 138x235 in 3.8 s (guide §4.8).
  assert.ok(drawnBytes({ width: 138, height: 234 }) <= FRAME_BYTES_LIMIT);
  assert.ok(drawnBytes({ width: 138, height: 235 }) > FRAME_BYTES_LIMIT, 'rows round up to 4 bytes');
  const check = async (slug) => {
    const { buildScheme } = await import(`../../authoring/schemes/${slug}/scheme.mjs`);
    const { summary, warnings } = checkScheme((await buildScheme()).resources);
    return { line: summary.find((l) => l.startsWith('largest frame image')), warned: warnings.filter((w) => w.startsWith('frame image')) };
  };
  const over = await check('brickworks'), under = await check('scriptoscope');
  assert.equal(over.line, 'largest frame image: document-window, 184x190 covers 34,960 of 32,767 bytes');
  assert.deepEqual(over.warned.map((w) => w.match(/cicn (-\d+)/)[1]).sort(), ['-14335', '-14336']);
  assert.deepEqual(under.warned, []);
});

test('summary: classic extras report the control-panel options, and the about box must name what it shows', async () => {
  const { aboutBox, arrowCursors, shadeSounds, synthesize } = await import('./index.js');
  const check = (res) => checkScheme(res);
  const extras = (res) => check(res).summary.find((l) => l.startsWith('classic extras'));
  const none = extras(scheme());
  for (const re of [/about box \(DLOG -14320\) no/, /panel strings \(STR# -14320\) no/, /arrow cursor \(crsr 0\) no/,
    /WindowShade sounds \(snd -14336\/-14335\) no/, /Finder colours \(cicn -9552…-9548\) no/, /Finder icons no/, /accent colours \(Colr 129 flag\) no/]) {
    assert.match(none, re);
  }
  const about = aboutBox({ name: 'T', description: 'd', year: 2026, icon: new Raster(32, 32).fillRect(0, 0, 32, 32, '#336699') });
  const s = synthesize([{ from: 440 }], { seconds: 0.05 });
  const all = [...scheme(), ...about, ...arrowCursors({ fill: '#000000', outline: '#ffffff' }), ...shadeSounds({ collapse: s, expand: s }),
    { type: 'Colr', id: 129, data: encodeColr({ hasAccentColors: true }) }];
  const full = extras(all);
  for (const re of [/about box \(DLOG -14320\) yes/, /panel strings \(STR# -14320\) yes/, /arrow cursor \(crsr 0\) yes/,
    /WindowShade sounds \(snd -14336\/-14335\) yes/, /accent colours \(Colr 129 flag\) yes/]) {
    assert.match(full, re);
  }
  assert.match(extras([...scheme(), shadeSounds({ collapse: s, expand: s })[0]]), /only one of the pair/);
  assert.ok(!check(all).warnings.some((w) => /DLOG|DITL/.test(w)));
  const noIcon = all.filter((r) => !(r.type === 'cicn' && r.id === 128));
  assert.ok(check(noIcon).warnings.some((w) => /DITL -14320 item 2: its icon \(cicn\/ICON\) 128 isn't in the scheme/.test(w)));
  const noDitl = all.filter((r) => r.type !== 'DITL');
  assert.ok(check(noDitl).warnings.some((w) => /names DITL -14320, which the scheme doesn't ship/.test(w)));
});
