// Self-checks of the test-side composer for docs/spec/engine/popup-button.md: hand-written pictures,
// then deliberate mistakes that the browser suite's inputs must expose. No runtime code is involved.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { STATES, IDS, RULES, readScheme, composePopup, labelColors, difference } from './popup-button-model.mjs';
import { art, cicn, cinf, corpus, forkOf, popupResources, labelled, ppat, SPLIT, SPLIT_SIZES, ICON_BODY, ONE_PIECE, ONE_PIECE_SIZES } from './popup-button-cases.mjs';
import { macRgbToSrgb } from '../../tools/theme-loader/mac-gamma.js';

const { text, arrow, glyph, onePiece } = IDS.normal;
// Pictures use one letter for each color. '.' is clear.
const CHARS = '.abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const stored = char => [CHARS.indexOf(char) * 4, 255 - CHARS.indexOf(char) * 3, 7], shown = new Map([...CHARS].map(c => [String(macRgbToSrgb(stored(c))), c]));
const picture = rows => art(rows[0].length, rows.length, (x, y) => [...stored(rows[y][x]), rows[y][x] === '.' ? 0 : 255]);
const read = ({ width, height, data }) => Array.from({ length: height }, (_, y) => Array.from({ length: width }, (_, x) => {
  const i = (y * width + x) * 4; return data[i + 3] ? shown.get(String([...data.subarray(i, i + 3)])) : '.';
}).join(''));
const draw = (resources, width, height) => read(composePopup(readScheme(forkOf(resources)), 'normal', width, height));

test('P1-P3: a split button drawn by hand', () => {
  const TEXT = ['abc.', 'defg', 'hijk', 'lmno'], ARROW = ['ABC', 'DEF', 'GHI'], GLYPH = ['12', '3.', '.4'];
  const rows = draw([cicn(text, picture(TEXT)), cinf(text, { c: 1, s: 1, bg: [1, 1] }), cicn(arrow, picture(ARROW)), cinf(arrow, { c: 1, s: 1, bg: [1, 1] }), cicn(glyph, picture(GLYPH))], 26, 6);
  assert.deepEqual(rows, [ // text over 5 columns, arrow from column 4, glyph at 4 + 10 and floor(3 / 2)
    `abbb${'A'}${'B'.repeat(20)}C`, `deeeg${'E'.repeat(9)}12${'E'.repeat(9)}F`, `deeeg${'E'.repeat(9)}3${'E'.repeat(10)}F`,
    `deeeg${'E'.repeat(10)}4${'E'.repeat(9)}F`, `deeeg${'E'.repeat(20)}F`, `lmmmo${'H'.repeat(20)}I`]);
});

test('phase: patterns start at the control or at the section corner that the mode names', () => {
  const tile = ['abcde', 'fghij', 'klmno'], solid = ['z'];
  const at = mode => draw([cicn(text, picture(solid)), cinf(text, { c: 0, s: 0, mode, body: 9 }), cicn(arrow, picture(solid)), cinf(arrow, { c: 0, s: 0, mode, body: 9 }), ppat(9, picture(tile))], 56, 20);
  const corners = mode => { const rows = at(mode); return [rows[0][0], rows[0][34], rows[0][35], rows[0][55], rows[19][35]]; };
  assert.deepEqual(corners(0), ['a', 'e', 'a', 'a', 'f']);  // 34 % 5 = 4, 35 % 5 = 0, 19 % 3 = 1
  assert.deepEqual(corners(1), ['a', 'e', 'b', 'b', 'g']);  // text from 0, arrow from 34
  assert.deepEqual(corners(2), ['a', 'e', 'e', 'e', 'j']);  // text to 35, arrow to 56
  assert.deepEqual(corners(3), ['f', 'j', 'g', 'g', 'l']);  // up from row 20: row 0 is -20 % 3 = 1, row 19 is 2
  assert.deepEqual(corners(4), ['f', 'j', 'j', 'j', 'o']);
});

