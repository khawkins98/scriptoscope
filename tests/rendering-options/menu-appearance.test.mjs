// Acceptance tests for docs/spec/engine/menu-appearance.md. Row IDs in the test
// names are that contract's table rows. Expected values are worked out by hand.
import '../helpers/registerTs.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Raster, encodeCicn, encodeCinf, encodePpat, writeResourceFork } from '../../tools/theme-author/index.js';

const renderer = await import('../../src/renderer.ts');
const { PixelBuffer } = renderer;
const { loadTheme, loadOwnedTheme } = await import('../../src/loadTheme.ts');
const { loadKaleidoscopeScheme, loadOwnedKaleidoscopeScheme } = await import('../../src/loadKaleidoscopeScheme.ts');
const { themeView } = await import('../../src/ownedTheme.ts');
const { createThemeResolver, createOwnedThemeResolver } = await import('../../src/declarative/theme.ts');
const read = theme => renderer.readMenuAppearance(theme);

// ── Browser image decoding ───────────────────────────────────────────────────
// `images` holds what each URL serves. A fault runs when that URL is decoded: it
// may throw, wait, or return other pixels.
const images = new Map(), forks = new Map();
globalThis.fetch = async url => new Response(forks.get(String(url).replace(/\/[^/]*$/, '')));
globalThis.Image = class {
  async decode() {
    const image = images.get(this.src);
    if (!image) throw new Error('No image at ' + this.src);
    this.image = await image.fault?.(image) ?? image;
    ({ width: this.naturalWidth, height: this.naturalHeight } = this.image);
  }
};
globalThis.document = { createElement: () => {
  let source;
  return { getContext: () => ({
    drawImage(image) { source = image.image; },
    getImageData() { // a canvas loses the color of a fully transparent pixel
      const data = Uint8ClampedArray.from(source.rgba);
      for (let i = 0; i < data.length; i += 4) if (!data[i + 3]) data.fill(0, i, i + 4);
      return { data };
    },
  }) };
} };

const BOOM = new DOMException('broken image', 'EncodingError'); // what browsers reject with
const fail = () => { throw BOOM; };
let decodes = 0;
const unread = () => { decodes++; throw BOOM; }; // for images that must not be decoded
const taller = ({ width, height, rgba }) => ({ width, height: height + 1, rgba: [...rgba, ...rgba.slice(0, width * 4)] });
const pixel = (...edits) => ({ width, height, rgba }) => {
  rgba = Uint8Array.from(rgba);
  for (const [x, y, value] of edits) rgba.set(value, (y * width + x) * 4);
  return { width, height, rgba };
};

// ── Themes ───────────────────────────────────────────────────────────────────
// owned: pixels in memory. ownedUrl: owned, but decoded from image URLs.
// url: every asset is an image URL. bundle: asset paths relative to baseUrl.
let serial = 0;
/** The fork writer refuses duplicate IDs, so a repeated resource is written under a spare ID and renumbered. */
function encode(resources) {
  const SPARE = 0x7a7a, key = r => `${r.type}:${r.id}`;
  const twin = resources.find((r, i) => resources.findIndex(other => key(other) === key(r)) < i);
  if (!twin) return writeResourceFork(resources);
  const last = resources.lastIndexOf(twin);
  const fork = writeResourceFork(resources.map((r, i) => i === last ? { ...r, id: SPARE } : r));
  const view = new DataView(fork.buffer, fork.byteOffset, fork.byteLength), at = [];
  for (let i = view.getUint32(4); i < fork.length - 1; i += 2) if (view.getInt16(i) === SPARE) at.push(i);
  assert.equal(at.length, 1, 'the spare ID is unique in the resource map');
  view.setInt16(at[0], twin.id);
  return fork;
}
async function load(kind, resources, { faults = {}, options = {}, edit } = {}) {
  const fork = encode(resources), origin = `/menu-${++serial}`;
  const add = (url, path, image) => {
    const [, folder, n, id] = /^([\w-]+)\/\w+-(n?)(\d+)/.exec(path);
    images.set(url, { ...image, fault: faults[`${folder}/${n && '-'}${id}`] });
    return url;
  };
  const factory = (rgba, width, height, path) =>
    add(`blob:${origin}/${path}`, path, { rgba: Uint8Array.from(rgba), width, height });
  let theme;
  if (kind === 'owned') theme = await loadOwnedKaleidoscopeScheme(fork, options);
  else if (kind === 'ownedUrl') theme = await loadOwnedKaleidoscopeScheme(fork, { ...options, assetUrlFactory: factory });
  else if (kind === 'url') theme = await loadKaleidoscopeScheme(fork, { ...options, encodeAssets: true, assetUrlFactory: factory });
  else { forks.set(origin, fork); theme = serve(await loadTheme(origin, { source: 'scheme.rsrc', meta: { name: 'Menus' } }), add); }
  edit?.(id => element(theme, id), themeView(theme).manifest, theme);
  return theme;
}
/** Without a canvas, loadTheme returns its rasters beside bundle-relative paths. */
function serve(theme, add = (url, path, image) => images.set(url, image)) {
  for (const image of theme.assets ?? []) add(`${theme.baseUrl}/${image.path}`, image.path, image);
  return theme;
}
const element = (theme, id) => Object.values(themeView(theme).manifest.chromeElements).find(e => e.sourceCicnId === id);

// ── Artwork ──────────────────────────────────────────────────────────────────
// Lowercase letters are opaque, uppercase are colors stored under a clear mask,
// '.' is transparent. The channels used here survive the display conversion.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const EDGE = { o: '#444444', e: '#a8a8a8', x: '#ff0000' }; // x must never reach a host
const draw = (rows, key) => {
  const raster = new Raster(rows[0].length, rows.length);
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    const color = { ...EDGE, ...key }[c.toLowerCase()];
    if (c !== '.') raster[c === c.toLowerCase() ? 'set' : 'swatch'](x, y, color);
  }));
  return raster;
};
/** Expected pixels, one line of #rrggbbaa values for each row. */
const pixels = (rows, key) => rows.map(row => [...row].map(c => c === '.' ? '#00000000' : { ...EDGE, ...key }[c] + 'ff').join(' '));
const point = ([x, y]) => ({ x, y });

