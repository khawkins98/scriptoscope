// The part of a scheme that is the same for every scheme: version and flag
// records, an inactive/active frame pair per window type, the two pressed-widget
// strips, and one owner per resource id. Art stays in the scheme's folder.
import { encodeCicn } from './encode-cicn.js';
import { encodeWnd, encodeColr, encodeVers } from './encode-records.js';
import { stripLayout } from './frame-layout.js';

const DOCUMENT = -14336, UTILITY = -14304;

/**
 * A resource list whose `addFrom(file)` hands each family its own `add`.
 * A type/id pair belongs to one family; a clash names both owners.
 */
export function resourceCollector() {
  const resources = [], owner = new Map();
  const addFrom = (file) => (type, id, data, name) => {
    const key = `${type}:${id}`;
    if (owner.has(key)) throw new Error(`${type} ${id} is added by both ${owner.get(key)} and ${file}; each id belongs to one family`);
    owner.set(key, file);
    resources.push({ type, id, data, ...(name ? { name } : {}) });
  };
  return { resources, addFrom };
}

/**
 * Build a scheme's resource list. Resources keep the order they are added in,
 * so the serialized fork is stable.
 *
 * @param {object} spec
 * @param {string} spec.name               shown in the version record
 * @param {{ major: number, minor: number }} spec.version
 * @param {Array<{ id: number, name: string, layout: object }>} spec.windows  from the scheme's windowTypes()
 * @param {(type: object, state: 'active' | 'inactive') => import('./raster.js').Raster} spec.paintFrame
 * @param {(strip: object, activeFrame: import('./raster.js').Raster) => import('./raster.js').Raster} spec.pressedStrip
 * @param {Record<string, { build(add: Function): void }>} spec.parts  family modules, keyed by file name, in build order
 */
export function assembleScheme({ name, version, windows, paintFrame, pressedStrip, parts }) {
  const { resources, addFrom } = resourceCollector();
  const add = addFrom('scheme.mjs');
  const short = `${version.major}.${version.minor}`;
  add('vers', 1, encodeVers({ ...version, short, long: `${short} ${name} (Scriptoscope authoring)` }));
  add('Colr', 129, encodeColr());

  const active = new Map();
  for (const type of windows) {
    const frame = paintFrame(type, 'active');
    active.set(type.id, { frame, layout: type.layout });
    add('wnd#', type.id, encodeWnd(type.layout.wnd), type.name);
    add('cicn', type.id, encodeCicn(paintFrame(type, 'inactive')), `Inactive ${type.name}`);
    add('cicn', type.id + 1, encodeCicn(frame), `Active ${type.name}`);
  }

  // Pressed widgets (R24): close | zoom | collapse at the window's own rects.
  // The web reads -14330 for every window. Classic reads -14298 for utility
  // windows, at offsets summed from the utility's rects, so that strip is laid
  // out from the utility window and cut from its frame.
  const strip = (id) => {
    const window = active.get(id);
    if (!window) throw new Error(`assembleScheme: no window type ${id} to lay out its pressed widgets from`);
    return encodeCicn(pressedStrip(stripLayout(window.layout), window.frame));
  };
  add('cicn', -14330, strip(DOCUMENT), 'Pressed Widgets');
  add('cicn', -14298, strip(UTILITY), 'Pressed Utility Window Widgets');

  for (const [file, part] of Object.entries(parts)) part.build(addFrom(file));
  return { resources };
}
