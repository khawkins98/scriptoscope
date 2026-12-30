// Castle — an original first-party Kaleidoscope scheme, authored in code.
//
// Look: the window IS a stone keep. Two round corner towers with conical red
// roofs and pennants rise above a crenellated curtain wall; the wall is the
// title bar, and the title is a red banner with a gold fringe hung from it,
// between pole finials. Arrow slits spread evenly down the side walls, a
// plinth runs over a narrow moat along the bottom, and a portcullis in a
// stone arch sits in the lower-right corner. Widgets are three dressed-stone
// plates (shield, window, raised drawbridge), clickable on the web through
// the pressed strip (cicn -14330; -14298 for classic utility windows). Push
// buttons are oak planks bound with iron straps; the default ring is brass;
// the scroll thumb is a bound barrel; slider thumbs are shields; tabs are
// merlons; bodies are parchment.
//
// Light: one source, upper left, on everything: towers have a lit left column
// and a shaded right band, roofs a lit left half and a dark right third,
// blocks, merlons and plates a lit top/left and a shaded bottom/right.
// Palette: system-palette steps only (palette.mjs), so 8 bpp keeps it.
// Original art; no game or film artwork.
//
// Build:   npm run author -- authoring/schemes/castle --sheet --palette
// Guides:  docs/authoring-a-scheme.md, docs/authoring-exotic-frames.md
//
// Files:
//   frames.mjs      window types and the frame painter (frameLayout recipes at its top)
//   stone.mjs       wall / merlon / side / drum masonry tables
//   widgets.mjs     close / zoom / collapse art and the pressed strip
//   controls.mjs    push buttons, default ring, checkboxes, radios
//   scrollbars.mjs  scroll bars, barrel thumbs, ghosts, little arrows
//   families.mjs    sliders (shield thumbs), merlon tabs + panes, bevel buttons, popups
//   progress.mjs    progress bar + fringe barber pole, list headers, disclosure, portcullis grow box
//   menus.mjs       menu bar and menus (classic only), the scheme icon
//   patterns.mjs    parchment body (every window type), the sky desktop, Finder colours
//   finder-icons.mjs  folders and Trash for the control panel's Finder Icons option (classic, and the desktop example)
//   classic.mjs     control-panel extras (classic only): about box, arrow cursor, WindowShade sounds
import { assembleScheme } from '../../../tools/theme-author/index.js';
import { windowTypes, paintFrame } from './frames.mjs';
import { pressedStrip } from './widgets.mjs';
import * as controls from './controls.mjs';
import * as scrollbars from './scrollbars.mjs';
import * as families from './families.mjs';
import * as progress from './progress.mjs';
import * as menus from './menus.mjs';
import * as patterns from './patterns.mjs';
import * as finderIcons from './finder-icons.mjs';
import * as classic from './classic.mjs';

export async function buildScheme() {
  return assembleScheme({
    name: 'Castle', version: { major: 0, minor: 2 },
    windows: windowTypes(), paintFrame, pressedStrip,
    parts: { 'controls.mjs': controls, 'scrollbars.mjs': scrollbars, 'families.mjs': families, 'progress.mjs': progress, 'menus.mjs': menus, 'patterns.mjs': patterns, 'finder-icons.mjs': finderIcons, 'classic.mjs': classic },
  });
}