const FACES = { // f: fill, i: ink, s: shadow
  [-12240]: { f: '#ffd4a8', i: '#440000', s: '#004400' },
  [-12239]: { f: '#d4ffa8', i: '#000044', s: '#a80000' },
  [-12238]: { f: '#4444a8', i: '#ffffff', s: '#00a800' },
  [-12237]: { f: '#d4d4ff', i: '#444400', s: '#0000a8' },
  [-12236]: { f: '#a84444', i: '#ffffd4', s: '#a8a800' },
};
const PALETTES = { // u, l: upper and lower divider rows
  [-12288]: { size: [20, 8], at: { f: [8, 1], i: [8, 2], s: [8, 3], u: [8, 4], l: [8, 5] },
    f: '#d4a8ff', i: '#440044', s: '#ffd4ff', u: '#a8a8d4', l: '#d4ffff' },
  [-12287]: { size: [8, 4], at: { f: [1, 0], i: [2, 1], s: [6, 3] }, f: '#0044a8', i: '#ffffa8', s: '#00a8a8' },
  [-12272]: { size: [8, 4], at: { f: [1, 0], i: [2, 1], s: [6, 3] }, f: '#a8ffd4', i: '#004444', s: '#a800a8' },
};
const ROLES = [-12240, -12239, -12238, -12237, -12236];
const OLDER = [-12288, -12287, -12272];
const cicn = (id, raster, name) => ({ type: 'cicn', id, name, data: encodeCicn(raster) });
const cinf = (id, record) => ({ type: 'cinf', id, data: encodeCinf(record) });

// Corner 2, side 1. The samples sit in the body under the mask, among stray colors.
const ART = ['.oooHo.', 'oexxxeo', 'oeFISeo', 'oxxxxxo', 'oex.xeo', '.ooooo.'];
const ART_BORDER = ['.ooo.o.', 'oe...eo', 'o.....o', 'o.....o', 'oe...eo', '.ooooo.'];
function face(id, { rows = ART, at = [[2, 2], [3, 2], [4, 2]], corner = 2, side = 1, tile = 0, record } = {}) {
  const [bgPixel, textPixel, embossPixel] = at.map(point);
  return [cicn(id, draw(rows, { ...FACES[id], h: '#ff0000' })),
    ...(record === null ? [] : [cinf(id, { cornerSize: corner, sideThickness: side, tileSides: tile, bgPatternId: 999, bgPixel, textPixel, embossPixel, ...record })])];
}
const PATTERN = ['oe', 'xo'];
const ppat = (id, rows = PATTERN) => ({ type: 'ppat', id, data: encodePpat(draw(rows)) });
const border = (id, { rows = ART_BORDER, corner = 2, side = 1, tile = false } = {}) => ({ pixels: pixels(rows, FACES[id]), corner, side, tile });
const want = (id, { edge = border(id), shadow = true, pattern } = {}) => ({
  fill: rgb(FACES[id].f),
  ...(id === -12240 ? {} : { ink: rgb(FACES[id].i), ...(shadow ? { shadow: rgb(FACES[id].s) } : {}) }),
  ...(edge ? { border: edge } : {}), ...(pattern ? { pattern } : {}),
});
/** All five paired faces; `over` replaces one face's options, or removes it with null. */
const paired = (over = {}) => ROLES.flatMap(id => over[id] === null ? [] : face(id, over[id]));
const wantPaired = (over = {}, source = 'artwork') => {
  const [surface, title, selectedTitle, menu, selectedItem] = ROLES.map(id => want(id, over[id]));
  return { bar: { source, surface, title, selectedTitle }, dropdown: { source, surface: menu, selectedItem } };
};

/** An older palette on a stray background. A null color leaves its point transparent. */
function palette(id, over = {}, { hidden = false, size = PALETTES[id].size, stray = EDGE.x } = {}) {
  const colors = { ...PALETTES[id], ...over }, raster = new Raster(...size).fillRect(0, 0, ...size, stray);
  for (const [name, [x, y]] of Object.entries(colors.at)) raster[hidden && colors[name] ? 'swatch' : 'set'](x, y, colors[name]);
  return cicn(id, raster);
}
const palettes = (...options) => OLDER.map(id => palette(id, ...options));
const old = (id, over = {}) => {
  const { f, i, s } = { ...PALETTES[id], ...over };
  return { fill: rgb(f), ink: rgb(i), ...(s ? { shadow: rgb(s) } : {}) };
};
const NONE = { source: 'none' };
const OLD_BAR = { source: 'colors', surface: { fill: rgb('#d4a8ff') }, title: old(-12288), selectedTitle: old(-12287) };
const OLD_MENU = { source: 'colors', surface: old(-12272), selectedItem: old(-12287) };
const OLD_ROWS = { source: 'colors', rows: [rgb('#a8a8d4'), rgb('#d4ffff')] };
const OLD_ALL = { bar: OLD_BAR, dropdown: OLD_MENU, divider: OLD_ROWS };

const LINE = ['eoxxxoe', '.oHxHo.'];
const LINE_PIXELS = ['eoxxxoe', '.o.x.o.'];
const line = ({ rows = LINE, corner = 2, tile = 0, record } = {}) => [cicn(-12235, draw(rows, { h: '#ffff00' })),
  ...(record === null ? [] : [cinf(-12235, { cornerSize: corner, tileSides: tile })])];
const wantLine = (x, width, rows = LINE_PIXELS) => ({ source: 'artwork', pixels: pixels(rows), corner: x, middle: { x, width } });

