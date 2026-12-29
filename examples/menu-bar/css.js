// Turn scheme appearance data into CSS custom properties at one display scale.
// Legibility choices live here. They belong to this browser host, not the scheme.
import { bufferToCanvas } from '@khawkins98/scriptoscope';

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

function* patternColors({ pixels: { data } }) {
  for (let i = 0; i < data.length; i += 4) yield data.subarray(i, i + 3);
}

// Where lettering sits in each role, in source pixels.
const label = { idle: [7, 20], selected: [7, 20], menu: [15, 16], highlight: [15, 16] };

/** Border art that reaches behind a label, one list for each kind of column. */
function artBehindLabel(role, { pixels, corner }, patterned) {
  const [inset, height] = label[role];
  // CSS shrinks a border that is taller than its box.
  const edge = Math.min(corner, height / 2), ratio = corner / edge;
  const near = Array.from({ length: Math.max(0, Math.floor(edge) - inset) }, (_, i) => Math.floor((inset + i) * ratio));
  const columns = [[corner], near, near.map(x => pixels.width - 1 - x)];
  return columns.map(xs => xs.flatMap(x => {
    const colors = [];
    for (let y = 3; y < height - 3; y++) {
      // A pattern shows through in place of the painted center.
      if (patterned && x >= corner && x < pixels.width - corner && y >= edge && y < height - edge) continue;
      const row = y < edge ? Math.floor(y * ratio)
        : y >= height - edge ? pixels.height - corner + Math.floor((y - height + edge) * ratio) : corner;
      const rgba = pixels.getPixel(x, row);
      if (rgba?.[3] === 255) colors.push(rgba.slice(0, 3));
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

/** Settle one label's colors: keep the scheme's own where they already read. */
function legible(role, face) {
  let { fill, ink, shadow, pattern, border } = face;
  if (!pattern) {
    ink = separate(ink, fill, luminance(ink) > luminance(fill) ? white : black) ?? ink;
    // Border art was painted around this fill, so only a bare one can move.
    if (!border) fill = separate(fill, ink, ...(luminance(fill) > luminance(ink) ? [white, black] : [black, white]));
  }
  const papers = [pattern ? [...patternColors(pattern)] : [fill], ...(border ? artBehindLabel(role, border, !!pattern) : [])];
  const outline = papers.every(colors => carries(colors, ink)) ? undefined
    : [fill, shadow, black, white].find(color => color && readable(ink, color));
  const drop = shadow && rgb(shadow) !== rgb(fill) && readable(ink, shadow) ? shadow : undefined;
  return { fill, ink, outline, drop, pattern, border };
}

function tileCss({ url, width, height }, scale) {
  return `url("${url}") 0 0 / ${width * scale}px ${height * scale}px`;
}

function faceCss(role, { fill, ink, outline, drop, pattern, border }, scale) {
  const css = { [role + '-tile']: pattern ? tileCss(pattern, scale) : rgb(fill) };
  if (border) {
    const { pixels, corner, tile } = border;
    css[role] = `url("${bufferToCanvas(pixels).toDataURL()}") ${corner} ${pattern ? '' : 'fill'} / ${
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

function facesCss({ bar, menu }, scale) {
  const faces = { ...bar.faces, ...menu.faces };
  for (const role in label) if (faces[role]) faces[role] = legible(role, faces[role]);
  const { menu: paper, highlight } = faces;
  // The highlight shows keyboard focus, so it can't look like its menu.
  const alike = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 24);
  if (highlight && !highlight.border && !highlight.pattern && alike(highlight.fill, paper.fill)) {
    faces.highlight = { fill: paper.ink, ink: paper.fill };
  }
  const css = Object.assign({}, ...Object.entries(faces).map(([role, face]) => faceCss(role, face, scale)));
  if (paper) css['menu-dim'] = rgb(dimmed(paper.ink, paper.fill));
  // Border artwork brings its own outlines.
  if (paper?.border) css['menu-frame'] = '0px';
  if (faces.bar?.border) css['bar-line'] = '0px';
  return css;
}

function dividerCss(divider, scale) {
  if (divider.source === 'host') return {};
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

export function appearanceCss({ menu, pattern, bevels }, scale) {
  const css = { ...facesCss(menu, scale), ...dividerCss(menu.divider, scale) };
  if (pattern) css.desktop = tileCss(pattern, scale);
  if (bevels) {
    [css.module, css.pressed] = bevels.map(pixels => `url("${bufferToCanvas(pixels).toDataURL()}")`);
  }
  return css;
}
