import { WindowManager, composeBevelButton, composePopupButton, readMenuAppearance } from '@khawkins98/scriptoscope';
import { image, optional, pixels } from './resources.js';

// Conventional Finder roles, corroborated by labels across the collection.
// A scheme's picker icon isn't a substitute for one of these resources.
const folders = [
  [-3999, 'Folder'], [-3983, 'System Folder'], [-3976, 'Control Panels'],
  [-3973, 'Extensions'], [-3962, 'Control Strip Modules'], [-3993, 'Trash'],
];

function readIcons(theme) {
  const list = theme.source.inspector?.iconIndex ?? [];
  return Promise.all(folders.map(async ([id]) => {
    const icon = ['icl8', 'icl4', 'ics8', 'ics4'].map(type =>
      list.find(i => i.id === id && i.type === type && i.url)).find(Boolean);
    const img = icon && await optional('Finder icon ' + id, () => image(theme, icon.url));
    return img && { img, title: [icon.name, icon.type, id].filter(Boolean).join(' · ') };
  }));
}

// The strip is a host toolbar. Borrow actual bevel controls, never a
// folder icon or a title-bar stripe as supposed Control Strip artwork.
async function readBevels(theme) {
  const bevels = await Promise.all([false, true].map(pressed =>
    composeBevelButton(theme, { minWidth: 40, height: 26, pressed })));
  return bevels.every(Boolean) ? bevels : undefined;
}

async function readMenu(theme) {
  const menu = await readMenuAppearance(theme);
  for (const issue of menu.issues) console.warn('Part of the menu is unavailable.', issue);
  return menu;
}

// Closed faces for the page's own selects: resting, then held down.
async function readPopups(theme, popups) {
  const faces = await Promise.all(Object.entries(popups).map(async ([id, options]) =>
    [id, await Promise.all([false, true].map(pressed => composePopupButton(theme, { ...options, pressed })))]));
  return faces.every(([, pair]) => pair.every(Boolean)) ? Object.fromEntries(faces) : undefined;
}

/** Everything the page shows from a scheme, as data. Each part falls back alone. */
export async function readDesktop(theme, popups) {
  const host = { source: 'none' };
  const none = { menu: { bar: host, dropdown: host, divider: host }, icons: [], body: false };
  if (!theme) return none;
  const { patterns, bodyBackground } = theme.source.manifest;
  const wallpaper = Object.values(patterns ?? {}).find(p => p.sourcePpatId === 17);
  const [menu, icons, pattern, bevels, faces] = await Promise.all([
    optional('Menu', () => readMenu(theme)),
    readIcons(theme),
    wallpaper && optional('Desktop pattern', () => pixels(theme, wallpaper.asset)),
    optional('Bevel buttons', () => readBevels(theme)),
    optional('Pop-up buttons', () => readPopups(theme, popups)),
  ]);
  return { menu: menu ?? none.menu, icons, pattern, bevels, popups: faces, body: !!bodyBackground?.pattern };
}

function iconGrid(icons) {
  const grid = document.createElement('div');
  grid.className = 'icons';
  grid.append(...folders.map(([, label], i) => {
    const item = document.createElement('figure');
    const caption = document.createElement('figcaption');
    const name = document.createElement('span');
    name.textContent = label;
    caption.append(name);
    item.title = icons[i]?.title ?? 'Host placeholder';
    item.append(icons[i]?.img ?? document.createElement('span'), caption);
    return item;
  }));
  return grid;
}

const home = { x: 28, y: 36 };

/** Mount the Finder window in `room` CSS pixels of width. Frames differ, so its contents narrow to fit.
 *  `bottom` is the space it needs below the menu bar. Disposing also releases the theme it borrows. */
export async function mountFinder(theme, icons, { scale, room, onClose }) {
  const content = iconGrid(icons);
  if (!theme) return { host: content, reset() {}, bottom: 0, dispose() {} };
  const manager = new WindowManager();
  try {
    const [width, height] = [374, 192];
    const host = await manager.add(theme, { title: 'Finder', width, height, scale },
      { onClose }, { contentEl: content });
    const frame = manager.chromeExtent(host);
    // Three columns of icons need 200. A narrower page scrolls.
    const fitted = Math.max(200, Math.min(width, Math.floor(room / scale) - frame.x));
    if (fitted < width) await manager.setContentSize(host, fitted, height);
    const spare = room - (fitted + frame.x) * scale;
    const reset = () => manager.setPosition(host, Math.max(0, Math.min(home.x, spare / 2)), home.y);
    reset();
    return { host, reset, bottom: home.y + (height + frame.y) * scale, dispose() { manager.dispose(); theme.dispose(); } };
  } catch (error) {
    manager.dispose();
    throw error;
  }
}