// ── Comparison ───────────────────────────────────────────────────────────────
function plain(value) {
  if (value instanceof PixelBuffer) {
    const { width, height, data } = value, hex = Buffer.from(data).toString('hex').match(/.{8}/g);
    assert.equal(hex.length, width * height);
    return Array.from({ length: height }, (_, y) => hex.slice(y * width, (y + 1) * width).map(v => '#' + v).join(' '));
  }
  if (Array.isArray(value)) return value.map(plain);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, v]) => [key, plain(v)]));
}
/** `issues` are [id, part, reason]. Strict equality rejects optional fields set to undefined. */
function same(actual, { bar = NONE, dropdown = NONE, divider = NONE, issues = [] }, message, error) {
  assert.deepStrictEqual(actual.issues.map(i => [i.resourceId, i.part, i.reason]), issues, message);
  for (const issue of actual.issues) {
    assert.deepEqual(Object.keys(issue).sort(), [...issue.reason === 'decode-failed' ? ['error'] : [], 'part', 'reason', 'resourceId'], message);
    if ('error' in issue) assert.ok(error ? issue.error === error : issue.error, message);
  }
  const { issues: _, ...parts } = actual;
  assert.deepStrictEqual(plain(parts), { bar, dropdown, divider }, message);
}
/** Each case is [label, resources, expected, setup]. Faults need themes that decode images. */
function table(name, cases) {
  test(name, async () => {
    for (const [label, resources, expected, setup = {}] of cases) {
      const kinds = setup.kinds ?? (setup.faults ? ['url', 'ownedUrl'] : setup.options ? ['owned', 'url'] : ['owned', 'url', 'bundle']);
      for (const kind of kinds) {
        const theme = await load(kind, resources, setup);
        decodes = 0;
        same(await read(theme), expected, `${label} (${kind})`, setup.faults && BOOM);
        assert.equal(decodes, 0, `${label} (${kind}) decodes an image it must not read`);
        theme.dispose?.();
      }
    }
  });
}
const ambiguous = 'ambiguous', mismatch = 'size-mismatch', broken = 'decode-failed';

// ── Contract ─────────────────────────────────────────────────────────────────
test('public surface: the renderer and main entries export one readMenuAppearance', async () => {
  assert.equal(typeof renderer.readMenuAppearance, 'function');
  assert.equal((await import('../../src/index.ts')).readMenuAppearance, renderer.readMenuAppearance);
});

const everything = [...paired(), ...line(), ...palettes()];
table('R1 absent resources report nothing, and names, unsigned IDs and undecoded icons do not match', [
  ['empty', [cicn(1, draw(['o']))], {}],
  ['decoys', everything.map(r => ({ ...r, id: -r.id, name: `cicn-n${-r.id}` })), {}],
  ['unsigned 16-bit', everything, {}, { edit: find => { for (const id of [...ROLES, -12235, ...OLDER]) find(id).sourceCicnId += 65536; } }],
  ['undecoded', [...ROLES, ...OLDER, -12235].map(id => ({ type: 'cicn', id, data: new Uint8Array(3) })), {}],
  ['undecoded ordinary palette leaves the ID free', [{ type: 'cicn', id: -12272, data: new Uint8Array(3) }, palette(-12288), palette(-12287)],
    { ...OLD_ALL, dropdown: { ...OLD_MENU, surface: old(-12288) } }],
]);

test('R1 the base theme is never consulted', async () => {
  for (const [loader, kind] of [[loadOwnedTheme, 'owned'], [loadTheme, 'bundle']]) {
    const base = await load(kind, [...everything, ppat(7)]);
    const open = async resources => {
      const origin = `/menu-${++serial}`;
      forks.set(origin, writeResourceFork(resources));
      return serve(await loader(origin, { source: 'scheme.rsrc', meta: { name: 'Child' }, base }));
    };
    same(await read(await open([cicn(1, draw(['o']))])), {}, 'empty child');
    same(await read(await open([palette(-12272), palette(-12287)])), { dropdown: OLD_MENU }, 'partial child');
    const child = await open(paired());
    element(child, -12239).bodyPattern = 'ppat-7'; // only the base has it
    assert.ok(themeView(base).manifest.patterns['ppat-7']);
    same(await read(child), { ...wantPaired(), issues: [[-12239, 'pattern', 'missing']] }, 'base pattern');
  }
});

// What a set loses with one of its icons, when no other set can replace it.
const LOST = { [-12240]: { bar: NONE }, [-12239]: { bar: NONE }, [-12238]: { bar: NONE }, [-12237]: { dropdown: NONE },
  [-12236]: { dropdown: NONE }, [-12235]: { divider: NONE }, [-12288]: { bar: NONE, divider: NONE }, [-12287]: { bar: NONE, dropdown: NONE },
  [-12272]: { dropdown: NONE } };
table('R2 R3 L1 a duplicate, or an icon whose samples are unavailable, is ambiguous, with or without its record', [...ROLES, -12235, ...OLDER].flatMap(id => {
  const older = OLDER.includes(id), set = older ? palettes() : [...paired(), ...line()];
  const expected = { ...(older ? OLD_ALL : { ...wantPaired(), divider: wantLine(2, 1) }), ...LOST[id],
    issues: [[id, older ? 'palette' : id === -12235 ? 'divider' : 'face', ambiguous]] };
  const twin = set.find(r => r.type === 'cicn' && r.id === id), loose = set.filter(r => r.type !== 'cinf' || r.id !== id);
  const unavailable = { edit: find => Object.assign(find(id), { colorSamplesUnavailableReason: 'ambiguous-asset-path', colorSamples: null }) };
  return [
    [`${id} twice`, [...set, twin], expected],
    [`${id} twice, other name`, [...set, { ...twin, name: 'Another' }], expected],
    [`${id} twice, no record`, [...loose, twin], expected],
    [`${id} unavailable`, set, expected, unavailable],
    [`${id} unavailable, no record`, loose, expected, unavailable],
  ];
}));

table('R3 a paired icon needs the geometry record with its own ID', [...ROLES, -12235].flatMap(id => {
  const expected = { ...wantPaired(), divider: wantLine(2, 1), ...LOST[id] };
  return [
    [`${id} none`, [...paired({ [id]: { record: null } }), ...line(id === -12235 ? { record: null } : {})], expected],
    [`${id} other`, [...paired(), ...line()], expected, { edit: find => { find(id).sourceCinfId = -12234; } }],
  ];
}));

const OUTSIDE = [-1, 99];
const PATTERNED = { bgPatternId: 7 };
table('F1 F2 a face needs a background sample, and text where it carries a label, or nothing of it is read', ROLES.flatMap(id => {
  const lost = { ...wantPaired(), ...LOST[id] }, idle = { faults: { [`cicns/${id}`]: unread, 'ppats/7': unread } };
  const sampled = at => [...paired({ [id]: { at, record: PATTERNED } }), ppat(7)];
  return [
    [`${id} no background`, sampled([OUTSIDE, [3, 2], [4, 2]]), lost, idle],
    id === -12240 ? [`${id} no text`, paired({ [id]: { at: [[2, 2], OUTSIDE, [4, 2]] } }), wantPaired()]
      : [`${id} no text`, sampled([[2, 2], OUTSIDE, [4, 2]]), lost, idle],
    [`${id} no samples`, sampled(), lost, { ...idle, edit: find => { find(id).colorSamples = null; } }],
  ];
}));

