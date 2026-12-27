import type { Pixmap, QdPoint, QdRect, Rgba, TileDirection, Transfer } from './engine/qd/types.js';
import type { EngineTrace } from './engine/trace.js';
import { emptyRect, offsetRect, rectXYWH } from './engine/qd/rect.js';
import { axis } from './engine/qd/axis.js';

export interface PixRect { x: number; y: number; w: number; h: number; }
export interface IconSource {
  readonly pixmap: Pixmap;
  readonly pixelSize: number | null;
  readonly unmasked: Pixmap | null;
  readonly fallback?: string;
  readonly origin?: { readonly top: number; readonly left: number } | null;
  readonly sampling?: 'equivalent' | 'different' | 'unknown' | null;
  readonly sampled?: Pixmap | null;
}
export type OutsideSource = 'transparent' | 'untouched';
export interface Region { readonly width: number; readonly height: number; readonly bits: Uint8Array; }

export function pixelIndex(p: Pick<Pixmap, 'width' | 'height'>, x: number, y: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return -1;
  const ix = Math.floor(x), iy = Math.floor(y);
  return ix < 0 || iy < 0 || ix >= p.width || iy >= p.height ? -1 : (iy * p.width + ix) * 4;
}
export function getPixel(p: Pixmap, x: number, y: number): Rgba | null {
  const i = pixelIndex(p, x, y);
  if (i < 0) return null;
  const d = p.data;
  return { r: d[i] ?? 0, g: d[i + 1] ?? 0, b: d[i + 2] ?? 0, a: d[i + 3] ?? 0 };
}
export function readPixel(p: Pixmap, x: number, y: number): [number, number, number, number] {
  const i = pixelIndex(p, x, y);
  if (i < 0) return [0, 0, 0, 0];
  const d = p.data;
  return [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0, d[i + 3] ?? 0];
}
export function setPixel(p: Pixmap, x: number, y: number, r: number, g: number, b: number, a: number): void {
  const i = pixelIndex(p, x, y);
  if (i < 0) return;
  const d = p.data;
  d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = a;
}
const packRgba = new Uint8ClampedArray(4);
const packU32 = new Uint32Array(packRgba.buffer);
export function solidRect(p: Pixmap, box: QdRect, c: Pick<Rgba, 'r' | 'g' | 'b'>, a = 255): void {
  if (!Number.isFinite(box.left) || !Number.isFinite(box.top) || !Number.isFinite(box.right) || !Number.isFinite(box.bottom)) return;
  const x0 = Math.max(0, Math.ceil(box.left)), y0 = Math.max(0, Math.ceil(box.top));
  const x1 = Math.min(p.width, Math.ceil(box.right)), y1 = Math.min(p.height, Math.ceil(box.bottom));
  if (x1 <= x0 || y1 <= y0) return;
  const d = p.data;
  if ((d.byteOffset & 3) === 0 && d.length >= p.width * p.height * 4) {
    packRgba[0] = c.r; packRgba[1] = c.g; packRgba[2] = c.b; packRgba[3] = a;
    const u32 = new Uint32Array(d.buffer, d.byteOffset, p.width * p.height);
    const color = packU32[0]!;
    if (x0 === 0 && x1 === p.width) u32.fill(color, y0 * p.width, y1 * p.width);
    else for (let y = y0; y < y1; y++) u32.fill(color, y * p.width + x0, y * p.width + x1);
    return;
  }
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) setPixel(p, x, y, c.r, c.g, c.b, a);
}
export function fillRect(p: Pixmap, box: PixRect, r: number, g: number, b: number, a = 255): void {
  solidRect(p, rectXYWH(box.x, box.y, box.w, box.h), { r, g, b }, a);
}
export function axisLine(p: Pixmap, c: Rgba, x0: number, y0: number, x1: number, y1: number): void {
  if (x0 !== x1 && y0 !== y1) throw new Error('lineTo: diagonal lines are not specified for the engine');
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) return;
  solidRect(p, {
    top: Math.floor(Math.min(y0, y1)),
    left: Math.floor(Math.min(x0, x1)),
    bottom: Math.floor(Math.max(y0, y1)) + 1,
    right: Math.floor(Math.max(x0, x1)) + 1,
  }, c, 255);
}

