// Control families: which resources each one needs, what they are called, and
// the cinf that tells the engine how to slice them. A scheme supplies the art
// (functions returning a Raster); these builders own the ids, names, states
// and slicing, so a rule is written down once and fixed once.
//
// How a piece is drawn decides how it may be painted. Anything the engine
// stretches from ONE source column or row, or fills with one sampled colour,
// must be flat along that axis. Pieces copied 1:1 (corners, caps, thumbs,
// glyphs) may carry detail. Each builder's comment says which is which.
//
// Every builder takes the family's `add(type, id, data, name)` first.
// `tier` is 'inactive' | 'normal' | 'pressed'; `state` is 'active' | 'inactive'.
import { Raster } from './raster.js';
import { encodeCicn } from './encode-cicn.js';
import { encodeCinf } from './encode-records.js';
import { encodePpat } from './encode-ppat.js';
import { barRaster, flipY, rolled, transpose } from './raster-ops.js';

const NONE = { x: 0, y: 0 };
const cinf = (fields) => encodeCinf({ tileSides: 0, patternAnchor: 0, bgPatternId: 0, embossPixel: NONE, ...fields });

/** Encode art whose size the slicing or the engine fixes; a wrong size would load and then draw the wrong pixels. */
const sized = (art, w, h, what) => {
  if (art.width !== w || art.height !== h) throw new Error(`${what}: art is ${art.width}×${art.height}, expected ${w}×${h}`);
  return encodeCicn(art);
};

// ── Push buttons and the default ring ──────────────────────────────────────
// docs/spec/engine/push-button.md. Corners copied 1:1, edge bands stretched
// (or tiled: tileSides), middle one colour at bgPixel. The ring is drawn 4px
// outside the face and after it, so everything inside its band is transparent.

/**
 * @param {{ face(tier): Raster, faceCinf(tier): object, ring(tier): Raster, ringCinf: object }} art
 *   `faceCinf` / `ringCinf` are encodeCinf fields; `ring` gets 'inactive' or 'normal'.
 */
export function addPushButtons(add, { face, faceCinf, ring, ringCinf }) {
  for (const [id, name, tier] of [[-10240, 'Inactive Push Button', 'inactive'], [-10239, 'Push Button', 'normal'], [-10238, 'Pressed Push Button', 'pressed']]) {
    add('cicn', id, encodeCicn(face(tier)), name);
    add('cinf', id, cinf(faceCinf(tier)), name);
  }
  for (const [id, name, tier] of [[-10232, 'Inactive Default Ring', 'inactive'], [-10231, 'Default Ring', 'normal']]) {
    add('cicn', id, encodeCicn(ring(tier)), name);
    add('cinf', id, cinf(ringCinf), name);
  }
}

// ── Checkboxes and radio buttons ───────────────────────────────────────────

/**
 * id = −9504 + 12·kind + 3·value + tier.
 * @param {(kind: 0|1, value: 0|1|2, tier: 0|1|2) => Raster} draw
 *   kind 0 checkbox, 1 radio · value 0 off, 1 on, 2 mixed · tier 0 disabled, 1 normal, 2 pressed
 */
export function addCheckables(add, draw) {
  const kinds = ['Checkbox', 'Radio Button'], values = ['Off', 'On', 'Mixed'], tiers = ['Disabled', 'Normal', 'Pressed'];
  for (let kind = 0; kind < 2; kind++) for (let value = 0; value < 3; value++) for (let tier = 0; tier < 3; tier++) {
    add('cicn', -9504 + 12 * kind + 3 * value + tier, encodeCicn(draw(kind, value, tier)), `${tiers[tier]} ${values[value]} ${kinds[kind]}`);
  }
}

// ── Scroll bars ────────────────────────────────────────────────────────────
// docs/spec/engine/scrollbar.md. One TRACK cicn per tier holds the arrows at
// both ends and a 3px track source whose middle is stretched, so the track may
// only vary ACROSS the bar. Every image is opaque; the pressed track's middle
// equals the normal one; thumbs are copied 1:1 with the track painted into
// their sides.

