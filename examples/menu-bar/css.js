// Turn scheme appearance data into CSS custom properties at one display scale.
// Legibility choices live here. They belong to this browser host, not the scheme.
import { PixelBuffer, bufferToCanvas } from '@khawkins98/scriptoscope';

const rowHeight = 16;
const black = [0, 0, 0], white = [255, 255, 255];
const rgb = color => `rgb(${color.join(' ')})`;
const px = value => value + 'px';

function luminance(color) {
  const [r, g, b] = Array.from(color, v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}

function contrast(a, b) {
  const x = luminance(a) + .05, y = luminance(b) + .05;
  return Math.max(x, y) / Math.min(x, y);
}

const readable = (ink, paper) => contrast(ink, paper) >= 4.5;

/** A color moved toward an end, no further than legibility against another needs. */
function separate(color, from, ...ends) {
  for (const end of ends) for (let step = 0; step <= 20; step++) {
    const moved = color.map((v, i) => Math.round(v + (end[i] - v) * step / 20));
    if (readable(moved, from)) return moved;
  }
}

/** Whether nearly all of these colors leave the ink readable. */
function carries(colors, ink) {
  return colors.filter(color => !readable(ink, color)).length <= colors.length * .1;
}

function* patternColors({ data }) {
  for (let i = 0; i < data.length; i += 4) yield data.subarray(i, i + 3);
}

// Where lettering sits in each role, in source pixels: the inset from the side,
// the height of the painted box, and the rows that letters cross. Border art
// surrounds a whole menu, so its first, middle and last commands all differ.
const label = {
  idle: { inset: 7, height: 20, bands: [[3, 17]] },
  selected: { inset: 7, height: 20, bands: [[3, 17]] },
  menu: { inset: 16, height: 66, bands: [[4, 14], [20, 30], [52, 62]] },
  highlight: { inset: 15, height: 16, bands: [[3, 13]] },
};

/** Border art that reaches behind a label, one list for each part of the box. */
function artBehindLabel(role, { pixels, corner, tile }) {
  const { inset, height, bands } = label[role];
  // CSS shrinks a border that is taller than its box.
  const edge = Math.min(corner, height / 2), ratio = corner / edge;
  const middle = pixels.height - 2 * corner;
  function sourceRow(y) {
    if (y < edge) return Math.floor(y * ratio);
    if (y >= height - edge) return pixels.height - corner + Math.floor((y - height + edge) * ratio);
    return corner + (tile ? Math.floor((y - edge) * ratio) % middle : Math.floor((y - edge) / (height - 2 * edge) * middle));
  }
  const near = Array.from({ length: Math.max(0, Math.floor(edge) - inset) }, (_, i) => Math.floor((inset + i) * ratio));
  const center = Array.from({ length: pixels.width - 2 * corner }, (_, i) => corner + i);
  const columns = [center, near, near.map(x => pixels.width - 1 - x)];
  return bands.flatMap(([top, bottom]) => columns.map(xs => {
    const colors = [];
    for (let y = top; y < bottom; y++) {
      for (const x of xs) {
        const rgba = pixels.getPixel(x, sourceRow(y));
        if (rgba?.[3] === 255) colors.push(rgba.slice(0, 3));
      }
    }
    return colors;
  }));
}

/** An unavailable command sits halfway between ink and paper, as a Mac with a
 *  1.8 display gamma would mix them. */
function dimmed(ink, paper) {
  const gamma = 2.2 / 1.8;
  return ink.map((v, i) => Math.round(255 * (((v / 255) ** gamma + (paper[i] / 255) ** gamma) / 2) ** (1 / gamma)));
}

/** An untiled border extends the first strip of its middle. CSS can only stretch
 *  a middle, so keep that one strip. */
function stretchable({ pixels, corner, tile }) {
  if (tile) return { pixels, corner, tile };
  const size = 2 * corner + 1, strip = new PixelBuffer(size, size);
  const from = (i, length) => i <= corner ? i : length - size + i;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    strip.setPixel(x, y, ...pixels.getPixel(from(x, pixels.width), from(y, pixels.height)));
  }
  return { pixels: strip, corner, tile };
}

/** Settle one label's colors: keep the scheme's own where they already read. */
function legible(role, face) {
  let { fill, ink, shadow, pattern, border } = face;
  if (!pattern) {
    ink = separate(ink, fill, luminance(ink) > luminance(fill) ? white : black) ?? ink;
    // Border art was painted around this fill, so only a bare one can move.
    if (!border) fill = separate(fill, ink, ...(luminance(fill) > luminance(ink) ? [white, black] : [black, white]));
  }
  const papers = [pattern ? [...patternColors(pattern)] : [fill], ...(border ? artBehindLabel(role, border) : [])];
  const outline = papers.every(colors => carries(colors, ink)) ? undefined
    : [fill, shadow, black, white].find(color => color && readable(ink, color));
  const drop = shadow && rgb(shadow) !== rgb(fill) && readable(ink, shadow) ? shadow : undefined;
  return { fill, ink, outline, drop, pattern, border };
}