// Immediate writes preserve source alias order, including nonintegral addresses.
function blit(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect, masked: boolean, outside: OutsideSource,
  clip?: (x: number, y: number) => boolean, undefinedPixels?: Uint8Array, clipped = false): void {
  if (!Number.isFinite(D.left) || !Number.isFinite(D.top)
      || (!clipped && (!Number.isFinite(D.right) || !Number.isFinite(D.bottom)
        || !Number.isFinite(S.left) || !Number.isFinite(S.top) || !Number.isFinite(S.right) || !Number.isFinite(S.bottom)))) return;
  if (!clipped && (emptyRect(S) || emptyRect(D))) return;
  const dLeft = Math.floor(D.left), dTop = Math.floor(D.top);
  const dRight = clipped ? dLeft + src.width : Math.floor(D.right);
  const dBottom = clipped ? dTop + src.height : Math.floor(D.bottom);
  const sLeft = Math.floor(S.left), sTop = Math.floor(S.top);
  const sw = Math.floor(S.right) - sLeft, sh = Math.floor(S.bottom) - sTop;
  const dw = dRight - dLeft, dh = dBottom - dTop;
  if (dw <= 0 || dh <= 0 || (!clipped && (sw <= 0 || sh <= 0))) return;
  const dy0 = Math.max(0, dTop), dy1 = Math.min(dst.height, dBottom);
  const dx0 = Math.max(0, dLeft), dx1 = Math.min(dst.width, dRight);
  if (dy0 >= dy1 || dx0 >= dx1) return;
  const s = src.data, d = dst.data;
  if (!clipped && !masked && !undefinedPixels && sw === dw && sh === dh && s.buffer !== d.buffer
      && s.length >= src.width * src.height * 4 && d.length >= dst.width * dst.height * 4
      && Number.isSafeInteger(dLeft) && Number.isSafeInteger(dTop) && Number.isSafeInteger(sLeft) && Number.isSafeInteger(sTop)
      && sLeft + (dx0 - dLeft) >= 0 && sTop + (dy0 - dTop) >= 0
      && sLeft + (dx1 - dLeft) <= src.width && sTop + (dy1 - dTop) <= src.height) {
    const colStart = dx0 - dLeft, span = (dx1 - dx0) * 4;
    for (let dy = dy0; dy < dy1; dy++) {
      const row = dy - dTop;
      const si = ((sTop + row) * src.width + (sLeft + colStart)) * 4;
      const di = (dy * dst.width + dx0) * 4;
      d.set(s.subarray(si, si + span), di);
    }
    return;
  }
  const oneToOne = !clipped && sw === dw && sh === dh
    && Number.isSafeInteger(dLeft) && Number.isSafeInteger(dTop) && Number.isSafeInteger(sLeft) && Number.isSafeInteger(sTop);
  for (let dy = dy0; dy < dy1; dy++) {
    const row = dy - dTop;
    const sy = clipped ? row : oneToOne ? sTop + row : sTop + Math.min(sh - 1, Math.floor(row * sh / dh));
    const syValid = sy >= 0 && sy < src.height;
    for (let dx = dx0; dx < dx1; dx++) {
      const col = dx - dLeft;
      if (undefinedPixels?.[row * src.width + col] || (clipped && !clip!(dx, dy))) continue;
      const di = (dy * dst.width + dx) * 4;
      const sx = clipped ? col : oneToOne ? sLeft + col : sLeft + Math.min(sw - 1, Math.floor(col * sw / dw));
      const si = syValid && sx >= 0 && sx < src.width ? (sy * src.width + sx) * 4 : -1;
      if (si < 0) {
        if (!masked && outside === 'transparent') d[di] = d[di + 1] = d[di + 2] = d[di + 3] = 0;
      } else {
        const alpha = s[si + 3] ?? 0;
        if (masked && alpha === 0) continue;
        d[di] = s[si] ?? 0; d[di + 1] = s[si + 1] ?? 0; d[di + 2] = s[si + 2] ?? 0; d[di + 3] = alpha;
      }
    }
  }
}
export function transferBits(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect, mode: Transfer, outside: OutsideSource = 'transparent'): void {
  blit(dst, src, S, D, mode === 'copyMask', outside);
}
export function copyBits(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect): void { blit(dst, src, S, D, false, 'transparent'); }
export function copyMask(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect): void { blit(dst, src, S, D, true, 'transparent'); }
export function copyClipped(dst: Pixmap, src: Pixmap, at: QdPoint, clip: (x: number, y: number) => boolean, undefinedPixels?: Uint8Array): void {
  blit(dst, src, rectXYWH(0, 0, src.width, src.height), rectXYWH(at.x, at.y, src.width, src.height), false, 'transparent', clip, undefinedPixels, true);
}
export function scaleBlit(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect, mode: Transfer, trace?: EngineTrace): void {
  if (emptyRect(S) || emptyRect(D)) return;
  trace?.drawOps.push({ op: 'scale', src: S, dst: D, transfer: mode });
  transferBits(dst, src, S, D, mode);
}
export function cornerBlit(dst: Pixmap, src: Pixmap, S: QdRect, x: number, y: number, mode: Transfer, trace?: EngineTrace): void {
  const D = offsetRect(S, x - S.left, y - S.top);
  trace?.drawOps.push({ op: 'corner', src: S, dst: D, transfer: mode });
  scaleBlit(dst, src, S, D, mode, trace);
}
export function tileFastPathRow(S: QdRect, D: QdRect): 'T1' | 'T2' | null {
  return S.right - S.left === 1 && D.right - D.left > 1 ? 'T1' : S.bottom - S.top === 1 && D.bottom - D.top > 1 ? 'T2' : null;
}
export function tileBlit(dst: Pixmap, src: Pixmap, S: QdRect, D: QdRect, direction: TileDirection, mode: Transfer, trace?: EngineTrace): void {
  if (emptyRect(S) || emptyRect(D)) return;
  const sw = S.right - S.left, sh = S.bottom - S.top, vertical = sh !== D.bottom - D.top;
  const fastPath = tileFastPathRow(S, D);
  if (vertical && sw !== D.right - D.left) {
    trace?.drawOps.push({ op: 'tile', row: 'T4', src: S, dst: D, direction, transfer: mode, unspecified: 'vertical step with unequal cross widths' }); return;
  }
  trace?.drawOps.push({ op: 'tile', row: `T3,T4,${direction === 1 ? 'T5' : 'T6'}`, src: S, dst: D, direction, transfer: mode,
    axis: vertical ? 'vertical' : 'horizontal', ...(fastPath ? { fastPathDeferred: fastPath } : {}) });
  const ax = axis(!vertical), step = vertical ? sh : sw, forward = direction === 1, start = ax.a0(D), end = ax.a1(D);
  for (let cursor = forward ? start : end; forward ? cursor < end : cursor > start; cursor += forward ? step : -step) {
    const n = Math.min(step, forward ? end - cursor : cursor - start), ss = forward ? ax.a0(S) : ax.a1(S) - n, dd = forward ? cursor : cursor - n;
    transferBits(dst, src, ax.mk(ss, ss + n, ax.c0(S), ax.c1(S)), ax.mk(dd, dd + n, ax.c0(D), ax.c1(D)), mode);
  }
}
export function sourceLines(dst: Pixmap, mask: Pixmap, colours: Pixmap, S: QdRect, D: QdRect, horizontal: boolean): void {
  const n = horizontal ? S.bottom - S.top : S.right - S.left;
  for (let j = 0; j < n; j++) {
    if (horizontal ? D.top + j >= D.bottom : D.left + j >= D.right) break;
    const x = horizontal ? S.left : S.left + j, y = horizontal ? S.top + j : S.top, c = getPixel(mask, x, y);
    if (!c || c.a === 0) continue;
    axisLine(dst, getPixel(colours, x, y) ?? c, horizontal ? D.left : D.left + j, horizontal ? D.top + j : D.top,
      horizontal ? D.right - 1 : D.left + j, horizontal ? D.top + j : D.bottom - 1);
  }
}