/**
 * Lay out track images from a scheme's own painters.
 * @param {{ paintTrack(b, cross, along, look?): void,
 *   paintArrow(b, cross, v0, depth, end: 'low'|'high', cap: boolean, dir: -1|1, look): void,
 *   inactive: object }} art  `inactive` is the look for the plain inactive track; its `line` draws the far hairline
 */
export function scrollTracks({ paintTrack, paintArrow, inactive }) {
  return {
    track(horizontal, t, look, double) {
      const d = t - 1, cells = double ? 2 : 1, mid = 3;
      const along = 2 * cells * d + mid;
      const b = barRaster(horizontal, t, along);
      paintTrack(b, t, along);
      // Single: up … down. Double-headed: up, down … up, down (§4.5).
      (double ? [-1, 1] : [-1]).forEach((dir, i) => paintArrow(b, t, i * d, d, 'low', false, dir, look));
      (double ? [-1, 1] : [1]).forEach((dir, i) => paintArrow(b, t, along - (cells - i) * d, d, 'high', i === cells - 1, dir, look));
      return b.r;
    },
    inactive(horizontal, t) {
      const along = 2 * (t - 1) + 3; // composite-sized, so a stray cell lookup finds plain track
      const b = barRaster(horizontal, t, along);
      paintTrack(b, t, along, inactive);
      b.fill(0, along - 1, t, 1, inactive.line);
      return b.r;
    },
  };
}

/**
 * @param {{ width?: number, smallWidth?: number,
 *   tracks: ReturnType<typeof scrollTracks>,
 *   thumb(horizontal: boolean, width: number, pressed: boolean, ghost?: boolean): Raster,
 *   littleArrows(look: 'inactive'|'normal'|'pressed', part?: 'up'|'down'): Raster }} art
 *   `track` looks are 'off' (nothing to scroll), 'normal' and 'pressed'
 */
export function addScrollbars(add, { width = 16, smallWidth = 11, tracks, thumb, littleArrows }) {
  for (const [label, horizontal, base] of [['Horizontal', true, -8288], ['Vertical', false, -8280]]) {
    for (const [size, t, off, dbl] of [['', width, 0, 4], ['Small ', smallWidth, 18, 22]]) {
      add('cicn', base + off, encodeCicn(tracks.inactive(horizontal, t)), `Inactive ${size}${label} Scroll Bar`);
      for (const [tier, look, what] of [[1, 'off', 'Nothing To Scroll'], [2, 'normal', ''], [3, 'pressed', 'Pressed']]) {
        const name = (pre) => `${what ? `${what} ` : ''}${size}${pre}${label} Scroll Bar`;
        add('cicn', base + off + tier, encodeCicn(tracks.track(horizontal, t, look, false)), name(''));
        add('cicn', base + dbl + tier, encodeCicn(tracks.track(horizontal, t, look, true)), name('Double-Headed '));
      }
    }
  }
  // A thumb covers the track across the bar, so its cross size is the bar's.
  const drawThumb = (horizontal, t, ...looks) => {
    const art = thumb(horizontal, t, ...looks), cross = horizontal ? art.height : art.width;
    if (cross !== t) throw new Error(`addScrollbars: a ${horizontal ? 'horizontal' : 'vertical'} thumb is ${cross}px across a ${t}px bar`);
    return encodeCicn(art);
  };
  // Thumbs (TH3/TH4) and their small forms (+1956, TH5).
  for (const [id, horizontal, pressed] of [[-10208, false, false], [-10207, false, true], [-10206, true, false], [-10205, true, true]]) {
    const label = `${pressed ? 'Pressed ' : ''}${horizontal ? 'Horizontal' : 'Vertical'} Thumb`;
    add('cicn', id, drawThumb(horizontal, width, pressed), label);
    add('cicn', id + 1956, drawThumb(horizontal, smallWidth, pressed), `Small ${label}`);
  }
  // Ghost thumbs: the drag outline (−8272 vertical, −8271 horizontal, +18 small).
  for (const [id, horizontal] of [[-8272, false], [-8271, true]]) {
    const label = `${horizontal ? 'Horizontal' : 'Vertical'} Ghost Thumb`;
    add('cicn', id, drawThumb(horizontal, width, false, true), label);
    add('cicn', id + 18, drawThumb(horizontal, smallWidth, false, true), `Small ${label}`);
  }
  add('cicn', -10048, encodeCicn(littleArrows('inactive')), 'Inactive Little Arrows');
  add('cicn', -10047, encodeCicn(littleArrows('normal')), 'Little Arrows');
  add('cicn', -10046, encodeCicn(littleArrows('pressed', 'up')), 'Pressed Up Little Arrow');
  add('cicn', -10045, encodeCicn(littleArrows('pressed', 'down')), 'Pressed Down Little Arrow');
}

