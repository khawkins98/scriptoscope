import { loadOwnedTheme } from '@khawkins98/scriptoscope';
import { appearanceCss } from './css.js';
import { mountFinder, readDesktop } from './desktop.js';
import { optional } from './resources.js';

const bar = document.querySelector('nav');
const theme = document.querySelector('#theme');
const scale = document.querySelector('#scale');
const pattern = document.querySelector('#pattern');
const workspace = document.querySelector('#workspace');
const status = document.querySelector('[role=status]');
const output = document.querySelector('output');
const examples = document.querySelector('aside a');
let revision = 0;
let chosen = false;
let desktop;

function describe(id, text) {
  document.getElementById(id).textContent = text;
}

const sourceLabels = { artwork: 'Artwork', colors: 'Colors', none: 'Host' };

function report() {
  const { menu, pattern: tile, icons, bevels, popups, body } = desktop.appearance;
  describe('titles', sourceLabels[menu.bar.source]);
  describe('dropdown', sourceLabels[menu.dropdown.source]);
  describe('separator', sourceLabels[menu.divider.source]);
  describe('popups', popups ? 'Artwork' : 'Host');
  describe('interior', body ? 'Pattern' : 'Plain');
  describe('wallpaper', !pattern.checked ? 'Off' : tile ? 'Pattern' : 'Host');
  describe('icons', icons.filter(Boolean).length + ' of 6');
  describe('bevel', bevels ? 'Scheme bevels' : 'Host');
}

function show(visible) {
  workspace.style.visibility = visible ? '' : 'hidden';
  // The menus own command state. Close and Reset need a window to act on.
  for (const button of bar.querySelectorAll('[data-action=hide], [data-action=reset]')) button.disabled = !visible;
}

function hide() {
  show(false);
  document.querySelector('footer [data-action=show]').focus();
}

// The scheme draws each closed select. The native control keeps its list, keys and name.
const selects = { theme, scale };
const choice = select => select.selectedOptions[0].text;
// The panel is never narrower than this beside the window, so one face fits both layouts.
const chooserWidth = 240;

/** Use the faces that show the current choice and fit the panel. A cropped one would lose its arrow. */
function dressSelects() {
  for (const [id, select] of Object.entries(selects)) {
    const [face] = desktop?.appearance.popups?.[id] ?? [];
    const fits = face && desktop.labels[id] === choice(select) && face.width <= select.parentElement.clientWidth;
    if (fits) select.dataset.face = desktop.labels[id];
    else delete select.dataset.face;
  }
}

/** Prepare everything for one scheme off screen. Takes ownership of the theme. */
async function prepare(owned) {
  const factor = Number(scale.value);
  const labels = Object.fromEntries(Object.entries(selects).map(([id, select]) => [id, choice(select)]));
  try {
    const appearance = await readDesktop(owned, {
      theme: { label: labels.theme, minWidth: chooserWidth }, scale: { label: labels.scale } });
    // Nothing may fail after the window mounts, or its manager would leak.
    const css = { ...appearanceCss(appearance, factor), scale: factor };
    return { ...await mountFinder(owned, appearance.icons, { scale: factor, room: workspace.clientWidth, onClose: hide }), appearance, css, labels };
  } catch (error) {
    owned?.dispose();
    throw error;
  }
}

async function update() {
  const request = ++revision;
  const entry = catalog.find(item => item.slug === theme.value);
  let candidate, failed = false;
  // A face shows one choice. Until its replacement is ready, the page's own select shows the new one.
  dressSelects();
  status.textContent = 'Loading…';
  try {
    candidate = await prepare(entry && await loadOwnedTheme('../../' + (entry.path ?? 'themes/' + entry.slug), { source: entry.source }));
  } catch (error) {
    if (request !== revision) return;
    failed = true;
    console.error(error);
    candidate = await prepare();
  }
  if (request !== revision) return candidate.dispose();
  const previous = desktop;
  if (workspace.contains(document.activeElement)) theme.focus();
  desktop = candidate;
  const style = document.body.style;
  for (const role of Object.keys(previous?.css ?? {})) style.removeProperty('--' + role);
  for (const [role, value] of Object.entries(desktop.css)) style.setProperty('--' + role, value);
  dressSelects();
  workspace.style.setProperty('--window-bottom', desktop.bottom + 'px');
  workspace.replaceChildren(desktop.host);
  previous?.dispose();
  report();
  const back = new URL(examples.href);
  if (entry) back.searchParams.set('theme', entry.path ?? entry.slug);
  else back.searchParams.delete('theme');
  examples.href = back;
  describe('credit', entry ? [entry.author, entry.year].filter(Boolean).join(' · ') : 'No scheme');
  const { source } = desktop.appearance.menu.bar;
  status.textContent = !entry ? 'Host appearance' : failed ? 'Load failed · host appearance'
    : entry.name + ' · ' + (source === 'none' ? 'Host menu bar' : 'experimental ' + source);
}