const mod = (x: number, n: number): number => ((x % n) + n) % n;
function patternRect(dst: Pixmap, D: QdRect, pattern: Pixmap, phase: QdPoint, clear?: { src: Pixmap; S: QdRect }): void {
  const box = clear?.S ?? D;
  if (!Number.isFinite(D.left) || !Number.isFinite(D.top) || !Number.isFinite(D.right) || !Number.isFinite(D.bottom)
      || !Number.isFinite(phase.x) || !Number.isFinite(phase.y)
      || (clear && (!Number.isFinite(box.left) || !Number.isFinite(box.top) || !Number.isFinite(box.right) || !Number.isFinite(box.bottom)))) return;
  if (emptyRect(box) || pattern.width <= 0 || pattern.height <= 0) return;
  const dLeft = Math.floor(D.left), dTop = Math.floor(D.top);
  const sLeft = Math.floor(box.left), sTop = Math.floor(box.top);
  const dRight = clear ? dLeft + (Math.floor(box.right) - sLeft) : Math.floor(D.right);
  const dBottom = clear ? dTop + (Math.floor(box.bottom) - sTop) : Math.floor(D.bottom);
  const dy0 = Math.max(0, dTop), dy1 = Math.min(dst.height, dBottom);
  const dx0 = Math.max(0, dLeft), dx1 = Math.min(dst.width, dRight);
  if (dy0 >= dy1 || dx0 >= dx1) return;
  const d = dst.data, s = pattern.data, pw = pattern.width, ph = pattern.height;
  const px = Math.floor(phase.x), py = Math.floor(phase.y);
  const cols = new Int32Array(dx1 - dx0);
  for (let x = dx0; x < dx1; x++) cols[x - dx0] = mod(x - px, pw) * 4;
  for (let y = dy0; y < dy1; y++) {
    const rowOff = mod(y - py, ph) * pw * 4;
    const sy = sTop + (y - dTop);
    for (let x = dx0; x < dx1; x++) {
      if (clear) {
        const i = pixelIndex(clear.src, sLeft + (x - dLeft), sy);
        if (i >= 0 && (clear.src.data[i + 3] ?? 0) !== 0) continue;
      }
      const di = (y * dst.width + x) * 4, si = rowOff + cols[x - dx0]!;
      d[di] = s[si] ?? 0; d[di + 1] = s[si + 1] ?? 0; d[di + 2] = s[si + 2] ?? 0; d[di + 3] = s[si + 3] ?? 0;
    }
  }
}
export function fillPattern(dst: Pixmap, D: QdRect, pattern: Pixmap, phase: QdPoint, trace?: EngineTrace, row?: string): void {
  if (emptyRect(D) || pattern.width <= 0 || pattern.height <= 0) return;
  trace?.drawOps.push({ op: 'fillPattern', ...(row ? { row } : {}), dst: D, phase: { x: phase.x, y: phase.y }, pattern: { width: pattern.width, height: pattern.height } });
  patternRect(dst, D, pattern, phase);
}
export function eraseRect(dst: Pixmap, D: QdRect, c: Rgba, trace?: EngineTrace, row?: string): void {
  if (emptyRect(D)) return;
  trace?.drawOps.push({ op: 'erase', ...(row ? { row } : {}), dst: D, rgb: { r: c.r, g: c.g, b: c.b } });
  solidRect(dst, D, c);
}
export function fillMaskClearRegion(dst: Pixmap, icon: Pixmap, S: QdRect, at: QdPoint, pattern: Pixmap, phase: QdPoint, trace?: EngineTrace, row?: string): void {
  if (emptyRect(S) || pattern.width <= 0 || pattern.height <= 0) return;
  trace?.drawOps.push({ op: 'fillRegion', row: `${row ? `${row},` : ''}R1,F1,F2`, src: S, at: { x: at.x, y: at.y }, phase: { x: phase.x, y: phase.y } });
  patternRect(dst, rectXYWH(at.x, at.y, S.right - S.left, S.bottom - S.top), pattern, phase, { src: icon, S });
}
export function newRegion(p: { width: number; height: number }): Region { return { width: p.width, height: p.height, bits: new Uint8Array(p.width * p.height) }; }
export function regionHas(r: Region, x: number, y: number): boolean { return x >= 0 && y >= 0 && x < r.width && y < r.height && r.bits[y * r.width + x] === 1; }
function maskRect(r: Region, box: QdRect, value: number): void {
  for (let y = Math.max(0, box.top); y < Math.min(r.height, box.bottom); y++)
    for (let x = Math.max(0, box.left); x < Math.min(r.width, box.right); x++) r.bits[y * r.width + x] = value;
}
export function regionAddRect(r: Region, box: QdRect): void { maskRect(r, box, 1); }
export function regionSubtractRect(r: Region, box: QdRect): void { maskRect(r, box, 0); }
export function regionAddMappedMask(r: Region, src: Pixmap, S: QdRect, D: QdRect): void {
  if (!Number.isFinite(S.left) || !Number.isFinite(S.top) || !Number.isFinite(S.right) || !Number.isFinite(S.bottom)
      || !Number.isFinite(D.left) || !Number.isFinite(D.top) || !Number.isFinite(D.right) || !Number.isFinite(D.bottom)) return;
  if (emptyRect(S) || emptyRect(D)) return;
  const dLeft = Math.floor(D.left), dTop = Math.floor(D.top);
  const dRight = Math.floor(D.right), dBottom = Math.floor(D.bottom);
  const dw = dRight - dLeft, dh = dBottom - dTop;
  const sLeft = Math.floor(S.left), sTop = Math.floor(S.top);
  const sw = Math.floor(S.right) - sLeft, sh = Math.floor(S.bottom) - sTop;
  if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return;
  const dy0 = Math.max(0, dTop), dy1 = Math.min(r.height, dBottom);
  const dx0 = Math.max(0, dLeft), dx1 = Math.min(r.width, dRight);
  for (let dy = dy0; dy < dy1; dy++) {
    const row = dy - dTop;
    const sy = sTop + Math.min(sh - 1, Math.floor(row * sh / dh));
    for (let dx = dx0; dx < dx1; dx++) {
      const col = dx - dLeft;
      const si = pixelIndex(src, sLeft + Math.min(sw - 1, Math.floor(col * sw / dw)), sy);
      if (si >= 0 && (src.data[si + 3] ?? 0) !== 0) r.bits[dy * r.width + dx] = 1;
    }
  }
}
/** The masked source repeated 1:1 at its own pitch on both axes, clipped to `D`: forward from D's top-left,
 *  reverse from its bottom-right (hit-regions TR3, TR4). */