// ── Sliders ────────────────────────────────────────────────────────────────
// docs/spec/engine/slider.md (CDEF 3), src/engine/tables/slider.ts.
//   base −10144 horizontal / −10128 vertical; gb = base + 6·group (0 points
//   down/right, 1 up/left, 2 non-directional). gb+0/1/2 track + cinf, gb+3
//   thumb strip, gb+4/5 tick (groups 0–1 only: for 2 those ids are other families).
// Track: caps of `cap` copied 1:1, ONE middle column stretched, so it may vary
// down its rows but never along it. Thumb: 4 cells stacked (inactive, normal,
// pressed, ghost), copied 1:1 and masked over the track; pixels outside both
// masks expose the body.

export const SLIDER_THUMB = { width: 15, cell: 16 };

/**
 * Draw everything horizontal and pointing down; the builder flips and transposes.
 * @param {{ cap: number, trackHeight: number, track(tier): Raster,
 *   thumb(kind: 'pointer'|'round', cell: 0|1|2|3): Raster, tick(tier: 'inactive'|'normal'): string }} art
 */
export function addSliders(add, { cap, trackHeight, track, thumb, tick }) {
  const { width, cell: H } = SLIDER_THUMB;
  const strip = (kind, flip) => {
    const out = new Raster(width, H * 4);
    // Flip each cell on its own, so the cell order is kept.
    for (let cell = 0; cell < 4; cell++) { const one = thumb(kind, cell); sized(one, width, H, `addSliders: ${kind} thumb cell ${cell}`); out.blit(flip ? flipY(one) : one, 0, cell * H); }
    return out;
  };
  const drawTrack = (tier) => {
    const art = track(tier);
    if (art.width <= 2 * cap || art.height !== trackHeight) throw new Error(`addSliders: the track is ${art.width}×${art.height}; it needs ${trackHeight} rows and a middle column between two ${cap}px caps`);
    return art;
  };
  const groups = [
    { g: 0, h: 'Down Pointing', v: 'Right Pointing', kind: 'pointer', flip: false },
    { g: 1, h: 'Up Pointing', v: 'Left Pointing', kind: 'pointer', flip: true },
    { g: 2, h: 'Non-Directional Horizontal', v: 'Non-Directional Vertical', kind: 'round', flip: false },
  ];
  for (const [base, axis] of [[-10144, 'h'], [-10128, 'v']]) {
    const orient = (r) => (axis === 'v' ? transpose(r) : r);
    for (const { g, kind, flip, [axis]: label } of groups) {
      const gb = base + 6 * g;
      [['inactive', 'Inactive '], ['normal', ''], ['pressed', 'Pressed ']].forEach(([tier, prefix], t) => {
        add('cicn', gb + t, encodeCicn(orient(drawTrack(tier))), `${prefix}${label} Slider Track`);
        add('cinf', gb + t, cinf({ cornerSize: cap, sideThickness: trackHeight }), `${prefix}${label} Slider Track`);
      });
      add('cicn', gb + 3, encodeCicn(orient(strip(kind, flip))), `${label} Slider Thumbs`);
      if (g === 2) continue;
      for (const [tier, prefix, off] of [['inactive', 'Inactive ', 4], ['normal', '', 5]]) {
        add('cicn', gb + off, encodeCicn(orient(new Raster(1, 4).fillRect(0, 0, 1, 4, tick(tier)))), `${prefix}${label} Slider Tick`);
      }
    }
  }
}

