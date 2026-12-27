import { loadOwnedTheme } from '@khawkins98/scriptoscope';
import { getWindowGeometry, renderWindow } from '@khawkins98/scriptoscope/renderer';

const host = document.querySelector('#note');
const root = host.attachShadow({ mode: 'open' });
root.append(document.createElement('slot')); // Native fallback while loading.
const form = document.querySelector('form');
const closeButton = document.querySelector('#close');
const shade = document.querySelector('#shade');
const status = document.querySelector('[role=status]');
const scheme = location.search.slice(1);
const loading = ['1984', 'platinum-8'].includes(scheme)
  ? loadOwnedTheme('../../themes/' + scheme, { source: 'scheme.sit' })
  : loadOwnedTheme('../../authoring/schemes/scriptoscope', { source: 'scheme.rsrc' });

let generation = 0;
let pending = 0;
let closed = false;
let theme;
let committed = { inactive: false, narrow: false, double: false };
let requestedShade = false;

async function paint() {
  const request = ++generation;
  const { inactive, narrow, double } = form.elements;
  const settings = { inactive: inactive.checked, narrow: narrow.checked, double: double.checked };
  const collapsed = requestedShade;
  const options = {
    windowType: collapsed ? 'collapsed-document-window' : 'document-window',
    title: 'Note', state: inactive.checked ? 'inactive' : 'active',
    width: narrow.checked ? 190 : 380, height: 174,
    scale: double.checked ? 2 : 1, collapsed,
  };
  pending++;
  try {
    theme = await loading;
    if (request !== generation) return;
    // Never lend the mounted canvas to an uncommitted paint.
    const frame = await renderWindow(theme, options);
    if (request !== generation) return;
    const geometry = getWindowGeometry(frame);
    const close = !settings.inactive && geometry.widgets.find(widget => widget.role === 'close')?.rect;
    if (collapsed && host.contains(document.activeElement)) shade.focus();
    host.inert = collapsed;
    root.replaceChildren(frame);
    // Keep the native button and its focus, even if a scheme omits Close.
    closeButton.classList.toggle('overlay', !!close);
    closeButton.textContent = close ? '' : 'Close';
    closeButton.style.cssText = close
      ? `left:${close.x}px; top:${close.y}px; width:${close.w}px; height:${close.h}px`
      : '';
    committed = settings;
    shade.textContent = collapsed ? 'Restore' : 'Shade';
    shade.setAttribute('aria-expanded', String(!collapsed));
    status.textContent = '';
  } catch (error) {
    if (request !== generation) return;
    requestedShade = host.inert;
    for (const [name, checked] of Object.entries(committed)) {
      form.elements[name].checked = checked;
      form.elements[name].disabled = !theme;
    }
    shade.disabled = !theme;
    console.error(error);
    status.textContent = theme ? 'Paint failed. Previous view retained.' : 'Theme unavailable. Using native HTML.';
  } finally {
    pending--;
    if (closed && !pending) theme?.dispose();
  }
}

form.onchange = () => paint();
shade.onclick = () => {
  requestedShade = !requestedShade;
  return paint();
};
closeButton.onclick = () => {
  closed = true;
  generation++;
  root.replaceChildren();
  document.querySelector('#window').remove();
  form.remove();
  if (!pending) theme?.dispose();
  status.textContent = 'Note closed.';
  document.querySelector('nav a').focus();
};
paint();