const samples = change => ({ edit: find => { for (const id of ROLES) find(id).colorSamples = { ...find(id).colorSamples, ...change }; } });
const flat = Object.fromEntries(ROLES.map(id => [id, { shadow: false }]));
const embossAt = at => paired(Object.fromEntries(ROLES.map(id => [id, { at: [[2, 2], [3, 2], at] }])));
table('F3 F4 colors come from the samples, with a shadow only for a present emboss', [
  ['present', paired(), wantPaired()],
  ['absent coordinates', embossAt([0, 0]), wantPaired(flat)],
  ['same as background', embossAt([2, 2]), wantPaired(flat)],
  ['unknown', embossAt(OUTSIDE), wantPaired(flat)],
  ['sentinel beside a sample', paired(), wantPaired(flat), samples({ embossDecision: 'sentinel' })],
  ['unknown beside a sample', paired(), wantPaired(flat), samples({ embossDecision: 'unknown' })],
  ['present without a sample', paired(), wantPaired(flat), samples({ emboss: null })],
]);

const TOP = [[0, 0], [1, 0], [2, 0]]; // samples on the top edge, where they are kept
const sized = (rows, corner, edge) => ROLES.flatMap(id => [[`${rows[0].length}x${rows.length} corner ${corner} on ${id}`,
  paired({ [id]: { rows, corner, at: TOP } }), wantPaired({ [id]: { edge: edge ? border(id, { rows: edge, corner }) : null } })]]);
table('F5 F6 artwork needs a positive corner, a side of 0 or more and both dimensions above twice the corner', [
  ...sized(['fisoo', 'ooooo', 'ooxoo', 'ooooo', 'ooooo'], 2, ['fisoo', 'oo.oo', 'o...o', 'oo.oo', 'ooooo']),
  ...sized(['fis', 'oxo', 'oxo', 'ooo'], 1, ['fis', 'o.o', 'o.o', 'ooo']),
  ...sized(['fiso', 'oooo', 'oooo', 'oooo', 'oooo'], 2),
  ...sized(['fisoo', 'ooooo', 'ooooo', 'ooooo'], 2),
  ...sized(['fisoo', 'ooooo', 'ooooo', 'ooooo', 'ooooo'], 0),
  ...sized(['fisoo', 'ooooo', 'ooooo', 'ooooo', 'ooooo'], 200),
  ...['corner', 'side'].flatMap(name => [-1, 1.5, NaN].map(value => [`${name} ${value}`, paired(), wantPaired({ [-12239]: { edge: null } }),
    { edit: find => { find(-12239).slice[name] = value; } }])),
  ['no geometry', paired(), wantPaired({ [-12239]: { edge: null } }), { edit: find => { find(-12239).slice = null; } }],
  ['unread artwork and pattern report nothing', paired({ [-12239]: { corner: 0 } }), wantPaired({ [-12239]: { edge: null } }),
    { faults: { 'cicns/-12239': unread }, edit: find => { find(-12239).bodyPattern = 'gone'; } }],
]);

// Eight columns by seven rows, with the samples opaque in row 1. The side decides
// whether they are border or body. Outside the corners it can cut either way.
const GRID = ['oeoeoeoe', 'eoefiseo', 'oeoeoeoe', 'eoeoeoeo', 'oeoeoeoe', 'eoeoeoeo', 'oeoeoeoe'];
const FRAME = ['oeoeoeoe', 'eoefiseo', 'oe....oe', 'eo....eo', 'oe....oe', 'eoeoeoeo', 'oeoeoeoe'];
table('F6 the border is the corner squares and the side bands between them, and the body is clear', [
  [2, 0, ['oe....oe', 'eo....eo', '........', '........', '........', 'eo....eo', 'oe....oe']],
  [2, 1, ['oeoeoeoe', 'eo....eo', 'o......e', 'e......o', 'o......e', 'eo....eo', 'oeoeoeoe']],
  [2, 2, FRAME],
  [1, 2, FRAME],
  [2, 3, ['oeoeoeoe', 'eoefiseo', 'oeoeoeoe', 'eoe..oeo', 'oeoeoeoe', 'eoeoeoeo', 'oeoeoeoe']],
  [3, 1, ['oeoeoeoe', 'eoe..seo', 'oeo..eoe', 'e......o', 'oeo..eoe', 'eoe..oeo', 'oeoeoeoe']],
  [2, 255, GRID],
].map(([corner, side, rows]) => [`corner ${corner}, side ${side}`,
  paired(Object.fromEntries(ROLES.map(id => [id, { rows: GRID, at: [[3, 1], [4, 1], [5, 1]], corner, side }]))),
  wantPaired(Object.fromEntries(ROLES.map(id => [id, { edge: border(id, { rows, corner, side }) }])))]));

table('F6 border pixels keep their alpha, and tile follows the record', [
  ['tiled', paired({ [-12240]: { tile: 1 }, [-12236]: { tile: 255 } }),
    wantPaired({ [-12240]: { edge: border(-12240, { tile: true }) }, [-12236]: { edge: border(-12236, { tile: true }) } })],
  ['partial alpha', paired(), (() => {
    const edge = border(-12239);
    edge.pixels[1] = '#444444ff #a8440080' + edge.pixels[1].slice(19);
    return wantPaired({ [-12239]: { edge } });
  })(), { faults: { 'cicns/-12239': pixel([1, 1, [168, 68, 0, 128]], [3, 3, [168, 68, 0, 128]]) } }],
]);

