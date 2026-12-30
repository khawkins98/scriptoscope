// Draws the closed pop-up button from a theme's own artwork.
// Contract and row ids (R1, P2, Q6, ...): docs/spec/engine/popup-button.md.
import type { ChromeElement } from './types.js';
import { PixelBuffer } from './pixelBuffer.js';
import { assertThemeAlive, withThemeView, type ThemeInput, type ThemeView } from './ownedTheme.js';
import { browserFont, browserPass } from './browserLabel.js';
import { themeResourceChain } from './engine/resources/theme.js';
import type { ResourceChain } from './engine/resources/chain.js';
import type { QdRect, Rgba } from './engine/qd/types.js';
import { prepareCinfFrameSamples, type CinfFrameResult } from './engine/qd/cinfFrame.js';
import {
  drawPopupOnePiece, drawPopupSection, popupButtonSize, popupGlyphOrigin, popupLabelPasses, popupSectionRects,
} from './engine/families/popupButton.js';
import { POPUP_BUTTON as P, POPUP_BUTTON_IDS, POPUP_ONE_PIECE } from './engine/tables/popupButton.js';

/** @experimental */
export interface PopupButtonOptions {
  /** One line of text. A line break counts as a space. */
  label?: string;
  pressed?: boolean;
  /** Wins over `pressed`. */
  disabled?: boolean;
  /** Source pixels. Default 56, which is also the least. */
  minWidth?: number;
  /** Source pixels. Default 20, never less than 15. */
  height?: number;
  /** Default 12. Finite and at least 6. */
  fontSize?: number;
}

/**
 * Draw the closed button that opens a pop-up menu. The host owns the menu and all input.
 * The result is exactly the control, and belongs to the caller. `null` means that the theme
 * itself has no usable artwork for this state; an icon that the loader could not decode
 * counts as absent. An image or pattern that the theme lists but that fails to load rejects.
 * Disposing the theme before the result settles rejects with an `AbortError`.
 *
 * @experimental
 */
export function composePopupButton(theme: ThemeInput, options: PopupButtonOptions = {}): Promise<PixelBuffer | null> {
  return composePopupFace(theme, options).then(face => face && face.pixels);
}

/** Internal result for the promoted select. */
export interface PopupFace {
  readonly pixels: PixelBuffer;
  /** PS3a: the label has text that was not drawn, because the artwork gives no color for it. */
  readonly labelMissing: boolean;
}

/** `composePopupButton` with the outcome of its label. Internal: not exported from the package. */
export function composePopupFace(theme: ThemeInput, options: PopupButtonOptions): Promise<PopupFace | null> {
  return withThemeView(theme, async view => {
    try { return await compose(view, options); }
    catch (error) { assertThemeAlive(view); throw error; } // F3: disposal can surface as a decode failure
  });
}

// F4: everything before the first await runs in the caller's synchronous step, and
// each reader captures its assets there too.
async function compose(view: ThemeView, options: PopupButtonOptions): Promise<PopupFace | null> {
  const { pressed, disabled, minWidth = P.minWidth, height = P.height, fontSize = P.fontSize } = options;
  const label = (options.label ?? '').replace(/\r\n?|\n/g, ' '); // L1
  for (const [name, value] of Object.entries({ minWidth, height, fontSize })) // S3
    if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite`);
  if (fontSize < P.minFontSize) throw new RangeError(`fontSize must be at least ${P.minFontSize}`);

  const ids = POPUP_BUTTON_IDS[disabled ? 'disabled' : pressed ? 'pressed' : 'normal'];
  const { chromeElements, engineCinfs } = view.manifest;
  const find = (id: number) => Object.values(chromeElements ?? {}).find(e => e.sourceCicnId === id);
  const findSection = (id: number) => engineCinfs?.[String(id)] ? find(id) : undefined;
  const decode = async (element: ChromeElement) => view.asset(element.asset).pixels();

  const text = findSection(ids.text), arrow = findSection(ids.arrow), glyph = find(ids.glyph), onePiece = find(ids.onePiece);
  const usesOnePiece = onePiece?.width === POPUP_ONE_PIECE.width && onePiece.height === POPUP_ONE_PIECE.height;
  if (!text && !usesOnePiece) return null; // R3

  const font = label ? browserFont(fontSize, label) : undefined;
  const size = popupButtonSize(minWidth, height, font?.width(label) ?? 0);
  const out = PixelBuffer.alloc(size.width, size.height);
  let ink: Rgba | null = null, shadow: Rgba | null = null;

  if (text) { // R1
    const rects = popupSectionRects(out.width, out.height, !!arrow); // R4
    const [textChain, arrowChain, glyphPixels] = await Promise.all([
      prepareSection(view, text, ids.text, rects.text, out),
      arrow && prepareSection(view, arrow, ids.arrow, rects.arrow, out),
      glyph && decode(glyph), // R5
    ]);
    if (arrowChain) paintSection(out, arrowChain, ids.arrow, rects.arrow); // P1
    const face = paintSection(out, textChain, ids.text, rects.text); // P2
    if (glyphPixels) { // P3
      const { x, y } = popupGlyphOrigin(out.width, out.height, glyphPixels);
      out.drawOver(glyphPixels, x, y);
    }
    if (face?.colorsAvailable) { ink = face.textRGB; shadow = face.embossRGB; }
  } else { // R2
    ({ ink, shadow } = drawPopupOnePiece(out, await decode(onePiece!)));
  }
  if (font && ink) // P4
    for (const pass of popupLabelPasses(out.width, out.height, label, font.metrics, ink, shadow)) browserPass(out, pass, font.font);
  return { pixels: out, labelMissing: label !== '' && !ink };
}

/** Load a section with the inputs that a push button face gets. */
async function prepareSection(view: ThemeView, element: ChromeElement, id: number, rect: QdRect, out: PixelBuffer): Promise<ResourceChain> {
  if (element.colorSamplesUnavailableReason) // F2
    throw new Error(`Unsupported pop-up button artwork: ${element.colorSamplesUnavailableReason}`);
  const owner = sectionView(view, element);
  return themeResourceChain(owner, [{ type: 'cicn', id }, { type: 'cinf', id }], {
    prepareSamples: chain => prepareCinfFrameSamples(chain, id, true, rect, out),
    cinfBodies: [id],
    bodyEnvironment: { owner, face: element, width: rect.right - rect.left, height: rect.bottom - rect.top },
  });
}

/** The theme without its base, holding a copy of `element` as the only occurrence of its ID. */
function sectionView(view: ThemeView, element: ChromeElement): ThemeView {
  const { manifest, inspector } = view, { sourceCicnId: id, cicnSource } = element;
  const chromeElements = Object.fromEntries(Object.entries(manifest.chromeElements)
    .filter(([, e]) => e === element || e.sourceCicnId !== id)
    .map(([key, e]) => [key, e === element ? { ...e } : e]));
  const cicnResources = cicnSource ? inspector?.cicnResources?.filter(r => r === cicnSource || r.id !== id) : inspector?.cicnResources;
  return Object.create(view, {
    base: { value: undefined },
    manifest: { value: { ...manifest, chromeElements } },
    inspector: { value: inspector && { ...inspector, cicnResources } },
  });
}

function paintSection(out: PixelBuffer, chain: ResourceChain, id: number, rect: QdRect): CinfFrameResult | null {
  const face = drawPopupSection(out, chain, id, rect);
  if (face?.unsupported) throw new Error(`Unsupported pop-up button output: ${face.unsupported}`); // F2
  return face;
}