// ── Tabs and tab panes ─────────────────────────────────────────────────────
// docs/spec/engine/tab.md (CDEF 8): small (SSF) −9976 + state, large (LSF)
// −9984 + state; state 0 disabled, 1 normal, 2 pressed, +3 when selected.
// The left and right c columns are copied 1:1 at full height; the top and
// bottom s rows repeat ONE middle column; the centre is one colour at bgPixel.
// The web picks a black or white label by the face's luminance.

/** c corner columns, s band rows, tab heights; `bgY` moves the face sample off row s. */
export const TAB_SIZES = [
  { base: -9976, c: 6, s: 6, rear: 21, front: 22, name: 'SSF' },
  { base: -9984, c: 7, s: 7, rear: 23, front: 24, name: 'LSF' },
];

/**
 * @param {{ sizes?: typeof TAB_SIZES, face(size, tier, front: boolean): { art: Raster, text: {x, y} },
 *   pane(state): Raster }} art  tab and pane art; tier 'inactive' is the disabled tab.
 *   Panes are 13×13 (classic only: the web draws panels with CSS) with the label colour at
 *   (6,6) and the fill at (4,4). Sampling both from one pixel makes the pane's labels vanish.
 */
export function addTabs(add, { sizes = TAB_SIZES, face, pane }) {
  for (const size of sizes) {
    for (const front of [false, true]) {
      [['inactive', 'Disabled '], ['normal', ''], ['pressed', 'Pressed ']].forEach(([tier, tag], state) => {
        const id = size.base + state + (front ? 3 : 0);
        const { art, text } = face(size, tier, front);
        const name = `${size.name} ${tag}${front ? 'Front' : 'Rear'} Tab`;
        add('cicn', id, sized(art, art.width, front ? size.front : size.rear, `addTabs: ${name}`), name);
        add('cinf', id, cinf({ cornerSize: size.c, sideThickness: size.s, bgPixel: { x: size.c, y: size.bgY ?? size.s }, textPixel: text }), name);
      });
    }
    for (const [off, state, tag] of [[6, 'inactive', 'Inactive'], [7, 'active', 'Active']]) {
      const name = `${size.name} ${tag} Tab Pane`;
      add('cicn', size.base + off, sized(pane(state), 13, 13, `addTabs: ${name}`), name);
      add('cinf', size.base + off, cinf({ cornerSize: 4, sideThickness: 4, bgPixel: { x: 4, y: 4 }, textPixel: { x: 6, y: 6 } }), name);
    }
  }
}

// ── Bevel buttons ──────────────────────────────────────────────────────────
// src/controls.ts composeBevelButton: id = −(base + value + state), value 0 on
// / 3 off, state 0 pressed / 1 normal / 2 disabled. Sliced like push buttons
// (docs/spec/engine/bevel.md BV01). "Small" is the corpus "small button bar".

export const BEVEL_SIZES = [
  { base: 10171, size: 16, corner: 5, name: 'Small' },
  { base: 10162, size: 20, corner: 5, name: 'Normal' },
  { base: 10153, size: 24, corner: 6, name: 'Large' },
];

/**
 * @param {{ side: number, tileSides?: number, face(size: number, on: boolean, tier): { art: Raster, text: {x, y} } }} art
 *   `side` is the edge band's thickness; the middle is filled with the colour at the centre
 */
