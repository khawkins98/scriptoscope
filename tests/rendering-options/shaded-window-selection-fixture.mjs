// In-page helpers for shaded-window-selection.spec.mjs (#711). Expectations come from
// docs/spec/engine/shaded-window-selection.md. Nothing here calls the runtime's own
// variant discovery: variants are looked up in the public manifest by documented name.
import { widgetFamilyTheme } from './widget-family-fixture.mjs';

export const PUBLIC_TYPES = ['document-window', 'dialog', 'alert', 'movable-modal', 'movable-alert',
  'titled-utility-window', 'no-title-utility-window', 'side-floating-utility-window', 'popup-window'];
/** Equivalent names of each public type's shaded form (compositor-spec "Window type selection"). */
export const SHADED_NAMES = {
  'document-window': ['collapsed-document-window', 'wnd--14332'],
  'titled-utility-window': ['collapsed-titled-utility-window', 'collapsed-titled-utility', 'wnd--14300'],
  'no-title-utility-window': ['collapsed-no-title-utility-window', 'collapsed-no-title-utility', 'wnd--14284'],
  'side-floating-utility-window': ['collapsed-side-floating-utility-window', 'collapsed-side-utility', 'wnd--14292'],
};
const SHADED_KEYS = new Set(Object.values(SHADED_NAMES).flat());
export const isShadedKey = key => key.startsWith('collapsed') || SHADED_KEYS.has(key);
/** The scheme's shaded key for a public type, or undefined. */
export const shadedKey = (theme, type) => (SHADED_NAMES[type] ?? []).find(key => theme.source.manifest.windowTypes[key]);
export const ownsType = (theme, ...keys) => keys.some(key => theme.source.manifest.windowTypes[key]);
export const isBuiltIn = theme => Object.values(theme.source.manifest.windowTypes).some(type => type.model === 'corner-sprite');

/** Run `task` while the scheme has only the window types that `keep` accepts: a missing variant cannot be drawn. */
export async function withTypes(theme, keep, task) {
  const { manifest } = theme.source, all = manifest.windowTypes;
  manifest.windowTypes = Object.fromEntries(Object.entries(all).filter(([key]) => keep(key)));
  try { return await task(); } finally { manifest.windowTypes = all; }
}

/** Load every scheme once. Owned themes skip encoding each decoded image, which is most of the load time. */
export async function loadCorpus(api, slugs) {
  const corpus = [];
  for (const slug of slugs) corpus.push({ slug, theme: await api.loadOwnedTheme(slug === 'reference' ? '/authoring/schemes/scriptoscope' : `/themes/${slug}`) });
  return corpus;
}

const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
const samePixels = (a, b) => {
  if (a.width !== b.width || a.height !== b.height) return false;
  for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) return false;
  return true;
};

/** Everything a consumer can observe on a rendered root. `html` carries every attribute, class and
 * inline style: role and ARIA, body background, hidden and inert content, canvas sizes. */
export function snapshot(api, win) {
  const content = win.querySelector('.scriptoscope-content');
  return {
    geometry: api.getWindowGeometry(win),
    html: win.outerHTML,
    canvases: [...win.querySelectorAll('canvas')].map(canvas => ({ name: canvas.className, width: canvas.width, height: canvas.height, data: pixels(canvas) })),
    role: win.getAttribute('role'), label: win.getAttribute('aria-label'), background: content.style.background,
    content: { hidden: content.hidden, inert: content.inert, width: content.style.width, height: content.style.height },
  };
}
export const draw = async (api, theme, options) => snapshot(api, await api.renderWindow(theme, options));
export const chrome = snap => snap.canvases.find(canvas => canvas.name === 'scriptoscope-chrome');
export const painted = snap => !!chrome(snap)?.data.some((value, index) => index % 4 === 3 && value > 0);
export const sameChrome = (a, b) => samePixels(chrome(a), chrome(b));
/** Names of the observable parts that differ. Empty means the two calls returned equal elements. */
export function differences(a, b) {
  const out = [];
  if (JSON.stringify(a.geometry) !== JSON.stringify(b.geometry)) out.push('geometry');
  if (a.html !== b.html) out.push('html');
  if (a.canvases.length !== b.canvases.length) out.push('canvas count');
  else a.canvases.forEach((canvas, i) => { if (canvas.name !== b.canvases[i].name || !samePixels(canvas, b.canvases[i])) out.push(canvas.name); });
  return out;
}
export const sizes = snap => [snap.geometry.width, snap.geometry.height, snap.geometry.body.w, snap.geometry.body.h];

