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

export async function pixels(theme, ref) {
  return loadCicnBuffer(await themeImageUrl(theme, ref));
}
