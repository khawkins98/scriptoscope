// Bonn — an original first-party Kaleidoscope scheme, authored in code.
//
// Look: a window on the Rhine in blossom season, painted over the concept art
// (concept/concept.jpg). The Bonn skyline stands on an orange-sandstone title
// bar: the Romanesque Minster and the rococo Altes Rathaus either side of the
// red ribbon that carries the title (they stand over its code-6 end caps, so
// they move and drop with the title), and the Post Tower over the right corner.
// A cherry bough stands over the left corner; Beethoven appears in About.
// Thick sandstone ashlar piers run down both sides, and the Rhine
// runs along the bottom with one stone arch bridge centred on open water.
// Widgets are one family of 26px sandstone medallions: a cherry rosette (close), a
// shield inspired by the City of Bonn's arms (zoom) and a breaking wave
// (collapse), clickable on the web through the pressed strip (cicn -14330;
// classic utility windows read -14298). Light comes from the upper left; the
// outline is the concept's near-black. Extracted PNGs retain source-derived
// palettes; procedural surfaces use system-palette colours. See sprites/README.md
// for reproducible crops and masks. The shield is a simplified
// emblem inspired by the arms, not a heraldic reproduction (meta.json).
//
// Build:   npm run author -- authoring/schemes/bonn
// Guides:  docs/authoring-a-scheme.md, docs/authoring-exotic-frames.md
//
// Files:
//   frames.mjs      window types (frameLayout) and the frame painter
//   skyline.mjs     the landmarks, Beethoven, the cherry bough, the dialog/alert ornaments
//   widgets.mjs     close / zoom / collapse art and the pressed strip
//   controls.mjs    push buttons, default ring, checkboxes, radios
//   scrollbars.mjs  scroll bars, thumbs, ghosts, little arrows
//   patterns.mjs    white bodies, the Rhine desktop, Finder colours
//   families.mjs    sliders, tabs + panes, bevel buttons, popup pieces
//   progress.mjs    progress bar + barge, list headers, disclosure, grow boxes
//   menus.mjs       menu bar, pull-down and pop-up menus, the grabber
//   icon.mjs        the scheme's picker and about-box icon (the shield inspired by Bonn's arms)
//   finder-icons.mjs  folders and Trash for the control panel's Finder Icons option (classic, and the desktop example)
//   classic.mjs     control-panel extras (classic only): about box, arrow cursor, WindowShade sounds
//
// Not themed (falls back): popup / side-floating / no-title utility windows,
// text fields (CSS on the web).
import { assembleScheme } from '../../../tools/theme-author/index.js';
import { windowTypes, paintFrame } from './frames.mjs';
import { pressedStrip } from './widgets.mjs';
import * as controls from './controls.mjs';
import * as scrollbars from './scrollbars.mjs';
import * as patterns from './patterns.mjs';
import * as families from './families.mjs';
import * as progress from './progress.mjs';
import * as menus from './menus.mjs';
import * as icon from './icon.mjs';
import * as finderIcons from './finder-icons.mjs';
import * as classic from './classic.mjs';

export async function buildScheme() {
  return assembleScheme({
    name: 'Bonn', version: { major: 0, minor: 1 },
    windows: windowTypes(), paintFrame, pressedStrip,
    parts: { 'controls.mjs': controls, 'scrollbars.mjs': scrollbars, 'patterns.mjs': patterns, 'families.mjs': families, 'progress.mjs': progress, 'menus.mjs': menus, 'icon.mjs': icon, 'finder-icons.mjs': finderIcons, 'classic.mjs': classic },
  });
}
