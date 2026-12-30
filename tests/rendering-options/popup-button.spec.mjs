// Independent acceptance checks for docs/spec/engine/popup-button.md. Row IDs in the test names are
// the contract's. Expected pixels come from popup-button-model.mjs, which draws from the resources.
import { test as base, expect } from './fixtures.mjs';
import { STATES, IDS, readScheme, composePopup, labelColors, put, difference } from './popup-button-model.mjs';
import * as cases from './popup-button-cases.mjs';
import { pixelFont, ink, advance, ASCENT, DESCENT } from './popup-button-font.mjs';

const { forkOf, cicn, cinf, ppat, pieces, unique } = cases;
const base64 = bytes => Buffer.from(bytes).toString('base64');
const optionsFor = { disabled: { disabled: true }, normal: {}, pressed: { pressed: true } };

// One page for each mode, with every loaded scheme kept for the next test.
const popupPage = mode => [async ({ browser, servers }, use) => {
  const page = await browser.newPage();
  await page.route('**/popup-blank', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Pop-up button</title>' }));
  await page.goto(`${servers[mode]}/popup-blank`);
  // A held image answers when the page calls `release`.
  let release; const released = new Promise(resolve => { release = resolve; });
  await page.route('**/popup-held?*', async route => {
    await released;
    await route.fulfill({ contentType: 'image/png', body: Buffer.from(new URL(route.request().url()).searchParams.get('png'), 'base64') }).catch(() => {});
  });
  await page.exposeFunction('releaseHeldImages', () => release());
  await page.evaluate(installPage, { runtime: mode === 'built' ? '/dist/scriptoscope.js' : '/src/index.ts', font: base64(pixelFont()) });
  try { await use(page); } finally { release(); await page.close(); }
}, { scope: 'worker' }];
const test = base.extend({ sourcePopup: popupPage('source'), builtPopup: popupPage('built') });

/** Runs in the page. Theme specs are `{ fork, kind, base, broken, held }`; a repeated spec is loaded once. */
async function installPage({ runtime, font }) {
  const api = await import(runtime), bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0)), themes = new Map();
  document.fonts.add(await new FontFace('Chicago', bytes(font)).load()); // first in the push button's font family
  const png = (rgba, width, height) => {
    const canvas = Object.assign(document.createElement('canvas'), { width, height });
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), width, height), 0, 0);
    return canvas.toDataURL();
  };
  let serial = 0;
  async function load({ fork, kind = 'owned', base, broken = [], held = [], options = {} }) {
    const assetUrlFactory = (rgba, width, height, path) => {
      const [, type, sign, id] = /(cicn|ppat)-(n?)(\d+)/.exec(path) ?? [], key = `${type}:${sign && '-'}${id}`, url = png(rgba, width, height);
      if (broken.includes(key)) return 'data:image/png;base64,AAAA';
      return held.includes(key) ? `${location.origin}/popup-held?${new URLSearchParams({ n: ++serial, png: url.split(',')[1] })}` : url;
    };
    const custom = kind === 'ownedUrl' || broken.length || held.length;
    const theme = fork.startsWith('/') // a published bundle
      ? await api.loadOwnedTheme(fork)
      : await (kind === 'url' ? api.loadKaleidoscopeScheme : api.loadOwnedKaleidoscopeScheme)(bytes(fork), custom ? { assetUrlFactory, ...options } : options);
    if (base) theme.base = await open(base);
    return theme;
  }
  const open = spec => {
    const key = JSON.stringify(spec);
    if (!themes.has(key)) themes.set(key, load(spec));
    return themes.get(key);
  };
  const pack = buffer => {
    let text = '';
    for (let i = 0; i < buffer.data.length; i += 4096) text += String.fromCharCode(...buffer.data.subarray(i, i + 4096));
    return { width: buffer.width, height: buffer.height, data: btoa(text), pixelBuffer: buffer instanceof api.PixelBuffer };
  };
  /** The settled call: null, packed pixels or `{ error, message }`. */
  const settle = async (call, name = 'composePopupButton') => {
    if (typeof api[name] !== 'function') throw new Error(`${name} is not exported`);
    let promise;
    try { promise = call(api[name]); } catch (error) { return { error: 'thrown synchronously', message: String(error) }; }
    try { const buffer = await promise; return buffer === null ? null : pack(buffer); }
    catch (error) { return { error: error?.name ?? String(error), message: String(error) }; }
  };
  window.popup = { api, load, open, pack, settle };
}

