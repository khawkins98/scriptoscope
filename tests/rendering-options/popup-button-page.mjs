// The shared browser page for the pop-up button checks, and what each row is compared with.
import { test as base, expect } from './fixtures.mjs';
import { readScheme, composePopup, labelColors, put, difference } from './popup-button-model.mjs';
import { forkOf } from './popup-button-cases.mjs';
import { pixelFont, ink, advance, ASCENT, DESCENT } from './popup-button-font.mjs';

export { expect };
const base64 = bytes => Buffer.from(bytes).toString('base64');

// One page for each mode, with every loaded scheme kept for the next test.
const popupPage = mode => [async ({ browser, servers }, use) => {
  const page = await browser.newPage();
  await page.route('**/popup-blank', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>Pop-up button</title>' }));
  await page.goto(`${servers[mode]}/popup-blank`);
  await page.addStyleTag({ url: `${servers[mode]}${mode === 'built' ? '/dist' : '/src'}/scriptoscope.css` });
  // A held image answers at the next release. Images requested later wait for the one after it.
  let release, released; const hold = () => { released = new Promise(resolve => { release = resolve; }); };
  hold();
  await page.route('**/popup-held?*', async route => {
    await released;
    await route.fulfill({ contentType: 'image/png', body: Buffer.from(new URL(route.request().url()).searchParams.get('png'), 'base64') }).catch(() => {});
  });
  await page.exposeFunction('releaseHeldImages', () => { release(); hold(); });
  await page.evaluate(installPage, { runtime: mode === 'built' ? '/dist/scriptoscope.js' : '/src/index.ts', font: base64(pixelFont()) });
  try { await use(page); } finally { release(); await page.close(); }
}, { scope: 'worker' }];
export const test = base.extend({ sourcePopup: popupPage('source'), builtPopup: popupPage('built') });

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

export const unpack = result => result?.data ? { ...result, data: Buffer.from(result.data, 'base64') } : result;
/** Draw every `{ theme, options, name }`. Forks are bytes here and base64 in the page. */
export async function draw(page, requests) {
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
export const problem = (actual, expected) => actual?.error ? `rejected: ${actual.message}` : difference(actual, expected);
/** A wrong rule fails many rows, so report the count and the first few. */
export const expectNone = (rows, label) => { const bad = rows.filter(([, issue]) => issue).map(row => row.join(': '));
  expect.soft({ count: bad.length, first: bad.slice(0, 6) }, label).toEqual({ count: 0, first: [] }); };
export const theme = (resources, extra = {}) => ({ fork: base64(resources instanceof Uint8Array ? resources : forkOf(resources)), ...extra });

const LABEL_WIDTH = 34;
/** The unlabelled button with S2, L1-L4 applied to the whole-pixel font. */
export function expectLabel(fork, state, { label, minWidth = 56, height = 20, fontSize = 12 }) {
  const scheme = readScheme(fork), text = label.replace(/\r\n|[\r\n]/g, ' ');
  const width = Math.max(56, minWidth, advance(text, fontSize) + LABEL_WIDTH), out = composePopup(scheme, state, width, height);
  const colors = labelColors(scheme, state), lineHeight = (ASCENT + DESCENT) * fontSize / 12;
  const glyphs = ink(text, fontSize, 6, Math.floor((height - lineHeight) / 2) + ASCENT * fontSize / 12);
  if (colors.ink) for (const [color, offset] of [[colors.shadow, 1], [colors.ink, 0]])
    for (let y = 0; color && y < height; y++) for (let x = 6; x < width - 22; x++) if (glyphs(x - offset, y - offset)) put(out, x, y, color);
  return out;
}
