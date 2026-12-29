import { PixelBuffer, bufferToCanvas, loadCicnBuffer, themeImageUrl } from '@khawkins98/scriptoscope';

export const paletteIds = [-12288, -12287, -12272];

export async function imageFor(theme, ref) {
  const img = new Image();
  img.alt = '';
  img.src = await themeImageUrl(theme, ref);
  await img.decode();
  return img;
}

async function raster(theme, element, ref = element.asset) {
  try {
    const pixels = await loadCicnBuffer(await themeImageUrl(theme, ref));
    if (pixels.width === element.width && pixels.height === element.height) return pixels;
  } catch {
    // An unavailable menu image needn't disable the rest of the desktop.
  }
}

async function palette(theme, element) {
  if (!element) return {};
  const bar = element.sourceCicnId === -12288;
  if (element.width !== (bar ? 20 : 8) || element.height !== (bar ? 8 : 4)) return {};
  const pixels = await raster(theme, element, element.iconBlit?.unmaskedAsset);
  function sample(x, y) {
    const rgba = pixels?.getPixel(x, y);
    if (rgba?.[3] === 255) return rgba.slice(0, 3);
  }
  const [fill, ink, shadow] = bar
    ? [sample(8, 1), sample(8, 2), sample(8, 3)]
    : [sample(1, 0), sample(2, 1), sample(6, 3)];
  return {
    face: fill && ink && { fill, ink, shadow },
    upper: bar && sample(8, 4), lower: bar && sample(8, 5),
  };
}

async function pairedFace(theme, element, scale) {
  const samples = element?.colorSamples;
  const fill = samples?.background?.displayRgb;
  const ink = samples?.text?.displayRgb;
  if (!fill || (!ink && element.sourceCicnId !== -12240)) return;
  const shadow = samples.embossDecision === 'present' && samples.emboss?.displayRgb;
  const face = { fill, ink, shadow };
  const { width, height, slice, bodyPattern, bodyRequest } = element;
  const c = slice?.corner;
  if (!Number.isInteger(c) || c <= 0 || width <= 2 * c || height <= 2 * c) return face;
  const pattern = bodyPattern && theme.source.manifest.patterns?.[bodyPattern];
  if (!pattern && (bodyRequest?.mode !== 0 || bodyRequest.resourceId !== 0)) return face;
  const source = await raster(theme, element);
  if (!source) return face;
  if (pattern) {
    const img = await imageFor(theme, pattern.asset).catch(() => null);
    if (!img) return face;
    face.tile = `url("${img.src}") 0 0 / ${img.width * scale}px ${img.height * scale}px`;
  }

  // Never stretch the central color samples into stripes across the text.
  const copy = new PixelBuffer(width, height, source.data.slice());
  copy.fillRect({ x: c, y: c, w: width - 2 * c, h: height - 2 * c }, ...fill, 255);
  const url = bufferToCanvas(copy).toDataURL();
  face.border = `url("${url}") ${c} ${pattern ? '' : 'fill'} / ${c * scale}px ${slice.tile ? 'repeat' : 'stretch'}`;
  return face;
}

const rgb = color => `rgb(${color.join(' ')})`;
const black = [0, 0, 0], white = [255, 255, 255];

function luminance(rgb) {
  const [r, g, b] = Array.from(rgb, v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}

function contrast(a, b) {
  const x = luminance(a) + .05, y = luminance(b) + .05;
  return Math.max(x, y) / Math.min(x, y);
}

function contrasting(color) {
  return contrast(color, black) >= contrast(color, white) ? black : white;
}

function setFace(css, role, { border, tile, fill, ink, shadow }, scale) {
  if (border) css[role] = border;
  css[role + '-tile'] = tile || rgb(fill);
  if (!ink) return;
  // A tile has no single luminance. Give the authored ink an opaque backing.
  const paper = tile ? contrasting(ink) : fill;
  if (tile) css[role + '-paper'] = rgb(paper);
  if (contrast(ink, paper) < 4.5) ink = contrasting(paper);
  css[role + '-ink'] = rgb(ink);
  if (shadow && rgb(shadow) !== rgb(paper) && rgb(shadow) !== rgb(fill) && contrast(ink, shadow) >= 4.5) {
    css[role + '-shadow'] = `${scale}px ${scale}px ${rgb(shadow)}`;
  }
}

async function separator(theme, element, scale) {
  if (!element?.slice) return;
  const { width, height, slice: { corner, tile } } = element;
  if (!Number.isInteger(corner) || corner < 0 || width <= 0 || height <= 0) return;
  const pixels = await raster(theme, element);
  if (!pixels) return;
  const source = bufferToCanvas(pixels);
  const middle = width - 2 * corner;
  // Keep the host's center-column fallback for unmeasured geometry.
  const measuredOverlap = width === 5 && corner === 3;
  const fallback = middle <= 0 && !measuredOverlap;
  const left = fallback ? Math.floor(width / 2) : corner;
  const right = fallback ? width - left - 1 : corner;
  // Padding reserves both ends. Clip the last repeat at the content edge.
  const layers = [];
  function strip(x, w, edge, placement) {
    if (!w) return;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = height;
    canvas.getContext('2d').drawImage(source, x, 0, w, height, 0, 0, w, height);
    layers.push(`url("${canvas.toDataURL()}") ${edge} top / ${w * scale}px 100% ${placement}`);
  }
  strip(0, left, 'left', 'no-repeat border-box');
  strip(width - right, right, 'right', 'no-repeat border-box');
  // For the measured overlap, sample column 3 untiled or omit the tiled middle.
  if (!(measuredOverlap && tile)) {
    strip(left, tile && middle > 0 ? middle : 1, 'left', 'repeat-x content-box');
  }
  return {
    divider: layers.join(', '),
    'divider-height': height * scale + 'px',
    'divider-ends': `${left * scale}px ${right * scale}px`,
  };
}

export async function faces(theme, scale) {
  const elements = Object.values(theme.source.manifest.chromeElements);
  function unique(id) {
    const matches = elements.filter(e => e.sourceCicnId === id);
    if (matches.length === 1 && !matches[0].colorSamplesUnavailableReason) return matches[0];
  }
  function paired(id) {
    const element = unique(id);
    if (element?.sourceCinfId === id) return element;
  }

  const [bar, idle, selected, menu, highlight] = await Promise.all(
    [-12240, -12239, -12238, -12237, -12236].map(id => pairedFace(theme, paired(id), scale)));
  const [normal, active, ordinary] = await Promise.all(paletteIds.map(id => palette(theme, unique(id))));
  const dropdown = elements.some(e => e.sourceCicnId === -12272) ? ordinary : normal;
  const css = {};
  function group(roles, modern, older) {
    const faces = modern.every(Boolean) ? modern : older;
    if (faces.every(Boolean)) roles.forEach((role, i) => setFace(css, role, faces[i], scale));
  }
  group(['bar', 'idle', 'selected'], [bar, idle, selected], [normal.face, normal.face, active.face]);
  group(['menu', 'highlight'], [menu, highlight], [dropdown.face, active.face]);

  const rule = await separator(theme, paired(-12235), scale);
  if (rule) Object.assign(css, rule);
  else if (normal.upper && normal.lower) {
    css.divider = `linear-gradient(${rgb(normal.upper)} 50%, ${rgb(normal.lower)} 50%)`;
    css['divider-height'] = 2 * scale + 'px';
  }
  return css;
}