function command(action) {
  switch (action) {
    case 'show':
    case 'reset':
      show(true);
      workspace.scrollTo(0, 0);
      desktop?.reset();
      break;
    case 'hide': hide(); break;
    case 'pattern':
      pattern.click();
      break;
    case 'previous':
    case 'next': {
      const current = catalog.findIndex(item => item.slug === theme.value);
      const step = action === 'next' ? 1 : -1;
      const index = current < 0 && step < 0 ? 0 : current;
      theme.value = catalog[(index + step + catalog.length) % catalog.length].slug;
      theme.onchange();
    }
  }
}

// Native disclosures and buttons own activation and Tab order.
function close(menu) {
  menu.open = false;
  menu.querySelector('summary').focus();
}
bar.onclick = event => {
  const button = event.target.closest('button');
  if (!button) return;
  output.value = button.textContent;
  close(button.closest('details'));
  command(button.dataset.action);
};
// Hover moves focus, as in a classic menu. Touch has no hover to follow.
bar.onpointermove = event => {
  const button = event.target.closest('button:enabled');
  if (button && event.pointerType !== 'touch' && button !== document.activeElement) button.focus({ preventScroll: true });
};
// Clicking a rule or an unavailable command mustn't take focus from the menu.
bar.onmousedown = event => {
  if (event.target.closest('details div') && !event.target.closest('button:enabled')) event.preventDefault();
};
bar.onkeydown = event => {
  const menu = event.target.closest('details');
  if (!menu || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const next = event.key === 'ArrowLeft' ? menu.previousElementSibling || bar.lastElementChild
      : menu.nextElementSibling || bar.firstElementChild;
    next.open = menu.open;
    next.querySelector('summary').focus();
  } else {
    menu.open = true;
    const buttons = [...menu.querySelectorAll('button:enabled')];
    const index = buttons.indexOf(event.target);
    const down = event.key === 'ArrowDown';
    const start = index < 0 && !down ? 0 : index;
    buttons.at((start + (down ? 1 : -1)) % buttons.length).focus();
  }
};
function dismiss(event) {
  const menu = bar.querySelector('details[open]');
  if (menu && !menu.contains(event.target)) menu.open = false;
}
document.addEventListener('pointerdown', dismiss);
document.addEventListener('focusin', dismiss);
document.addEventListener('keydown', event => {
  const menu = bar.querySelector('details[open]');
  if (menu && event.key === 'Escape') close(menu);
});

// First-party schemes don't wait for the collection's catalog. The showcase links to them by folder.
const firstParty = './authoring/schemes/';
const catalog = [['Reference', 'scriptoscope', 'reference'], ['Bonn', 'bonn'], ['Brickworks', 'brickworks'],
  ['Castle', 'castle'], ['Midnight 2027', 'new-year-2027']].map(([name, folder, slug = folder]) =>
  ({ slug, name, author: 'Scriptoscope contributors', source: 'scheme.rsrc', path: firstParty + folder }));
theme.onchange = () => {
  chosen = true;
  return update();
};
scale.onchange = update;
pattern.onchange = () => {
  for (const button of document.querySelectorAll('[data-action=pattern]')) button.setAttribute('aria-pressed', pattern.checked);
  if (desktop) report();
};
document.querySelector('footer').onclick = event => {
  if (event.target.dataset.action) command(event.target.dataset.action);
};
window.addEventListener('resize', dressSelects);
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  revision++;
  desktop?.dispose();
});
for (const { name, slug } of catalog) theme.add(new Option(name, slug));
theme.value = 'reference';
update();
const collection = await optional('Scheme catalog', async () => {
  const response = await fetch('../../demo/themes-manifest.json');
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const list = await response.json();
  if (!Array.isArray(list)) throw new Error('not a list of schemes');
  return list;
}) ?? [];
catalog.push(...collection);
for (const { name, slug } of collection) theme.add(new Option(name, slug));
const requested = new URLSearchParams(location.search).get('theme');
// Honor a link to one scheme, unless the visitor has already chosen another.
const linked = catalog.find(item => requested && [item.slug, item.path].includes(requested));
if (!chosen && linked && linked.slug !== theme.value) {
  theme.value = linked.slug;
  update();
}
