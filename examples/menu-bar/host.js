import { loadOwnedTheme } from '@khawkins98/scriptoscope';
import { paletteIds } from './faces.js';
import { prepareDesktop } from './desktop.js';

const bar = document.querySelector('nav');
const theme = document.querySelector('#theme');
const scale = document.querySelector('#scale');
const pattern = document.querySelector('#pattern');
const workspace = document.querySelector('#workspace');
const status = document.querySelector('[role=status]');
const output = document.querySelector('output');
let revision = 0;
let desktop;

function describe(id, text) {
  document.getElementById(id).textContent = text;
}

function menuBarLabel(css) {
  return css.bar || css.idle || css.selected ? 'Artwork' : css['bar-tile'] ? 'Colors' : 'Host';
}

function report() {
  const { css, body, count } = desktop;
  describe('titles', menuBarLabel(css));
  describe('dropdown', css.menu || css.highlight ? 'Artwork' : css['menu-tile'] ? 'Colors' : 'Host');
  describe('separator', css['divider-ends'] ? 'Artwork' : css.divider ? 'Colors' : 'Host');
  describe('interior', body ? 'Pattern' : 'Plain');
  describe('wallpaper', !pattern.checked ? 'Off' : css.desktop ? 'Pattern 17' : 'Host');
  describe('icons', count + ' of 6');
  describe('bevel', css.module ? 'Scheme bevels' : 'Host');
  document.querySelector('footer [data-action=pattern]').setAttribute('aria-pressed', pattern.checked);
}

function hide() {
  workspace.style.visibility = 'hidden';
  document.querySelector('footer [data-action=show]').focus();
}

async function update() {
  const request = ++revision;
  const entry = catalog.find(item => item.slug === theme.value);
  const factor = Number(scale.value);
  let owned, candidate, failed = false;
  status.textContent = 'Loading…';
  try {
    if (entry) owned = await loadOwnedTheme(entry.path ?? '../../themes/' + entry.slug, {
      source: entry.source, extraIconBlitCicnIds: paletteIds,
    });
    if (request !== revision) return;
    candidate = await prepareDesktop(owned, factor, hide);
  } catch (error) {
    if (request !== revision) return;
    failed = true;
    console.error(error);
    candidate = await prepareDesktop(null, factor, hide);
  } finally {
    if (!candidate || failed) owned?.dispose();
  }
  if (request !== revision) return candidate.dispose();
  const previous = desktop;
  if (workspace.contains(document.activeElement)) theme.focus();
  desktop = candidate;
  const style = document.body.style;
  for (const role of Object.keys(previous?.css ?? {})) style.removeProperty('--' + role);
  for (const [role, value] of Object.entries(desktop.css)) style.setProperty('--' + role, value);
  style.setProperty('--scale', factor);
  workspace.replaceChildren(desktop.host);
  previous?.dispose();
  report();
  describe('credit', entry ? [entry.author, entry.year].filter(Boolean).join(' · ') : 'No scheme');
  const appearance = menuBarLabel(desktop.css);
  status.textContent = !entry ? 'Host appearance' : failed ? 'Load failed · host appearance'
    : entry.name + ' · ' + (appearance === 'Host' ? 'Host menu bar' : 'experimental ' + appearance.toLowerCase());
}

function command(action) {
  switch (action) {
    case 'show':
    case 'reset':
      workspace.style.visibility = '';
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
      update();
    }
  }
}

const catalog = [
  { slug: 'reference', name: 'Reference', author: 'Scriptoscope contributors',
    source: 'scheme.rsrc', path: '../../authoring/schemes/scriptoscope' },
  ...await (await fetch('../../demo/themes-manifest.json')).json(),
];
for (const item of catalog) theme.add(new Option(item.name, item.slug));
const requested = new URLSearchParams(location.search).get('theme');
theme.value = catalog.some(item => item.slug === requested) ? requested : 'reference';
theme.onchange = scale.onchange = update;
pattern.onchange = () => { if (desktop) report(); };
document.querySelector('footer').onclick = event => {
  if (event.target.dataset.action) command(event.target.dataset.action);
};
window.addEventListener('pagehide', event => {
  if (event.persisted) return;
  revision++;
  desktop?.dispose();
});
update();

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
bar.onkeydown = event => {
  const menu = event.target.closest('details');
  if (!menu || !['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  if (event.key === 'Escape') return close(menu);
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    const next = event.key === 'ArrowLeft' ? menu.previousElementSibling || bar.lastElementChild
      : menu.nextElementSibling || bar.firstElementChild;
    next.open = menu.open;
    next.querySelector('summary').focus();
  } else {
    menu.open = true;
    const buttons = [...menu.querySelectorAll('button')];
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
