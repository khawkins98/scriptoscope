import { WindowManager, composeBevelButton } from '@khawkins98/scriptoscope';
import { readMenu } from './menu.js';
import { image, optional, patternTile } from './resources.js';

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

/** Everything the page shows from a scheme, as data. Each part falls back alone. */
export async function readDesktop(theme) {
  const host = { source: 'host', faces: {} };
  const none = { menu: { bar: host, menu: host, divider: { source: 'host' } }, icons: [], body: false };
  if (!theme) return none;
  const { patterns, bodyBackground } = theme.source.manifest;
  const wallpaper = Object.values(patterns ?? {}).find(p => p.sourcePpatId === 17);
  const [menu, icons, pattern, bevels] = await Promise.all([
    optional('Menu', () => readMenu(theme)),
    readIcons(theme),
    wallpaper && optional('Desktop pattern', () => patternTile(theme, wallpaper)),
    optional('Bevel buttons', () => readBevels(theme)),
  ]);
  return { menu: menu ?? none.menu, icons, pattern, bevels, body: !!bodyBackground?.pattern };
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

/** Put the Finder window on screen. Disposing also releases the theme it borrows. */
export async function mountFinder(theme, icons, { scale, width, onClose }) {
  const content = iconGrid(icons);
  if (!theme) return { host: content, reset() {}, dispose() {} };
  const manager = new WindowManager();
  try {
    const host = await manager.add(theme, { title: 'Finder', width, height: 192, scale },
      { onClose }, { contentEl: content });
    const reset = () => manager.setPosition(host, 28, 36);
    reset();
    return { host, reset, dispose() { manager.dispose(); theme.dispose(); } };
  } catch (error) {
    manager.dispose();
    throw error;
  }
}