const unpack = result => result?.data ? { ...result, data: Buffer.from(result.data, 'base64') } : result;
/** Draw every `{ theme, options, name }`. Forks are bytes here and base64 in the page. */
async function draw(page, requests) {
  const results = await page.evaluate(async requests => {
    const { open, settle } = window.popup, out = [];
    for (const { theme, options, name } of requests) {
      const loaded = await open(theme);
      out.push(await settle(compose => options === undefined ? compose(loaded) : compose(loaded, options), name));
    }
    return out;
  }, requests);
  return results.map(unpack);
}
const problem = (actual, expected) => actual?.error ? `rejected: ${actual.message}` : difference(actual, expected);
/** A wrong rule fails many rows, so report the count and the first few. */
const expectNone = (rows, label) => { const bad = rows.filter(([, issue]) => issue).map(row => row.join(': '));
  expect.soft({ count: bad.length, first: bad.slice(0, 6) }, label).toEqual({ count: 0, first: [] }); };
const theme = (resources, extra = {}) => ({ fork: base64(resources instanceof Uint8Array ? resources : forkOf(resources)), ...extra });

/** Every state and size of each fork, through both kinds of theme. */
async function drawMatrix(page, forks, sizes) {
  const rows = [];
  for (const [label, resources] of forks) {
    const fork = forkOf(resources), scheme = readScheme(fork);
    for (const kind of ['owned', 'url']) for (const state of STATES) for (const [width, height] of sizes)
      rows.push({ label: `${label}, ${state}, ${width}x${height}, ${kind}`, theme: theme(fork, { kind }), options: { minWidth: width, height, ...optionsFor[state] },
        expected: composePopup(scheme, state, width, height) });
  }
  const results = await draw(page, rows.map(({ theme, options }) => ({ theme, options })));
  return rows.map((row, i) => ({ ...row, actual: results[i] }));
}
const compared = rows => rows.map(({ label, actual, expected }) => [label, problem(actual, expected)]);