export function addBevelButtons(add, { side, tileSides = 0, face }) {
  for (const { base, size, corner, name: label } of BEVEL_SIZES) {
    const mid = Math.floor(size / 2);
    for (const [value, on] of [[0, true], [3, false]]) {
      [['pressed', ' Pressed'], ['normal', ''], ['inactive', ' Disabled']].forEach(([tier, tag], state) => {
        const id = -(base + value + state), name = `${label} Bevel Button ${on ? 'On' : 'Off'}${tag}`;
        const { art, text } = face(size, on, tier);
        add('cicn', id, sized(art, size, size, `addBevelButtons: ${name}`), name);
        add('cinf', id, cinf({ cornerSize: corner, sideThickness: side, tileSides, bgPixel: { x: mid, y: mid }, textPixel: text }), name);
      });
    }
  }
}

// ── Popup menu buttons ─────────────────────────────────────────────────────
// Ids and geometry follow 1984, the corpus scheme whose popup resources are
// cleanly named (docs/archive/popup-menu-controls.md, docs/spec/kdef231-reference.md
// §2.4). The text section is open on the right and the arrow section open on
// the left, so the two butt together. docs/spec/engine/popup-button.md has the
// layout measured in 2.3.1. composePopupButton draws all but the arrow-only
// pieces and small glyphs; a promoted <select> keeps the push-button face.

/**
 * @param {{ piece(part: 'text'|'arrow'|'both', width: 14|16, tier): Raster, glyph(width, height, tier): Raster }} art
 *   Pieces are 16 rows with the plate on rows 2–13. A hidden label colour goes at
 *   (0,8) on 'text' and (width − 1, 8) on 'arrow'.
 */
export function addPopupButtons(add, { piece, glyph }) {
  const tiers = [['inactive', 'Disabled'], ['normal', 'Normal'], ['pressed', 'Pressed']];
  const slice = (sideThickness, bgPixel, textPixel) => cinf({ cornerSize: 6, sideThickness, bgPixel, textPixel });
  tiers.forEach(([tier, tag], i) => {
    add('cicn', -8208 + i, sized(piece('text', 14, tier), 14, 16, 'addPopupButtons: text piece'), `${tag} Popup Button Text`);
    add('cinf', -8208 + i, slice(4, { x: 7, y: 8 }, { x: 0, y: 8 }), `${tag} Popup Button Text`);
    add('cicn', -8205 + i, sized(piece('arrow', 14, tier), 14, 16, 'addPopupButtons: arrow piece'), `${tag} Popup Button Arrow`);
    add('cinf', -8205 + i, slice(6, { x: 5, y: 8 }, { x: 13, y: 8 }), `${tag} Popup Button Arrow`);
    add('cicn', -8202 + i, sized(piece('both', 16, tier), 16, 16, 'addPopupButtons: both piece'), `${tag} Arrow Only Popup`);
    add('cinf', -8202 + i, slice(6, { x: 8, y: 8 }, NONE), `${tag} Arrow Only Popup`);
  });
  tiers.forEach(([tier], i) => {
    const tag = ['Inactive', 'Active', 'Pressed'][i];
    add('cicn', -8199 + i, sized(glyph(11, 12, tier), 11, 12, 'addPopupButtons: large glyph'), `${tag} Large Popup Arrow Glyph`);
    add('cicn', -8196 + i, sized(glyph(9, 10, tier), 9, 10, 'addPopupButtons: small glyph'), `${tag} Small Popup Arrow Glyph`);
  });
}

// ── Menus ──────────────────────────────────────────────────────────────────
// Ids from the corpus author labels (docs/spec/corpus-corroborated-ids.md).
// Menu faces are cinf faces: corners copied 1:1, the edge bands repeat ONE
// middle column/row, the middle is one colour. So nothing can tile along the
// bar. Draw each face at 2c × 2c, then openFace + sampleFace (raster-ops.js).

export const MENU_BAR_HEIGHT = 20;
const DIVIDER_CORNER = 6;

/** The cinf for an opened face: fill sampled at (c, c), text one pixel to its right. */
const faceCinf = (c, s) => cinf({ cornerSize: c, sideThickness: s, bgPixel: { x: c, y: c }, textPixel: { x: c + 1, y: c } });

