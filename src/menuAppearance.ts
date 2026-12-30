// Reads a scheme's menu artwork into plain data for a host to draw with.
// Contract and row ids (R1, F6, ...): docs/spec/engine/menu-appearance.md.
import type { ChromeElement } from './types.js';
import { PixelBuffer } from './pixelBuffer.js';
import { withThemeView, type ThemeInput, type ThemeView } from './ownedTheme.js';
import {
  MENU_DIVIDER_ID, MENU_FACE_IDS, MENU_PALETTES, MENU_PALETTE_DIVIDER_ROWS, MENU_RESOURCE_ORDER, type MenuPalette,
} from './engine/tables/menuAppearance.js';

/** Display RGB, 0 to 255. */
export type MenuColor = readonly [number, number, number];

export interface MenuBorder {
  /** Transparent where the body shows. */
  readonly pixels: PixelBuffer;
  /** Size of the four corner squares. */
  readonly corner: number;
  /** Thickness of the bands between them. */
  readonly side: number;
  /** Repeat the middle of each band, or extend its first strip. */
  readonly tile: boolean;
}
/** Paint `pattern`, or `fill` without one, over the whole surface, then `border` on top. */
export interface MenuSurface {
  readonly fill: MenuColor;
  /** One repeat. */
  readonly pattern?: PixelBuffer;
  readonly border?: MenuBorder;
}
export interface MenuLabelSurface extends MenuSurface {
  readonly ink: MenuColor;
  readonly shadow?: MenuColor;
}

export type MenuBarAppearance =
  | { readonly source: 'artwork' | 'colors'; readonly surface: MenuSurface;
      readonly title: MenuLabelSurface; readonly selectedTitle: MenuLabelSurface }
  | { readonly source: 'none' };
export type DropdownAppearance =
  | { readonly source: 'artwork' | 'colors'; readonly surface: MenuLabelSurface; readonly selectedItem: MenuLabelSurface }
  | { readonly source: 'none' };
export type MenuDividerAppearance =
  /** Repeat the `middle` columns between two ends, each `corner` wide. Leave the space empty when its width is 0. */
  | { readonly source: 'artwork'; readonly pixels: PixelBuffer; readonly corner: number;
      readonly middle: { readonly x: number; readonly width: number } }
  /** Upper row, then lower. */
  | { readonly source: 'colors'; readonly rows: readonly [MenuColor, MenuColor] }
  | { readonly source: 'none' };

export interface MenuAppearanceIssue {
  /** Signed ID of the color icon that names the part. */
  readonly resourceId: number;
  readonly part: 'face' | 'border' | 'pattern' | 'palette' | 'divider';
  readonly reason: 'ambiguous' | 'missing' | 'size-mismatch' | 'decode-failed';
  /** Present for `decode-failed` only. */
  readonly error?: unknown;
}
export interface MenuAppearance {
  readonly bar: MenuBarAppearance;
  readonly dropdown: DropdownAppearance;
  readonly divider: MenuDividerAppearance;
  readonly issues: readonly MenuAppearanceIssue[];
}

type Failure = Pick<MenuAppearanceIssue, 'reason' | 'error'>;
type Decoded = { readonly pixels: PixelBuffer } | Failure;

/**
 * Read the menu colors and artwork that a theme itself supplies. The result owns
 * its pixels and outlives the theme. An unusable resource becomes an issue;
 * disposing the theme before the result settles rejects with an `AbortError`.
 */
export function readMenuAppearance(theme: ThemeInput): Promise<MenuAppearance> {
  return withThemeView(theme, readMenus);
}