const tiled = (record = PATTERNED) => paired(Object.fromEntries(ROLES.map(id => [id, { record }])));
const allFaces = value => Object.fromEntries(ROLES.map(id => [id, value]));
const gone = asset => ({ edit: find => { find(-12239).asset = asset; } });
table('F7 L1 broken or resized artwork leaves the colors, without a pattern', [
  ...ROLES.flatMap(id => [[fail, broken], [taller, mismatch]].map(([fault, reason]) => [`${id} ${reason}`, [...tiled(), ppat(7)],
    wantPairedIssue(id, reason), { faults: { [`cicns/${id}`]: fault } }])),
  ['every border', [...tiled(), ppat(7)], { ...wantPaired(allFaces({ edge: null }), 'colors'), issues: ROLES.map(id => [id, 'border', broken]) },
    { faults: Object.fromEntries(ROLES.map(id => [`cicns/${id}`, fail])) }],
  ['unknown asset', paired(), { ...wantPaired({ [-12239]: { edge: null } }), issues: [[-12239, 'border', broken]] }, gone('cicns/gone.png')],
]);
function wantPairedIssue(id, reason) {
  return { ...wantPaired({ ...allFaces({ pattern: pixels(PATTERN) }), [id]: { edge: null } }), issues: [[id, 'border', reason]] };
}

const withPattern = wantPaired(allFaces({ pattern: pixels(PATTERN) }));
table('F8 F9 a body pattern is decoded from the own catalog, or omitted with an issue', [
  ['named', [...tiled(), ppat(7)], withPattern],
  ['ID 0', [...tiled({ bgPatternId: 0 }), ppat(0)], withPattern],
  ['a color icon body is not a pattern', [...tiled({ bgPatternId: 7, patternAnchor: 5 }), ppat(7)], wantPaired()],
  ['none named', [...paired(), ppat(7)], wantPaired()],
  ['no declared size', [...tiled(), ppat(7)], wantPaired(allFaces({ pattern: pixels([...PATTERN, 'oe']) })), { faults: { 'ppats/7': taller } }],
  ['broken', [...tiled(), ppat(7)], { ...wantPaired(), issues: ROLES.map(id => [id, 'pattern', broken]) }, { faults: { 'ppats/7': fail } }],
  ['unknown asset', [...tiled(), ppat(7)], { ...wantPaired(), issues: ROLES.map(id => [id, 'pattern', broken]) },
    { edit: (_, manifest) => { manifest.patterns['ppat-7'].asset = 'ppats/gone.png'; } }],
  ['not in the catalog', [...tiled(), ppat(7)], { ...wantPaired(), issues: ROLES.map(id => [id, 'pattern', 'missing']) },
    { edit: (_, manifest) => { delete manifest.patterns['ppat-7']; } }],
  ['no catalog', [...tiled(), ppat(7)], { ...wantPaired(), issues: ROLES.map(id => [id, 'pattern', 'missing']) },
    { edit: (_, manifest) => { delete manifest.patterns; } }],
  ['an inherited property is not in the catalog', paired(), { ...wantPaired(), issues: [[-12236, 'pattern', 'missing']] },
    { edit: find => { find(-12236).bodyPattern = 'constructor'; } }],
]);

const olderWithout = (id, reason) => ({ ...OLD_ALL, ...LOST[id], issues: reason ? [[id, 'palette', reason]] : [] });
const swap = (id, ...options) => OLDER.map(other => other === id ? palette(id, ...options) : palette(other));
table('P1 L1 G4 a palette of another declared size is unusable and not decoded', OLDER.flatMap(id => {
  const [w, h] = PALETTES[id].size, faults = { [`cicns/${id}`]: unread, [`cicn-unmasked/${id}`]: unread };
  return [
    ...[[w + 1, h], [w, h + 1], [2 * w, 2 * h]].map(size => [`${id} ${size}`, swap(id, {}, { size }), olderWithout(id, mismatch), { faults }]),
    ...['width', 'height'].map(name => [`${id} declared ${name}`, palettes(), olderWithout(id, mismatch), { faults, edit: find => { find(id)[name]++; } }]),
  ];
}));

table('P2 P4 the companion is sampled, and its failure does not fall back to the ordinary image', OLDER.flatMap(id => [
  [`${id} companion broken`, palettes(), olderWithout(id, broken), { faults: { [`cicn-unmasked/${id}`]: fail } }],
  [`${id} companion resized`, palettes(), olderWithout(id, mismatch), { faults: { [`cicn-unmasked/${id}`]: taller } }],
  [`${id} companion unknown`, palettes(), olderWithout(id, broken), { edit: find => { find(id).iconBlit.unmaskedAsset = 'cicn-unmasked/gone.png'; } }],
  [`${id} ordinary image unused`, palettes(), OLD_ALL, { faults: { [`cicns/${id}`]: fail } }],
]));

const MONO = { f: '#ffffff', i: '#000000', s: '#ffffff', u: '#000000', l: '#ffffff' };
const mono = (id, over) => palette(id, { ...MONO, ...over }, { stray: '#000000' });
const bare = { options: { iconBlitCicnIds: [] } };
table('P3 P4 without a companion the ordinary image is sampled', [
  ['one bit', OLDER.map(id => mono(id)), {
    bar: { source: 'colors', surface: { fill: rgb('#ffffff') }, title: old(-12288, MONO), selectedTitle: old(-12287, MONO) },
    dropdown: { source: 'colors', surface: old(-12272, MONO), selectedItem: old(-12287, MONO) },
    divider: { source: 'colors', rows: [rgb('#000000'), rgb('#ffffff')] } }],
  ['none prepared, opaque', palettes(), OLD_ALL, bare],
  ['none prepared, under the mask', palettes({}, { hidden: true }), {}, bare],
  ...OLDER.flatMap(id => [
    [`${id} broken`, palettes(), olderWithout(id, broken), { ...bare, faults: { [`cicns/${id}`]: fail } }],
    [`${id} resized`, palettes(), olderWithout(id, mismatch), { ...bare, faults: { [`cicns/${id}`]: taller } }],
  ]),
]);

const lessShadow = { bar: { ...OLD_BAR, title: old(-12288, { s: null }), selectedTitle: old(-12287, { s: null }) },
  dropdown: { ...OLD_MENU, surface: old(-12272, { s: null }), selectedItem: old(-12287, { s: null }) }, divider: OLD_ROWS };