const url = pixels => `url("${bufferToCanvas(pixels).toDataURL()}")`;

function tileCss(pixels, scale) {
  return `${url(pixels)} 0 0 / ${pixels.width * scale}px ${pixels.height * scale}px`;
}

function faceCss(role, { fill, ink, outline, drop, pattern, border }, scale) {
  const css = { [role + '-tile']: pattern ? tileCss(pattern, scale) : rgb(fill) };
  if (border) {
    const { pixels, corner, tile } = border;
    css[role] = `${url(pixels)} ${corner} / ${
      corner * scale}px ${tile ? 'repeat' : 'stretch'}`;
  }
  if (!ink) return css;
  css[role + '-ink'] = rgb(ink);
  const around = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
  const shadows = [...(drop ? [[1, 1, drop]] : []), ...(outline ? around.map(([x, y]) => [x, y, outline]) : [])];
  if (shadows.length) {
    css[role + '-shadow'] = shadows.map(([x, y, color]) => `${x * scale}px ${y * scale}px ${rgb(color)}`).join(', ');
  }
  return css;
}

function facesCss({ bar, dropdown }, scale) {
  // The page's names for each surface. A group the scheme lacks adds none.
  const faces = {
    ...(bar.source !== 'none' && { bar: bar.surface, idle: bar.title, selected: bar.selectedTitle }),
    ...(dropdown.source !== 'none' && { menu: dropdown.surface, highlight: dropdown.selectedItem }),
  };
  for (const role in faces) {
    if (faces[role].border) faces[role] = { ...faces[role], border: stretchable(faces[role].border) };
    if (label[role]) faces[role] = legible(role, faces[role]);
  }
  const { menu: paper, highlight } = faces;
  // The highlight shows keyboard focus, so it can't look like its menu.
  const alike = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 24);
  if (highlight && !highlight.border && !highlight.pattern && alike(highlight.fill, paper.fill)) {
    const fill = !alike(paper.ink, paper.fill) ? paper.ink : readable(black, paper.fill) ? black : white;
    faces.highlight = legible('highlight', { fill, ink: paper.fill });
  }
  const css = Object.assign({}, ...Object.entries(faces).map(([role, face]) => faceCss(role, face, scale)));
  if (paper) css['menu-dim'] = rgb(dimmed(paper.ink, paper.fill));
  // Border artwork brings its own outlines.
  if (paper?.border) css['menu-frame'] = '0px';
  if (faces.bar?.border) css['bar-line'] = '0px';
  return css;
}

function dividerCss(divider, scale) {
  if (divider.source === 'none') return {};
  const artwork = divider.source === 'artwork';
  const height = artwork ? divider.pixels.height : divider.rows.length;
  // Center the rule in an ordinary command row.
  const above = Math.max(0, rowHeight / 2 - (artwork ? Math.floor(height / 2) : 0));
  const css = {
    'divider-height': px(height * scale),
    'divider-gap': `${above * scale}px ${Math.max(0, rowHeight - above - height) * scale}px`,
  };
  if (!artwork) {
    const [upper, lower] = divider.rows.map(rgb);
    return { ...css, divider: `linear-gradient(${upper} 50%, ${lower} 50%)` };
  }
  const { pixels, corner, middle } = divider;
  const source = bufferToCanvas(pixels);
  function strip(x, width, edge, placement) {
    if (!width) return;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(source, x, 0, width, height, 0, 0, width, height);
    return `url("${canvas.toDataURL()}") ${edge} top / ${width * scale}px 100% ${placement}`;
  }
  // Padding reserves both ends, so the last repeat is cropped at the content edge.
  return {
    ...css,
    'divider-ends': px(corner * scale),
    divider: [
      strip(0, corner, 'left', 'no-repeat border-box'),
      strip(pixels.width - corner, corner, 'right', 'no-repeat border-box'),
      strip(middle.x, middle.width, 'left', 'repeat-x content-box'),
    ].filter(Boolean).join(', '),
  };
}

export function appearanceCss({ menu, pattern, bevels, popups }, scale) {
  const css = { ...facesCss(menu, scale), ...dividerCss(menu.divider, scale) };
  if (pattern) css.desktop = tileCss(pattern, scale);
  if (bevels) [css.module, css.pressed] = bevels.map(url);
  for (const [id, [face, held]] of Object.entries(popups ?? {})) {
    css['popup-' + id] = url(face);
    css['popup-' + id + '-held'] = url(held);
    css['popup-' + id + '-width'] = px(face.width);
  }
  return css;
}
