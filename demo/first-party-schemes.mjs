// The showcase's "First-party schemes" strip: every finished scheme in
// authoring/schemes/ (scripts/lib/first-party-schemes.mjs), so a new one
// appears without being listed by hand. The reference scheme comes first, the
// rest by name.
import schemes from 'virtual:first-party-schemes';

const REFERENCE = 'scriptoscope';

export const FIRST_PARTY = [...schemes]
  .sort((a, b) => (b.dir === REFERENCE) - (a.dir === REFERENCE) || a.name.localeCompare(b.name, 'en'))
  .map(({ dir, name, author, year }) => ({
    slug: `./authoring/schemes/${dir}`,
    name: dir === REFERENCE ? `${name} Native Theme` : name,
    author, year, source: 'scheme.rsrc',
  }));

/** The same schemes for the picker's icon loader: a small icon-only fork (tools/theme-author/picker-icon.js), not the whole scheme. */
export const FIRST_PARTY_ICONS = FIRST_PARTY.map((theme) => ({ ...theme, source: 'icon.rsrc' }));