const edited = (id, name, value) => ({ faults: { [`cicn-unmasked/${id}`]: pixel([...PALETTES[id].at[name], value]) } });
table('P5 P6 P7 a color that is not fully opaque is missing, and transparent black is not black', [
  ['all shadows', palettes({ s: null }), lessShadow, bare],
  ...OLDER.flatMap(id => ['f', 'i'].flatMap(name => {
    const expected = { ...olderWithout(id), divider: OLD_ROWS };
    return [
      [`${id} ${name} transparent`, swap(id, { [name]: null }), expected, bare],
      [`${id} ${name} transparent black in the companion`, palettes(), expected, edited(id, name, [0, 0, 0, 0])],
      [`${id} ${name} almost opaque`, palettes(), expected, edited(id, name, [255, 255, 255, 254])],
    ];
  })),
  ['one bit without ink', [palette(-12288), palette(-12287), mono(-12272, { i: null })], { ...OLD_ALL, dropdown: NONE }],
]);

table('G1 G2 G5 a bar uses three paired faces or the whole older set', [
  ['paired wins', [...paired(), ...palettes()], { ...wantPaired(), divider: OLD_ROWS }],
  ...[-12240, -12239, -12238].flatMap(id => [
    [`no ${id}`, [...paired({ [id]: null }), ...palettes()], { ...wantPaired(), bar: OLD_BAR, divider: OLD_ROWS }],
    [`no ${id}, no older selection`, [...paired({ [id]: null }), palette(-12288)], { ...wantPaired(), bar: NONE, divider: OLD_ROWS }],
    [`no ${id}, no older title`, [...paired({ [id]: null }), palette(-12287), palette(-12272)], { ...wantPaired(), bar: NONE }],
  ]),
]);

const standIn = { ...OLD_MENU, surface: old(-12288) };
table('G3 G4 G5 a dropdown uses two paired faces or the whole older set', [
  ...[-12237, -12236].flatMap(id => [
    [`no ${id}`, [...paired({ [id]: null }), ...palettes()], { ...wantPaired(), dropdown: OLD_MENU, divider: OLD_ROWS }],
    [`no ${id}, no older selection`, [...paired({ [id]: null }), palette(-12288), palette(-12272)], { ...wantPaired(), dropdown: NONE, divider: OLD_ROWS }],
  ]),
  ['-12288 stands in for an absent -12272', [palette(-12288), palette(-12287)], { ...OLD_ALL, dropdown: standIn }],
  ['-12272 alone', [palette(-12272)], {}],
  ['no palette for the surface', [palette(-12287)], {}],
  ['ambiguous -12272 blocks it', [...palettes(), palette(-12272)], olderWithout(-12272, ambiguous)],
  ['missized -12272 blocks it', swap(-12272, {}, { size: [4, 8] }), olderWithout(-12272, mismatch)],
  ['broken -12272 blocks it', palettes(), olderWithout(-12272, broken), { faults: { 'cicn-unmasked/-12272': fail } }],
  ['incomplete -12272 blocks it', swap(-12272, { i: null }), olderWithout(-12272), bare],
]);

table('G1 G3 the source is artwork when any face of the group has a border', [
  ...ROLES.map(id => [`only ${id}`, paired({ ...allFaces({ corner: 0 }), [id]: {} }), (() => {
    const { bar, dropdown } = wantPaired({ ...allFaces({ edge: null }), [id]: {} }, 'colors');
    return { bar: { ...bar, source: id <= -12238 ? 'artwork' : 'colors' }, dropdown: { ...dropdown, source: id > -12238 ? 'artwork' : 'colors' } };
  })()]),
  ['no borders', paired(allFaces({ corner: 0 })), wantPaired(allFaces({ edge: null }), 'colors')],
]);

table('MD1 the divider keeps its pixels, and its middle follows tiling, touching and overlapping ends', [
  // columns, corner, tiled width; the untiled width is always 1
  [11, 3, 5], [7, 3, 1], [6, 3, 0], [5, 3, 0], [5, 4, 0], [4, 0, 4], [1, 0, 1],
].flatMap(([columns, corner, width]) => {
  const rows = ['oexoexoexoex'.slice(0, columns), '.o.xe.o.xe.o'.slice(0, columns)];
  return [[0, 1], [1, width]].map(([tile, middle]) => [`${columns} columns, corner ${corner}, tile ${tile}`,
    line({ rows, corner, tile }), { divider: wantLine(corner, middle, rows) }]);
}).concat([
  ['hidden colors stay hidden', [...line(), palette(-12288)], { divider: wantLine(2, 1) }],
]));

table('MD2 MD5 an absent or out-of-range corner makes the divider unusable, without an issue', [7, 8, 255, -1, 1.5, null].flatMap(corner => {
  const setup = Number.isInteger(corner) && corner > 0 ? {}
    : { edit: find => { if (corner === null) find(-12235).slice = null; else find(-12235).slice.corner = corner; } };
  const art = line({ corner: corner > 6 ? corner : 2, tile: 1 });
  return [[`${corner}`, art, {}, setup], [`${corner} over a palette`, [...art, palette(-12288)], { divider: OLD_ROWS }, setup]];
}).concat([['broken as well', line({ corner: 7 }), {}, { faults: { 'cicns/-12235': fail } }]]));

table('MD3 MD5 L1 a broken or resized divider is unusable, with an issue', [[fail, broken], [taller, mismatch]].flatMap(([fault, reason]) => {
  const issues = [[-12235, 'divider', reason]], faults = { 'cicns/-12235': fault };
  return [[reason, line(), { issues }, { faults }], [`${reason} over a palette`, [...line(), palette(-12288)], { divider: OLD_ROWS, issues }, { faults }]];
}).concat([['unknown asset', line(), { issues: [[-12235, 'divider', broken]] }, { edit: find => { find(-12235).asset = 'cicns/gone.png'; } }]]));

