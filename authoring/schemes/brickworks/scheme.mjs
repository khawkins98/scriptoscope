// Brickworks — an original first-party Kaleidoscope scheme, authored in code.
//
// Look: chunky toy construction bricks in bright primary plastic. Window
// frames are not rectangles: a row of round studs stands up along the top,
// document windows have raised corner bricks in a
// contrasting colour, the title sits on a smooth white tile, the walls are
// offset brick courses and the bottom is a studded green baseplate. Widgets
// are round 1×1 tiles. A generic building-toy motif: plain round studs, no
// brand names, logos or lettering.
//
// Build:   npm run author -- authoring/schemes/brickworks
// Guides:  docs/authoring-a-scheme.md, docs/authoring-exotic-frames.md
//
// Files:
//   palette.mjs     brick colours per state and per window type
//   frames.mjs      window types (frameLayout) and the frame painter
//   widgets.mjs     close / zoom / collapse tiles and the pressed strip
//   controls.mjs    push buttons, default ring, checkboxes, radios
//   scrollbars.mjs  scroll bars, thumbs, ghosts, little arrows
//   extras.mjs      progress bar, sliders, tabs, list headers, disclosure, grow box, bevel buttons, popups
//   patterns.mjs    baseplate document body, utility body, the baseplate desktop, Finder colours
//   icon.mjs        the scheme's picker icon (a red 2×2 brick)
//   menus.mjs       menu bar and menus (classic only): a yellow plate, red selections
//   finder-icons.mjs  folders and Trash for the control panel's Finder Icons option (classic, and the desktop example)
//   classic.mjs     control-panel extras (classic only): about box, arrow cursor, WindowShade sounds
import { assembleScheme } from '../../../tools/theme-author/index.js';
import { windowTypes, paintFrame } from './frames.mjs';
import { pressedStrip } from './widgets.mjs';
import * as controls from './controls.mjs';
import * as scrollbars from './scrollbars.mjs';
import * as extras from './extras.mjs';
import * as patterns from './patterns.mjs';
import * as icon from './icon.mjs';
import * as menus from './menus.mjs';
import * as finderIcons from './finder-icons.mjs';
import * as classic from './classic.mjs';

export async function buildScheme() {
  return assembleScheme({
    name: 'Brickworks', version: { major: 0, minor: 1 },
    windows: windowTypes(), paintFrame, pressedStrip,
    parts: { 'controls.mjs': controls, 'scrollbars.mjs': scrollbars, 'extras.mjs': extras, 'patterns.mjs': patterns, 'icon.mjs': icon, 'menus.mjs': menus, 'finder-icons.mjs': finderIcons, 'classic.mjs': classic },
  });
}
