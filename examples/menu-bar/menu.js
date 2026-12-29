// Read a scheme's menu artwork into plain data. This is the only file that knows
// menu resource IDs. It has no opinion about CSS, scale or legibility.
//
//   Menu    { bar: Group, menu: Group, divider: Divider }
//   Group   { source: 'artwork' | 'colors' | 'host', faces: { [role]: Face } }
//           bar has the roles bar, idle and selected. menu has menu and highlight.
//   Face    { fill, ink?, shadow?, pattern?: { url, width, height, pixels },
//             border?: { pixels, corner, tile } }
//   Divider { source: 'artwork', pixels, corner, middle: { x, width } }
//           { source: 'colors', rows: [upper, lower] } or { source: 'host' }
//
// Colors are [r, g, b]. Lengths are source pixels.
import { PixelBuffer } from '@khawkins98/scriptoscope';
import { optional, patternTile, pixels } from './resources.js';

// Older schemes keep palette samples under a clear mask, which canvas export
// can lose. Pass these IDs to the loader to get opaque companions.
export const opaqueCicnIds = [-12288, -12287, -12272];

const palettes = {
  [-12288]: { width: 20, height: 8, fill: [8, 1], ink: [8, 2], shadow: [8, 3], rows: [[8, 4], [8, 5]] },
  [-12287]: { width: 8, height: 4, fill: [1, 0], ink: [2, 1], shadow: [6, 3] },
  [-12272]: { width: 8, height: 4, fill: [1, 0], ink: [2, 1], shadow: [6, 3] },
};

async function readPalette(theme, element) {
  const layout = palettes[element?.sourceCicnId];
  if (!layout || element.width !== layout.width || element.height !== layout.height) return {};
  const art = await optional('Menu palette', () => pixels(theme, element, element.iconBlit?.unmaskedAsset));
  function sample([x, y]) {
    const rgba = art?.getPixel(x, y);
    // Transparent black isn't evidence of black ink.
    if (rgba?.[3] === 255) return rgba.slice(0, 3);
  }
  const fill = sample(layout.fill), ink = sample(layout.ink);
  const rows = layout.rows?.map(sample);
  return {
    face: fill && ink && { fill, ink, shadow: sample(layout.shadow) },
    rows: rows?.every(Boolean) ? rows : undefined,
  };
}

async function readFace(theme, element) {
  const samples = element?.colorSamples;
  const fill = samples?.background?.displayRgb;
  const face = { fill };
  // The bar itself carries no label, so it needs no ink.
  if (element?.sourceCicnId !== -12240) {
    face.ink = samples?.text?.displayRgb;
    if (samples?.embossDecision === 'present') face.shadow = samples.emboss?.displayRgb;
    if (!face.ink) return;
  }
  if (!fill) return;

  const { width, height, slice, bodyPattern } = element;
  const corner = slice?.corner;
  if (!Number.isInteger(corner) || corner <= 0 || width <= 2 * corner || height <= 2 * corner) return face;
  const source = bodyPattern && theme.source.manifest.patterns?.[bodyPattern];
  const [art, pattern] = await Promise.all([
    optional('Menu artwork', () => pixels(theme, element)),
    source && optional('Menu pattern', () => patternTile(theme, source)),
  ]);
  if (!art) return face;
  // The center holds color samples. Never stretch them across the text. Without
  // a usable pattern the sampled fill stands in, even if the scheme names another.
  const border = new PixelBuffer(width, height, art.data.slice());
  border.fillRect({ x: corner, y: corner, w: width - 2 * corner, h: height - 2 * corner }, ...fill, 255);
  return { ...face, pattern: pattern || undefined, border: { pixels: border, corner, tile: !!slice.tile } };
}

async function readDivider(theme, element, palette) {
  const corner = element?.slice?.corner;
  if (Number.isInteger(corner) && corner >= 0 && corner < element.width) {
    const art = await optional('Menu divider', () => pixels(theme, element));
    // The middle starts after the first end, even when the two ends overlap.
    // With nothing left to repeat, a tiled middle is empty.
    const repeat = Math.max(0, element.width - 2 * corner);
    if (art) return { source: 'artwork', pixels: art, corner,
      middle: { x: corner, width: element.slice.tile ? repeat : 1 } };
  }
  return palette.rows ? { source: 'colors', rows: palette.rows } : { source: 'host' };
}

function group(paired, older) {
  const faces = [paired, older].find(set => Object.values(set).every(Boolean));
  if (!faces) return { source: 'host', faces: {} };
  return { source: Object.values(faces).some(face => face.border) ? 'artwork' : 'colors', faces };
}

export async function readMenu(theme) {
  const elements = Object.values(theme.source.manifest.chromeElements);
  // Accept only one unambiguous resource per role.
  function unique(id) {
    const matches = elements.filter(e => e.sourceCicnId === id);
    if (matches.length === 1 && !matches[0].colorSamplesUnavailableReason) return matches[0];
  }
  function paired(id) {
    const element = unique(id);
    if (element?.sourceCinfId === id) return element;
  }
  const [[bar, idle, selected, menu, highlight], [normal, active, ordinary]] = await Promise.all([
    Promise.all([-12240, -12239, -12238, -12237, -12236].map(id => readFace(theme, paired(id)))),
    Promise.all(opaqueCicnIds.map(id => readPalette(theme, unique(id)))),
  ]);
  // A scheme without its own dropdown palette borrows the bar's.
  const dropdown = elements.some(e => e.sourceCicnId === -12272) ? ordinary : normal;
  return {
    bar: group({ bar, idle, selected },
      { bar: normal.face && { fill: normal.face.fill }, idle: normal.face, selected: active.face }),
    menu: group({ menu, highlight }, { menu: dropdown.face, highlight: active.face }),
    divider: await readDivider(theme, paired(-12235), normal),
  };
}
