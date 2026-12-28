import { PixelBuffer, bufferToCanvas, loadCicnBuffer, themeImageUrl } from '@khawkins98/scriptoscope';

// Experimental mapping from the Reference authoring recipe, not a menu decoder.
export async function faces(theme) {
  const elements = Object.values(theme.source.manifest.chromeElements);
  const parts = [-12240, -12239, -12238].map(id =>
    elements.find(e => e.sourceCicnId === id && e.sourceCinfId === id));
  if (!parts.every(e => e?.slice?.resizeBehavior === 'stretch-whole' &&
      e.slice.corner === e.slice.side && e.slice.corner > 0 && e.slice.corner <= 10 &&
      e.width > 2 * e.slice.corner && e.height > 2 * e.slice.corner &&
      e.bgAnchor && e.textAnchor && e.bodyRequest?.mode === 0 && e.bodyRequest.resourceId === 0)) return null;

  // Copy pixels before replacing the sample well. Stretching it unmodified
  // would turn the text-color sample into a stripe across the title.
  return Promise.all(parts.map(async e => {
    const source = await loadCicnBuffer(await themeImageUrl(theme, e.asset));
    const { width, height } = source;
    const c = e.slice.corner;
    const fill = source.getPixel(...e.bgAnchor);
    const ink = source.getPixel(...e.textAnchor);
    const copy = new PixelBuffer(width, height, source.data.slice());
    copy.fillRect({ x: c, y: c, w: width - 2 * c, h: height - 2 * c }, ...fill);
    const image = new Image();
    image.src = bufferToCanvas(copy).toDataURL();
    await image.decode();
    return { image, c, color: readable(ink, fill) };
  }));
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

// CSS slices the decoded faces to the host's actual boxes, including on resize.
export function apply(bar, parts, scale) {
  for (const [i, role] of ['bar', 'idle', 'selected'].entries()) {
    const face = parts?.[i];
    bar.style.setProperty('--' + role, face
      ? `url("${face.image.src}") ${face.c} fill / ${face.c * scale}px stretch` : '');
    if (i) bar.style.setProperty('--' + role + '-ink', face?.color ?? '');
  }
  bar.style.setProperty('--scale', parts ? scale : '');
}
