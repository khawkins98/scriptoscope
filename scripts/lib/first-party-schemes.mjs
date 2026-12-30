// The showcase's first-party scheme list, read from authoring/schemes/. The dev
// server, the demo build and copy-demo-assets.mjs share it, so the page never
// offers a scheme whose files are not served.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pickerIconFork } from '../../tools/theme-author/picker-icon.js';

const SCHEMES = resolve(import.meta.dirname, '../../authoring/schemes');
const VIRTUAL = 'virtual:first-party-schemes';

/**
 * Folders with a meta.json, a built scheme.rsrc and a picker icon. A folder
 * without a meta.json or scheme.rsrc is a scheme in progress and is skipped;
 * one with a broken file is skipped with a warning.
 * @returns {Array<{ dir: string, name: string, author?: string, year?: number }>}
 */
export function firstPartySchemes({ root = SCHEMES, warn = console.warn } = {}) {
  return readdirSync(root).sort().flatMap((dir) => {
    const meta = join(root, dir, 'meta.json'), fork = join(root, dir, 'scheme.rsrc');
    if (!existsSync(meta) || !existsSync(fork)) return [];
    try {
      const { name = dir, author } = JSON.parse(readFileSync(meta, 'utf8'));
      pickerIconFork(readFileSync(fork));
      return [{ dir, name, author: author?.name, year: author?.year }];
    } catch (err) {
      warn(`first-party schemes: skipping ${dir}: ${err.message}`);
      return [];
    }
  });
}

/** Vite plugin: `import schemes from 'virtual:first-party-schemes'`. The dev server follows new and removed schemes. */
export function firstPartySchemesPlugin() {
  const id = `\0${VIRTUAL}`;
  return {
    name: 'first-party-schemes',
    resolveId: (source) => (source === VIRTUAL ? id : undefined),
    load: (loaded) => (loaded === id ? `export default ${JSON.stringify(firstPartySchemes())}` : undefined),
    configureServer(server) {
      const listed = /[\\/]authoring[\\/]schemes[\\/][^\\/]+[\\/](?:meta\.json|scheme\.rsrc)$/;
      server.watcher.on('all', (_event, path) => {
        const module = listed.test(path) && server.moduleGraph.getModuleById(id);
        if (module) server.moduleGraph.invalidateModule(module);
      });
    },
  };
}
