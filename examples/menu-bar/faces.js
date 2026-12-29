import { PixelBuffer, bufferToCanvas, loadCicnBuffer, themeImageUrl } from '@khawkins98/scriptoscope';

export async function imageFor(theme, ref) {
  const img = new Image();
  img.alt = '';
  img.src = await themeImageUrl(theme, ref);
  await img.decode();
  return img;
}

// The Reference recipe names these roles. Interpret only self-contained
// images with a solid sample or an explicitly bound pattern in this archive.
export async function faces(theme, scale) {
  const { chromeElements, patterns } = theme.source.manifest;
  const elements = Object.values(chromeElements);
  const css = {};
  async function prepare(id) {
    const e = elements.find(item => item.sourceCicnId === id && item.sourceCinfId === id);
    if (!e?.slice || !e.bgAnchor || !e.textAnchor) return null;
    const { corner: c, tile } = e.slice;
    const { width, height, bodyRequest, bodyPattern } = e;
    if (!c || width <= 2 * c || height <= 2 * c) return null;
    const pattern = bodyPattern && patterns?.[bodyPattern];
    if (!pattern && (bodyRequest?.mode !== 0 || bodyRequest.resourceId !== 0)) return null;

    // Never stretch the central color samples into stripes across the text.
    const source = await loadCicnBuffer(await themeImageUrl(theme, e.asset));
    const copy = new PixelBuffer(width, height, source.data.slice());
    const fill = source.getPixel(...e.bgAnchor);
    const ink = source.getPixel(...e.textAnchor);
    copy.fillRect({ x: c, y: c, w: width - 2 * c, h: height - 2 * c }, ...fill);
    const url = bufferToCanvas(copy).toDataURL();
    const border = `url("${url}") ${c} ${pattern ? '' : 'fill'} / ${c * scale}px ${tile ? 'repeat' : 'stretch'}`;
    const background = pattern ? await imageFor(theme, pattern.asset) : null;
    return { border, background, ink: readable(ink, fill) };
  }

  function set(role, face) {
    css[role] = face.border;
    css[role + '-ink'] = face.ink;
    if (face.background) {
      const img = face.background;
      // An anchor cannot predict the contrast of every pixel in a tile.
      css[role + '-ink'] = 'black';
      css[role + '-paper'] = 'rgb(255 255 255 / 65%)';
      css[role + '-tile'] = `url("${img.src}") 0 0 / ${img.width * scale}px ${img.height * scale}px`;
    }
  }

  const [bar, idle, selected, menu, highlight] = await Promise.all(
    [-12240, -12239, -12238, -12237, -12236].map(prepare));
  if (bar && idle && selected) {
    set('bar', bar);
    set('idle', idle);
    set('selected', selected);
  }
  if (menu && highlight) {
    set('menu', menu);
    set('highlight', highlight);
  }
  const divider = elements.find(e => e.sourceCicnId === -12235);
  if (divider) {
    const img = await imageFor(theme, divider.asset);
    css.divider = `url("${img.src}") center / 100% 100% no-repeat`;
    css['divider-height'] = img.height * scale + 'px';
  }
  return css;
}

function luminance(rgb) {
  const [r, g, b] = rgb.map(v => v <= 10 ? v / 3294.6 : ((v / 255 + .055) / 1.055) ** 2.4);
  return .2126 * r + .7152 * g + .0722 * b;
}

function readable(ink, fill) {
  const a = luminance(ink) + .05;
  const b = luminance(fill) + .05;
  if (Math.max(a, b) / Math.min(a, b) >= 4.5) return 'rgb(' + ink.slice(0, 3) + ')';
  return b >= .225 ? 'black' : 'white';
}
