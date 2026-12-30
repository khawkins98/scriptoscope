// The scheme's own icon on its own: a fork holding only the icon family a
// picker tile shows. The showcase's picker would otherwise download every
// scheme in full (hundreds of kilobytes each) to draw a row of 32px icons.
import { parseResourceFork } from '../theme-loader/resource-fork.js';
import { writeResourceFork } from './resource-fork-writer.js';

/** The custom icon id Kaleidoscope and the Finder read (docs/authoring-a-scheme.md §5). */
export const PICKER_ICON_ID = -16455;

/** The file name the dev server and the demo build serve next to each scheme.rsrc. */
export const PICKER_ICON_FILE = 'icon.rsrc';

/**
 * @param {Uint8Array} fork  a scheme's resource fork
 * @returns {Uint8Array} a resource fork with just its icon family
 */
export function pickerIconFork(fork) {
  const icons = parseResourceFork(fork).filter((r) => r.id === PICKER_ICON_ID);
  if (!icons.length) throw new Error(`no icon family ${PICKER_ICON_ID}; a scheme needs one to show in the picker`);
  return writeResourceFork(icons.map(({ type, id, name, data }) => ({ type, id, data, ...(name ? { name } : {}) })));
}
