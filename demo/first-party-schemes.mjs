// The showcase's "First-party schemes" strip: every folder in
// authoring/schemes/ that has a meta.json, so a new scheme appears here
// without being listed by hand. The reference scheme comes first, the rest by
// name.
const REFERENCE = 'scriptoscope';
const metas = import.meta.glob('../authoring/schemes/*/meta.json', { eager: true, import: 'default' });

export const FIRST_PARTY = Object.entries(metas)
  .map(([path, meta]) => ({ dir: path.split('/').at(-2), name: meta.name }))
  .sort((a, b) => (b.dir === REFERENCE) - (a.dir === REFERENCE) || a.name.localeCompare(b.name, 'en'))
  .map(({ dir, name }) => ({
    slug: `./authoring/schemes/${dir}`,
    name: dir === REFERENCE ? `${name} Native Theme` : name,
    author: 'Scriptoscope', year: 2026, source: 'scheme.rsrc',
  }));

/** The same schemes for the picker's icon loader: a small icon-only fork (tools/theme-author/picker-icon.js), not the whole scheme. */
export const FIRST_PARTY_ICONS = FIRST_PARTY.map((theme) => ({ ...theme, source: 'icon.rsrc' }));