export function regionAddTiledMask(r: Region, src: Pixmap, S: QdRect, D: QdRect, direction: TileDirection): void {
  if (emptyRect(S) || emptyRect(D)) return;
  const sw = S.right - S.left, sh = S.bottom - S.top, fwd = direction === 1;
  const ox = fwd ? D.left : D.right - sw * Math.ceil((D.right - D.left) / sw);
  const oy = fwd ? D.top : D.bottom - sh * Math.ceil((D.bottom - D.top) / sh);
  for (let y = oy; y < D.bottom; y += sh) for (let x = ox; x < D.right; x += sw) {
    const l = Math.max(x, D.left), t = Math.max(y, D.top), rr = Math.min(x + sw, D.right), b = Math.min(y + sh, D.bottom);
    regionAddMappedMask(r, src, offsetRect(rectXYWH(l, t, rr - l, b - t), S.left - x, S.top - y), rectXYWH(l, t, rr - l, b - t));
  }
}
export function insideBounds(p: Pixmap, r: QdRect): boolean { return r.left >= 0 && r.top >= 0 && r.right <= p.width && r.bottom <= p.height; }
export function iconBlit(dst: Pixmap, icon: IconSource, S: QdRect, D: QdRect, trace?: EngineTrace, row?: string): void {
  if (emptyRect(S) || emptyRect(D)) return;
  if (icon.pixelSize === 1) {
    trace?.drawOps.push({ op: 'iconBlit', row: `${row ? `${row},` : ''}I2`, src: S, dst: D, transfer: 'copyMask' });
    transferBits(dst, icon.pixmap, S, D, 'copyMask'); return;
  }
  if (icon.pixelSize !== null && icon.unmasked) {
    trace?.drawOps.push({ op: 'iconBlit', row: `${row ? `${row},` : ''}I3`, src: S, dst: D, transfer: 'copyBits' });
    transferBits(dst, icon.unmasked, S, D, 'copyBits', 'untouched'); return;
  }
  trace?.drawOps.push({ op: 'iconBlit', row: `${row ? `${row},` : ''}I3`, src: S, dst: D, transfer: 'copyMask',
    ...(icon.fallback ? { fallback: icon.fallback } : {}),
    ...(icon.fallback && icon.pixelSize !== null ? {} : { unimplemented: 'pixel depth or unmasked pixels unavailable; drawn masked' }) });
  transferBits(dst, icon.pixmap, S, D, 'copyMask');
}

