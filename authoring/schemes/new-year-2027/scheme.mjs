// Midnight 2027 — an original first-party Kaleidoscope scheme, authored in
// code, celebrating Happy New Year 2027.
//
// Look: the window is the night sky at the stroke of midnight. A gold and pink
// firework breaks out of a navy bar beside a burnished foil title plate; a
// solid gold "2027" stands on the right under a cyan burst; twinkles and
// confetti drift between them. A gold rule frames a plain white body, a clock
// at midnight sits in the corner, and the scroll thumb is a pocket watch.
//
// The ornaments are the concept's own pixels (concept/concept.jpg, recovered
// at its 3.74px grid by concept/extract-assets.mjs into sprites/), so the
// frame is drawn at the concept's scale. Everything that stretches or repeats
// is drawn in code. Sprites and the foil plate keep source-derived colours;
// other surfaces use system-palette colours (palette.mjs).
//
// Build:   npm run author -- authoring/schemes/new-year-2027 --sheet --palette
// Guides:  docs/authoring-a-scheme.md, docs/authoring-exotic-frames.md
//
// Files:
//   frames.mjs      window types and the frame painter (frameLayout recipes at its top)
//   sprites/        the concept's ornaments as 1× PNGs (sprites/README.md)
//   art.mjs         places the sprites; title-bar discs, stars, confetti, the icon
//   controls.mjs    push buttons, default ring, checkboxes, radios
//   scrollbars.mjs  scroll bars, pocket-watch thumbs, ghosts, little arrows
//   families.mjs    sliders (gold star markers), tabs + panes, bevel buttons, popups
//   progress.mjs    progress bar + confetti barber pole, list headers, disclosure, clock grow box
//   menus.mjs       menu bar and menus (classic only), the scheme icon
//   patterns.mjs    white bodies, the night-sky desktop, Finder colours, header cluts
//   finder-icons.mjs  folders and Trash for the control panel's Finder Icons option (classic, and the desktop example)
//   classic.mjs     control-panel extras (classic only): about box, arrow cursor, WindowShade sounds
import { assembleScheme, pressedStripFrom } from '../../../tools/theme-author/index.js';
import { windowTypes, paintFrame } from './frames.mjs';
import { disc } from './art.mjs';
import * as controls from './controls.mjs';
import * as scrollbars from './scrollbars.mjs';
import * as families from './families.mjs';
import * as progress from './progress.mjs';
import * as menus from './menus.mjs';
import * as patterns from './patterns.mjs';
import * as finderIcons from './finder-icons.mjs';
import * as classic from './classic.mjs';

/** The pressed strip: each piece is the widget's frame pixels with the pressed (inverted) disc on top. */
const pressedStrip = (strip, activeFrame) => pressedStripFrom({ strip, activeFrame, draw: (role, raster, box) => disc(raster, box, role, 'active', true) });

export async function buildScheme() {
  return assembleScheme({
    name: 'Midnight 2027', version: { major: 0, minor: 1 },
    windows: windowTypes(), paintFrame, pressedStrip,
    parts: { 'controls.mjs': controls, 'scrollbars.mjs': scrollbars, 'families.mjs': families, 'progress.mjs': progress, 'menus.mjs': menus, 'patterns.mjs': patterns, 'finder-icons.mjs': finderIcons, 'classic.mjs': classic },
  });
}