table('MD4 MD5 palette rows give a divider when both are opaque', [
  ['equal rows', [palette(-12288, { u: '#d4ffff' })], { divider: { source: 'colors', rows: [rgb('#d4ffff'), rgb('#d4ffff')] } }],
  ['no fill, ink or shadow', [palette(-12288, { f: null, i: null, s: null })], { divider: OLD_ROWS }, bare],
  ['no upper row', swap(-12288, { u: null }), { ...OLD_ALL, divider: NONE }, bare],
  ['no lower row', swap(-12288, { l: null }), { ...OLD_ALL, divider: NONE }, bare],
  ['upper row almost opaque', palettes(), { ...OLD_ALL, divider: NONE }, edited(-12288, 'u', [0, 0, 0, 254])],
  ['lower row transparent black', palettes(), { ...OLD_ALL, divider: NONE }, edited(-12288, 'l', [0, 0, 0, 0])],
  ['other palettes have no rows', [palette(-12287), palette(-12272)], { dropdown: OLD_MENU }],
]);

const slowly = async image => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); return fail(image); };
table('L2 L3 every issue appears once, in resource order, whatever was chosen', [
  ['all nine', [...palettes({}, { size: [9, 9] }), ...line(), ...tiled(), face(-12237)[0], ppat(7)], {
    bar: { source: 'artwork', surface: want(-12240, { edge: null }), title: want(-12239), selectedTitle: want(-12238, { edge: null }) },
    issues: [[-12240, 'border', broken], [-12239, 'pattern', broken], [-12238, 'border', mismatch], [-12237, 'face', ambiguous],
      [-12236, 'pattern', broken], [-12235, 'divider', broken], [-12288, 'palette', mismatch], [-12287, 'palette', mismatch], [-12272, 'palette', mismatch]],
  }, { faults: { 'cicns/-12240': slowly, 'cicns/-12238': taller, 'cicns/-12235': fail, 'ppats/7': fail } }],
  ['palettes that were not needed', [...paired(), ...line(), ...palettes()],
    { ...wantPaired(), divider: wantLine(2, 1), issues: OLDER.map(id => [id, 'palette', broken]) },
    { faults: Object.fromEntries(OLDER.map(id => [`cicn-unmasked/${id}`, fail])) }],
  ['-12288 beside a usable -12272', swap(-12288, {}, { size: [8, 20] }), olderWithout(-12288, mismatch)],
  ['faces of groups that were not chosen', [...paired({ [-12240]: null, [-12237]: null }), ...palettes()],
    { ...OLD_ALL, issues: [[-12239, 'border', broken], [-12236, 'pattern', 'missing']] },
    { faults: { 'cicns/-12239': fail }, edit: find => { find(-12236).bodyPattern = 'gone'; } }],
]);

const OWNED_AND_URL = ['owned', 'ownedUrl', 'url'];
const aborts = promise => assert.rejects(promise, { name: 'AbortError' });
test('L4 disposal before the call rejects it, even with nothing to read', async () => {
  for (const kind of OWNED_AND_URL) for (const resources of [everything, [cicn(1, draw(['o']))]]) {
    const theme = await load(kind, resources);
    theme.dispose();
    await aborts(read(theme));
  }
});
test('L4 disposal during the call rejects it, however the pending decode ends', async () => {
  for (const kind of OWNED_AND_URL) {
    const theme = await load(kind, everything), pending = read(theme);
    theme.dispose();
    await aborts(pending);
  }
  for (const kind of ['ownedUrl', 'url']) for (const slow of ['cicns/-12240', 'cicns/-12235', 'cicn-unmasked/-12272', 'ppats/7']) for (const fails of [false, true]) {
    const started = Promise.withResolvers(), gate = Promise.withResolvers();
    const theme = await load(kind, [...tiled(), ppat(7), ...line(), ...palettes()],
      { faults: { [slow]: async image => { started.resolve(); await gate.promise; return fails ? fail() : image; } } });
    const pending = read(theme);
    await Promise.race([started.promise, pending.then(() => assert.fail(`${slow} was never decoded`))]);
    theme.dispose();
    gate.resolve();
    await aborts(pending);
  }
});
test('L4 a disposed base rejects the call, before or during it', async () => {
  for (const kind of OWNED_AND_URL) for (const depth of [1, 2]) for (const during of [false, true]) {
    const theme = await load(kind, everything), chain = [theme];
    while (chain.length <= depth) chain.push(chain.at(-1).base = await load(kind, palettes()));
    same(await read(theme), { ...wantPaired(), divider: wantLine(2, 1) }, `${kind} live base`);
    const early = during && read(theme);
    chain.at(-1).dispose();
    await aborts(early || read(theme));
  }
});
test('L4 a decode that aborts rejects the call', async () => {
  for (const kind of ['ownedUrl', 'url']) for (const path of ['cicns/-12239', 'ppats/7', 'cicns/-12235', 'cicn-unmasked/-12287']) {
    const theme = await load(kind, [...tiled(), ppat(7), ...line(), ...palettes()],
      { faults: { [path]: () => { throw new DOMException('stopped', 'AbortError'); } } });
    await aborts(read(theme));
    theme.dispose();
  }
});

// Paired selected title is missing, so the older sets are needed as well.
const MIXED = [...paired({ [-12238]: null, [-12240]: { record: { bgPatternId: 7 } }, [-12237]: { record: { bgPatternId: 7 }, tile: 1 },
  [-12236]: { record: { bgPatternId: 7 } } }), ppat(7), ...palettes()];
const wantMixed = { bar: OLD_BAR, divider: OLD_ROWS, dropdown: { source: 'artwork',
  surface: want(-12237, { edge: border(-12237, { tile: true }), pattern: pixels(PATTERN) }), selectedItem: want(-12236, { pattern: pixels(PATTERN) }) } };
test('L5 changes to the manifest after the call have no effect', async () => {
  for (const kind of [...OWNED_AND_URL, 'bundle']) for (const [resources, expected] of
    [[MIXED, wantMixed], [[...paired(), ...line({ tile: 1 })], { ...wantPaired(), divider: wantLine(2, 3) }]]) {
    const theme = await load(kind, resources), pending = read(theme);
    const { manifest } = themeView(theme);
    for (const e of Object.values(manifest.chromeElements)) {
      if (e.slice) Object.assign(e.slice, { corner: 1, side: 0, tile: !e.slice.tile });
      if (e.iconBlit) e.iconBlit.unmaskedAsset = 'gone.png';
      Object.assign(e, { asset: 'gone.png', width: 1, height: 1, colorSamples: null, slice: null, iconBlit: undefined,
        sourceCicnId: 1, sourceCinfId: 1, bodyPattern: 'gone' });
    }
    for (const key of Object.keys(manifest.patterns ?? {})) { manifest.patterns[key].asset = 'gone.png'; delete manifest.patterns[key]; }
    for (const key of Object.keys(manifest.chromeElements)) delete manifest.chromeElements[key];
    (theme.source ?? theme).manifest = { name: 'Gone', windowTypes: {}, chromeElements: {} };
    if (kind === 'bundle') theme.baseUrl = '/gone';
    same(await pending, expected, kind);
  }
});

