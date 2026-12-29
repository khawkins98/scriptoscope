import { loadCicnBuffer, themeImageUrl } from '@khawkins98/scriptoscope';

/** One unusable resource shouldn't discard the rest of the desktop. */
export async function optional(label, load) {
  try {
    return await load();
  } catch (error) {
    console.warn(label + ' unavailable, using the host appearance.', error);
  }
}

export async function image(theme, ref) {
  const img = new Image();
  img.alt = '';
  img.src = await themeImageUrl(theme, ref);
  await img.decode();
  return img;
}

/** A repeating pattern in source pixels. The URL lives as long as its theme. */
export async function patternTile(theme, pattern) {
  const url = await themeImageUrl(theme, pattern.asset);
  const pixels = await loadCicnBuffer(url);
  return { url, width: pixels.width, height: pixels.height, pixels };
}

/** Decoded pixels, if they agree with the size the manifest declares. */
export async function pixels(theme, element, ref = element.asset) {
  const buffer = await loadCicnBuffer(await themeImageUrl(theme, ref));
  if (buffer.width === element.width && buffer.height === element.height) return buffer;
}
