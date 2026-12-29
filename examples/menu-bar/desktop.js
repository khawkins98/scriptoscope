import { WindowManager, composeBevelButton, bufferToCanvas } from '@khawkins98/scriptoscope';
import { imageFor, faces } from './faces.js';

// Conventional Finder roles, corroborated by labels across the collection.
// A scheme's picker icon isn't a substitute for one of these resources.
const folders = [
  [-3999, 'Folder'], [-3983, 'System Folder'], [-3976, 'Control Panels'],
  [-3973, 'Extensions'], [-3962, 'Control Strip Modules'], [-3993, 'Trash'],
];

async function icons(theme) {
  const list = theme?.source.inspector?.iconIndex ?? [];
  return Promise.all(folders.map(async ([id, label]) => {
    const item = document.createElement('figure');
    const caption = document.createElement('figcaption');
    caption.textContent = label;
    const icon = ['icl8', 'icl4', 'ics8', 'ics4'].map(type =>
      list.find(i => i.id === id && i.type === type && i.url)).find(Boolean);
    if (icon) {
      const image = await imageFor(theme, icon.url);
      item.append(image);
      item.title = [icon.name, icon.type, id].filter(Boolean).join(' · ');
    } else {
      item.append(document.createElement('span'));
      item.title = 'Host placeholder';
    }
    item.append(caption);
    return item;
  }));
}

// The strip is a host toolbar. Borrow actual bevel controls, never a
// folder icon or a title-bar stripe as supposed Control Strip artwork.
async function bevel(theme, pressed) {
  const pixels = await composeBevelButton(theme, { minWidth: 40, height: 26, pressed });
  return pixels && `url("${bufferToCanvas(pixels).toDataURL()}")`;
}

export async function prepareDesktop(theme, scale, close) {
  const manifest = theme?.source.manifest;
  const pattern = Object.values(manifest?.patterns ?? {}).find(p => p.sourcePpatId === 17);
  const [css, grid, tile, up, down] = await Promise.all([
    theme ? faces(theme, scale) : {}, icons(theme),
    pattern && imageFor(theme, pattern.asset),
    theme && bevel(theme, false), theme && bevel(theme, true),
  ]);
  if (tile) css.desktop = `url("${tile.src}") 0 0 / ${tile.width * scale}px ${tile.height * scale}px`;
  if (up && down) {
    css.module = up;
    css.pressed = down;
  }
  const content = document.createElement('div');
  content.className = 'icons';
  content.replaceChildren(...grid);
  const count = content.querySelectorAll('img').length;
  const manager = new WindowManager();
  let host;
  try {
    host = theme ? await manager.add(theme, { title: 'Finder', width: 374, height: 192, scale },
      { onClose: close }, { contentEl: content }) : content;
  } catch (error) {
    manager.dispose();
    throw error;
  }
  function reset() {
    if (theme) manager.setPosition(host, 28, 36);
  }
  reset();
  return {
    host, css, reset,
    count, body: !!manifest?.bodyBackground?.pattern,
    dispose() {
      manager.dispose();
      theme?.dispose();
    },
  };
}
