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

/** A color moved away from another, no further than legibility needs. */
function separate(color, from) {
  const end = luminance(color) > luminance(from) ? white : black;
  for (let step = 0; step <= 20; step++) {
    const moved = color.map((v, i) => Math.round(v + (end[i] - v) * step / 20));
    if (readable(moved, from)) return moved;
  }
}

/** Whether nearly all of a pattern leaves the ink readable. */
function carries({ pixels: { data } }, ink) {
  let failures = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (!readable(ink, data.subarray(i, i + 3))) failures++;
  }
  return failures <= data.length / 4 * .1;
}

/** An unavailable command sits halfway between ink and paper, as a Mac with a
 *  1.8 display gamma would mix them. */
function dimmed(ink, paper) {
  const gamma = 2.2 / 1.8;
  return ink.map((v, i) => Math.round(255 * (((v / 255) ** gamma + (paper[i] / 255) ** gamma) / 2) ** (1 / gamma)));
}

function tileCss({ url, width, height }, scale) {
  return `url("${url}") 0 0 / ${width * scale}px ${height * scale}px`;
}

function faceCss(role, { fill, ink, shadow, pattern, border }, scale) {
  const css = {};
  if (border) {
    const { pixels, corner, tile } = border;
    css[role] = `url("${bufferToCanvas(pixels).toDataURL()}") ${corner} ${pattern ? '' : 'fill'} / ${
      corner * scale}px ${tile ? 'repeat' : 'stretch'}`;
  }
  let outline;
  if (ink) {
    css[role + '-dim'] = rgb(dimmed(ink, fill));
    if (pattern) {
      // Clear the pattern around each letter, in the scheme's own paper if possible.
      if (!carries(pattern, ink)) {
        outline = [fill, shadow, black, white].find(color => color && readable(ink, color));
      }
    } else {
      // Keep the scheme's ink where it can work. Failing that, adjust its paper.
      const moved = separate(ink, fill);
      if (moved) ink = moved;
      else if (!border) fill = separate(fill, ink);
      else outline = [black, white].find(color => readable(ink, color));
    }
    css[role + '-ink'] = rgb(ink);
    const drop = shadow && rgb(shadow) !== rgb(fill) && readable(ink, shadow) && shadow;
    const offsets = outline ? [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]] : [];
    const shadows = offsets.map(([x, y]) => `${x * scale}px ${y * scale}px ${rgb(outline)}`);
    if (drop) shadows.unshift(`${scale}px ${scale}px ${rgb(drop)}`);
    if (shadows.length) css[role + '-shadow'] = shadows.join(', ');
  }
  css[role + '-tile'] = pattern ? tileCss(pattern, scale) : rgb(fill);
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
  const css = dividerCss(menu.divider, scale);
  for (const [role, face] of Object.entries({ ...menu.bar.faces, ...menu.menu.faces })) {
    Object.assign(css, faceCss(role, face, scale));
  }
  // Border artwork brings its own outlines.
  if (menu.menu.faces.menu?.border) css['menu-frame'] = '0px';
  if (menu.bar.faces.bar?.border) css['bar-line'] = '0px';
  if (pattern) css.desktop = tileCss(pattern, scale);
  if (bevels) {
    [css.module, css.pressed] = bevels.map(pixels => `url("${bufferToCanvas(pixels).toDataURL()}")`);
  }
  return css;
}