test('Q1-Q9: a one-piece button drawn by hand', () => {
  const ICON = [ // the frame's corners and strips, the divider, the arrow with a hole, and '9' where nothing is read
    'abcd9999efgh99999999999999ijkl', 'mnop9999qrst99999999999999uvwx', 'yzAB9999CDEF99999999999999GHIJ', 'KLMN9999OPQR99999999999999STUV',
    'WXYZ9999' + '0123' + '9'.repeat(14) + '4567', '9'.repeat(14) + 'a........b' + '999999', '9'.repeat(14) + 'cdefghijkl' + '999999',
    '9'.repeat(14) + 'mnopqrstuv' + '999999', '9'.repeat(14) + 'wxyzABCDEF' + '999999', '9'.repeat(14) + 'GHIJKLMNOP' + '999999', '9'.repeat(14) + 'Q........R' + '999999',
    'abcd9999efgh99999999999999ijkl', 'mnop9999qrst99999999999999uvwx', 'yzAB9999CDEF99999999999999GHIJ', 'KLMN9999OPQR99999999999999STUV'];
  const rows = draw([cicn(onePiece, picture(ICON))], 30, 18), frame = (l, d, r) => l + l[3].repeat(4) + d + d[3].repeat(14) + r;
  const middle = frame('WXYZ', '0123', '4567'), withArrow = block => middle.slice(0, 14) + block + middle.slice(24);
  assert.deepEqual(rows, [frame('abcd', 'efgh', 'ijkl'), frame('mnop', 'qrst', 'uvwx'), frame('yzAB', 'CDEF', 'GHIJ'), frame('KLMN', 'OPQR', 'STUV'),
    middle, middle, withArrow('a........b'), withArrow('cdefghijkl'), withArrow('mnopqrstuv'), withArrow('wxyzABCDEF'), withArrow('GHIJKLMNOP'), withArrow('Q........R'),
    middle, middle, frame('abcd', 'efgh', 'ijkl'), frame('mnop', 'qrst', 'uvwx'), frame('yzAB', 'CDEF', 'GHIJ'), frame('KLMN', 'OPQR', 'STUV')]);
});

test('label colors come from the samples, before the display conversion', () => {
  const at = options => labelColors(readScheme(forkOf(labelled('normal', options))), 'normal'), show = rgb => macRgbToSrgb(rgb), gray = [200, 180, 40].map(v => v * 257);
  const colors = { ink: show([20, 60, 140]), shadow: show([240, 90, 200]) };
  assert.deepEqual(at(), colors);
  assert.deepEqual(at({ embossAt: [0, 0] }), { ...colors, shadow: null });
  assert.deepEqual(at({ emboss: gray }), { ...colors, shadow: null });
  assert.deepEqual(at({ emboss: gray.map(v => v - 1) }), { ...colors, shadow: show([200, 180, 40]) });
  assert.deepEqual(at({ emboss: [0x1234, 5000, 60000] }), { ...colors, shadow: null });
  assert.deepEqual(at({ textAt: [40, 40] }), { ink: null, shadow: null });
  assert.deepEqual(labelColors(readScheme(forkOf(ONE_PIECE)), 'normal'), { ink: show([250, 3, 5]), shadow: show([3, 250, 5]) });
});