const buffers = value => value instanceof PixelBuffer ? [value]
  : value && typeof value === 'object' ? Object.values(value).flatMap(buffers) : [];
test('L6 every returned buffer is the caller\'s own', async () => {
  const resources = [...tiled(), ppat(7), ...line()];
  const expected = { ...withPattern, divider: wantLine(2, 1) };
  for (const kind of [...OWNED_AND_URL, 'bundle']) {
    const theme = await load(kind, resources), view = themeView(theme);
    const refs = [...Object.values(view.manifest.chromeElements), ...Object.values(view.manifest.patterns)].map(e => e.asset);
    const stored = async () => plain(await Promise.all(refs.map(ref => view.asset(ref).pixels())));
    const before = await stored();
    const [first, second] = await Promise.all([read(theme), read(theme)]);
    const own = buffers(first);
    assert.equal(own.length, 11, kind); // five borders, five patterns, one divider
    own.forEach((buffer, i) => buffer.data.fill(i + 1));
    own.forEach((buffer, i) => assert.ok(buffer.data.every(v => v === i + 1), `${kind} buffer ${i} is shared`));
    same(second, expected, `${kind} concurrent call`);
    same(await read(theme), expected, `${kind} later call`);
    assert.deepEqual(await stored(), before, `${kind} theme`);
  }
});

/** Every object below a value, with repeats, but not below an error a decode threw. */
const objects = (value, seen = []) => {
  if (!value || typeof value !== 'object' || value instanceof Error) return seen;
  seen.push(value);
  if (!ArrayBuffer.isView(value)) for (const child of Object.values(value)) objects(child, seen);
  return seen;
};
test('L6 no returned object is shared between parts, calls or the manifest', async () => {
  const broken = { edit: find => { for (const id of ROLES) find(id).bodyPattern = 'gone'; } };
  for (const [label, resources, setup] of [
    ['paired', [...tiled(), ppat(7), ...line()]],
    ['paired without borders', paired(allFaces({ corner: 0 }))],
    ['older', palettes()],
    ['equal divider rows', [palette(-12288, { u: '#d4ffff' })]],
    ['-12288 for the bar, dropdown and divider', [palette(-12288), palette(-12287)]],
    ['none', [cicn(1, draw(['o']))]],
    ['issues', paired(), broken],
  ]) for (const kind of ['owned', 'url', 'bundle']) {
    const theme = await load(kind, resources, setup), manifest = new Set(objects(themeView(theme).manifest));
    const first = objects(await read(theme)), second = objects(await read(theme));
    assert.equal(new Set([...first, ...second]).size, first.length + second.length, `${label} (${kind})`);
    assert.ok(![...first, ...second].some(value => manifest.has(value)), `${label} (${kind}) manifest`);
  }
});

test('L7 the result stays usable after disposal', async () => {
  for (const kind of OWNED_AND_URL) {
    const theme = await load(kind, [...tiled(), ppat(7), ...line()]), result = await read(theme);
    theme.dispose();
    same(result, { ...withPattern, divider: wantLine(2, 1) }, kind);
  }
});

table('L8 owned, image URL and bundle-relative themes agree', [
  ['paired', everything, { ...wantPaired(), divider: wantLine(2, 1) }, { kinds: [...OWNED_AND_URL, 'bundle'] }],
  ['mixed', MIXED, wantMixed, { kinds: [...OWNED_AND_URL, 'bundle'] }],
]);
test('L8 MD1 a minimal declared theme is enough', async () => {
  images.set('/declared/line.png', { width: 3, height: 1, rgba: [68, 68, 68, 255, 0, 0, 0, 0, 168, 168, 168, 255] });
  const theme = { baseUrl: '/declared', manifest: { name: 'Declared', windowTypes: {}, chromeElements: {
    line: { asset: 'line.png', width: 3, height: 1, slice: { corner: 1, side: 0, tile: true }, sourceCicnId: -12235, sourceCinfId: -12235 } } } };
  same(await read(theme), { divider: wantLine(1, 1, ['o.e']) });
});

test('P2 every default load prepares opaque companions for the three palettes', async t => {
  const fork = writeResourceFork(palettes({}, { hidden: true }));
  const companions = theme => OLDER.map(id => !!element(theme, id).iconBlit?.unmaskedAsset);
  const bundle = name => {
    const origin = `/menu-${++serial}/${name}`;
    forks.set(origin, fork);
    return { origin, options: { source: 'scheme.rsrc', meta: { name } } };
  };
  const loads = {
    loadKaleidoscopeScheme: () => loadKaleidoscopeScheme(fork),
    loadOwnedKaleidoscopeScheme: () => loadOwnedKaleidoscopeScheme(fork),
  };
  for (const loader of [loadTheme, loadOwnedTheme]) loads[loader.name] = () => { const { origin, options } = bundle('one'); return loader(origin, options); };
  for (const create of [createThemeResolver, createOwnedThemeResolver]) loads[create.name] = async () => {
    const themeBaseUrl = `/menu-${++serial}`;
    const themes = ['base', 'one'].map(slug => { forks.set(`${themeBaseUrl}/${slug}`, fork); return { slug, source: 'scheme.rsrc', meta: { name: slug } }; });
    const theme = await create({ themeBaseUrl, baseSlug: 'base', themes }).load('one');
    assert.deepEqual(companions(theme.base), [true, true, true], `${create.name} base`);
    return theme;
  };
  for (const [name, run] of Object.entries(loads)) await t.test(name, async () => {
    const theme = await run();
    assert.deepEqual(companions(theme), [true, true, true]);
    if (theme.baseUrl === '') theme.baseUrl = `/menu-${++serial}`; // assets are relative to it here
    same(await read(serve(theme)), OLD_ALL);
  });
});