// ── R selection ──────────────────────────────────────────────────────────────
// [label, pieces, text area, arrow area, glyph]
const FULL = { text: true, arrow: true, glyph: true, onePiece: true };
const ONE = ['onePiece', 'onePiece', 'onePiece'], NONE = null;
const SELECTION = [
  ['R1 split artwork beside a one-piece button', FULL, ['text', 'arrow', 'glyph']],
  ['R1 split artwork alone', { ...FULL, onePiece: false }, ['text', 'arrow', 'glyph']],
  ['R2 text section without its record', { ...FULL, text: 'bare' }, ONE],
  ['R2 no text section', { ...FULL, text: false }, ONE],
  ['R2 one-piece button alone', { onePiece: true }, ONE],
  ['R3 text section without its record, no one-piece button', { ...FULL, text: 'bare', onePiece: false }, NONE],
  ['R3 arrow section and glyph without a text section', { arrow: true, glyph: true }, NONE],
  ['R3 nothing', {}, NONE],
  ...[[30, 16], [30, 14], [31, 15], [29, 15], [15, 30], [60, 30]].map(size => [`R3 one-piece button of ${size.join('x')}`, { onePiece: size }, NONE]),
  ['R1 split artwork beside a one-piece button of the wrong size', { ...FULL, onePiece: [31, 15] }, ['text', 'arrow', 'glyph']],
  ['R4 no arrow section', { ...FULL, arrow: false }, ['text', 'text', 'glyph']],
  ['R4 arrow section without its record', { ...FULL, arrow: 'bare' }, ['text', 'text', 'glyph']],
  ['R5 no glyph', { ...FULL, glyph: false }, ['text', 'arrow', 'arrow']],
  ['R4 R5 text section alone', { text: true }, ['text', 'text', 'text']],
];
const defaults = [cinf(0, { c: 1, s: 1, bg: [4, 4] }), cinf(1, { c: 1, s: 1, bg: [4, 4] })];
const WRONG_NAMES = { disabled: 'Popup Button Text Normal', normal: 'Popup Button Text Pressed', pressed: 'Popup Button Text Disabled' };
function selectionRows() {
  const rows = [], add = (label, resources, state, expected, extra = {}, options = optionsFor[state]) =>
    rows.push({ label: `${label}, ${state}${extra.kind ? `, ${extra.kind}` : ''}`, state, expected, theme: theme(resources, extra), options });
  for (const state of STATES) {
    const others = STATES.filter(s => s !== state).flatMap(s => pieces(s, FULL)), base = theme(STATES.flatMap(s => pieces(s, FULL, { base: true })));
    for (const [label, use, expected] of SELECTION) for (const kind of ['owned', 'url']) {
      add(label, [cicn(5, unique(3, 3, 9)), ...pieces(state, use), ...others], state, expected, { kind }); // R3: other states never help
      add(`${label}, over a complete base`, [cicn(5, unique(3, 3, 9)), ...pieces(state, use)], state, expected, { kind, base: { ...base, kind } });
    }
    // The loader makes no element for an icon it cannot decode, so the icon counts as absent.
    for (const [role, use, expected] of [['text', FULL, ONE], ['text', { ...FULL, onePiece: false }, NONE], ['arrow', FULL, ['text', 'text', 'glyph']],
      ['glyph', FULL, ['text', 'arrow', 'arrow']], ['onePiece', { onePiece: true }, NONE]]) for (const kind of ['owned', 'url'])
      add(`R1-R5 undecodable ${role}${use.onePiece ? '' : ', no one-piece button'}`, pieces(state, use).map(r => r.type === 'cicn' && r.id === IDS[state][role]
        ? { ...r, data: r.data.slice(0, 40) } : r), state, expected, { kind });
    // The records shared by push buttons do not stand in for a section's own record.
    add('R2 text section with only the default record', [...pieces(state, { ...FULL, text: 'bare' }), ...defaults], state, ONE);
    add('R3 text section with only the default record', [...pieces(state, { text: 'bare', arrow: true }), ...defaults], state, NONE);
    add('R4 arrow section with only the default record', [...pieces(state, { ...FULL, arrow: 'bare' }), ...defaults], state, ['text', 'text', 'glyph']);
    add('R2 record without a text section', [cinf(IDS[state].text, { c: 2, s: 1 }), ...pieces(state, { onePiece: true })], state, ONE);
    // Names and unsigned IDs do not count.
    add('names of other states', STATES.flatMap(s => pieces(s, FULL, { name: s => WRONG_NAMES[s] + s })), state, ['text', 'arrow', 'glyph']);
    add('positive IDs with the right names', pieces(state, FULL, { name: (s, role) => `cicn-${IDS[s][role]}` }).map(r => ({ ...r, id: -r.id })), state, NONE);
    // The first of two icons with one ID. The names differ, so each keeps its own samples.
    const twin = pieces(state, FULL, { base: true, name: (s, role) => `second ${role}` }).filter(r => r.type === 'cicn');
    add('first element with an ID', [...pieces(state, FULL, { name: (s, role) => `first ${role}` }), ...twin], state, ['text', 'arrow', 'glyph']);
    add('first one-piece element', [...pieces(state, { onePiece: true }, { name: () => 'first' }), ...twin.filter(r => r.id === IDS[state].onePiece)], state, ONE);
  }
  const all = STATES.flatMap(s => pieces(s, FULL));
  add('disabled wins over pressed', all, 'disabled', ['text', 'arrow', 'glyph'], {}, { disabled: true, pressed: true });
  add('disabled wins over pressed without artwork', [...pieces('normal', FULL), ...pieces('pressed', FULL)], 'disabled', NONE, {}, { disabled: true, pressed: true });
  // A load that leaves out the geometry records has none.
  for (const kind of ['owned', 'url']) for (const [name, onePiece, expected] of [['beside a one-piece button', true, ONE], ['alone', false, NONE]])
    add(`R2 R3 split artwork loaded without its records, ${name}`, pieces('normal', { ...FULL, onePiece }), 'normal', expected, { kind, options: { engineCinfIds: [] } });
  add('disabled: false', all, 'pressed', ['text', 'arrow', 'glyph'], {}, { disabled: false, pressed: true });
  add('pressed: false', all, 'normal', ['text', 'arrow', 'glyph'], {}, { disabled: false, pressed: false });
  add('no options', all, 'normal', ['text', 'arrow', 'glyph'], {}, undefined);
  return rows;
}