// L5: each reader below takes everything it needs from the manifest before its first
// await, and all of them start in the same synchronous step.
async function readMenus(view: ThemeView): Promise<MenuAppearance> {
  const elements = Object.values(view.manifest.chromeElements ?? {});
  const patterns = view.manifest.patterns ?? {};
  const hasDropdownPalette = elements.some(e => e.sourceCicnId === MENU_PALETTES.dropdown.id);
  const issues: MenuAppearanceIssue[] = [];
  const report = (resourceId: number, part: MenuAppearanceIssue['part'], failure: Failure): void => {
    issues.push({ resourceId, part, ...failure });
  };

  const find = (id: number, part: MenuAppearanceIssue['part']): ChromeElement | undefined => {
    const matches = elements.filter(e => e.sourceCicnId === id);
    if (matches.length > 1 || matches[0]?.colorSamplesUnavailableReason) { // R2
      report(id, part, { reason: 'ambiguous' });
      return undefined;
    }
    return matches[0];
  };
  const findPaired = (id: number, part: MenuAppearanceIssue['part']): ChromeElement | undefined => {
    const element = find(id, part);
    return element?.sourceCinfId === id ? element : undefined; // R3
  };

  const readArtwork = async (id: number, element: ChromeElement): Promise<Pick<MenuSurface, 'border' | 'pattern'>> => {
    const { asset, width, height, slice, bodyPattern } = element;
    if (!slice) return {};
    const { corner, side, tile } = slice;
    if (!Number.isInteger(corner) || corner <= 0 || !Number.isInteger(side) || side < 0
      || width <= 2 * corner || height <= 2 * corner) return {}; // F5
    const [art, pattern] = await Promise.all([
      decode(view, asset, { width, height }),
      bodyPattern == null ? undefined
        : Object.hasOwn(patterns, bodyPattern) ? decode(view, patterns[bodyPattern]!.asset) : { reason: 'missing' } as const, // F9
    ]);
    if (!('pixels' in art)) { report(id, 'border', art); return {}; } // F7
    clearBody(art.pixels, corner, side); // F6
    const border = { pixels: art.pixels, corner, side, tile };
    if (!pattern) return { border };
    if ('pixels' in pattern) return { border, pattern: pattern.pixels }; // F8
    report(id, 'pattern', pattern);
    return { border };
  };
  const readSurface = async (id: number): Promise<MenuSurface | undefined> => {
    const element = findPaired(id, 'face'), background = element?.colorSamples?.background;
    if (!element || !background) return undefined; // F1
    return { fill: copyColor(background.displayRgb), ...await readArtwork(id, element) };
  };
  const readLabelSurface = async (id: number): Promise<MenuLabelSurface | undefined> => {
    const element = findPaired(id, 'face'), samples = element?.colorSamples;
    if (!element || !samples?.background || !samples.text) return undefined; // F1, F2
    const fill = copyColor(samples.background.displayRgb), ink = copyColor(samples.text.displayRgb);
    const shadow = samples.embossDecision === 'present' && samples.emboss ? copyColor(samples.emboss.displayRgb) : undefined; // F4
    return { fill, ink, ...(shadow ? { shadow } : {}), ...await readArtwork(id, element) };
  };

  const readDivider = async (): Promise<MenuDividerAppearance | undefined> => {
    const element = findPaired(MENU_DIVIDER_ID, 'divider');
    if (!element?.slice) return undefined; // MD2
    const { asset, width, height, slice: { corner, tile } } = element;
    if (!Number.isInteger(corner) || corner < 0 || corner >= width) return undefined; // MD2
    const image = await decode(view, asset, { width, height });
    if (!('pixels' in image)) { report(MENU_DIVIDER_ID, 'divider', image); return undefined; } // MD3
    return { source: 'artwork', pixels: image.pixels, corner,
      middle: { x: corner, width: tile ? Math.max(0, width - 2 * corner) : 1 } };
  };

  const readPalette = async (palette: MenuPalette): Promise<PixelBuffer | undefined> => {
    const element = find(palette.id, 'palette');
    if (!element) return undefined;
    const image = element.width !== palette.width || element.height !== palette.height
      ? { reason: 'size-mismatch' } as const // P1
      : await decode(view, element.iconBlit?.unmaskedAsset ?? element.asset, palette); // P2, P3
    if ('pixels' in image) return image.pixels;
    report(palette.id, 'palette', image); // P4
    return undefined;
  };

  const [bar, title, selectedTitle, dropdown, selectedItem, divider, barPalette, selectedPalette, dropdownPalette] = await Promise.all([
    readSurface(MENU_FACE_IDS.bar), readLabelSurface(MENU_FACE_IDS.title), readLabelSurface(MENU_FACE_IDS.selectedTitle),
    readLabelSurface(MENU_FACE_IDS.dropdown), readLabelSurface(MENU_FACE_IDS.selectedItem),
    readDivider(),
    readPalette(MENU_PALETTES.bar), readPalette(MENU_PALETTES.selected), readPalette(MENU_PALETTES.dropdown),
  ]);
  // Two groups can use one palette. L6: each use builds its own face.
  const barFill = sample(barPalette, MENU_PALETTES.bar.fill);
  const olderBar = () => paletteFace(barPalette, MENU_PALETTES.bar);
  const olderSelected = () => paletteFace(selectedPalette, MENU_PALETTES.selected);
  const olderDropdown = () => hasDropdownPalette ? paletteFace(dropdownPalette, MENU_PALETTES.dropdown) : olderBar(); // G4
  const [upper, lower] = MENU_PALETTE_DIVIDER_ROWS.map(point => sample(barPalette, point));

  return {
    bar: completeGroup({ surface: bar, title, selectedTitle }) // G1
      ?? completeGroup({ surface: barFill && { fill: barFill }, title: olderBar(), selectedTitle: olderSelected() }) // G2
      ?? { source: 'none' },
    dropdown: completeGroup({ surface: dropdown, selectedItem }) // G3
      ?? completeGroup({ surface: olderDropdown(), selectedItem: olderSelected() }) // G4
      ?? { source: 'none' },
    divider: divider ?? (upper && lower ? { source: 'colors', rows: [upper, lower] } : { source: 'none' }), // MD4, MD5
    issues: issues.sort((a, b) => MENU_RESOURCE_ORDER.indexOf(a.resourceId) - MENU_RESOURCE_ORDER.indexOf(b.resourceId)),
  };
}

