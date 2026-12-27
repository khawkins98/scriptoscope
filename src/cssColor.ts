// Shared 1x1 canvas CSS color decoder, scoped per Document instance so Node
// tests that swap globalThis.document never share a stale mock context.
type RgbaTuple = readonly [number, number, number, number];
const decoders = new WeakMap<object, { ctx: CanvasRenderingContext2D; cache: Map<string, RgbaTuple> }>();

export function parseCssRgba(value: string): RgbaTuple {
  const doc = globalThis.document as unknown as object | undefined;
  let entry = doc ? decoders.get(doc) : undefined;
  if (!entry) {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d', { willReadFrequently: true }) ?? canvas.getContext('2d')!;
    if (ctx.canvas) { ctx.canvas.width = 1; ctx.canvas.height = 1; }
    entry = { ctx, cache: new Map() };
    if (doc) decoders.set(doc, entry);
  }
  const hit = entry.cache.get(value);
  if (hit) return hit;
  const { ctx } = entry;
  ctx.clearRect?.(0, 0, 1, 1);
  ctx.fillStyle = '#000000';
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const p = ctx.getImageData(0, 0, 1, 1).data;
  const rgba: RgbaTuple = [p[0]!, p[1]!, p[2]!, p[3]!];
  if (entry.cache.size >= 256) entry.cache.clear();
  entry.cache.set(value, rgba);
  return rgba;
}
