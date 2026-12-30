// Browser font and glyph pass shared by the push and pop-up button facades.
import { PixelBuffer } from './pixelBuffer.js';
import type { Rgba } from './engine/qd/types.js';
import type { PushLabelPass } from './engine/families/pushButton.js';

export const css = (p: Rgba): string => `rgb(${p.r}, ${p.g}, ${p.b})`;

const fontContexts = new WeakMap<object, CanvasRenderingContext2D>();

/** Browser Font Manager substitute: same Chicago/Charcoal family and nominal
 * size as the public control policy, with actual browser widths and metrics. */
export function browserFont(size: number, label: string) {
  const doc = globalThis.document as unknown as object | undefined;
  let ctx = doc ? fontContexts.get(doc) : undefined;
  if (!ctx) {
    ctx = document.createElement('canvas').getContext('2d') ?? undefined;
    if (!ctx) throw new Error('Label canvas unavailable');
    if (doc) fontContexts.set(doc, ctx);
  }
  const font = `${size}px Chicago, "Charcoal", Geneva, sans-serif`;
  ctx.font = font;
  const metrics = ctx.measureText(label || 'M');
  const ascent = Math.ceil(metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent);
  const descent = Math.ceil(metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent);
  return { font, metrics: { ascent, descent, leading: 0 }, width: (text: string) => { ctx.font = font; return Math.ceil(ctx.measureText(text).width); } };
}

/** Render a single browser glyph pass with the engine's baseline and face clip. */
export function browserPass(out: PixelBuffer, pass: Omit<PushLabelPass, 'mode'>, font: string, override?: string): void {
  const canvas = document.createElement('canvas'); canvas.width = out.width; canvas.height = out.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Label canvas unavailable');
  ctx.imageSmoothingEnabled = false; ctx.font = font; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = override ?? css(pass.color);
  ctx.beginPath(); ctx.rect(pass.clip.left, pass.clip.top, pass.clip.right - pass.clip.left, pass.clip.bottom - pass.clip.top); ctx.clip();
  for (const line of pass.lines) if (line.text) ctx.fillText(line.text, line.x + pass.offset.x, line.baseline + pass.offset.y);
  out.drawOver(new PixelBuffer(out.width, out.height, ctx.getImageData(0, 0, out.width, out.height).data), 0, 0);
}