/** The group with its source, or nothing when any face is missing. */
function completeGroup<T extends Record<string, MenuSurface>>(faces: { [K in keyof T]: T[K] | undefined }) {
  const present = Object.values<MenuSurface | undefined>(faces);
  if (!present.every(face => face !== undefined)) return undefined;
  const source: 'artwork' | 'colors' = present.some(face => face.border) ? 'artwork' : 'colors';
  return { source, ...faces as T };
}

/** A caller-owned copy of an image (L6), or why it is unusable. */
async function decode(view: ThemeView, ref: string, size?: { readonly width: number; readonly height: number }): Promise<Decoded> {
  try {
    const { width, height, data } = await view.asset(ref).pixels();
    if (size && (width !== size.width || height !== size.height)) return { reason: 'size-mismatch' };
    return { pixels: new PixelBuffer(width, height, data.slice()) };
  } catch (error) {
    if ((error as { name?: unknown } | null | undefined)?.name === 'AbortError') throw error; // L4
    return { reason: 'decode-failed', error };
  }
}

/** Clear everything outside the corner squares and the bands between them. The body is two overlapping boxes. */
function clearBody(pixels: PixelBuffer, corner: number, side: number): void {
  const { width, height } = pixels, inner = Math.max(corner, side);
  for (const [x, y] of [[inner, side], [side, inner]] as const) {
    pixels.fillRect({ x, y, w: width - 2 * x, h: height - 2 * y }, 0, 0, 0, 0);
  }
}

function paletteFace(pixels: PixelBuffer | undefined, palette: MenuPalette): MenuLabelSurface | undefined {
  const fill = sample(pixels, palette.fill), ink = sample(pixels, palette.ink), shadow = sample(pixels, palette.shadow);
  return fill && ink && { fill, ink, ...(shadow ? { shadow } : {}) }; // P6, P7
}

function sample(pixels: PixelBuffer | undefined, [x, y]: readonly [number, number]): MenuColor | undefined {
  if (!pixels) return undefined;
  const [r, g, b, alpha] = pixels.getPixel(x, y);
  return alpha === 255 ? [r, g, b] : undefined; // P5
}

function copyColor([r, g, b]: MenuColor): MenuColor { return [r, g, b]; }