// Each mistake must change the synthetic pictures that the browser suite compares.
const splitMistakes = {
  'sections swapped': { ...RULES, arrow: () => [0, 22], text: W => [21, W] },
  'text section drawn first': { ...RULES, order: ['text', 'arrow', 'glyph'] },
  'glyph drawn before the sections': { ...RULES, order: ['glyph', 'arrow', 'text'] },
  'no overlap': { ...RULES, text: W => [0, W - 22] },
  'overlap of two columns': { ...RULES, text: W => [0, W - 20] },
  'arrow section one column to the right': { ...RULES, arrow: W => [W - 21, W] },
  'glyph rounded up': { ...RULES, glyph: (W, H, w, h) => [W - 22 + Math.ceil((22 - w) / 2), Math.ceil((H - h) / 2)] },
  'glyph truncated towards zero': { ...RULES, glyph: (W, H, w, h) => [W - 22 + Math.trunc((22 - w) / 2), Math.trunc((H - h) / 2)] },
  'glyph centered in 21 columns': { ...RULES, glyph: (W, H, w, h) => [W - 21 + Math.floor((21 - w) / 2), Math.floor((H - h) / 2)] },
  'pattern coordinates start at each section': { ...RULES, origin: left => [left, 0] },
  'arrow section never drawn': { ...RULES, hasArrow: () => false },
};
const oldColumn = (x, W) => x < 3 ? x : x < W - 22 ? 3 : x - (W - 22) + 8, block = change => ({ ...RULES, arrowBlock: (W, H) => ({ ...RULES.arrowBlock(W, H), ...change(W, H) }) });
const onePieceMistakes = {
  'last 22 columns copied whole': { ...RULES, column: oldColumn },
  'the earlier contract: a 22-column block whose middle rows move with the height': { ...RULES, column: oldColumn, arrowBlock: (W, H) => ({ x: 8, y: 4, w: 22, h: 7, left: W - 22, top: 4 + Math.floor((H - 15) / 2) }) },
  'middle columns from column 4': { ...RULES, column: (x, W) => RULES.column(x, W) === 3 && x > 3 ? 4 : RULES.column(x, W) },
  'strip beside the arrow from column 25': { ...RULES, column: (x, W) => x >= W - 19 && x < W - 4 ? 25 : RULES.column(x, W) },
  'middle rows from row 10': { ...RULES, row: (y, H) => y >= 4 && y < H - 4 ? 10 : RULES.row(y, H) },
  'middle rows tiled': { ...RULES, row: (y, H) => y >= 4 && y < H - 4 ? 4 + (y - 4) % 7 : RULES.row(y, H) },
  'arrow rounded up': block((W, H) => ({ top: 5 + Math.ceil((H - 15) / 2) })),
  'arrow one column to the right': block(W => ({ left: W - 15 })),
  'arrow block of 11 columns': block(() => ({ w: 11 })),
  'arrow block of 7 rows': block(() => ({ h: 7 })),
  'arrow over the frame, not replacing it': { ...RULES, replace: false },
};
/** Pictures that a mistake changes, out of the ones the browser compares. */
const exposed = (forks, sizes, rules) => forks.reduce((count, fork) => { const scheme = readScheme(forkOf(fork));
  return count + STATES.flatMap(state => sizes.map(([w, h]) => difference(composePopup(scheme, state, w, h, rules), composePopup(scheme, state, w, h)))).filter(Boolean).length; }, 0);
test('mistakes in a split button show in the synthetic schemes', t => {
  for (const [name, rules] of Object.entries(splitMistakes)) { const count = exposed(Object.values(SPLIT), SPLIT_SIZES, rules); t.diagnostic(`${name}: ${count} of 75`); assert.ok(count, name); }
});
test('mistakes in a one-piece button show in the synthetic scheme', t => {
  for (const [name, rules] of Object.entries(onePieceMistakes)) { const count = exposed([ONE_PIECE], ONE_PIECE_SIZES, rules); t.diagnostic(`${name}: ${count} of 18`); assert.ok(count, name); }
});

test('every shipped scheme and the Reference scheme can be composed in every state', async () => {
  const kinds = {}, bundled = JSON.parse(readFileSync(new URL('../../demo/themes-manifest.json', import.meta.url))).map(t => t.slug).sort();
  const forks = await corpus();
  assert.deepEqual(forks.map(([slug]) => slug).filter(slug => slug !== 'reference').sort(), bundled);
  for (const [slug, fork] of forks) {
    const scheme = readScheme(fork), alone = readScheme(forkOf(popupResources(fork)));
    for (const state of STATES) {
      const out = composePopup(scheme, state, 144, 20);
      assert.ok(out.data.some((v, i) => i % 4 === 3 && v), `${slug} ${state} is painted`);
      assert.equal(difference(composePopup(alone, state, 144, 20), out), null, `${slug} ${state} needs no other resource`);
    }
    (kinds[RULES.isSplit(scheme, IDS.normal) ? 'split' : 'one-piece'] ??= []).push(slug);
  }
  assert.deepEqual(kinds['one-piece'].sort(), ['apple-lisa', 'apple-platinum-2', 'black-platinum', 'platinum-8', 'slimes', 'system7-nostalgia-silver']);
  assert.equal(kinds.split.length, 13);
  assert.equal(composePopup(readScheme(forkOf(ICON_BODY)), 'normal', 56, 20).height, 20);
});
