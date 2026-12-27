import { PixelBuffer } from './pixelBuffer.js';
import { controlPointVisible, type ControlCompositionSnapshot, type ControlRect } from './controlComposition.js';
import { bitmapPushPen, type BitmapGlyphRun, type BitmapTextPaint } from './preparedBitmapFont.js';
import { parseCssRgba } from './cssColor.js';

export function paintBitmapText(out: PixelBuffer, run: BitmapGlyphRun, context: ControlCompositionSnapshot,
  foreground: string, emboss: string | null, destOffsetX = 0, destOffsetY = 0,
  faceWidth = out.width - destOffsetX * 2, faceHeight = out.height - destOffsetY * 2): BitmapTextPaint | null {
  const offX = Math.trunc(destOffsetX), offY = Math.trunc(destOffsetY);
  const fw = Math.max(0, Math.trunc(faceWidth)), fh = Math.max(0, Math.trunc(faceHeight));
  const [ox, oy] = context.controlOrigin;
  const rect = { x: ox, y: oy, w: fw, h: fh };
  const pen = bitmapPushPen(run, rect);
  const ink = run.inkBounds;
  const inkBounds = ink ? { ...ink, x: ink.x + pen[0], y: ink.y + pen[1] } : null;
  const pixel = PixelBuffer.alloc(1, 1);
  const stamp = (value: string, offset: number): BitmapTextPaint['foreground'] => {
    const rgba = parseCssRgba(value);
    const pixels = new Set<number>();
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    // Union before painting: overlapping glyph masks do not compound alpha.
    for (const { glyph, penX } of run.glyphs) for (let y = 0; y < glyph.height; y++) for (let x = 0; x < glyph.width; x++) {
      if (!glyph.mask[y * glyph.width + x] || !rgba[3]) continue;
      const dx = pen[0] - ox + penX + glyph.bearingX + x + offset;
      const dy = pen[1] - oy + glyph.bearingY + y + offset;
      if (dx < 0 || dy < 0 || dx >= fw || dy >= fh || !controlPointVisible(context, dx, dy)) continue;
      pixels.add(dy * fw + dx);
      left = Math.min(left, dx + ox); top = Math.min(top, dy + oy);
      right = Math.max(right, dx + ox + 1); bottom = Math.max(bottom, dy + oy + 1);
    }
    pixel.setPixel(0, 0, ...rgba);
    for (const key of pixels) out.drawOver(pixel, offX + (key % fw), offY + Math.floor(key / fw));
    const bounds: ControlRect | null = pixels.size ? { x: left, y: top, w: right - left, h: bottom - top } : null;
    return { rgba, pixels: pixels.size, bounds };
  };
  const embossed = emboss ? stamp(emboss, 1) : null;
  const painted = stamp(foreground, 0);
  if (!painted.pixels && !embossed?.pixels) return null;
  return { fontId: run.font.id, providerBasis: 'caller-declared', layoutBasis: 'kdef-2.3.1-single-line-push',
    coordinateSpace: 'port', strikeSize: run.font.data.strikeSize, metrics: run.font.data.metrics,
    label: run.label, advance: run.advance, lineHeight: run.lineHeight, pen, faceRect: rect,
    declaredClip: context.clip, contextBasis: context.basis, inkBounds, foreground: painted, emboss: embossed };
}
