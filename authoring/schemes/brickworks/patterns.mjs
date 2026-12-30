// Brickworks body patterns, the desktop and the Finder colour records.
//
// Web runtime (docs/authoring-exotic-frames.md R21): document bodies tile the
// ppat named by cinf -9551's bgPatternId (else -9550's); utility, dialog,
// alert and modal bodies tile ppat 42. Classic Kaleidoscope uses -9551/-9550
// for Finder icon/list views, not ordinary window bodies (R22), so the
// baseplate body is web-only decoration.
//
// Plain on purpose (concept brief §1): live DOM text sits on it, and the
// ground behind the baseplate studs in the frame is this same colour, so the
// studs read as standing inside the box. #eeeeee is in the 8-bit system
// palette, so classic and web agree.
//
// The desktop (ppat 17) is a baseplate seen from above: a muted green plate
// with one stud per 16×16 tile, drawn only as a lit upper-left rim and a
// shaded lower-right rim, each one cube step off the plate, so it reads as
// texture behind icons and windows rather than as a grid.
import { Raster, encodePpat, addFinderColours } from '../../../tools/theme-author/index.js';
import { BODY, UTIL_BODY } from './palette.mjs';

export const BASEPLATE_PPAT = 128;

const plain = (fill, N = 8) => new Raster(N, N).fillRect(0, 0, N, N, fill);

// Desktop colours: exact 8-bit system palette entries, stored raw
// (gamma: false), like every first-party desktop.
const PLATE = { face: '#669966', rim: '#99cc99', shade: '#336633' };
const STUD = [
  '.lll.',
  'l...s',
  'l...s',
  'l...s',
  '.sss.',
];

/** 16×16 desktop tile: the plate with one stud, placed off-centre (it repeats every 16 px). */
function desktop() {
  const N = 16;
  return plain(PLATE.face, N).sprite(5, 5, STUD, { l: PLATE.rim, s: PLATE.shade });
}

export function build(add) {
  add('ppat', BASEPLATE_PPAT, encodePpat(plain(BODY)), 'Baseplate Body');
  add('ppat', 42, encodePpat(plain(UTIL_BODY)), 'Utility Pattern');
  add('ppat', 17, encodePpat(desktop(), { gamma: false }), 'Desktop Pattern');
  const ink = '#330000';
  addFinderColours(add, {
    desktop: ['#ffffff', ink],
    iconView: [BODY, ink, BASEPLATE_PPAT],
    listView: [BODY, ink, BASEPLATE_PPAT],
    sortColumn: ['#cccccc', ink],
    divider: ['#999999', ink],
  });
}
