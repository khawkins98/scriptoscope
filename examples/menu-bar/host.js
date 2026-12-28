import { loadOwnedTheme } from '@khawkins98/scriptoscope';
import { apply, faces } from './faces.js';

const bar = document.querySelector('nav');
const theme = document.querySelector('#theme');
const scale = document.querySelector('#scale');
const status = document.querySelector('[role=status]');
let revision = 0;

async function update() {
  const request = ++revision;
  const id = theme.value;
  let owned;
  try {
    status.textContent = 'Loading…';
    if (id) owned = await (id === 'reference'
      ? loadOwnedTheme('../../authoring/schemes/scriptoscope', { source: 'scheme.rsrc' })
      : loadOwnedTheme('../../themes/' + id, { source: 'scheme.sit' }));
    const parts = owned && await faces(owned);
    if (request !== revision) return;
    apply(bar, parts, scale.value);
    status.textContent = parts ? theme.selectedOptions[0].text + ' · experimental artwork'
      : id ? 'No matching face set · host appearance' : 'Host appearance';
  } catch {
    if (request !== revision) return;
    apply(bar, null);
    status.textContent = 'Load failed · host appearance';
  } finally {
    owned?.dispose();
  }
}
theme.onchange = scale.onchange = update;
update();

// Native disclosures and buttons own activation and Tab order.
function close(menu) {
  menu.open = false;
  menu.querySelector('summary').focus();
}
bar.onclick = event => {
  if (!event.target.matches('button')) return;
  document.querySelector('output').value = event.target.textContent;
  close(event.target.closest('details'));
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