// ── Labels ───────────────────────────────────────────────────────────────────
const LABEL_WIDTH = 34;
/** The unlabelled button with S2, L1-L4 applied to the whole-pixel font. */
function expectLabel(fork, state, { label, minWidth = 56, height = 20, fontSize = 12 }) {
  const scheme = readScheme(fork), text = label.replace(/\r\n|[\r\n]/g, ' ');
  const width = Math.max(56, minWidth, advance(text, fontSize) + LABEL_WIDTH), out = composePopup(scheme, state, width, height);
  const colors = labelColors(scheme, state), lineHeight = (ASCENT + DESCENT) * fontSize / 12;
  const glyphs = ink(text, fontSize, 6, Math.floor((height - lineHeight) / 2) + ASCENT * fontSize / 12);
  if (colors.ink) for (const [color, offset] of [[colors.shadow, 1], [colors.ink, 0]])
    for (let y = 0; color && y < height; y++) for (let x = 6; x < width - 22; x++) if (glyphs(x - offset, y - offset)) put(out, x, y, color);
  return out;
}

const LABELS = [ // B reaches past both clip edges, and past the top and bottom
  { label: 'A' }, { label: 'AAAA', minWidth: 90 }, { label: 'AAA', height: 15 }, { label: 'AAA', height: 16 }, { label: 'AAA', height: 21 }, { label: 'AA', height: 33 },
  { label: 'AAAAA', fontSize: 24 }, { label: 'AAA', fontSize: 24, height: 15 }, { label: 'AA', fontSize: 24, height: 16 }, { label: 'A A', fontSize: 24, height: 21, minWidth: 120 },
  { label: 'B' }, { label: 'B', minWidth: 90, height: 15 }, { label: 'AAAAAAAAAAAA' },
  { label: 'A\nAA' }, { label: 'AA\rA' }, { label: 'A\r\nAA' }, // L1: one line, with one space for each break
];

// ── Failures and lifetime ────────────────────────────────────────────────────
const { SPLIT, ICON_BODY, ONE_PIECE } = cases;
const splitNormal = [...SPLIT['patterns from the control and from the near corners'], ...ONE_PIECE];
const [text, arrow, glyph, onePiece] = ['text', 'arrow', 'glyph', 'onePiece'].map(role => `cicn:${IDS.normal[role]}`);
const PATTERN = `ppat:${splitNormal.find(r => r.type === 'ppat').id}`;
const rejection = result => result?.error ? result.error === 'thrown synchronously' ? result.message : null : result === null ? 'null' : 'a buffer';