/** One managed window, already shaded, through the public API only. */
export async function drawManaged(api, theme, options) {
  const manager = new api.WindowManager();
  const host = await manager.add(theme, options, { onClose() {}, onZoom() {}, onCollapse() {} }, { collapsed: true });
  document.body.append(host);
  try {
    const win = host.shadowRoot.querySelector('.scriptoscope-window'), box = win.getBoundingClientRect();
    const buttons = [...host.shadowRoot.querySelectorAll('.scriptoscope-titlewidget')].map(button => {
      const r = button.getBoundingClientRect();
      return { role: ['close', 'zoom', 'collapse'].find(role => button.classList.contains(`scriptoscope-titlewidget-${role}`)),
        rect: { x: r.x - box.x, y: r.y - box.y, w: r.width, h: r.height } };
    });
    return { ...snapshot(api, win), buttons, collapsed: manager.describe(host).collapsed };
  } finally { manager.remove(host); host.remove(); }
}
/** Managed windows wire their own overlays into the root, so compare the shared parts. */
export function managedDifferences(managed, direct) {
  const out = [], byRole = list => JSON.stringify([...list].sort((a, b) => a.role.localeCompare(b.role)).map(({ role, rect }) => [role, rect.x, rect.y, rect.w, rect.h]));
  if (JSON.stringify(managed.geometry) !== JSON.stringify(direct.geometry)) out.push('geometry');
  if (!samePixels(chrome(managed), chrome(direct))) out.push('scriptoscope-chrome');
  if (byRole(managed.buttons) !== byRole(direct.geometry.widgets)) out.push('title buttons');
  for (const key of ['role', 'label', 'background']) if (managed[key] !== direct[key]) out.push(key);
  return out;
}

/** Synthetic scheme: each key has its own flat colour (active and inactive differ) and top inset,
 * so the drawn key can be read back from one chrome pixel. `art` lists the states a key has artwork for. */
export function flatTheme(keys, { art = {}, base, shade = 0 } = {}) {
  const theme = widgetFamilyTheme(keys, undefined, base), colours = new Map();
  keys.forEach((key, i) => {
    const type = theme.manifest.windowTypes[key];
    type.chrome = {};
    ['active', 'inactive'].forEach((state, s) => {
      if (art[key] && !art[key].includes(state)) return;
      const rgb = [40 + 20 * i, 60 + 80 * s, 200 - 90 * shade];
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = `rgb(${rgb})`; ctx.fillRect(0, 0, 64, 64);
      type.chrome[state] = canvas.toDataURL();
      colours.set(String(rgb), `${key}:${state}`);
    });
    if (!/side/.test(key)) type.parts['part-0'].rect[1] += 2 * i;
  });
  theme.colours = new Map([...(base?.colours ?? []), ...[...colours].map(([rgb, name]) => [rgb, `${shade ? 'base/' : ''}${name}`])]);
  return theme;
}
/** Which key and state the chrome was painted from, `css` for the CSS fallback. */
export function drawnFrom(theme, snap) {
  const canvas = chrome(snap);
  if (!canvas) return 'css';
  const at = 4 * (canvas.width + 1); // pixel (1, 1): frame corner, clear of the title widgets
  return theme.colours.get(String([...canvas.data.slice(at, at + 3)])) ?? `unknown ${[...canvas.data.slice(at, at + 4)]}`;
}