export function drawOver(dst: Pixmap, src: Pixmap, dx: number, dy: number, clip?: PixRect): void {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
  const ox = Math.floor(dx), oy = Math.floor(dy);
  let x0 = Math.max(0, -ox), y0 = Math.max(0, -oy);
  let x1 = Math.min(src.width, dst.width - ox), y1 = Math.min(src.height, dst.height - oy);
  if (clip) {
    if (!Number.isFinite(clip.x) || !Number.isFinite(clip.y) || !Number.isFinite(clip.w) || !Number.isFinite(clip.h)) return;
    x0 = Math.max(x0, Math.ceil(clip.x - dx));
    y0 = Math.max(y0, Math.ceil(clip.y - dy));
    x1 = Math.min(x1, Math.ceil(clip.x + clip.w - dx));
    y1 = Math.min(y1, Math.ceil(clip.y + clip.h - dy));
  }
  if (x0 >= x1 || y0 >= y1) return;
  const s = src.data, d = dst.data, sw = src.width, dw = dst.width;
  for (let y = y0; y < y1; y++) {
    let si = (y * sw + x0) * 4;
    let di = ((oy + y) * dw + (ox + x0)) * 4;
    for (let x = x0; x < x1; x++, si += 4, di += 4) {
      const a = s[si + 3] ?? 0;
      if (a === 0) continue;
      const r = s[si] ?? 0, g = s[si + 1] ?? 0, b = s[si + 2] ?? 0;
      if (a === 255) {
        d[di] = r; d[di + 1] = g; d[di + 2] = b; d[di + 3] = 255;
        continue;
      }
      const sa = a / 255, inv = 1 - sa;
      d[di] = Math.round(r * sa + (d[di] ?? 0) * inv);
      d[di + 1] = Math.round(g * sa + (d[di + 1] ?? 0) * inv);
      d[di + 2] = Math.round(b * sa + (d[di + 2] ?? 0) * inv);
      const da = d[di + 3] ?? 0;
      d[di + 3] = a > da ? a : da;
    }
  }
}
export function nineSlice(dst: Pixmap, src: Pixmap, S: PixRect, ins: { l: number; t: number; r: number; b: number }, D: PixRect, mode: 'stretch' | 'tile' = 'stretch'): void {
  const l = Math.max(0, Math.min(ins.l, Math.floor(S.w / 2))), r = Math.max(0, Math.min(ins.r, S.w - l));
  const t = Math.max(0, Math.min(ins.t, Math.floor(S.h / 2))), b = Math.max(0, Math.min(ins.b, S.h - t));
  const columns = [[0, 0, l, l], [l, l, S.w - l - r, D.w - l - r], [S.w - r, D.w - r, r, r]] as const;
  const rows = [[0, 0, t, t], [t, t, S.h - t - b, D.h - t - b], [S.h - b, D.h - b, b, b]] as const;
  // Preserve corners-before-bands ordering, including overlapping small targets.
  for (const [col, row] of [[0, 0], [2, 0], [0, 2], [2, 2], [1, 0], [1, 2], [0, 1], [2, 1], [1, 1]] as const) {
    const [sx, dx, w, W] = columns[col], [sy, dy, h, H] = rows[row];
    if (w <= 0 || h <= 0 || W <= 0 || H <= 0) continue;
    const source = rectXYWH(S.x + sx, S.y + sy, w, h), target = rectXYWH(D.x + dx, D.y + dy, W, H);
    if (mode !== 'tile' || col !== 1 && row !== 1) { copyBits(dst, src, source, target); continue; }
    for (let y = 0; y < H; y += h) for (let x = 0; x < W; x += w) {
      const rw = Math.min(w, W - x), rh = Math.min(h, H - y);
      copyBits(dst, src, rectXYWH(source.left, source.top, rw, rh), rectXYWH(D.x + (dx + x), D.y + (dy + y), rw, rh));
    }
  }
}
export function rasterToImageData(p: Pixmap): ImageData {
  const image = new ImageData(p.width, p.height); image.data.set(p.data); return image;
}