for (const mode of ['source', 'built']) {
  const check = (title, body) => test(`${mode}: ${title}`, mode === 'built' ? ({ builtPopup }) => body(builtPopup) : ({ sourcePopup }) => body(sourcePopup));

  check('control: the page draws push buttons as the test composer does', async page => {
    // Not the feature under test. The same text sections, renumbered as push buttons, must already
    // match, so that a failure below is about the pop-up button and not about decoding or the page.
    const PUSH = new Map([[IDS.disabled.text, -10240], [IDS.normal.text, -10239], [IDS.pressed.text, -10238]]), rows = [];
    for (const [label, resources, sizes] of [...Object.entries(SPLIT).map(entry => [...entry, cases.SPLIT_SIZES]), ['icon bodies', ICON_BODY, [[35, 20]]]]) {
      const sections = resources.filter(r => PUSH.has(r.id) || r.id > 0), scheme = readScheme(forkOf(sections));
      const push = theme(sections.map(r => PUSH.has(r.id) ? { ...r, id: PUSH.get(r.id) } : r));
      for (const state of STATES) for (const [width, height] of sizes) rows.push({ label: `${label}, ${state}, ${width}x${height}`,
        request: { theme: push, name: 'composeButton', options: { label: '', minWidth: width, height, ...optionsFor[state] } },
        expected: composePopup(scheme, state, width, height) });
    }
    const results = await draw(page, rows.map(row => row.request));
    expectNone(rows.map((row, i) => [row.label, problem(results[i], row.expected)]), 'push button faces');
  });

  check('R1-R5: each state selects its own artwork from the theme itself', async page => {
    const rows = selectionRows(), results = await draw(page, rows.map(({ theme, options }) => ({ theme, options })));
    expectNone(rows.map(({ label, state, expected }, i) => {
      const actual = results[i];
      if (actual === null || actual.error) return [label, actual?.message ?? (expected && 'null')];
      const at = (x, y) => cases.paintedFrom.get(String([...actual.data.subarray((y * actual.width + x) * 4, (y * actual.width + x) * 4 + 3)])) ?? 'unknown';
      const seen = [at(20, 10), at(actual.width - 4, 3), at(actual.width - 11, 10)], wanted = expected?.map(role => `${state} ${role}`);
      return [label, String(seen) === String(wanted) ? null : `${seen} instead of ${wanted ?? 'null'}`];
    }), 'artwork in the text area, the arrow area and the glyph');
  });

  check('the body pattern of a section comes from the theme itself, never from its base', async page => {
    const [state, resources] = ['normal', splitNormal.filter(r => r.type !== 'ppat')], rows = [];
    for (const kind of ['owned', 'url']) rows.push({ label: kind, theme: theme(resources, { kind, base: theme(splitNormal, { kind }) }), options: { minWidth: 83 },
      expected: composePopup(readScheme(forkOf(resources)), state, 83, 20) });
    const results = await draw(page, rows.map(({ theme, options }) => ({ theme, options })));
    expectNone(rows.map((row, i) => [row.label, problem(results[i], row.expected)]), 'sampled background');
  });

  check('S1-S3: size, defaults and invalid sizes', async page => {
    const sizes = [[undefined, 56, 20], [{}, 56, 20], [{ label: '' }, 56, 20],
      [{ minWidth: 10 }, 56, 20], [{ minWidth: -5 }, 56, 20], [{ minWidth: 100.4 }, 100, 20], [{ minWidth: 100.6 }, 101, 20], [{ minWidth: 100.5 }, 101, 20], [{ minWidth: 101.5 }, 102, 20], [{ minWidth: 300 }, 300, 20],
      [{ height: 14 }, 56, 15], [{ height: 0 }, 56, 15], [{ height: -30 }, 56, 15], [{ height: 15.4 }, 56, 15], [{ height: 15.6 }, 56, 16], [{ height: 20.6 }, 56, 21], [{ height: 20.5 }, 56, 21], [{ height: 21.5 }, 56, 22], [{ height: 70 }, 56, 70],
      [{ label: 'AA' }, 56, 20], [{ label: 'AAA' }, 58, 20], [{ label: 'AAA', minWidth: 57 }, 58, 20], [{ label: 'AAA', minWidth: 59 }, 59, 20],
      [{ label: 'AAAAA', fontSize: 24 }, 114, 20], [{ label: 'AAAAAAAAAA', fontSize: 6, height: 15 }, 74, 15], [{ label: 'AAAAA', fontSize: undefined, minWidth: undefined, height: undefined }, 74, 20]];
    const invalid = [NaN, Infinity, -Infinity].flatMap(v => [{ minWidth: v }, { height: v }, { fontSize: v }]).concat([{ fontSize: 5.9 }, { fontSize: 0 }, { fontSize: -12 }, { fontSize: 5.9, label: 'A' }]);
    // WebKit measures ten letters at 6 px as a little over 40. S2 rounds the browser's own width up.
    const labels = sizes.flatMap(([options]) => options?.label ? [[options.label, options.fontSize ?? 12]] : []);
    const measured = await page.evaluate(labels => {
      const context = document.createElement('canvas').getContext('2d');
      return labels.map(([label, size]) => { context.font = `${size}px Chicago`; return context.measureText(label).width; });
    }, labels);
    for (const [i, row] of sizes.filter(([options]) => options?.label).entries()) {
      const ideal = advance(...labels[i]);
      expect(Math.abs(measured[i] - ideal), `width of ${labels[i]}`).toBeLessThan(0.5);
      if (row[1] === ideal + 34) row[1] = Math.ceil(measured[i]) + 34;
    }
    const rows = Object.entries({ split: STATES.flatMap(state => cases.labelled(state)), 'one-piece': ONE_PIECE }).flatMap(([kind, resources]) => [
      ...sizes.map(([options, width, height]) => ({ kind, theme: theme(resources), options, wanted: `${width}x${height}` })),
      ...invalid.map(options => ({ kind, theme: theme(resources), options, wanted: 'RangeError' }))]);
    const results = await draw(page, rows.map(({ theme, options }) => ({ theme, options })));
    const name = options => JSON.stringify(options, (_, v) => typeof v === 'number' && !Number.isFinite(v) ? String(v) : v);
    expectNone(rows.map(({ kind, options, wanted }, i) => {
      const seen = results[i]?.error ?? (results[i] && `${results[i].width}x${results[i].height}`);
      return [`${kind} ${name(options)}`, seen === wanted ? null : `${seen} instead of ${wanted}`];
    }), 'sizes');
    expect.soft(results[0]?.pixelBuffer, 'the result is a PixelBuffer').toBe(true);
  });

  check('P1-P3 R4 R5 F6: split buttons', async page => {
    const rows = [...await drawMatrix(page, Object.entries(SPLIT), cases.SPLIT_SIZES), ...await drawMatrix(page, [['icon bodies', ICON_BODY]], [[56, 20]])];
    expect(rows).toHaveLength(156);
    expectNone(compared(rows), 'exact pixels');
  });

  check('Q1-Q9 F6: one-piece buttons', async page => {
    const rows = await drawMatrix(page, [['one-piece', ONE_PIECE]], cases.ONE_PIECE_SIZES);
    expect(rows).toHaveLength(36);
    expectNone(compared(rows), 'exact pixels');
    const markers = labelColors(readScheme(forkOf(ONE_PIECE)), 'normal');
    expectNone(rows.map(({ label, actual }) => [label, actual?.data && [...Array(actual.data.length / 4).keys()]
      .some(i => Object.values(markers).some(rgb => rgb.every((v, k) => v === actual.data[i * 4 + k]))) ? 'a marker is visible' : null]), 'marker pixels');
  });

  check('shipped schemes and the Reference scheme, every state at 144 x 20', async page => {
    // The owned theme is the published archive. The URL-backed one holds its pop-up resources only.
    const rows = [];
    for (const [slug, fork] of await cases.corpus()) for (const [kind, source] of [['owned', { fork: slug === 'reference' ? '/authoring/schemes/scriptoscope' : `/themes/${slug}` }],
      ['url', theme(cases.popupResources(fork), { kind: 'url' })]]) for (const state of STATES)
      rows.push({ label: `${slug}, ${state}, ${kind}`, expected: composePopup(readScheme(fork), state, 144, 20), request: { theme: source, options: { minWidth: 144, ...optionsFor[state] } } });
    expect(rows.filter(row => row.expected)).toHaveLength(19 * 2 * 3); // nothing is excluded
    const results = await draw(page, rows.map(row => row.request));
    expectNone(rows.map((row, i) => [row.label, problem(results[i], row.expected)]), 'exact pixels');
  });

  check('L1-L5: label position, colors, order and clip', async page => {
    const rows = [], add = (label, state, resources, options) => {
      const fork = forkOf(resources);
      rows.push({ label: `${label}, ${state}, ${JSON.stringify(options)}`, theme: theme(fork), options: { ...options, ...optionsFor[state] }, expected: expectLabel(fork, state, options) });
    };
    const { wide, labelled, markers } = cases, gray = wide([200, 180, 40]);
    for (const state of STATES) for (const options of LABELS) {
      add('split', state, labelled(state), options);
      add('one-piece', state, markers(state), options);
    }
    for (const state of STATES) {
      const options = { label: 'AAA' };
      add('no emboss point', state, labelled(state, { embossAt: [0, 0] }), options);
      add('emboss equal to the background', state, labelled(state, { emboss: gray }), options);
      add('emboss equal to the background only as shown', state, labelled(state, { emboss: gray.map(v => v - 1) }), options);
      add('emboss with the reserved red value', state, labelled(state, { emboss: [0x1234, 5000, 60000] }), options);
      add('text sample outside the icon', state, labelled(state, { textAt: [40, 40] }), { label: 'AAAAA' });
      add('arrow section without a record', state, labelled(state).toSpliced(3, 1), { label: 'B' });
      add('clear shadow marker', state, markers(state, { shadow: false }), { label: 'A' });
      add('clear ink marker', state, markers(state, { ink: false }), { label: 'AAAAA' }); // S2: still 74 wide
      add('both markers clear', state, markers(state, { ink: false, shadow: false }), { label: 'AAAAA' });
    }
    const results = await draw(page, rows.map(({ theme, options }) => ({ theme, options })));
    expectNone(rows.map((row, i) => [row.label, problem(results[i], row.expected)]), 'exact pixels');
  });

  check('F1 F2: artwork that fails to load, and unsupported metadata, reject the call', async page => {
    const rows = [], fails = (label, resources, extra) => rows.push([label, theme(resources, extra), true]), draws = (label, resources, extra) => rows.push([label, theme(resources, extra), false]);
    const single = ONE_PIECE.filter(r => r.id === IDS.normal.onePiece);
    for (const kind of ['url', 'ownedUrl']) {
      for (const id of [text, arrow, glyph, PATTERN]) fails(`${kind}, split, ${id}`, splitNormal, { kind, broken: [id] });
      fails(`${kind}, one-piece`, single, { kind, broken: [onePiece] });
      // Artwork that the state does not draw cannot fail it.
      draws(`${kind}, unused one-piece button`, splitNormal, { kind, broken: [onePiece] });
      draws(`${kind}, other states`, splitNormal, { kind, broken: ['disabled', 'pressed'].flatMap(s => Object.values(IDS[s]).map(id => `cicn:${id}`)) });
    }
    const swap = (id, type, ...other) => splitNormal.flatMap(r => r.id === id && r.type === type ? other : [r]);
    for (const role of ['text', 'arrow']) {
      const id = IDS.normal[role];
      fails(`${role} record of 4 bytes`, swap(id, 'cinf', { type: 'cinf', id, data: new Uint8Array(4) }));
      fails(`${role} icon body of another size`, [...swap(id, 'cinf', cinf(id, { c: 3, s: 2, mode: 5, body: 77 })), cicn(77, unique(5, 5, 9))]);
      const icon = splitNormal.find(r => r.id === id && r.type === 'cicn');
      fails(`${role} icons that share one asset`, [...splitNormal, icon]);
      fails(`${role} pattern that cannot be decoded`, [...swap(id, 'cinf', cinf(id, { c: 3, s: 2, body: 78 })), { type: 'ppat', id: 78, data: ppat(78, unique(8, 8, 9)).data.slice(0, 20) }]);
    }
    const results = await draw(page, rows.map(([, theme]) => ({ theme })));
    expectNone(rows.map(([label, , wanted], i) => [label, wanted ? rejection(results[i]) : results[i]?.data ? null : results[i]?.message ?? 'null']), 'rejections');
  });

  check('F3: a theme disposed before or during the call rejects with an AbortError', async page => {
    const rows = [], single = ONE_PIECE.filter(r => r.id === IDS.normal.onePiece);
    for (const [name, resources] of [['split', splitNormal], ['one-piece', single]]) for (const kind of ['owned', 'url', 'ownedUrl'])
      for (const when of ['before', 'at once']) rows.push([`${name}, ${kind}, ${when}`, when, theme(resources, { kind })]);
    rows.push(['no artwork, before', 'before', theme([cicn(5, unique(3, 3, 9))])]);
    for (const id of [text, arrow, glyph, PATTERN]) rows.push([`split, while ${id} loads`, 'held', theme(splitNormal, { kind: 'url', held: [id] })]);
    rows.push(['one-piece, while it loads', 'held', theme(single, { kind: 'url', held: [onePiece] })]);
    // Every image is requested before any is answered, then all answers follow the disposal.
    const results = await page.evaluate(async rows => {
      const { load, settle } = window.popup, calls = [], loaded = [];
      for (const [, , theme] of rows) loaded.push(await load(theme));
      for (const [i, [, when]] of rows.entries()) {
        const theme = loaded[i];
        if (when === 'before') theme.dispose();
        calls.push(settle(compose => compose(theme, { label: 'A' })));
        if (when === 'at once') theme.dispose();
      }
      const early = await Promise.race([...calls.filter((_, i) => rows[i][1] === 'held'), new Promise(resolve => setTimeout(resolve, 250, 'pending'))]);
      loaded.forEach(theme => theme.dispose());
      await window.releaseHeldImages();
      return { early, results: await Promise.all(calls) };
    }, rows);
    expect.soft(results.early, 'held artwork keeps the call pending').toBe('pending');
    expectNone(rows.map(([label], i) => { const r = results.results[i]; return [label, r?.error === 'AbortError' ? null : r?.message ?? (r ? 'a buffer' : 'null')]; }), 'AbortError');
  });

  check('F4 F5: inputs are read at once, and the buffer belongs to the caller', async page => {
    // Without a pressed text section, that state draws the one-piece button.
    const fork = forkOf(splitNormal.filter(r => r.id !== IDS.pressed.text)), scheme = readScheme(fork);
    const rows = ['owned', 'url', 'ownedUrl'].flatMap(kind => ['normal', 'pressed'].map(state => ({ kind, state, theme: theme(fork, { kind }), expected: composePopup(scheme, state, 83, 21) })));
    const results = await page.evaluate(async rows => {
      const { load, pack, settle, api } = window.popup, out = [];
      for (const { theme: spec, state } of rows) {
        const options = () => ({ minWidth: 83, height: 21, pressed: state === 'pressed', disabled: false });
        const theme = await load(spec), row = {};
        // Two calls at once, then a third after both buffers are overwritten.
        const [first, second] = await Promise.all([api.composePopupButton(theme, options()), api.composePopupButton(theme, options())]);
        row.first = pack(first); first.data.fill(99); row.second = pack(second); second.data.fill(177);
        row.third = await settle(compose => compose(theme, options()));
        // Everything the call may read changes while it is pending.
        const changing = options(), manifest = (theme.source ?? theme).manifest;
        row.changed = await settle(compose => {
          const pending = compose(theme, changing);
          Object.assign(changing, { minWidth: 200, height: 40, pressed: state !== 'pressed', disabled: true, label: 'A', fontSize: NaN });
          for (const element of Object.values(manifest.chromeElements)) {
            const broken = { asset: 'data:image/png;base64,AAAA', slice: null, width: 1, height: 1, sourceCicnId: 1, sourceCinfId: null, colorSamples: null, engineColorSamples: null, bodyPattern: null };
            for (const [key, value] of Object.entries(broken)) Reflect.set(element, key, value);
          }
          for (const catalog of [manifest.chromeElements, manifest.patterns, manifest.engineCinfs]) for (const key of Object.keys(catalog ?? {})) Reflect.deleteProperty(catalog, key);
          return pending;
        });
        out.push(row);
      }
      return out;
    }, rows.map(({ theme, state }) => ({ theme, state })));
    expectNone(rows.flatMap(({ kind, state, expected }, i) => ['first', 'second', 'third', 'changed'].map(call =>
      [`${kind}, ${state}, ${call}`, problem(unpack(results[i][call]), expected)])), 'exact pixels');
  });
}
