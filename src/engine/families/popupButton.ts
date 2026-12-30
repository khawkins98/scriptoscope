// Closed pop-up button geometry and painting, docs/spec/engine/popup-button.md.
import type { Pixmap, QdPoint, QdRect, Rgba } from '../qd/types.js';
import type { ResourceChain } from '../resources/chain.js';
import type { PushFontMetrics, PushLabelPass } from './pushButton.js';
import { drawPreparedCinfFrame, type CinfFrameResult, type CinfIconSource, type CinfUnknownIconSource } from '../qd/cinfFrame.js';
import { rect } from '../qd/rect.js';
import { readPixel, setPixel } from '../../raster.js';
import { POPUP_BUTTON as P, POPUP_ONE_PIECE as Q } from '../tables/popupButton.js';

/** S1 and S2. A button without a label has `labelWidth` 0. */
export function popupButtonSize(minWidth: number, height: number, labelWidth: number): { width: number; height: number } {
  return { width: Math.max(P.minWidth, Math.round(minWidth), labelWidth + 2 * P.labelInset + P.arrowWidth),
    height: Math.max(P.minHeight, Math.round(height)) };
}

/** P1, P2 and R4. */
export function popupSectionRects(width: number, height: number, hasArrow: boolean): { text: QdRect; arrow: QdRect } {
  const arrowLeft = width - P.arrowWidth;
  return { text: rect(0, 0, height, hasArrow ? arrowLeft + P.overlap : width), arrow: rect(0, arrowLeft, height, width) };
}

/** P3: top left corner of the glyph. */
export function popupGlyphOrigin(width: number, height: number, glyph: Pick<Pixmap, 'width' | 'height'>): QdPoint {
  return { x: width - P.arrowWidth + Math.floor((P.arrowWidth - glyph.width) / 2), y: Math.floor((height - glyph.height) / 2) };
}

/** Paint one section, an ordinary control face. */
export function drawPopupSection(port: Pixmap, chain: ResourceChain, id: number, dstRect: QdRect): CinfFrameResult | null {
  const art = chain.getResource<CinfIconSource | CinfUnknownIconSource>('cicn', id)?.value;
  return art ? drawPreparedCinfFrame(port, chain, { id, cicn: art.pixmap, icon: art, dstRect, bodyFill: true, requireRawSamples: true }) : null;
}

/** Q1 to Q9: the source pixel shown at (x, y). */
export function popupOnePieceSource(x: number, y: number, width: number, height: number): QdPoint {
  const { corner, stretch, arrow } = Q;
  const fromRight = x - width + Q.width, fromBottom = y - height + Q.height; // source position counted from the far edge
  const arrowY = y - Math.floor((height - Q.height) / 2);
  if (fromRight >= arrow.x && fromRight < arrow.x + arrow.width && arrowY >= arrow.y && arrowY < arrow.y + arrow.height)
    return { x: fromRight, y: arrowY }; // Q9
  const divider = width - P.arrowWidth;
  return {
    x: x < corner ? x // Q1
      : x < divider ? stretch.left // Q2
      : x < divider + Q.dividerWidth || x >= width - corner ? fromRight // Q3, Q5
      : stretch.right, // Q4
    y: y < corner ? y : y < height - corner ? stretch.row : fromBottom, // Q6 to Q8
  };
}

/** Draw the whole button from `art` and return its label colors. */
export function drawPopupOnePiece(port: Pixmap, art: Pixmap): { ink: Rgba | null; shadow: Rgba | null } {
  for (let y = 0; y < port.height; y++) for (let x = 0; x < port.width; x++) {
    const from = popupOnePieceSource(x, y, port.width, port.height);
    setPixel(port, x, y, ...readPixel(art, from.x, from.y));
  }
  const marker = ({ x, y }: QdPoint): Rgba | null => {
    const [r, g, b, a] = readPixel(art, x, y);
    return a === 255 ? { r, g, b, a } : null;
  };
  return { ink: marker(Q.ink), shadow: marker(Q.shadow) };
}

/** L1 to L4: the shadow pass when there is one, then the ink. */
export function popupLabelPasses(width: number, height: number, text: string, metrics: Pick<PushFontMetrics, 'ascent' | 'descent'>,
  ink: Rgba, shadow: Rgba | null): Omit<PushLabelPass, 'mode'>[] {
  const { ascent, descent } = metrics;
  const lines = [{ text, x: P.labelInset, baseline: Math.floor((height - (ascent + descent)) / 2) + ascent }];
  const clip = rect(0, P.labelInset, height, width - P.arrowWidth);
  const pass = (color: Rgba, offset: number) => ({ lines, color, offset: { x: offset, y: offset }, clip });
  return [...(shadow ? [pass(shadow, P.shadowOffset)] : []), pass(ink, 0)];
}
