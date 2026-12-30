// Finder icons: the folders and Trash that classic Kaleidoscope's "Finder Icons"
// option swaps in. A scheme draws one folder and one Trash; this module owns the
// ids, names and the small emblem that tells the special folders apart.
//
// Ids and names: docs/spec/apple-primary-source.md (Icons.h) and the labels in the
// bundled schemes. These 17 are the ones at least 15 of the 18 bundled schemes theme.
import { Raster } from './raster.js';
import { encodeIconFamily } from './encode-icons.js';

/** [id, resource name, emblem key]. A null emblem is the plain folder. */
export const FINDER_FOLDERS = Object.freeze([
  [-3999, 'Generic Folder', null],
  [-3994, 'Private Folder', 'lock'],
  [-3983, 'System Folder', 'system'],
  [-3982, 'Apple Menu Items Folder', 'menu'],
  [-3981, 'Startup and Shutdown Items Folder', 'power'], // the Finder uses it for both
  [-3980, 'Owned Folder', 'key'],
  [-3979, 'Drop Folder', 'drop'],
  [-3978, 'Shared Folder', 'share'],
  [-3977, 'Mounted Folder', 'mounted'],
  [-3976, 'Control Panels Folder', 'panels'],
  [-3975, 'Print Monitor Folder', 'print'],
  [-3974, 'Preferences Folder', 'prefs'],
  [-3973, 'Extensions Folder', 'extensions'],
  [-3968, 'Fonts Folder', 'fonts'],
  [-3962, 'Control Strip Modules Folder', 'strip'],
]);
export const TRASH_EMPTY = -3993, TRASH_FULL = -3984;

// One colour each, so an emblem survives 16 colours and black and white.
// 11 px art for the 32×32 icon and 7 px art for the 16×16 one.
export const EMBLEMS = Object.freeze({
  lock: { 32: ['...###...', '..#...#..', '..#...#..', '#########', '#########', '####.####', '####.####', '#########', '#########'], 16: ['.###.', '.#.#.', '#####', '##.##', '#####'] },
  menu: { 32: ['##.######', '##.######', '.........', '##.######', '##.######', '.........', '##.######', '##.######'], 16: ['#.####', '......', '#.####', '......', '#.####'] },
  power: { 32: ['....#....', '.##.#.##.', '##..#..##', '#...#...#', '#...#...#', '#.......#', '##.....##', '.##...##.', '..#####..'], 16: ['..#..', '#.#.#', '#.#.#', '#...#', '.###.'] },
  key: { 32: ['.####......', '##..##.....', '#....######', '#....######', '##..##.#.#.', '.####..#.#.'], 16: ['.##....', '#..####', '#..#.#.', '.##....'] },
  drop: { 32: ['...###...', '...###...', '...###...', '#########', '.#######.', '..#####..', '...###...', '....#....', '#########'], 16: ['..#..', '..#..', '#####', '.###.', '..#..'] },
  share: { 32: ['...###...', '...###...', '...###...', '....#....', '#########', '#...#...#', '#...#...#', '###.#.###', '###...###'], 16: ['..#..', '..#..', '#####', '#...#', '#...#'] },
  mounted: { 32: ['..##...##..', '.####.####.', '.####.####.', '..##...##..', '.####.####.', '###########', '###########', '#####.#####'], 16: ['.#...#.', '###.###', '.#...#.', '###.###', '###.###'] },
  panels: { 32: ['.##......', '.##......', '#########', '.##......', '.........', '......##.', '#########', '......##.', '......##.'], 16: ['.#....', '######', '......', '....#.', '######'] },
  print: { 32: ['..#####..', '..#...#..', '..#...#..', '#########', '#########', '#######.#', '#########', '..#...#..', '..#####..'], 16: ['.###.', '#####', '#####', '.#.#.', '.###.'] },
  prefs: { 32: ['.........##', '........###', '.......###.', '##....###..', '###..###...', '.######....', '..####.....', '...##......'], 16: ['.....#', '....##', '#..##.', '####..', '.##...'] },
  extensions: { 32: ['...###...', '...###...', '########.', '########.', '#########', '#########', '#########', '########.', '###.####.', '###.####.'], 16: ['..#..', '####.', '#####', '####.', '#.##.'] },
  fonts: { 32: ['....#....', '...###...', '...###...', '..##.##..', '..##.##..', '.#######.', '.##...##.', '##.....##', '##.....##'], 16: ['..#..', '.#.#.', '.###.', '#...#', '#...#'] },
  strip: { 32: ['###########', '#..#..#..##', '#..#..#..##', '#..#..#..##', '###########'], 16: ['#######', '#.#.#.#', '#######'] },
});

/**
 * Add the folder and Trash families.
 *
 * @param {(type: string, id: number, data: Uint8Array, name?: string) => void} add
 * @param {object} art
 * @param {(size: 32 | 16) => Raster} art.folder  the plain folder, closed, seen from the front
 * @param {(size: 32 | 16, full: boolean) => Raster} art.trash
 * @param {(size: 32 | 16) => Raster} art.system  the scheme's own emblem for the System Folder, on a clear ground
 * @param {string} art.ink  emblem colour; must stand out from the folder's front in black and white too
 * @param {Record<16 | 32, [x: number, y: number]>} art.emblemAt  the emblem's centre on the folder's front
 */
export function addFinderIcons(add, { folder, trash, system, ink, emblemAt }) {
  const family = (id, name, draw) => {
    for (const r of encodeIconFamily(id, { large: draw(32), small: draw(16), name, dither4: false })) add(r.type, r.id, r.data, r.name);
  };
  for (const [id, name, key] of FINDER_FOLDERS) {
    family(id, name, (size) => {
      const icon = folder(size);
      if (!key) return icon;
      const emblem = key === 'system' ? system(size) : emblemRaster(EMBLEMS[key][size], ink);
      const [cx, cy] = emblemAt[size];
      return icon.blit(emblem, Math.round(cx - emblem.width / 2), Math.round(cy - emblem.height / 2));
    });
  }
  family(TRASH_EMPTY, 'Empty Trash', (size) => trash(size, false));
  family(TRASH_FULL, 'Full Trash', (size) => trash(size, true));
}

const emblemRaster = (rows, ink) => new Raster(rows[0].length, rows.length).sprite(0, 0, rows, { '#': ink });