/**
 * @param {{ bar: Raster, barSelected: Raster, background(solo: boolean): Raster, selected: Raster, divider: Raster,
 *   grabber(pressed: boolean): Raster, menuCorner?: number, menuSide: number, itemCorner: number }} art
 *   A pull-down hangs square from the bar; a solo (pop-up) menu stands alone. The divider is 14 × 2.
 */
export function addMenus(add, { bar, barSelected, background, selected, divider, grabber, menuCorner = 4, menuSide, itemCorner }) {
  const barC = MENU_BAR_HEIGHT / 2;
  const face = (id, art, c, s, name) => { add('cicn', id, encodeCicn(art), name); add('cinf', id, faceCinf(c, s), name); };
  const line = (id, name) => {
    add('cicn', id, sized(divider, 2 * DIVIDER_CORNER + 2, 2, 'addMenus: divider'), name);
    add('cinf', id, cinf({ cornerSize: DIVIDER_CORNER, sideThickness: 1, bgPixel: NONE, textPixel: NONE }), name);
  };
  face(-12240, bar, barC, barC, 'Menu Bar Background');
  face(-12239, bar, barC, barC, 'Menu Bar Item');
  face(-12238, barSelected, barC, barC, 'Selected Menu Bar Item');
  face(-12237, background(false), menuCorner, menuSide, 'Pull Down Menu Background');
  face(-12236, selected, itemCorner, itemCorner, 'Selected Menu Item');
  line(-12235, 'Divider Line');
  face(-12234, background(true), menuCorner, menuSide, 'Solo Menu Background');
  face(-12233, selected, itemCorner, itemCorner, 'Selected Solo Menu Item');
  line(-12232, 'Solo Menu Divider Line');
  add('cicn', -12231, encodeCicn(grabber(false)), 'Application Menu Grabber');
  add('cicn', -12230, encodeCicn(grabber(true)), 'Pressed Application Menu Grabber');
}

// ── Progress bars ──────────────────────────────────────────────────────────
// docs/spec/engine/progress.md (CDEF 5). The frame is a 9-slice with no body.
// Fill and track are 3-slices drawn into the frame inset by `corner`: caps
// copied 1:1, and the middle either ONE stretched column or, with `tileFill`,
// the whole middle repeated (SLICE6/7). Indeterminate: ppat base + phase, 8
// steps, phased at the inner rect's top-left.

/**
 * @param {{ corner: number, fillCap: number, tileFill?: boolean, frame(state): Raster, fill(state): Raster,
 *   track(state): Raster, indeterminate(state): Raster }} art
 *   `indeterminate` is step 0; each step rolls it width/8 px right, so step 7 → 0 is the same move
 */
export function addProgress(add, { corner, fillCap, tileFill = false, frame, fill, track, indeterminate }) {
  const slice = (cap, tile = false) => encodeCinf({ cornerSize: cap, sideThickness: 0, tileSides: tile ? 1 : 0, patternAnchor: 0 });
  for (const [state, base, label] of [['active', -10080, ''], ['inactive', -10077, 'Inactive ']]) {
    add('cicn', base, encodeCicn(frame(state)), `${label}Progress Indicator Frame`);
    add('cinf', base, encodeCinf({ cornerSize: corner, sideThickness: corner, tileSides: 1 }), `${label}Progress Indicator Frame`);
    add('cicn', base + 1, encodeCicn(fill(state)), `${label}Full Progress Indicator Section`);
    add('cinf', base + 1, slice(fillCap, tileFill), `${label}Progress Indicator Fill`);
    add('cicn', base + 2, encodeCicn(track(state)), `${label}Progress Indicator Track`);
    add('cinf', base + 2, slice(1), `${label}Progress Indicator Track`);
  }
  const steps = 8;
  for (const [state, base, label] of [['active', -10080, ''], ['inactive', -10072, 'Inactive ']]) {
    const step0 = indeterminate(state);
    for (let k = 0; k < steps; k++) add('ppat', base + k, encodePpat(rolled(step0, (k * step0.width) / steps)), `${label}Indeterminate Progress Step ${k + 1}`);
  }
}

// ── Finder pieces ──────────────────────────────────────────────────────────

/**
 * List headers (docs/spec/engine/header.md): 12×12, a 9-slice with 2px corners and bands.
 * The body is erased with the colour at (3,3); the text colour sits at (5,5).
 * @param {(state) => Raster} draw
 */
export function addListHeaders(add, draw) {
  for (const [id, state, name, cinfName] of [[-9568, 'inactive', 'Inactive Finder Header', 'Inactive Header'], [-9567, 'active', 'Finder Header', 'Active Header']]) {
    add('cicn', id, sized(draw(state), 12, 12, 'addListHeaders'), name);
    add('cinf', id, encodeCinf({ cornerSize: 2, sideThickness: 2, tileSides: 0, patternAnchor: 0, bgPatternId: 0, bgPixel: { x: 3, y: 3 }, textPixel: { x: 5, y: 5 } }), cinfName);
  }
}

/**
 * Disclosure triangles, 12×12, with the three frames that turn between right and down.
 * The runtime looks these ids up first and falls back to the names (src/controls.ts composeDisclosure).
 * @param {(angle: number, tier) => Raster} draw  0° points right, 90° down
 */
export function addDisclosures(add, draw) {
  const triangle = (angle, tier) => sized(draw(angle, tier), 12, 12, 'addDisclosures');
  for (const [base, angle, name, frames, verb] of [
    [-10112, 0, 'Right Pointing Disclosure Triangle', [22.5, 45, 67.5], 'Opening'],
    [-10104, 90, 'Down Pointing Disclosure Triangle', [67.5, 45, 22.5], 'Closing'],
  ]) {
    add('cicn', base, triangle(angle, 'inactive'), `Inactive ${name}`);
    add('cicn', base + 1, triangle(angle, 'normal'), name);
    add('cicn', base + 2, triangle(angle, 'pressed'), `Pressed ${name}`);
    frames.forEach((a, i) => add('cicn', base + 3 + i, triangle(a, 'normal'), `Disclosure Triangle ${verb} Frame ${['One', 'Two', 'Three'][i]}`));
  }
}

/** Grow boxes, 16×16: classic draws them in the content corner of document and movable modal windows. */
export function addGrowBoxes(add, draw) {
  for (const [id, state, name] of [[-14334, 'inactive', 'Inactive Grow Box'], [-14333, 'active', 'Active Grow Box'],
    [-14310, 'inactive', 'Inactive Movable Modal Grow Box'], [-14309, 'active', 'Active Movable Modal Grow Box']]) add('cicn', id, sized(draw(state), 16, 16, `addGrowBoxes: ${name}`), name);
}

/**
 * Finder Colors: 8×8 swatches with the fill at (3,3) and the text at (1,1).
 * These alone do not enable the control panel's option on 7.5.5.
 * @param {Record<'desktop'|'iconView'|'listView'|'sortColumn'|'divider', [fill: string, text: string, ppat?: number]>} colours
 */
export function addFinderColours(add, colours) {
  for (const [id, key, name] of [[-9552, 'desktop', 'Desktop Text Color And Background'], [-9551, 'iconView', 'Icon View Background'],
    [-9550, 'listView', 'List View Background'], [-9549, 'sortColumn', 'List View Sort Color'], [-9548, 'divider', 'List View Divider Line']]) {
    const [fill, text, ppat = 0] = colours[key];
    add('cicn', id, encodeCicn(new Raster(8, 8).fillRect(0, 0, 8, 8, fill).set(1, 1, text)), name);
    add('cinf', id, cinf({ cornerSize: 0, sideThickness: 0, bgPatternId: ppat, bgPixel: { x: 3, y: 3 }, textPixel: { x: 1, y: 1 } }), name);
  }
}
