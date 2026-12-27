import { prepareButtonPainter, registerButtonPainter, unregisterButtonPainter } from './buttonComposition.js';
import { ManagedContentPort, type ManagedControlPort } from './managedContentPort.js';
import { repaintControlCanvas } from './canvasPublication.js';
// Interactivity layer — wires real interaction onto the rendered chrome/controls.
//
// The compositor already renders per-STATE cicns (ControlState normal/pressed/
// disabled/inactive; renderWindow active/inactive), so interaction is a thin
// event → state → re-render layer, NOT new pixel logic. Because composing is
// async (cicn loading) we PRE-RENDER the discrete states once and swap the
// canvas instantly on events (snappy, no async mid-interaction). Each control is
// a non-semantic cicn canvas, so we wrap it in a FOCUSABLE element carrying the
// ARIA role + keyboard handlers.
//
// ─────────────────────────────────────────────────────────────────────────────
// NAVIGATION MAP
// ─────────────────────────────────────────────────────────────────────────────
// This file ships TWO related layers in one module:
//
//   1) INTERACTIVE CONTROL PRIMITIVES — buttons,
//      disclosure triangles, sliders, scrollbars. Pure DOM widgets that wrap a
//      composed cicn canvas with role/tabIndex/aria + keyboard handlers. Used
//      both by the WindowManager (for its internal controls) and by consumer
//      code (via the public exports). See sections marked `// ── <name> ──`.
//
//      KEY PRIMITIVES:
//        interactiveButton              — focusable cicn-faced button
//        interactiveDisclosure          — twisty widget with aria-expanded
//        interactiveSlider              — role=slider with arrow-key support
//        interactiveScrollbar           — role=scrollbar (used by WindowManager
//                                         internally for the themed window
//                                         scrollbars)
//        titleWidgetHits                — title-bar hit-test rect resolver
//
//   2) WINDOW MANAGER — class `WindowManager`. Owns per-window state (active,
//      collapsed, zoomed, theme, opts) and rebuilds the chrome on state changes.
//      All chrome lives inside the host's shadow root (per ADR-0001 Decision 2);
//      consumer content lives in light DOM and is rendered via <slot> inside
//      .scriptoscope-content. See LEARNINGS 2026-05-28 "Shadow DOM gotchas" for the
//      staleness-check semantics that changed when chrome moved to shadow.
//
//      KEY ENTRY POINTS:
//        WindowManager.add(theme, opts, handlers, extra)   create + render
//        WindowManager.render(entry)                       rebuild chrome
//                                                          (frequency contract
//                                                          documented above the
//                                                          method)
//        WindowManager.focus(entry)                        active-state flip
//                                                          (renders only the
//                                                          windows whose active
//                                                          state actually changed)
//        WindowManager.retheme(theme)                      reskin every window
//        WindowManager.setContentSize(host, w, h)          content-fit resize
//        WindowManager.toggleCollapse/Zoom(entry)          shade / fit-to-content
//        WindowManager.remove(host)                        drop a window
//
//      INTERNAL HELPERS:
//        render(entry)                  → calls renderWindow() + overlayWidgets()
//                                         + wireMoveResize() + wireScrollbars()
//        overlayWidgets(entry, win, …)  → transparent <button>s over the title
//                                         widgets (close/zoom/collapse + DOM
//                                         twins for a11y)
//        wireMoveResize(entry, win, …)  → title-bar drag (CSS-only, no render)
//                                         + grow-box resize (ghost outline during
//                                         drag; render on mouseup)
//        wireScrollbars(entry, win)     → themed scrollbar wiring per axis (see
//                                         wireScrollbarAxis)
//        wireScrollbarAxis(...)         → per-axis bar element + listeners
//
// CROSS-FILE RELATIONSHIPS:
//   composeChrome.ts                     → static chrome geometry (the pixel
//                                          recipe Scriptoscope walks); produces a
//                                          ComposedChrome attached to the
//                                          rendered win as _scriptoscopeComposed
//   renderWindow.ts                      → wraps the composed chrome in a DOM
//                                          subtree (.scriptoscope-window > canvas + slot)
//   declarative/ScriptoscopeWindow.ts           → the consumer-facing wrapper that
//                                          calls manager.add() with light-DOM
//                                          slotted content
//
// RENDER FREQUENCY CONTRACT: see the comment block above WindowManager.render().
// Locked in 2026-05-28 audit (commit 6f9b285); don't introduce per-mousemove
// repaints.
// ─────────────────────────────────────────────────────────────────────────────

import { resolveWindowSelection, resolveCollapsedWindowTypeSlug } from './resolveWindowType.js';
import { canonicalWindowTypeSlug } from './wndCascade.js';
import { listenUntilAborted } from './listenUntilAborted.js';
import {
  composeDisclosure, composeSliderWithLayout, composeScrollbarFrame, type SliderFrame, type SliderOptions,
  type ScrollbarFrame, type ScrollbarOptions,
  baselineButton, bufferToCanvas, KEY_ACTIVATE,
  type ButtonOptions, type ControlState, composeProgressFrame, type ProgressOptions,
} from './controls.js';
import { newProgressRecord, progressIdleAdvance, progressSetData, type ProgressRecord } from './engine/families/progress.js';
import { PROGRESS_DATA, PROGRESS_FACADE_TICKS } from './engine/tables/progress.js';
import { SLIDER_HOST_BODY_BACKGROUND } from './engine/tables/slider.js';
import { platinumSliderWithLayout, platinumScrollbar } from './platinum.js';
import { findPositionedAncestor, offsetInContainingBlock, pointInElement, viewportFrame } from './positioning.js';
import { debug } from './debug.js';
import { parseHit, regionGeometry, targetIntersections, type RegionGeometry, type NativeRect, type HitMode } from './hitRegion.js';
import { renderWindow, resolveTitleWidgetRects, type RenderWindowOptions } from './renderWindow.js';
import type { PixelBuffer } from './pixelBuffer.js';
import type { SliderComposition, SliderLayout } from './sliderLayout.js';
import type { ComposedChrome } from './composeChrome.js';
import type { LoadedTheme, WindowState } from './types.js';
import { themeView, type ThemeInput } from './ownedTheme.js';

type Orientation = 'horizontal' | 'vertical';
const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));

type ScrollbarPart = NonNullable<ScrollbarOptions['pressedPart']>;
// Window scrollbar auto-repeat (#567). Compatibility policy, not decode: TrackControl repeats the
// application's action procedure for as long as the button is held, and no docs/spec source gives a
// delay or rate. These approximate the classic keyboard repeat defaults: a pause, then ~20 steps/s.
const REPEAT_DELAY_MS = 400;
const REPEAT_INTERVAL_MS = 50;
// The frame each window scrollbar last painted (null: the procedural fallback), keyed by its
// persistent bar element (#535). A re-wire keeps hit-testing the canvas still on screen until
// its own first paint lands, instead of treating a press as a drag (#567).
const paintedScrollbars = new WeakMap<HTMLElement, ScrollbarFrame | null>();

// The bottom-right resize zone, measured inward from the window's right/bottom edges (unscaled px).
// A scheme grow box sets the button and scrollbar clearance to its own gripper. Without artwork,
// this is only the button's bounding box: its hit surface is clipped to an L along the frame,
// leaving the content corner available to a single-axis scrollbar (#640).
// Compatibility policy, not decoded kDEF behaviour: window scrollbars and this button are an
// app-layer overlay (#524).
const growZone = (c: ComposedChrome): { w: number; h: number } => c.growBox
  ? { w: c.fullWidth - c.growBox.x, h: c.fullHeight - c.growBox.y }
  : { w: c.frame.right + 15, h: c.frame.bottom + 15 };

// One window drag (title bar or grow box) from pointerdown to release (#563). Capturing the pointer on
// `el` keeps moves arriving from outside the window, even over elements that swallow them. A
// pointercancel or lost capture ends the drag through `cancel`, so nothing is left to commit later.
function trackDrag(el: HTMLElement, down: PointerEvent, move: (e: PointerEvent) => void,
  up: (e: PointerEvent) => void, cancel: () => void, signal?: AbortSignal): void {
  if (signal?.aborted) return;
  const id = down.pointerId;
  const stop = (): void => {
    for (const [t, l] of listeners) document.removeEventListener(t, l);
    signal?.removeEventListener('abort', abort);
  };
  const abort = (): void => {
    stop(); cancel();
    try { if (el.hasPointerCapture(id)) el.releasePointerCapture(id); } catch { /* capture already ended */ }
  };
  const on = (f: (e: PointerEvent) => void) => (e: PointerEvent): void => {
    if (signal?.aborted || e.pointerId !== id) return;
    if (e.type !== 'pointermove') stop();
    f(e);
  };
  const listeners = [['pointermove', on(move)], ['pointerup', on(up)],
    ['pointercancel', on(cancel)], ['lostpointercapture', on(cancel)]] as const;
  for (const [t, l] of listeners) document.addEventListener(t, l);
  signal?.addEventListener('abort', abort, { once: true });
  // demo/explicit-layout.mjs uses this capture (gotpointercapture / lostpointercapture) as
  // its drag-active signal, so it never persists the hot loop's uncommitted left/top (#581).
  try { el.setPointerCapture(id); } catch { /* the pointer is already gone: document tracking still ends it */ }
}

// Internal ownership hook used by declarative promotion. Not part of the package exports.
const controlDisposers = new WeakMap<HTMLElement, () => void>();
export function disposeInteractiveControl(el: HTMLElement): void {
  controlDisposers.get(el)?.();
  controlDisposers.delete(el);
}

// ── Button ──────────────────────────────────────────────────────────────────
export interface InteractiveButtonOptions extends ButtonOptions {
  /** Fired on a completed click / Space / Enter (not while merely pressed). */
  onClick?: () => void;
  scale?: number;
}

/**
 * A themed push button that depresses on press (the scheme's pressed cicn) and
 * fires `onClick` on release / keyboard activation. Falls back to the native
 * baseline button when either required face lacks an admitted paint stage.
 */
export async function interactiveButton(
  theme: ThemeInput,
  opts: InteractiveButtonOptions = {},
  /** Internal promotion lifetime; omitted for detached imperative preparation. */
  signal?: AbortSignal,
): Promise<HTMLElement> {
  const current = (): void => { if (signal?.aborted) throw new DOMException('Button preparation aborted', 'AbortError'); };
  current();
  const { onClick, scale = 1, ...bo } = opts;
  const painter = await prepareButtonPainter(theme, bo, scale, signal);
  current();
  const el = painter ? document.createElement('button') : baselineButton(bo.label ?? '', bo);
  el.type = 'button';
  el.disabled = !!bo.disabled;
  if (painter) {
    el.className = 'scriptoscope-button';
    if (bo.label) el.setAttribute('aria-label', bo.label);
    Object.assign(el.style, {
      display: 'inline-block', lineHeight: '0', userSelect: 'none', margin: '0',
      padding: '0', border: '0', background: 'transparent', appearance: 'none',
      cursor: bo.disabled ? 'default' : 'pointer', outlineOffset: '2px',
    } satisfies Partial<CSSStyleDeclaration>);
    el.appendChild(painter.canvas);
    registerButtonPainter(el, painter);
  }
  const events = new AbortController();
  controlDisposers.set(el, () => { painter?.dispose(); unregisterButtonPainter(el); events.abort(); });
  if (onClick) listenUntilAborted(events.signal, el, 'click', () => { if (!el.matches(':disabled')) onClick(); });
  if (painter) {
    // These handlers paint feedback only. The native button owns activation,
    // canceled presses, keyboard defaults, focus and disabled/form semantics.
    listenUntilAborted(events.signal, el, 'pointerdown', e => { if (e.button === 0 && !el.matches(':disabled')) painter.press(true); });
    for (const type of ['pointerup', 'pointerleave', 'pointercancel', 'blur'] as const)
      listenUntilAborted(events.signal, el, type, () => painter.press(false));
    listenUntilAborted(events.signal, el, 'keydown', e => { if (KEY_ACTIVATE(e) && !el.matches(':disabled')) painter.press(true); });
    listenUntilAborted(events.signal, el, 'keyup', e => { if (KEY_ACTIVATE(e)) painter.press(false); });
  }
  return el;
}

// ── Disclosure triangle ───────────────────────────────────────────────────────
export interface InteractiveDisclosureOptions {
  /** Initial state: 'right' = collapsed, 'down' = expanded. Default 'right'. */
  open?: boolean;
  scale?: number;
  onToggle?: (open: boolean) => void;
}

/**
 * A disclosure triangle that flips right↔down on click/keyboard and reports the
 * open state via `onToggle` (wire it to show/hide content).
 */
export async function interactiveDisclosure(
  theme: ThemeInput,
  opts: InteractiveDisclosureOptions = {},
): Promise<HTMLElement> {
  const { scale = 1, onToggle } = opts;
  let open = opts.open ?? false;
  const closedBuf = await composeDisclosure(theme, { direction: 'right' });
  const openBuf = await composeDisclosure(theme, { direction: 'down' });

  const el = document.createElement('span');
  el.className = 'scriptoscope-disclosure';
  el.setAttribute('role', 'button');
  el.tabIndex = 0;
  el.setAttribute('aria-expanded', String(open));
  Object.assign(el.style, { display: 'inline-block', lineHeight: '0', cursor: 'pointer', outlineOffset: '2px' });

  const paint = (): void => {
    const buf = open ? openBuf : closedBuf;
    el.replaceChildren();
    if (buf) el.appendChild(bufferToCanvas(buf, scale));
    else { el.textContent = open ? '▼' : '▶'; el.style.lineHeight = '1'; el.style.font = '11px system-ui'; }
    el.setAttribute('aria-expanded', String(open));
  };
  paint();

  const toggle = (): void => { open = !open; paint(); if (onToggle) onToggle(open); };
  el.addEventListener('click', toggle);
  el.addEventListener('keydown', (e) => { if (KEY_ACTIVATE(e)) { e.preventDefault(); toggle(); } });
  return el;
}

// ── Slider / scrollbar (drag) ─────────────────────────────────────────────────
export interface InteractiveSliderOptions {
  orientation?: Orientation;
  length?: number;
  /** Initial thumb position, 0..1. */
  value?: number;
  scale?: number;
  onChange?: (value: number) => void;
}
export interface InteractiveScrollbarOptions extends InteractiveSliderOptions {
  /** Thumb size as a fraction of the track, 0..1. */
  thumbExtent?: number;
}

/**
 * Shared 1-D drag wiring. Sliders use their committed composition layout;
 * controls without a layout retain their canvas mapping. Render in
 * the pressed state while dragging. The re-compose is async (cicn loading) so
 * it's coalesced to one per animation frame; `onChange` fires immediately. The
 * element is a `role=slider` with arrow-key support.
 */
async function buildDraggable(
  el: HTMLElement,
  orientation: Orientation,
  initial: number,
  scale: number,
  compose: (value: number, state: ControlState, signal: AbortSignal) => Promise<PixelBuffer | SliderComposition | null> | PixelBuffer,
  onChange?: (value: number) => void,
  native?: { input: HTMLInputElement; active(): boolean },
): Promise<void> {
  let value = clamp01(initial);
  let dragging = false;
  let stopDrag = (): void => {};
  let raf = 0;
  let paintVersion = 0;
  let paintedLayout: SliderLayout | null = null;
  let paintedCanvas: HTMLCanvasElement | null = null;
  let nativeDrag: { axisLength: number; travel: number; pointer: number; value: number; exact: string; direction: 1 | -1 } | null = null;
  const events = new AbortController();
  controlDisposers.set(el, () => {
    events.abort();
    paintVersion++;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  });
  if (native) el.setAttribute('aria-hidden', 'true');
  else {
    el.setAttribute('role', 'slider');
    el.setAttribute('aria-orientation', orientation);
    el.setAttribute('aria-valuemin', '0');
    el.setAttribute('aria-valuemax', '100');
    el.tabIndex = 0;
  }
  Object.assign(el.style, {
    display: 'inline-block', lineHeight: '0', userSelect: 'none',
    touchAction: 'none', cursor: 'pointer', outlineOffset: '2px',
    // Opt out of any flex parent's align-items:stretch — otherwise the element grows wider than the
    // canvas inside it, and the hit-test rect no longer matches what the user sees (clicking the
    // visible thumb lands somewhere far off the actual value). Slider lived in the Inspector's
    // `.row.col` (flex column, stretch) which made the element 220px wide around a 120px canvas.
    alignSelf: 'start', verticalAlign: 'middle',
  } satisfies Partial<CSSStyleDeclaration>);

  const disabled = (): boolean => native?.input.matches(':disabled') ?? false;
  const live = (): boolean => !events.signal.aborted && (!native || native.active());
  let dragStart = '';
  let pointerId = 0;
  const setDragging = (next: boolean): void => {
    dragging = next;
    if (next) activeDrags.add(el);
    else activeDrags.delete(el);
  };
  events.signal.addEventListener('abort', () => activeDrags.delete(el), { once: true });
  const repaint = async (): Promise<void> => {
    if (events.signal.aborted) return;
    const version = ++paintVersion;
    let composed: PixelBuffer | SliderComposition | null;
    try { composed = await compose(value, disabled() ? 'disabled' : dragging ? 'pressed' : 'normal', events.signal); }
    catch (error) {
      if (events.signal.aborted || version !== paintVersion) return;
      throw error;
    }
    if (events.signal.aborted || version !== paintVersion) return;
    const frame = composed && 'buffer' in composed ? composed : null;
    const buf = frame ? frame.buffer : composed as PixelBuffer | null;
    if (buf) {
      // Canvas and the geometry that actually drew it commit together. A stale
      // async pressed/normal paint may replace neither half of this pair.
      if (paintedCanvas && !native) {
        repaintControlCanvas(paintedCanvas, buf, scale);
        if (paintedCanvas.parentElement !== el) el.replaceChildren(paintedCanvas);
      }
      else {
        paintedCanvas = bufferToCanvas(buf, scale);
        el.replaceChildren(paintedCanvas);
      }
      paintedLayout = frame?.layout ?? null;
    }
    if (!native) el.setAttribute('aria-valuenow', String(Math.round(value * 100)));
  };
  await repaint();
  // Exposed visual setter — mirrors `_scriptoscopeSetChecked` on toggles.
  // Used by `promoteControl`'s bfcache resync (pageshow.persisted) to push
  // the restored native input value back into the themed face when the
  // browser silently rehydrated form state. Sync (returns immediately;
  // repaint is rAF-scheduled).
  (el as unknown as { _scriptoscopeSetValue: (v: number) => void })._scriptoscopeSetValue = (v: number) => {
    if (events.signal.aborted) return;
    value = native ? nativeRangeValue(native.input) : clamp01(v);
    schedule();
  };

  // Map pointer→value against the CANVAS rect (the actual visual surface), not the element rect.
  // The element can be stretched by a parent layout; the canvas always reflects what the user sees.
  // Local CSS pixels, not the bounding rect, so a rotated ancestor (#519) keeps the axis.
  const valueAt = (e: PointerEvent): number => {
    const canvas = el.querySelector('canvas');
    const p = pointInElement(canvas ?? el, e.clientX, e.clientY);
    const t = orientation === 'horizontal' ? p.x / p.width : p.y / p.height;
    return clamp01(t);
  };
  // A painted layout whose value runs against the axis (the engine slider's
  // vertical minimum is at the bottom, slider §5.2) flips the pointer fraction.
  const spatialValue = (t: number): number => (paintedLayout?.valueDirection === -1 ? 1 - t : t);
  const nativePoint = (e: PointerEvent, axisLength: number): { axis: number; x: number; y: number; inside: boolean } | null => {
    const canvas = el.querySelector('canvas');
    if (!canvas) return null;
    const p = pointInElement(canvas, e.clientX, e.clientY);
    if (!(p.width > 0 && p.height > 0)) return null;
    const x = p.x * canvas.width / p.width;
    const y = p.y * canvas.height / p.height;
    return { x, y, axis: orientation === 'horizontal' ? p.x * axisLength / p.width : p.y * axisLength / p.height,
      inside: p.x >= 0 && p.x <= p.width && p.y >= 0 && p.y <= p.height };
  };
  const schedule = (): void => { if (!events.signal.aborted && !raf) raf = requestAnimationFrame(() => { raf = 0; void repaint(); }); };
  const update = (position: number, exact?: string): void => {
    if (!live() || disabled()) return;
    if (native) {
      const input = native.input, before = input.value, beforeNumber = input.valueAsNumber;
      const { min, max } = nativeRangeBounds(input);
      // The native setter applies min/max, fractional step and step-base rules.
      const span = max - min;
      if (exact !== undefined) {
        if (input.value !== exact) input.value = exact;
      } else input.valueAsNumber = Number.isFinite(span) ? min + position * span
        : (1 - position) * min + position * max;
      // Firefox can retain lexical values such as "025". A setter that
      // sanitizes back to the same number must not manufacture an input event
      // (or a later commit) solely by canonicalizing that string.
      if (input.valueAsNumber === beforeNumber && input.value !== before) input.value = before;
      else if (nativeDrag && input.valueAsNumber === Number(nativeDrag.exact)) input.value = nativeDrag.exact;
      value = nativeRangeValue(input);
      if (input.valueAsNumber !== beforeNumber) input.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    } else { value = position; onChange?.(value); }
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    if (native || nativeDrag) {
      if (!nativeDrag || nativeDrag.travel <= 0) return;
      const point = nativePoint(e, nativeDrag.axisLength);
      if (!point) return;
      const delta = point.axis - nativeDrag.pointer;
      // Use the exact native starting value, not inversion of rounded raster
      // coordinates. Returning to the same pointer coordinate restores it too.
      update(clamp01(nativeDrag.value + nativeDrag.direction * delta / nativeDrag.travel), native && delta === 0 ? nativeDrag.exact : undefined);
    } else update(spatialValue(valueAt(e)));
    schedule();
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerId !== pointerId) return;
    setDragging(false);
    nativeDrag = null;
    stopDrag();
    if (native && live() && !disabled() && native.input.valueAsNumber !== Number(dragStart)) {
      native.input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    void repaint();
  };
  listenUntilAborted(events.signal, el, 'pointerdown', (e) => {
    const mapped = !!native || paintedLayout !== null;
    if (!live() || disabled() || (e.button ?? 0) !== 0 || dragging) return;
    // A stretched wrapper can have blank space outside its real canvas. Only
    // the canvas begins native interaction; an active drag may leave its bounds.
    const layout = mapped ? paintedLayout : null;
    const point = layout ? nativePoint(e, layout.axisLength) : null;
    if (mapped && (!layout || !point?.inside)) return;
    e.preventDefault();
    if (native) {
      native.input.focus({ preventScroll: true }); dragStart = native.input.value;
      value = nativeRangeValue(native.input);
    }
    setDragging(true); pointerId = e.pointerId;
    if (mapped && layout && point) {
      const thumb = layout.thumb;
      const grabbed = thumb && point.x >= thumb.x && point.x < thumb.x + thumb.w
        && point.y >= thumb.y && point.y < thumb.y + thumb.h;
      const travel = thumb ? layout.travelEnd - layout.travelStart : layout.axisLength;
      const direction = layout.valueDirection ?? 1;
      if (!grabbed && travel > 0) {
        // Explicit track policy: center an existing thumb under the pointer.
        // A track without thumb art uses its full axis. Zero travel is inert.
        const half = thumb ? (orientation === 'horizontal' ? thumb.w : thumb.h) / 2 : 0;
        // Without thumb art the full axis has no corner inset either (slider TRK4).
        const spatial = (point.axis - (thumb ? layout.travelStart : 0) - half) / travel;
        update(clamp01(direction === 1 ? spatial : 1 - spatial));
      }
      nativeDrag = { axisLength: layout.axisLength, travel, pointer: point.axis,
        value: native ? nativeRangeValue(native.input) : value, exact: native?.input.value ?? '', direction };
    } else update(spatialValue(valueAt(e)));
    if (!live()) return;
    stopDrag();
    const removeMove = listenUntilAborted(events.signal, window, 'pointermove', onMove);
    const removeUp = listenUntilAborted(events.signal, window, 'pointerup', onUp);
    const removeCancel = listenUntilAborted(events.signal, window, 'pointercancel', event => {
      if (event.pointerId !== pointerId) return;
      setDragging(false); nativeDrag = null; stopDrag(); void repaint();
    });
    stopDrag = () => { removeMove(); removeUp(); removeCancel(); };
    void repaint();
  });
  if (!native) listenUntilAborted(events.signal, el, 'keydown', (e) => {
    const step = e.shiftKey ? 0.1 : 0.05;
    let next = value;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = clamp01(value + step);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = clamp01(value - step);
    else return;
    e.preventDefault();
    value = next;
    onChange?.(value);
    void repaint();
  });
  if (native) {
    let lastDisabled: boolean | undefined = disabled();
    const sync = (): void => {
      if (events.signal.aborted) return;
      const next = nativeRangeValue(native.input), off = disabled();
      const changed = next !== value || off !== lastDisabled;
      value = next; lastDisabled = off;
      el.setAttribute('aria-disabled', String(off));
      el.style.cursor = off ? 'default' : 'pointer';
      if (off && dragging) { setDragging(false); nativeDrag = null; stopDrag(); }
      if (changed) schedule();
    };
    // Attribute changes include disabled fieldsets and changes to their first
    // legend. Browser :disabled matching owns those rules. Native .value writes
    // without an event are sampled at the next interaction/pageshow/retheme.
    const observe = (): void => {
      observer.disconnect();
      observer.observe(native.input, { attributes: true,
        attributeFilter: ['min', 'max', 'step', 'value', 'disabled'] });
      // Watch the ancestor chain, not every descendant mutation in the document.
      // Child-list changes detect reparenting and first-legend replacement.
      for (let parent = native.input.parentElement; parent; parent = parent.parentElement) {
        observer.observe(parent, { childList: true,
          ...(parent instanceof HTMLFieldSetElement ? { attributes: true, attributeFilter: ['disabled'] } : {}) });
      }
    };
    const observer = new MutationObserver(records => {
      if (records.some(record => record.type === 'childList')) observe();
      sync();
    });
    observe();
    events.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    listenUntilAborted(events.signal, native.input, 'input', sync);
    listenUntilAborted(events.signal, native.input, 'change', sync);
    listenUntilAborted(events.signal, native.input.getRootNode(), 'reset', event => {
      if (event.target === native.input.form) queueMicrotask(sync);
    }, true);
    sync();
  }
}

const rangeProbes = new WeakMap<Document, HTMLInputElement>();
function nativeRangeBounds(input: HTMLInputElement): { min: number; max: number } {
  // Use the browser's range sanitizer for HTML numeric-attribute syntax too:
  // parseFloat incorrectly accepts e.g. min="10px", whitespace and "+10".
  let probe = rangeProbes.get(input.ownerDocument);
  if (!probe) {
    probe = input.ownerDocument.createElement('input'); probe.type = 'range'; probe.step = 'any';
    rangeProbes.set(input.ownerDocument, probe);
  }
  probe.min = input.min; probe.max = input.max;
  probe.valueAsNumber = -Number.MAX_VALUE; const min = probe.valueAsNumber;
  probe.valueAsNumber = Number.MAX_VALUE; const max = probe.valueAsNumber;
  return { min, max };
}
function nativeRangeValue(input: HTMLInputElement): number {
  const { min, max } = nativeRangeBounds(input);
  if (max <= min) return 0;
  const span = max - min;
  return clamp01(Number.isFinite(span) ? (input.valueAsNumber - min) / span
    : (input.valueAsNumber / 2 - min / 2) / (max / 2 - min / 2));
}

/** Internal native form adapter; the public imperative API remains normalized. */
/** A composition whose lifetime ended (its theme's assets were released, or its signal aborted): paint nothing. */
const ENDED = Symbol('ended');
async function composeSliderEnded(p: Promise<SliderFrame | null>): Promise<SliderFrame | null | typeof ENDED> {
  try { return await p; } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return ENDED;
    throw error;
  }
}

/** Hit the last painted frame using the canvas's current CSS-to-raster mapping. */
function paintedPartAt<T>(el: HTMLElement, e: PointerEvent,
  frame: { buffer: PixelBuffer; partAt(x: number, y: number): T } | null): T | undefined {
  const canvas = el.querySelector('canvas');
  if (!frame || !canvas) return undefined;
  const p = pointInElement(canvas, e.clientX, e.clientY);
  if (!(p.width > 0 && p.height > 0)) return undefined;
  return frame.partAt(Math.floor(p.x * frame.buffer.width / p.width),
    Math.floor(p.y * frame.buffer.height / p.height));
}

/**
 * The pressed slider part is the part under the pointer at press time (slider
 * §4.9 hit test on the painted geometry; DECISIONS #9). A capture listener runs
 * before the drag wiring's own pointerdown repaint reads it. Part 0 (outside
 * the band) paints the normal state.
 */
const activeDrags = new WeakSet<HTMLElement>();

function sliderPressTracker(el: HTMLElement): {
  painted(frame: SliderFrame | null, state: ControlState): void;
  pressed(state: ControlState): { state: ControlState; pressedPart?: NonNullable<SliderOptions['pressedPart']> };
} {
  let painted: SliderFrame | null = null;
  let part: SliderOptions['pressedPart'] | null = null;
  el.addEventListener('pointerdown', (e) => {
    if ((e.button ?? 0) !== 0 || activeDrags.has(el)) return;
    part = paintedPartAt(el, e, painted);
  }, { capture: true });
  return {
    painted: (frame, state) => { if (frame && state !== 'pressed') painted = frame; },
    pressed: (state) => state !== 'pressed' ? { state } : part === null ? { state: 'normal' } : { state, ...(part ? { pressedPart: part } : {}) },
  };
}

/** The DOM host's slider: R erased to the composited window body (slider BG6a, #596). */
const composeHostSlider = (theme: ThemeInput, opts: SliderOptions, signal: AbortSignal): Promise<SliderFrame | null | typeof ENDED> =>
  composeSliderEnded(composeSliderWithLayout(theme, { ...opts, background: SLIDER_HOST_BODY_BACKGROUND }, signal));

export async function interactiveNativeSlider(theme: ThemeInput, input: HTMLInputElement,
  active: () => boolean): Promise<HTMLElement> {
  const el = document.createElement('span'); el.className = 'scriptoscope-slider';
  const press = sliderPressTracker(el);
  await buildDraggable(el, 'horizontal', nativeRangeValue(input), 1,
    async (value, state, signal) => {
      const frame = await composeHostSlider(theme, { orientation: 'horizontal', length: 120, value, ...press.pressed(state) }, signal);
      if (signal.aborted || frame === ENDED) return null;
      press.painted(frame, state);
      return frame ?? platinumSliderWithLayout({ orientation: 'horizontal', length: 120, value });
    },
    undefined, { input, active });
  return el;
}

/** A draggable slider (themed where the scheme's slider CDEF draws, else procedural). */
export async function interactiveSlider(theme: ThemeInput, opts: InteractiveSliderOptions = {}): Promise<HTMLElement> {
  const { orientation = 'horizontal', length = 120, value = 0.5, scale = 1, onChange } = opts;
  const el = document.createElement('span');
  el.className = 'scriptoscope-slider';
  const press = sliderPressTracker(el);
  await buildDraggable(el, orientation, value, scale,
    async (v, state, signal) => {
      const frame = await composeHostSlider(theme, { orientation, length, value: v, ...press.pressed(state) }, signal);
      if (signal.aborted || frame === ENDED) return null;
      press.painted(frame, state);
      return frame ?? platinumSliderWithLayout({ orientation, length, value: v });
    },
    onChange);
  return el;
}

/** A draggable scrollbar thumb (drag along the track sets the position). */
export async function interactiveScrollbar(theme: ThemeInput, opts: InteractiveScrollbarOptions = {}): Promise<HTMLElement> {
  const { orientation = 'vertical', length = 120, value = 0.3, thumbExtent = 0.3, scale = 1, onChange } = opts;
  const el = document.createElement('span');
  el.className = 'scriptoscope-scrollbar';
  // The pressed part is the part under the pointer at press time (scrollbar
  // §4.8 hit test on the painted geometry; DECISIONS #4). A capture listener
  // runs before the drag wiring's own pointerdown repaint reads it.
  let painted: ScrollbarFrame | null = null;
  let pressedPart: ScrollbarOptions['pressedPart'];
  el.addEventListener('pointerdown', (e) => {
    if ((e.button ?? 0) !== 0 || activeDrags.has(el)) return;
    pressedPart = paintedPartAt(el, e, painted) ?? undefined;
  }, { capture: true });
  await buildDraggable(el, orientation, value, scale,
    async (v, state) => {
      const frame = await composeScrollbarFrame(theme, { orientation, length, value: v, state,
        ...(state === 'pressed' && pressedPart ? { pressedPart } : {}) });
      if (frame && state !== 'pressed') painted = frame;
      return frame?.buffer ?? platinumScrollbar({ orientation, length, value: v, thumbExtent });
    },
    onChange);
  return el;
}

// ── Progress bar idle (DECISIONS #11) ─────────────────────────────────────────
/** The Mac TickCount stand-in the idle helper uses: whole ticks since page load. */
export function progressTickCount(): number {
  return Math.floor((performance.now() * PROGRESS_FACADE_TICKS.perSecond) / 1000);
}

/**
 * The progress bar's idle advance (DECISIONS #11; docs/spec/engine/progress.md
 * IDLE1–IDLE4): keeps the private record's phase byte and idle time across
 * frames, advances the phase once at least 3 ticks have passed (indeterminate
 * bars only), and writes back the phase each draw reports (frame mode resets it).
 * Call `idle()` from the host's timer; redraw with `compose()` when it returns true.
 */
export class ProgressIdle {
  private readonly record: ProgressRecord = newProgressRecord();

  constructor(opts: { indeterminate?: boolean; phase?: number } = {}) {
    this.indeterminate = !!opts.indeterminate;
    const phase = opts.phase ?? 0;
    if (!Number.isInteger(phase) || phase < 0 || phase > 255) throw new RangeError('ProgressIdle: phase must be an integer 0..255');
    this.record.phase = phase;
  }

  get phase(): number { return this.record.phase; }

  get indeterminate(): boolean { return this.record.indeterminate !== 0; }

  /** Message 20 (IDLE4): changes the flag only; the phase is kept. */
  set indeterminate(on: boolean) { progressSetData(this.record, PROGRESS_DATA.tag, [on ? 1 : 0]); }

  /** Message 18's advance (IDLE2): true when the phase advanced. */
  idle(ticks: number = progressTickCount()): boolean {
    return progressIdleAdvance(this.record, ticks);
  }

  /** Draw the current phase (one frame) and keep the phase the draw reports. */
  async compose(theme: ThemeInput, opts: Omit<ProgressOptions, 'indeterminate' | 'phase'> = {}): Promise<PixelBuffer> {
    const frame = await composeProgressFrame(theme, { ...opts, indeterminate: this.indeterminate, phase: this.record.phase });
    this.record.phase = frame.phase;
    return frame.buffer;
  }
}

// ── Title-bar widget hit-testing ──────────────────────────────────────────────
export type TitleWidget = 'close' | 'zoom' | 'collapse';
/**
 * Optional state-change hook invoked AFTER every WindowManager.render() (and after the
 * title-drag mouseup commits a position move). Used by the persistence layer (issue #165)
 * to serialize the post-mutation state to storage. The runtime never reads its return.
 *
 * Argument: the entry's host element (consumer-facing reference) — callers can derive
 * identity (data-scriptoscope-window-id), read position (host.style.left/top), and call the
 * manager's public API for size if needed.
 */
export type WindowChangeListener = (host: HTMLElement) => void;

export interface TitleWidgetHandlers {
  onClose?: () => void;
  onZoom?: () => void;
  onCollapse?: () => void;
}
/** A widget hit zone in the window element's own (scaled) pixel space. */
export interface TitleWidgetHit {
  role: TitleWidget;
  rect: { x: number; y: number; w: number; h: number };
}

/**
 * Resolve title-bar hit zones from the same semantic widget IDs and composed
 * placements used by rendering and press feedback, then apply display scale.
 * Native wnd# rectangle parts 1/2/3 mean close/zoom/collapse independently of
 * their positions; corner-sprite placements carry explicit roles.
 */
export function titleWidgetHits(
  theme: ThemeInput,
  windowType: string,
  composed: ComposedChrome,
  scale: number,
  state?: WindowState,
): TitleWidgetHit[] {
  // Resolve the window type through the BASE chain, mirroring renderWindow: a
  // scheme that ships no window chrome of its own (e.g. apple-platinum-2 — no
  // `windowTypes` map at all) renders its base's chrome, so its widget rects
  // come from the base too. (`windowTypes` may be absent entirely → optional
  // chaining, not an index into undefined.)
  // Without an explicit state, retain public lookup of either chrome state.
  // The manager supplies its actual state to match the rendered owner.
  const wt = resolveWindowSelection(themeView(theme), windowType, state ?? 'inactive')?.wt;
  if (!wt) return [];
  // Single source of truth (renderWindow.resolveTitleWidgetRects) — gives UNSCALED rects + roles;
  // the hit zones are those ×scale (the window element's own scaled pixel space).
  return resolveTitleWidgetRects(wt, composed).map(({ role, rect }) => ({
    role,
    rect: { x: rect.x * scale, y: rect.y * scale, w: rect.w * scale, h: rect.h * scale },
  }));
}

/** Title widgets in reading order (#537, WCAG 2.4.3): rows top to bottom (by centre), left to right
 *  within a row. A widget joins the row whose lead's vertical span it overlaps. */
function readingOrder(hits: TitleWidgetHit[]): TitleWidgetHit[] {
  const rows: TitleWidgetHit[][] = [];
  for (const hit of [...hits].sort((a, b) => (2 * a.rect.y + a.rect.h) - (2 * b.rect.y + b.rect.h))) {
    const lead = rows.at(-1)?.[0];
    if (lead && hit.rect.y < lead.rect.y + lead.rect.h && lead.rect.y < hit.rect.y + hit.rect.h) rows.at(-1)!.push(hit);
    else rows.push([hit]);
  }
  return rows.flatMap(row => row.sort((a, b) => a.rect.x - b.rect.x));
}

// ── Window focus manager ────────────────────────────────────────────────────
/** Successful region preparation, retained only by its committed window. */
interface RegionPreparation {
  theme: ThemeInput; template: NonNullable<ComposedChrome['structureTemplate']>;
  pixels: Uint8ClampedArray; key: string; geometry: RegionGeometry;
}
function sameRegionPixels(saved: Uint8ClampedArray, current: Uint8ClampedArray): boolean {
  if (saved.length !== current.length) return false;
  for (let i = 0; i < saved.length; i++) if (saved[i] !== current[i]) return false;
  return true;
}
/** A prepared, not yet committed render; `opts` carries the resolved content size. */
interface PreparedRender { win: HTMLElement; collapsed: boolean; opts: RenderWindowOptions; extent?: ChromeExtent; region?: string | null; regionCache?: RegionPreparation; geometry?: RegionGeometry }

interface ManagedWindow<Theme extends ThemeInput> {
  contentPort: ManagedContentPort;
  /** Invalidates asynchronous paints when geometry/state changes or the entry is removed. */
  renderEpoch: number;
  /** Authority of mounted chrome, independent of pending render preparations. */
  commitEpoch: number;
  applyStateEpoch: number;
  initializing: boolean;
  theme: Theme;
  opts: RenderWindowOptions;
  handlers: TitleWidgetHandlers;
  host: HTMLElement;
  active: boolean;
  /** #614 IP1: the last widget pointer press began on an inactive window, so the click ending that
   *  gesture runs no action. Kept on the entry: the activation commit rebinds the widget listeners. */
  inertClick?: boolean;
  widgetGesture?: AbortController;
  /** Stacking order. Bumped to the top each focus; render() maps it to z-index (active windows sit
   *  above inactive ones at the same recency). Generalizes the old two-level (1/2) z so 3+ windows
   *  and modals stack correctly. */
  z: number;
  /** Window-shade (classic Mac "collapse"): when true, render() rolls the window up to its title bar
   *  (collapsed window-type slug, body emptied on the title axis, content hidden). `opts.height` is left at the
   *  EXPANDED height, so un-shading just renders again — no separate stash needed. */
  collapsed?: boolean;
  /** Subset of widgets whose click handlers ARE wired. Set to `undefined`
   *  (the default) → every supported widget is enabled with the standard
   *  handler chain (onClose, then onZoom + builtin zoom fallback, then
   *  onCollapse + builtin collapse fallback). When set, widgets NOT in the
   *  set are inert (cicn art still drawn — we don't paint over chrome — but
   *  clicking does nothing). Honored in `overlayWidgets`. Plumbed from
   *  `data-scriptoscope-widgets` via parse.ts + ScriptoscopeWindow.promote. */
  enabledWidgets?: ReadonlySet<TitleWidget>;
  /** Zoom toggle: the user/declared size to restore when un-zooming (zoom grows to fit the content).
   *  Captures width/height INCLUDING undefined, so un-zooming a size-less window correctly restores it
   *  to size-less (not stuck at the zoomed size). */
  zoomed?: boolean;
  userSize?: { width: number | undefined; height: number | undefined; outer: OuterSize | undefined };
  /** Aborts the previous render's scrollbar listeners. The wheel listener lives on the PERSISTENT
   *  scroll container (the slot survives re-slotting), so without this it would accumulate one per
   *  render — multiplying scroll speed and leaking. Re-created each time the bar is (re)wired. */
  scrollAbort?: AbortController;
  /** Root handlers are rebound without ending an already active document-level drag. */
  frameAbort?: AbortController;
  /** Host listeners and captured gestures last until removal, independently of chrome rebinds. */
  lifetime: AbortController;
  /** Overlay controls by role key, reused across renders (#533); see WindowManager.overlay. */
  overlays?: Map<string, HTMLElement>;
  /** Pooled chrome canvas — keeps its DOM identity across state changes (see #171 and
   *  the 2026-05-28 perf review + LEARNINGS "Classic Mac OS lessons"
   *  entry pattern #5). Async preparation uses a staging canvas; only the guarded synchronous
   *  commit copies its pixels into this live canvas and moves it into the new chrome. */
  chromeCanvas?: HTMLCanvasElement;
  /** Persistent light-DOM consumer content, projected through the continuously mounted slot. */
  contentEl?: HTMLElement;
  /** Outer-box bounds (chrome included, unscaled px) per axis (#526). A bounded axis's
   *  content size is re-derived as `bound - frame` on every render (width only while
   *  collapsed), so it follows the scheme's frame through retheme. Unbounded axes use `opts`.
   *  Explicit content sizes (setContentSize, grow box, zoom, applyState) clear the axis. */
  outer?: OuterSize | undefined;
  /** Frame totals of the last expanded commit; see chromeExtent(). */
  extent?: ChromeExtent;
  /** The window's own hit-mode request (hit-regions HP10, HP11); absent: inherits the manager default. */
  hit?: HitMode | undefined;
  /** `clip-path` path of the structure region built at the last commit (HP22): absent for a window
   *  that is not a recipe window, null when the build failed or was empty (HP44). */
  region?: string | null | undefined;
  regionCache?: RegionPreparation | undefined;
  /** One alternate committed state, so active/inactive flips can reuse both paths. */
  previousRegionCache?: RegionPreparation | undefined;
  geometry?: RegionGeometry | undefined;
  targets?: Map<HTMLElement, { key: string; nodes: HTMLElement[] }> | undefined;
  /** Inside an open `openModal` wrap (HP42). */
  modal?: boolean;
  /** Host found inside a closed shadow root (HP47). */
  closedRoot?: boolean;
  /** Each captured gesture owns its suspension; a released resize waits for its own render. */
  gesture?: { ending: boolean } | undefined;
  /** HP26/HP43: the clipped layer L2 and the decoration layer L3 (with its focus ring), created once. */
  layers?: { hit: HTMLElement; decor: HTMLElement; ring: HTMLElement };
}

/** Outer-box size request per axis (chrome included, unscaled px). */
export interface OuterSize { width?: number; height?: number }
/** A window's frame totals: `x` = left + right, `y` = top + bottom (unscaled px). */
export interface ChromeExtent { x: number; y: number }

/** The outer/content conversion's one source of truth: the frame totals of a
 *  prepared window, read from its full footprint minus its content box (both
 *  renderWindow paths size the root and `.scriptoscope-content` inline). */
function measureExtent(win: HTMLElement, opts: RenderWindowOptions): ChromeExtent {
  const scale = Math.max(1, Math.round(opts.scale ?? 1));
  const content = win.querySelector<HTMLElement>('.scriptoscope-content')!.style;
  return {
    x: Math.round((parseFloat(win.style.width) - parseFloat(content.width)) / scale),
    y: Math.round((parseFloat(win.style.height) - parseFloat(content.height)) / scale),
  };
}

/** Content options for an outer bound given a frame extent. Unbounded axes are unchanged. */
function contentFor(opts: RenderWindowOptions, outer: OuterSize, ext: ChromeExtent): RenderWindowOptions {
  return {
    ...opts,
    ...(outer.width !== undefined ? { width: Math.max(1, outer.width - ext.x) } : {}),
    ...(outer.height !== undefined ? { height: Math.max(1, outer.height - ext.y) } : {}),
  };
}

/** Drop the given axes from an outer bound; undefined when no axis remains. */
function withoutAxes(outer: OuterSize | undefined, width: boolean, height: boolean): OuterSize | undefined {
  if (!outer) return outer;
  const next: OuterSize = {
    ...(!width && outer.width !== undefined ? { width: outer.width } : {}),
    ...(!height && outer.height !== undefined ? { height: outer.height } : {}),
  };
  return next.width === undefined && next.height === undefined ? undefined : next;
}

/**
 * Tracks the focused window among several: clicking any window makes it active
 * (its chrome re-renders in the active state) and the rest inactive — the same
 * focus cue classic Mac draws. The active window is also raised in z-order.
 * Title-bar widgets (close/zoom/collapse) are hit-tested from the chrome and
 * fire the matching handler when clicked.
 */

// Shared stylesheet injected into every window host's shadow root via
// adoptedStyleSheets. Provides a visible focus ring for the overlay
// buttons (title widgets, move handle, grow box, scrollbar) — the host's
// outer :focus-visible rule from scriptoscope.css doesn't reach inside
// the shadow boundary. One sheet for all windows. a11y reviewer 2026-05-31.
const shadowFocusSheet: CSSStyleSheet = (() => {
  if (typeof CSSStyleSheet === 'undefined') return null as unknown as CSSStyleSheet;
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(`
    .scriptoscope-titlewidget:focus-visible,
    .scriptoscope-movehandle:focus-visible,
    .scriptoscope-growbox:focus-visible,
    .scriptoscope-window-scrollbar:focus-visible,
    .scriptoscope-focus-ring {
      outline: 2px solid Highlight;
      outline-offset: 1px;
    }
    .scriptoscope-hit-layer :is(.scriptoscope-titlewidget, .scriptoscope-movehandle,
      .scriptoscope-growbox, .scriptoscope-window-scrollbar):focus-visible {
      outline: none;
    }
  `);
  return sheet;
})();

/** Explicit live state. Omitted fields retain their current values. */
export interface ManagedWindowState {
  width?: number;
  height?: number;
  z?: number;
  collapsed?: boolean;
  /** The window's own hit mode (hit-regions HP11): `null` returns it to the manager default. A
   *  hit-only change is mode-only: no render and no change-listener call. */
  hit?: HitMode | null;
}

/** Controls a managed window's ring may outline in `region` mode (hit-regions HP28). */
const RING_CONTROLS = '.scriptoscope-titlewidget, .scriptoscope-movehandle, .scriptoscope-growbox, .scriptoscope-window-scrollbar';

export class WindowManager<Theme extends ThemeInput = LoadedTheme> {
  private windows: ManagedWindow<Theme>[] = [];
  /** Monotonic stacking clock — each add/focus takes the next value so the most-recently-touched
   *  window is frontmost. render() adds a large offset for the active window so it sits above all
   *  inactive ones (classic "active window on top", with inactive windows in recency order beneath). */
  private zClock = 0;
  /** Optional listener fired post-render() + post-title-drag-mouseup. Persistence layer hooks here. */
  private onChange?: WindowChangeListener;
  /** Page-wide hit-mode default (hit-regions HP14). */
  private defaultHit: HitMode;
  /** Document listeners for outside-press deactivation, held while the active window is tracked (HP38). */
  private outside?: AbortController;
  /** A touch press outside every window, waiting for its click (HP39). */
  private pendingTap: number | null = null;
  /** A later deliberate activation supersedes an initial add's rollback authority. */
  private activationEpoch = 0;
  /** Provisional claims keep request order but cannot replace successful restoration authority. */
  private activeClaim = 0;
  private successfulClaim = 0;
  private activeAuthority: ManagedWindow<Theme> | undefined;

  /** `hit`: the page-wide default for windows without their own request (`'region'` when
   *  absent; hit-regions HP14). */
  constructor(options: { hit?: HitMode } = {}) {
    this.defaultHit = parseHit(options.hit, 'WindowManager') ?? 'region';
  }

  /** Change the page-wide hit default at runtime (HP41). Windows with their own request keep it. */
  setDefaultHit(mode: HitMode): void {
    const hit = parseHit(mode, 'setDefaultHit');
    if (!hit) return;
    this.defaultHit = hit;
    for (const entry of this.windows) if (entry.hit === undefined) this.applyHit(entry);
    this.syncOutside();
  }

  /** Subscribe to render-affecting state changes. Used by the persistence layer (#165) to serialize. */
  setChangeListener(cb: WindowChangeListener | undefined): void {
    if (cb) this.onChange = cb; else delete this.onChange;
  }

  /** Public read access to a managed window's current state (size, collapsed, z). Used by the
   *  persistence layer to snapshot. Returns null if the host isn't managed. */
  describe(host: HTMLElement): {
    width?: number; height?: number; collapsed: boolean; z: number; theme: Theme;
    /** HP45: activation, the window's own hit request (undefined: inherits) and its effective mode. */
    active: boolean; hit: HitMode | undefined; hitEffective: HitMode;
  } | null {
    const entry = this.windows.find((w) => w.host === host);
    if (!entry) return null;
    return {
      ...(entry.opts.width != null ? { width: entry.opts.width } : {}),
      ...(entry.opts.height != null ? { height: entry.opts.height } : {}),
      collapsed: entry.collapsed === true,
      z: entry.z,
      theme: entry.theme,
      active: entry.active, hit: entry.hit, hitEffective: this.hitEffective(entry),
    };
  }

  /** Apply persisted state without invoking title widgets or moving native content.
   * Resolves after the chrome commit; cancellation, supersession and removed hosts are no-ops.
   * Preparation failure rejects and leaves the previously committed state intact. */
  async applyState(host: HTMLElement, state: ManagedWindowState, signal?: AbortSignal): Promise<void> {
    const entry = this.windows.find(w => w.host === host);
    if (!entry || signal?.aborted) return;
    for (const value of [state.width, state.height, state.z]) {
      if (value !== undefined && !Number.isFinite(value)) throw new TypeError('Window state must be finite');
    }
    // HP11: a mode-only change, applied now; omitted or unknown values leave the request unchanged.
    const hit = state.hit === null ? null : parseHit(state.hit, 'applyState');
    if (hit !== undefined && (hit ?? undefined) !== entry.hit) {
      entry.hit = hit ?? undefined;
      this.applyHit(entry);
      this.syncOutside();
    }
    const opts = { ...entry.opts,
      ...(state.width !== undefined ? { width: state.width } : {}),
      ...(state.height !== undefined ? { height: state.height } : {}),
    };
    const collapsed = this.effectiveCollapsed(entry, entry.theme, state.collapsed ?? (entry.collapsed === true));
    const z = state.z ?? entry.z;
    // A restored width/height is an explicit content size: it replaces that axis's outer bound.
    const outer = withoutAxes(entry.outer, state.width !== undefined, state.height !== undefined);
    const repaint = opts.width !== entry.opts.width || opts.height !== entry.opts.height
      || collapsed !== (entry.collapsed === true)
      || outer?.width !== entry.outer?.width || outer?.height !== entry.outer?.height;
    const application = ++entry.applyStateEpoch;
    if (!repaint && z === entry.z) return;
    const epoch = ++entry.renderEpoch;
    const current = (): boolean => !signal?.aborted && application === entry.applyStateEpoch
      && epoch === entry.renderEpoch && this.windows.includes(entry);
    let prepared;
    try {
      if (repaint) {
        prepared = await this.prepareRender({ ...entry, opts, collapsed, z, outer }, entry.theme);
      }
    } catch (error) {
      if (!current()) return;
      throw error;
    }
    if (!current()) return;
    entry.opts = opts;
    entry.outer = outer;
    // HP49: a collapse or expand mid-gesture restores the clip with this commit, as toggleCollapse does.
    if (collapsed !== (entry.collapsed === true)) entry.gesture = undefined;
    entry.collapsed = collapsed;
    entry.z = z;
    this.zClock = Math.max(this.zClock, z);
    if (prepared) this.commitRender(entry, prepared);
    else { host.style.zIndex = this.zIndexFor(entry); this.notifyChange(entry); }
  }

  /** Read-only browser coordinate authority for this manager's committed window. */
  contentPort(host: HTMLElement): ManagedControlPort | null {
    return this.windows.find(entry => entry.host === host)?.contentPort.port ?? null;
  }

  /**
   * Add a window. Returns a positioned host element (caller places it). The
   * FIRST window added is active by default. `handlers` wire the title-bar
   * widgets; a transparent focusable button is overlaid on each widget that has
   * a handler (the widget art itself lives in the chrome cicn).
   */
  async add(
    theme: Theme,
    opts: RenderWindowOptions = {},
    handlers: TitleWidgetHandlers = {},
    extra: {
      contentEl?: HTMLElement;
      z?: number;
      collapsed?: boolean;
      /** See ManagedWindow<Theme>.enabledWidgets — opt-in widget subset. Plumbed
       *  from `data-scriptoscope-widgets` for the declarative path. */
      enabledWidgets?: ReadonlySet<TitleWidget>;
      /** Outer-box bounds per axis (chrome included); see setOuterSize. A bounded axis
       *  ignores `opts.width`/`opts.height`. */
      outerSize?: OuterSize;
      /** The window's own hit mode (hit-regions HP11); omitted inherits the manager default. */
      hit?: HitMode;
    } = {},
  ): Promise<HTMLElement> {
    const host = document.createElement('div');
    // Stable shell hook for both imperative and declarative windows. Controls
    // also carry data-scriptoscope-promoted, so it cannot identify a window.
    host.setAttribute('data-scriptoscope-window-host', '');
    host.style.position = 'absolute';
    // HP27: consumer CSS cannot clip the host's decoration layer.
    host.style.clipPath = 'none';
    // SHADOW DOM (ADR-0001 Decision 2): attach a shadow root to the host. The window's chrome
    // canvas + DOM-twin widgets + grow box + themed scrollbars all live inside the shadow root —
    // shielded from host-page CSS that targets div/canvas/button universally or via resets. The
    // consumer's content lives in the host's LIGHT DOM (set below if extra.contentEl), where
    // host CSS still reaches it; renderWindow's <slot> inside .scriptoscope-content auto-renders it.
    host.attachShadow({ mode: 'open' });
    // A11y: inject a focus-visible outline stylesheet into the shadow root so
    // the chrome's overlay buttons (title widgets, move handle, grow box,
    // scrollbar) show a visible focus ring on Tab. The host's outer
    // :focus-visible rule (scriptoscope.css:86) doesn't reach inside the
    // shadow — without this, keyboard users land on invisible focus targets.
    // adoptedStyleSheets is the lowest-overhead path (shared between all
    // window hosts, no per-host parse cost). a11y reviewer 2026-05-31.
    if (host.shadowRoot && typeof CSSStyleSheet !== 'undefined') {
      try { host.shadowRoot.adoptedStyleSheets = [shadowFocusSheet]; }
      catch { /* older browsers may reject; the consumer's :focus default still applies */ }
    }
    debug('shadow', `attached for ${opts.title ?? '(untitled)'}`, { hasContent: !!extra.contentEl });
    if (extra.contentEl) host.appendChild(extra.contentEl);  // light-DOM child → slotted into shadow
    // NB: role + aria-label live on the INNER `.scriptoscope-window` element built by renderWindow.ts (which
    // emits role=dialog for utility windows, role=group otherwise; aria-label=title). Don't duplicate
    // them on the host — double-labelling makes screen readers announce the window twice.
    // Initial focus (#614 IP6-IP8): an explicit 'active' request wins, the last one added; with no
    // request only the first window starts active. An explicit 'inactive' never starts active.
    const claims = opts.state === 'active';
    const activation = this.activationEpoch;
    const claim = claims ? ++this.activeClaim : 0;
    const entry: ManagedWindow<Theme> = {
      theme, opts, handlers, host, renderEpoch: 0, commitEpoch: 0, applyStateEpoch: 0, initializing: true, contentPort: new ManagedContentPort(), lifetime: new AbortController(),
      ...(opts.reuseCanvas ? { chromeCanvas: opts.reuseCanvas } : {}),
      active: claims || (this.windows.length === 0 && opts.state !== 'inactive'),
      // Declared z (data-scriptoscope-z) wins; else take the next stacking-clock tick. We still bump the
      // clock either way so subsequent focus events stay monotonic relative to any declared values.
      z: extra.z ?? ++this.zClock,
      collapsed: extra.collapsed ?? opts.collapsed ?? false,
      ...(extra.contentEl ? { contentEl: extra.contentEl } : {}),
      ...(extra.enabledWidgets !== undefined ? { enabledWidgets: extra.enabledWidgets } : {}),
      outer: extra.outerSize,
      hit: parseHit(extra.hit, 'WindowManager.add'),
    };
    if (extra.z != null && extra.z > this.zClock) this.zClock = extra.z; // keep clock above declared
    for (const w of claims ? this.windows : []) if (w.active) { w.active = false; w.host.style.zIndex = this.zIndexFor(w); void this.render(w); }
    this.windows.push(entry);
    // mousedown (not click) so focus lands before any inner control acts.
    host.addEventListener('pointerdown', () => { void this.focus(entry); }, { signal: entry.lifetime.signal });
    // Keyboard focus entering a window (shadow chrome or slotted content) activates and raises it,
    // as classic Mac keeps keyboard focus in the front window. Otherwise Tab can land on a control
    // a higher window covers (WCAG 2.2 SC 2.4.11 Focus Not Obscured, #550). The active window is
    // already frontmost, so moves within it cost nothing; the render keeps overlays mounted (#533),
    // so focus stays put and no second focusin follows. z-order only: geometry is untouched.
    host.addEventListener('focusin', () => { if (!entry.active) void this.focus(entry); }, { signal: entry.lifetime.signal });
    // HP42: openModal and promotion announce modal-wrap changes on the host.
    host.addEventListener('scriptoscope:modalchange', () => {
      if (!this.windows.includes(entry)) return;
      const modal = !!host.closest('[data-scriptoscope-modal-open]');
      if (modal !== !!entry.modal) { entry.modal = modal; this.applyHit(entry); }
      this.syncOutside();
    }, { signal: entry.lifetime.signal });
    // HP28: the decoration ring follows keyboard focus among the window's controls.
    for (const type of ['focusin', 'focusout']) host.shadowRoot?.addEventListener(type, () => queueMicrotask(() => {
      if (this.windows.includes(entry)) this.placeRing(entry);
    }), { signal: entry.lifetime.signal });
    this.syncOutside();
    try {
      await this.render(entry, true);
      if (this.windows.includes(entry) && activation === this.activationEpoch) {
        if (claims && claim > this.successfulClaim) {
          this.successfulClaim = claim;
          this.activeAuthority = entry;
          // A newer pending claim still owns provisional chrome until it settles.
          if (!this.windows.some(w => w !== entry && w.active && w.initializing)) await this.focus(entry, true);
        } else if (!claims && entry.active) this.activeAuthority = entry;
      }
      entry.initializing = false;
      return host;
    } catch (error) {
      // The caller never receives this detached host when preparation fails.
      // Drop its entry/listeners here so retrying does not leave a phantom
      // window behind or make the first successful window start inactive.
      this.remove(host);
      const authority = this.activeAuthority;
      if (claims && activation === this.activationEpoch && !this.windows.some(w => w.active)
        && authority && this.windows.includes(authority)) await this.focus(authority, true);
      throw error;
    }
  }

  /** Stop managing a window (its host was/will be removed by the caller). Aborts its scrollbar
   *  listeners, removes any flow-slot placeholder that the drag handoff inserted, and drops
   *  the entry so it's not re-rendered/re-themed later. Idempotent. */
  remove(host: HTMLElement): void {
    const i = this.windows.findIndex((w) => w.host === host);
    if (i < 0) return;
    if (this.activeAuthority === this.windows[i]) this.activeAuthority = undefined;
    this.windows[i]!.renderEpoch++;
    this.windows[i]!.widgetGesture?.abort();
    this.windows[i]!.lifetime.abort();
    for (const surfaces of this.windows[i]!.targets?.values() ?? [])
      for (const node of surfaces.nodes) node.remove();
    this.windows[i]!.targets?.clear();
    this.windows[i]!.contentPort.dispose();
    this.windows[i]?.scrollAbort?.abort();
    this.windows[i]?.frameAbort?.abort();
    // The bars are reused across renders, so a removed window detaches them here.
    for (const axis of ['vertical', 'horizontal']) this.dropOverlay(this.windows[i]!, `window-scrollbar-${axis}`);
    this.windows.splice(i, 1);
    this.syncOutside();
    // Drag-handoff placeholder cleanup (toAbsolute inserts one to keep the
    // page from shifting when an in-flow host lifts to absolute). Removed
    // here so the flow slot closes back up when the window unmounts.
    const placeholder = (host as unknown as { __scriptoscopePlaceholder?: HTMLElement }).__scriptoscopePlaceholder;
    if (placeholder) {
      placeholder.remove();
      delete (host as unknown as { __scriptoscopePlaceholder?: HTMLElement }).__scriptoscopePlaceholder;
    }
  }

  /** Empty the manager while leaving hosts and themes owned by the caller. May be reused. */
  dispose(): void {
    this.themeEpoch++;
    for (const entry of [...this.windows]) this.remove(entry.host);
    this.pendingTap = null;
  }

  /** Set a window host's absolute-coordinate position. The chokepoint for ALL geometry
   *  mutations after promote: drag, keyboard-arrow move, cross-tab restore. Future v2
   *  reflow features (snap-to-grid, collision detection, multi-window tiling) intercept
   *  HERE rather than at every scattered `host.style.left = ...` site. Fires onChange so
   *  persistence + consumer listeners see the new position. Idempotent if the host's
   *  position is already absolute. */
  setPosition(host: HTMLElement, x: number, y: number): void {
    if (host.style.position !== 'absolute' && host.style.position !== 'fixed') {
      host.style.position = 'absolute';
    }
    host.style.left = `${Math.round(x)}px`;
    host.style.top = `${Math.round(y)}px`;
    if (this.onChange) try { this.onChange(host); } catch (err) { console.error('[scriptoscope] onChange threw:', err); }
  }

  /** Convert an in-flow host to `position: absolute` at its CURRENT visible page position.
   *  Captures the host's bounding rect, computes the offset against the nearest positioned
   *  ancestor, and flips position + sets top/left so the user perceives no jump. Called by
   *  the drag + keyboard-move handlers on the first move of a Posture-B in-flow host;
   *  subsequent moves skip this since the host is already absolute. Returns the (x, y) it
   *  applied so callers can start their drag math from a known baseline.
   *
   *  Also inserts a same-sized PLACEHOLDER `<div>` in the host's old flow position,
   *  so siblings don't collapse upward into the vacated slot — the visible page-shift
   *  on drag-start was worse than the dragability it bought (user-decided 2026-05-31).
   *  Period-Mac analogy: a dragged window leaves a visible 'origin' gap on the desktop.
   *  The placeholder is removed in WindowManager.remove (window unmount). */
  toAbsolute(host: HTMLElement): { x: number; y: number } {
    // Already out of flow, inline or by consumer CSS (#569): no handoff, no placeholder. Start
    // from where it sits, not (0, 0): an absolute or fixed box resolves left/top to used px in its
    // containing block's CSS pixels, also for %, auto (static position) and under a transform.
    // Pin the position inline so setPosition doesn't turn a class-fixed host absolute.
    const cs = getComputedStyle(host);
    const inline = host.style.position;
    if (inline === 'absolute' || inline === 'fixed' || cs.position === 'absolute' || cs.position === 'fixed') {
      if (!inline) host.style.position = cs.position;
      // Only a display:none or detached host has no used px; it falls back to inline, then 0.
      return { x: parseFloat(cs.left) || parseFloat(host.style.left) || 0, y: parseFloat(cs.top) || parseFloat(host.style.top) || 0 };
    }
    const anc = host.parentElement ? findPositionedAncestor(host) : null;
    const offset = offsetInContainingBlock(viewportFrame(host).origin, anc);
    const x = Math.round(offset.x);
    const y = Math.round(offset.y);
    // Reserve the static slot BEFORE flipping position. Insert as a sibling
    // immediately before the host so it sits in the same flow position.
    // Block element matching the host's outer width/height; invisible +
    // aria-hidden so AT skips it. Lifecycle: cleared in WindowManager.remove
    // (single cleanup site, matches setPosition's single-mutation pattern).
    const parent = host.parentNode;
    const hasPlaceholder = (host as unknown as { __scriptoscopePlaceholder?: HTMLElement }).__scriptoscopePlaceholder;
    if (parent && !hasPlaceholder) {
      const placeholder = document.createElement('div');
      placeholder.setAttribute('aria-hidden', 'true');
      placeholder.dataset.scriptoscopePlaceholder = '';
      Object.assign(placeholder.style, {
        // Layout size, not the bounding rect: under a scaled or rotated
        // ancestor the rect is the transformed box's screen bounds.
        display: 'block', width: `${host.offsetWidth}px`, height: `${host.offsetHeight}px`,
        margin: '0', padding: '0', border: '0', background: 'transparent',
        pointerEvents: 'none', visibility: 'hidden',
      } satisfies Partial<CSSStyleDeclaration>);
      parent.insertBefore(placeholder, host);
      (host as unknown as { __scriptoscopePlaceholder?: HTMLElement }).__scriptoscopePlaceholder = placeholder;
    }
    host.style.position = 'absolute';
    host.style.left = `${x}px`;
    host.style.top = `${y}px`;
    return { x, y };
  }

  /** Re-check scrollbars for a window without re-rendering chrome. Public so the
   *  declarative layer can nudge the runtime after content-only changes — e.g. the
   *  theme picker populates tiles AFTER mount, growing the slot's scrollHeight past
   *  its declared height. The initial wireScrollbars (called from render() before
   *  tile load) sees no overflow and bails; without this hook, scrollbars never
   *  appear because no re-render fires. The find-current-win path goes through
   *  shadowRoot.firstChild (same as render's staleness check). 2026-05-31. */
  async refreshScrollbars(host: HTMLElement): Promise<void> {
    const entry = this.windows.find((w) => w.host === host);
    if (!entry) return;
    const win = entry.host.shadowRoot?.firstChild as HTMLElement | null;
    if (!win) return;
    await this.wireScrollbars(entry, win, 0);
  }

  /** Re-render an already-added window at a new CONTENT size (used by the declarative content-fit
   *  path). No-op if the host isn't managed or the size is unchanged. Public so the declarative
   *  layer can drive resize without reaching into private state. */
  async setContentSize(host: HTMLElement, width: number, height: number): Promise<void> {
    const entry = this.windows.find((w) => w.host === host);
    if (!entry) return;
    if (entry.opts.width === width && entry.opts.height === height && !entry.outer) return;
    const prevOpts = entry.opts, prevOuter = entry.outer, startCommit = entry.commitEpoch;
    delete entry.outer;
    const nextOpts = { ...entry.opts, width, height };
    entry.opts = nextOpts;
    try {
      await this.render(entry);
    } catch (error) {
      if (entry.commitEpoch === startCommit && entry.opts === nextOpts) {
        entry.opts = prevOpts;
        if (prevOuter !== undefined) entry.outer = prevOuter;
      }
      throw error;
    }
  }

  /** Re-render at OUTER-box bounds (chrome included, unscaled px) for the given axes; an
   *  omitted axis keeps its current size and mode. The content size of a bounded axis is
   *  `bound - frame`, re-derived for each scheme's frame on retheme, so the window's
   *  footprint stays inside the bound (#526). No-op if the host isn't managed or unchanged.
   *  While zoomed the window shows its standard (zoomed) state, so the bound updates the
   *  saved user state that unzoom restores, as the Mac's userState/stdState pair (#542). */
  async setOuterSize(host: HTMLElement, size: OuterSize): Promise<void> {
    const entry = this.windows.find((w) => w.host === host);
    const target = entry?.zoomed ? entry.userSize : entry;
    if (!entry || !target) return;
    const outer: OuterSize = { ...target.outer };
    if (size.width !== undefined) outer.width = size.width;
    if (size.height !== undefined) outer.height = size.height;
    if (outer.width === target.outer?.width && outer.height === target.outer?.height) return;
    const prevOuter = target.outer, startCommit = entry.commitEpoch;
    target.outer = outer;
    if (!entry.zoomed) {
      try {
        await this.render(entry);
      } catch (error) {
        if (entry.commitEpoch === startCommit && target.outer === outer) target.outer = prevOuter;
        throw error;
      }
    }
  }

  /** Frame totals of the window's last expanded render (`x` = left + right, `y` = top +
   *  bottom, unscaled px): outer = content + extent. Null until the first render commits. */
  chromeExtent(host: HTMLElement): ChromeExtent | null {
    return this.windows.find((w) => w.host === host)?.extent ?? null;
  }

  private themeEpoch = 0;

  /** Re-skin every managed window with a new theme and re-render in place (the persistent slotted
   *  content survives, exactly as on a focus re-render). Drives the declarative theme-switcher — the
   *  whole desktop changes scheme at runtime, the Kaleidoscope way. Public for imperative consumers.
   *  `themeRef` is the declarative mount's host metadata (not loaded asset identity);
   *  imperative callers normally omit it. It commits with the pixels, before onChange. */
  async retheme(theme: Theme, signal?: AbortSignal, themeRef?: string): Promise<void> {
    const epoch = ++this.themeEpoch;
    // Preserve the existing detached-host cleanup, but do not steal an add()
    // still preparing its initial off-DOM host.
    for (const entry of [...this.windows]) {
      if (!entry.host.isConnected && !entry.initializing) this.remove(entry.host);
    }
    const current = (): boolean => epoch === this.themeEpoch && !signal?.aborted;
    const seenConnected = new Set<ManagedWindow<Theme>>(this.windows.filter(w => w.host.isConnected));
    // Include connected windows plus any add() window that finished initializing during
    // retheme and is awaiting its caller's microtask DOM insertion.
    const isLive = (w: ManagedWindow<Theme>): boolean => w.host.isConnected || (!seenConnected.has(w) && !w.initializing);
    // Preparation never touches a live canvas. Failed/superseded batches leave
    // every current window intact; commit below contains no asynchronous work.
    const prepared = new Map<ManagedWindow<Theme>, { epoch: number } & PreparedRender>();
    while (current()) {
      for (const w of this.windows) if (w.host.isConnected) seenConnected.add(w);
      const entries = this.windows.filter(isLive);
      try {
        const pending = entries.filter(entry => prepared.get(entry)?.epoch !== entry.renderEpoch);
        await Promise.all(pending.map(async entry => {
          if (!current()) return;
          const version = entry.renderEpoch;
          const result = await this.prepareRender(entry, theme);
          if (!current()) return;
          prepared.set(entry, { epoch: version, ...result });
        }));
      } catch (error) {
        if (!current()) return;
        throw error;
      }
      if (!current()) return;
      for (const w of this.windows) if (w.host.isConnected) seenConnected.add(w);
      // Focus/resize/add completion may have changed an entry while another raster decoded.
      // Re-prepare only changed entries; removed windows are never resurrected.
      const live = this.windows.filter(isLive);
      if (live.some(w => prepared.get(w)?.epoch !== w.renderEpoch)) continue;
      for (const init of this.windows) {
        if (init.initializing) {
          init.renderEpoch++;
          init.theme = theme;
          if (themeRef !== undefined) init.host.dataset.scriptoscopeTheme = themeRef;
        }
      }
      for (const entry of live) {
        const result = prepared.get(entry)!;
        entry.renderEpoch++; // invalidate any older standalone render
        entry.theme = theme;
        entry.gesture = undefined; // ruling A: a retheme mid-gesture restores the clip with its commit
        this.commitRender(entry, result, false);
        if (themeRef !== undefined) entry.host.dataset.scriptoscopeTheme = themeRef;
      }
      for (const entry of live) this.notifyChange(entry);
      return;
    }
  }

  private async focus(entry: ManagedWindow<Theme>, automatic = false): Promise<void> {
    if (!this.windows.includes(entry)) return;
    if (!automatic) {
      this.activationEpoch++;
      this.activeAuthority = entry;
      entry.z = ++this.zClock; // re-clicking an active window still fronts it
    }
    if (entry.active) {
      debug('focus', `${entry.opts.title ?? '(untitled)'} — already active, z=${entry.z}`);
      entry.host.style.zIndex = this.zIndexFor(entry);
      return;
    }
    debug('focus', `${entry.opts.title ?? '(untitled)'} — gaining active`, { z: entry.z, total: this.windows.length });
    const changed: ManagedWindow<Theme>[] = [];
    // Publish the whole focus state before preparation can yield, then start
    // every changed render so a later click cannot strand unpainted state.
    for (const w of this.windows) {
      const was = w.active;
      w.active = w === entry;
      if (w.active !== was) { w.renderEpoch++; changed.push(w); }
      else w.host.style.zIndex = this.zIndexFor(w);
    }
    this.syncOutside();
    await Promise.all(changed.map(w => this.render(w)));
  }

  /** Active windows float above inactive ones; within each group, higher zClock (more recent) wins. */
  private zIndexFor(entry: ManagedWindow<Theme>): string {
    return String((entry.active ? 100_000 : 0) + entry.z);
  }

  /** PM2: public popup collapse requests keep the expanded state and dimensions. */
  private effectiveCollapsed(entry: ManagedWindow<Theme>, theme = entry.theme, requested = entry.collapsed === true): boolean {
    if (!requested) return false;
    const base = entry.opts.windowType ?? 'document-window';
    const type = resolveWindowSelection(themeView(theme), base, entry.active ? 'active' : 'inactive')?.renderedType ?? canonicalWindowTypeSlug(base);
    return type !== 'popup-window';
  }

  /** The window-type slug actually rendered: the collapsed variant when shaded, else the base type. */
  private effectiveSlug(entry: ManagedWindow<Theme>, theme = entry.theme): string {
    const base = entry.opts.windowType ?? 'document-window';
    // Window-shade: render the collapsed chrome variant (title-bar-only art) if the theme ships one,
    // else fall back to the same type at zero body height — both roll the window up to the title bar.
    return this.effectiveCollapsed(entry, theme) ? (resolveCollapsedWindowTypeSlug(themeView(theme), base, entry.active ? 'active' : 'inactive') ?? base) : base;
  }

  /**
   * Re-render a window's chrome. The canvas and overlay controls keep their DOM identity (#533).
   *
   * RENDER FREQUENCY CONTRACT (audited 2026-05-28, verified in browser):
   * render() fires only on state changes that affect the painted pixels:
   *   • add()                      — first render
   *   • setContentSize()           — width/height changed (guarded against equal)
   *   • retheme()                  — theme changed
   *   • focus()                    — only for windows whose `active` state actually flipped
   *                                  (same-window re-click → 0 renders, just bumps z-index;
   *                                  focusin on an inactive window, #550, takes the same path)
   *   • toggleCollapse()           — shade state changed
   *   • toggleZoom()               — zoom dimensions changed
   *   • keyboard resize (line ~844)— size changed
   *   • pointer resize endpoint    — once at mouseup; the in-progress drag draws an
   *                                  outline (CSS-only). NOT per-mousemove.
   *
   * Title-bar drag uses CSS left/top updates (cheap), not render(). Per-frame
   * canvas re-paints during interactive drag would be the expensive thing
   * to introduce — measured baseline is 2 renders on focus-change between two
   * windows, N renders on a theme switch (one per window). Don't regress this.
   */
  private async render(entry: ManagedWindow<Theme>, initial = false): Promise<void> {
    const epoch = ++entry.renderEpoch;
    const initializing = entry.initializing;
    let prepared;
    try { prepared = await this.prepareRender(entry, entry.theme); }
    catch (error) {
      if (!this.windows.includes(entry)) return;
      // Only add owns initialization failure; supersession alone cannot make it succeed.
      if (initial) { if (entry.commitEpoch === 0) throw error; return; }
      if (initializing || epoch !== entry.renderEpoch) return;
      throw error;
    }
    if (!this.windows.includes(entry)) return;
    if (epoch !== entry.renderEpoch) {
      // A stale preparation is not a committed initial window. Prepare current state if needed.
      if (initial && entry.commitEpoch === 0) await this.render(entry, true);
      return;
    }
    this.commitRender(entry, prepared);
  }

  /** Frame extents already observed, per theme and chrome variant, so a bounded window
   *  normally prepares once. A wrong or missing entry costs one corrective pass. */
  private extentCache = new WeakMap<object, Map<string, ChromeExtent>>();

  /** Prepare the chrome, then build the structure region for it (hit-regions HP15, HP20, HP22). */
  private async prepareRender(entry: ManagedWindow<Theme>, theme: Theme): Promise<PreparedRender> {
    const drawnState = entry.active ? 'active' : 'inactive';
    const prepared = await this.prepareChrome(entry, theme);
    const composed = (prepared.win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed;
    // Built whatever the requested or effective mode (HP22), so a later mode-only switch can apply it.
    if (!composed?.structure) return prepared;
    const title = entry.opts.title ?? '(untitled)';
    try {
      const template = composed.structureTemplate;
      const key = JSON.stringify([composed.layout, composed.fullWidth, composed.fullHeight,
        prepared.opts.scale ?? 1, prepared.opts.title, composed.titleRegion, prepared.collapsed, drawnState,
        template?.width, template?.height]);
      // Owned decoded assets may wrap the same resource data in a fresh PixelBuffer.
      // Compare backing-data identity as well as dimensions, and still verify bytes:
      // public pixel buffers remain mutable between preparations.
      const cached = template && [entry.regionCache, entry.previousRegionCache].find(candidate =>
        candidate?.theme === theme && candidate.key === key &&
        candidate.template.width === template.width && candidate.template.height === template.height &&
        candidate.template.data === template.data && sameRegionPixels(candidate.pixels, template.data));
      if (cached)
        return { ...prepared, region: cached.geometry.path, geometry: cached.geometry, regionCache: cached };
      // HP8, HP15: the layout that drew this commit carries the collapsed state and title axis (SR6, WD4).
      const layout = composed.layout;
      // SR4's tiny-content special case is not the ordinary solid-C construction.
      const content = layout && !prepared.collapsed && (layout.C.right - layout.C.left > 1 || layout.C.bottom - layout.C.top > 1)
        ? layout.C : undefined;
      const geometry = regionGeometry(composed.structure(), Math.max(1, Math.round(prepared.opts.scale ?? 1)), content);
      const region = geometry.path;
      if (!region) throw new Error('empty structure region');
      debug('region', 'built', { title, length: region.length });
      return { ...prepared, region, geometry, ...(template ? { regionCache: { theme, template, pixels: template.data.slice(), key, geometry } } : {}) };
    } catch (error) {
      debug('region', 'build failed', { title, error }); // HP44: box hit area for this commit
      return { ...prepared, region: null };
    }
  }

  private async prepareChrome(entry: ManagedWindow<Theme>, theme: Theme): Promise<PreparedRender> {
    const collapsed = this.effectiveCollapsed(entry, theme);
    const slug = this.effectiveSlug(entry, theme);
    const base = entry.opts.windowType ?? 'document-window';
    const state = entry.active ? 'active' : 'inactive';
    const prepare = (opts: RenderWindowOptions, shut = collapsed): Promise<HTMLElement> => {
      const { reuseCanvas: _callerCanvas, ...options } = opts;
      return renderWindow(theme, {
        ...options,
        windowType: shut ? slug : base,
        // The expanded content size goes with the flag: renderWindow empties C on the title axis.
        collapsed: shut,
        state,
        // Never lend a live pooled canvas to an asynchronous preparation.
      });
    };
    const outer = entry.outer;
    // Outer bounds (#526): content = bound - frame, where the frame is whatever this
    // theme/variant actually composes. The key is the expanded type and leaves out the
    // title and active state: the verify pass corrects any variant whose frame differs,
    // so every window of one type in a scheme shares one guess.
    const cacheKey = `${base}|${entry.opts.scale ?? 1}`;
    let byTheme = this.extentCache.get(theme as object);
    if (!byTheme) this.extentCache.set(theme as object, byTheme = new Map());
    if (collapsed || !outer) {
      const win = await prepare(entry.opts);
      if (!collapsed) return { win, collapsed, opts: entry.opts, extent: measureExtent(win, entry.opts) };
      if (outer?.width === undefined) return { win, collapsed, opts: entry.opts };
      // A collapsed render has no content height to resolve. A visible content box gives
      // the frame's width directly (wnd# frames). The built-in frame hides it, so compare
      // with the theme's expanded extent (one hidden expanded preparation if none is cached
      // yet, which the next expand then reuses): a document title bar keeps the expanded
      // frame width and is refit; a side utility's bare bar does not follow its content
      // width, so it keeps the last expanded content size (#542, #566).
      let ext: ChromeExtent | undefined = measureExtent(win, entry.opts);
      const hole = win.querySelector<HTMLElement>('.scriptoscope-content')!;
      // A side-titled wnd# window collapses to zero content width (window-widgets §2.1 `C`):
      // its bar does not follow the content width either, so it keeps the expanded size.
      if (parseFloat(hole.style.width) === 0) return { win, collapsed, opts: entry.opts };
      if (hole.hidden) {
        let full = byTheme.get(cacheKey);
        if (!full) byTheme.set(cacheKey, full = measureExtent(await prepare(entry.opts, false), entry.opts));
        if (full.x !== ext.x) ext = undefined;
      }
      const opts = ext ? contentFor(entry.opts, { width: outer.width }, ext) : entry.opts;
      return { win: opts.width === entry.opts.width ? win : await prepare(opts), collapsed, opts };
    }
    // Guess from the cache, then verify against the prepared footprint and re-prepare
    // if the guess was wrong.
    let opts = contentFor(entry.opts, outer, byTheme.get(cacheKey) ?? entry.extent ?? { x: 0, y: 0 });
    for (let pass = 0; ; pass++) {
      const win = await prepare(opts);
      const extent = measureExtent(win, opts);
      byTheme.set(cacheKey, extent);
      const next = contentFor(opts, outer, extent);
      if (pass >= 2 || (next.width === opts.width && next.height === opts.height)) return { win, collapsed, opts, extent };
      opts = next;
    }
  }

  private commitRender(entry: ManagedWindow<Theme>, { win, collapsed, opts, extent, region, regionCache, geometry }: PreparedRender, notify = true): void {
    entry.commitEpoch++;
    entry.region = region;
    entry.geometry = geometry;
    if (!regionCache || entry.regionCache?.theme !== regionCache.theme) entry.previousRegionCache = undefined;
    else if (entry.regionCache !== regionCache) entry.previousRegionCache = entry.regionCache;
    entry.regionCache = regionCache;
    if (entry.gesture?.ending) entry.gesture = undefined; // A newer captured drag keeps its suspension.
    entry.opts = opts;
    entry.collapsed = collapsed;
    if (extent) entry.extent = extent;
    // Host box = full chrome in every mode (#526). An absolute host already shrink-wraps
    // the window; an in-flow block would otherwise take its container's width, leaving
    // the chrome overhanging it and the drag placeholder (toAbsolute) the wrong size.
    entry.host.style.width = win.style.width;
    entry.host.style.height = win.style.height;
    const fresh = win.querySelector<HTMLCanvasElement>('canvas.scriptoscope-chrome');
    const pooled = entry.chromeCanvas;
    if (fresh && pooled) {
      pooled.width = fresh.width; pooled.height = fresh.height;
      pooled.style.cssText = fresh.style.cssText;
      pooled.className = fresh.className;
      const part = fresh.getAttribute('part');
      if (part) pooled.setAttribute('part', part);
      pooled.getContext('2d')!.drawImage(fresh, 0, 0);
      fresh.replaceWith(pooled);
    }
    if (fresh) entry.chromeCanvas = pooled ?? fresh;
    else delete entry.chromeCanvas;
    entry.host.style.zIndex = this.zIndexFor(entry);
    // Consumer content lives in the host's LIGHT DOM (placed there once in add()); renderWindow's
    // <slot> inside .scriptoscope-content auto-renders it. No per-render re-slotting needed — the slot
    // shows whatever's in light DOM, and the same DOM node persists across re-renders so
    // listeners + selection + scroll position survive.
    // When shaded, hide the content area (preserves the content node, just visually collapsed).
    if (collapsed) {
      const hole = win.querySelector('.scriptoscope-content') as HTMLElement | null;
      if (hole) hole.style.display = 'none';
    }
    // Keep the rendered projection continuously mounted: replacing its ancestors cancels
    // a browser's pending native Space activation even when light-DOM focus survives.
    // HP26/HP43: L1 (the `part="window"` root) holds L2 and L3. L2 holds the canvas, content and every
    // overlay, move handle included (tab order); it and L3 keep their identity for the host's lifetime.
    const mount = entry.host.shadowRoot ?? entry.host;
    const layers = entry.layers ??= this.createLayers();
    const l1 = layers.hit.parentElement, live = l1 && l1 === mount.firstChild ? l1 : null;
    const content = live ? layers.hit.querySelector<HTMLElement>(':scope > .scriptoscope-content') : null;
    const preparedContent = win.querySelector<HTMLElement>('.scriptoscope-content');
    if (live && content && preparedContent) {
      const syncAttributes = (target: HTMLElement, source: HTMLElement): void => {
        for (const attr of Array.from(target.attributes))
          if (!source.hasAttribute(attr.name)) target.removeAttribute(attr.name);
        for (const attr of Array.from(source.attributes))
          if (target.getAttribute(attr.name) !== attr.value) target.setAttribute(attr.name, attr.value);
      };
      syncAttributes(live, win);
      syncAttributes(content, preparedContent);
      Object.assign(live, { _scriptoscopeComposed:
        (win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed });
      // Overlay controls stay mounted (never detached, so focus and assistive-technology identity
      // survive) and stay last; the wiring below updates them in place (#533).
      const overlays = new Set<Node>(entry.overlays?.values());
      // Frame targets belong to this persistent layer too. Keep them mounted so
      // syncTargets can reuse unchanged rectangles instead of rebuilding the DOM.
      // Its normal reconciliation still replaces changed geometry before commit ends.
      const frameTargets = new Set<Node>(entry.targets?.get(layers.hit)?.nodes);
      for (const child of Array.from(layers.hit.childNodes))
        if (child !== content && !overlays.has(child) && !frameTargets.has(child)) child.remove();
      const tail = Array.from(layers.hit.childNodes).find(child => overlays.has(child)) ?? null;
      let beforeContent = true;
      for (const child of Array.from(win.childNodes)) {
        if (child === preparedContent) { beforeContent = false; continue; }
        layers.hit.insertBefore(child, beforeContent ? content : tail);
      }
      win = live;
    } else {
      layers.hit.append(...Array.from(win.childNodes));
      win.append(layers.hit, layers.decor);
      mount.replaceChildren(win);
    }
    // One signal per commit rebinds every overlay and frame listener, so none accumulate.
    entry.frameAbort?.abort();
    const signal = (entry.frameAbort = new AbortController()).signal;
    this.wireMoveResize(entry, win, signal);
    this.overlayWidgets(entry, win, signal);
    const viewport = win.querySelector<HTMLElement>('.scriptoscope-content');
    if (viewport) entry.contentPort.commit(entry.host, viewport, Math.max(1, Math.round(entry.opts.scale ?? 1)));
    else entry.contentPort.clear();
    // HP21: the region built for these pixels is applied in the same synchronous commit.
    this.applyHit(entry);
    // Themed scrollbar (replaces the native one) when the content overflows. Must run AFTER the window
    // is in the DOM — overflow can only be measured once the content is laid out.
    void this.wireScrollbars(entry, win, 0);
    // Notify the persistence layer (or any other state-change consumer) that this window's
    // render-affecting state is now committed. Fired after the DOM is updated so callers see the
    // final state. Cheap branch if no listener is registered.
    if (notify) this.notifyChange(entry);
  }

  /** Overlay keys in tab order: title widgets (reading order, see overlayWidgets), move handle, grow box, scrollbars. */
  private static readonly OVERLAYS = ['titlewidget-close', 'titlewidget-zoom', 'titlewidget-collapse',
    'movehandle', 'growbox', 'window-scrollbar-vertical', 'window-scrollbar-horizontal'];

  /**
   * The window's overlay control for `key`, kept across renders like the pooled chrome canvas
   * (#533). Rebuilding it on each activation, collapse or keyboard step dropped keyboard focus to
   * <body> (#525) and made screen readers re-announce it. Callers update geometry and listeners in
   * place; a missing control is created at its tab-order slot.
   */
  private overlay<K extends 'button' | 'div'>(entry: ManagedWindow<Theme>, win: HTMLElement, key: string, tag: K): HTMLElementTagNameMap[K] {
    const overlays = (entry.overlays ??= new Map());
    // HP26: every overlay lives in L2, in tab order; L3 draws their focus rings in region mode (HP28).
    const parent = entry.layers?.hit ?? win;
    const kept = overlays.get(key);
    if (kept?.parentNode === parent) return kept as HTMLElementTagNameMap[K];
    if (kept) this.dropOverlay(entry, key); // Release targets owned by a replaced overlay.
    const el = document.createElement(tag);
    const later = WindowManager.OVERLAYS.slice(WindowManager.OVERLAYS.indexOf(key) + 1)
      .map(k => overlays.get(k)).find(o => o?.parentNode === parent);
    if (later) parent.insertBefore(el, later); else parent.appendChild(el);
    overlays.set(key, el);
    return el;
  }

  /** L2 and L3 (hit-regions HP26). L2 fills L1's box exactly, with no part, border or padding (HP16). */
  private createLayers(): NonNullable<ManagedWindow<Theme>['layers']> {
    const box = { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', margin: '0', padding: '0', border: '0' };
    const hit = document.createElement('div');
    hit.className = 'scriptoscope-hit-layer';
    Object.assign(hit.style, { ...box, zIndex: '0' });
    const decor = document.createElement('div');
    decor.className = 'scriptoscope-decoration';
    decor.setAttribute('aria-hidden', 'true');
    Object.assign(decor.style, { ...box, zIndex: '2', pointerEvents: 'none' });
    const ring = document.createElement('div');
    ring.className = 'scriptoscope-focus-ring';
    ring.hidden = true;
    Object.assign(ring.style, { position: 'absolute', boxSizing: 'border-box', pointerEvents: 'none' });
    decor.append(ring);
    return { hit, decor, ring };
  }

  private requestedHit(entry: ManagedWindow<Theme>): HitMode { return entry.hit ?? this.defaultHit; }

  /** HP3: region iff requested, the last commit built a region (a recipe window, HP22, HP44) and not modal (HP42). */
  private hitEffective(entry: ManagedWindow<Theme>): HitMode {
    return this.requestedHit(entry) === 'region' && entry.region && !entry.modal ? 'region' : 'box';
  }

  /** Apply the effective mode: clip and pointer-events (HP19, HP26, HP27), reflection (HP12), focus ring (HP28). */
  private applyHit(entry: ManagedWindow<Theme>): void {
    const layers = entry.layers, l1 = layers?.hit.parentElement;
    if (!layers || !l1) return;
    const mode = this.hitEffective(entry), region = mode === 'region';
    // PM ruling A (HPT36): while a captured drag or resize holds the pointer, hit-testing is moot and
    // the pixels outside S are transparent, so the clip is suspended: WebKit otherwise re-rasterises
    // the clipped layer on every move.
    layers.hit.style.clipPath = region ? (entry.gesture ? 'none' : `path("${entry.region}")`) : '';
    layers.hit.style.pointerEvents = region ? 'none' : '';
    l1.style.pointerEvents = entry.host.style.pointerEvents = region ? 'none' : '';
    this.syncTargets(entry);
    entry.host.setAttribute('data-scriptoscope-hit-effective', mode);
    this.placeRing(entry);
  }

  /** Native rectangles inherit the original controls' ancestry, cursor and gesture policy. */
  private syncTargets(entry: ManagedWindow<Theme>): void {
    const layer = entry.layers?.hit, geometry = entry.geometry;
    if (!layer || entry.lifetime.signal.aborted) return;
    const region = this.hitEffective(entry) === 'region';
    const content = layer.querySelector<HTMLElement>(':scope > .scriptoscope-content');
    if (content) content.style.pointerEvents = region ? 'auto' : '';
    const targets = entry.targets ??= new Map<HTMLElement, { key: string; nodes: HTMLElement[] }>();
    const install = (parent: HTMLElement, rectangles: NativeRect[]): void => {
      const key = JSON.stringify(rectangles);
      let saved = targets.get(parent);
      if (!saved || saved.key !== key || saved.nodes.some(n => n.parentElement !== parent)) {
        // Match exact rectangles first, then recycle the remaining owned spans.
        // The serialized snapshot stays valid even if the input array is mutated.
        const rectKey = (r: NativeRect): string => `${r.left},${r.top},${r.right},${r.bottom}`;
        const previous: NativeRect[] = saved ? JSON.parse(saved.key) : [];
        const matches = new Map<string, HTMLElement[]>();
        for (let i = (saved?.nodes.length ?? 0) - 1; i >= 0; i--) {
          const node = saved!.nodes[i]!;
          if (node.parentElement !== parent) { node.remove(); continue; }
          const id = rectKey(previous[i]!), group = matches.get(id);
          if (group) group.push(node); else matches.set(id, [node]);
        }
        const exact = rectangles.map(r => matches.get(rectKey(r))?.pop());
        const spare = [...matches.values()].flat();
        const nodes = rectangles.map((r, i) => {
          let node = exact[i] ?? spare.pop();
          if (!node) {
            node = document.createElement('span');
            node.className = 'scriptoscope-native-target';
            node.setAttribute('aria-hidden', 'true');
            Object.assign(node.style, { position: 'absolute', display: 'block', margin: '0', padding: '0', border: '0' });
          }
          if (!exact[i]) {
            // Old positions of recycled spans must not force moves of exact matches.
            node.remove();
            Object.assign(node.style, {
              left: `${r.left}px`, top: `${r.top}px`, width: `${r.right - r.left}px`, height: `${r.bottom - r.top}px`,
            });
          }
          return node;
        });
        for (const node of spare) node.remove();
        // Keep generation order and control ancestry without moving spans already in place.
        let next: ChildNode | null = null;
        for (let i = nodes.length - 1; i >= 0; i--) {
          const node = nodes[i]!;
          if (node.parentElement !== parent || node.nextSibling !== next) parent.insertBefore(node, next);
          next = node;
        }
        targets.set(parent, saved = { key, nodes });
      }
      const pointerEvents = region ? 'auto' : 'none';
      for (const node of saved.nodes) if (node.style.pointerEvents !== pointerEvents) node.style.pointerEvents = pointerEvents;
    };
    install(layer, geometry?.frame ?? []);
    for (const [key, control] of entry.overlays ?? []) {
      if (key === 'movehandle') continue; // keyboard handle; frame targets bubble to the window.
      control.style.pointerEvents = region ? 'none' : '';
      // All overlay boxes use the same local padding-box coordinates as the chrome canvas.
      const width = parseFloat(control.style.width) || 0, height = parseFloat(control.style.height) || 0;
      const left = control.style.left ? parseFloat(control.style.left)
        : parseFloat(layer.parentElement!.style.width) - parseFloat(control.style.right || '0') - width;
      const top = control.style.top ? parseFloat(control.style.top)
        : parseFloat(layer.parentElement!.style.height) - parseFloat(control.style.bottom || '0') - height;
      install(control, geometry ? targetIntersections(geometry.rectangles, { left, top, right: left + width, bottom: top + height }) : []);
      for (const canvas of control.querySelectorAll('canvas')) canvas.style.pointerEvents = region ? 'none' : '';
    }
  }

  /** Start or end a captured pointer gesture (ruling A): suspend or restore the clip in this task. */
  private suspendClip(entry: ManagedWindow<Theme>, on: boolean, owner = entry.gesture): void {
    if (!on && entry.gesture !== owner) return;
    entry.gesture = on ? { ending: false } : undefined;
    const l2 = entry.layers?.hit;
    if (l2 && this.hitEffective(entry) === 'region') l2.style.clipPath = on ? 'none' : `path("${entry.region}")`;
  }

  /** HP28: L3 draws the focus ring of the focused chrome control (title widget, move handle, grow box,
   *  window scrollbar), with its border box and outline offset, iff it matches :focus-visible. It does so
   *  in both modes, so the ring is never clipped (region) or covered by a later overlay (box) and both
   *  modes look the same. */
  private placeRing(entry: ManagedWindow<Theme>): void {
    const layers = entry.layers;
    if (!layers) return;
    const el = entry.host.shadowRoot?.activeElement as HTMLElement | null;
    const show = !!el && layers.hit.contains(el)
      && el.matches(RING_CONTROLS) && el.matches(':focus-visible');
    layers.ring.hidden = !show;
    if (!show) return;
    Object.assign(layers.ring.style, {
      left: `${el.offsetLeft}px`, top: `${el.offsetTop}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`,
      outlineOffset: getComputedStyle(el).outlineOffset,
    });
  }

  /** HP38: tracked iff the requested mode is region, not modal-exempt and not in a closed shadow root (HP47). */
  private tracked(entry: ManagedWindow<Theme>): boolean {
    if (this.requestedHit(entry) !== 'region' || entry.modal) return false;
    if (entry.closedRoot === undefined && entry.host.isConnected) {
      const root = entry.host.getRootNode();
      entry.closedRoot = root instanceof ShadowRoot && root.mode === 'closed';
      if (entry.closedRoot) debug('region', 'closed shadow root', { title: entry.opts.title ?? '(untitled)' });
    }
    return !entry.closedRoot;
  }

  /** HP38: hold the document listeners exactly while the active window is tracked. */
  private syncOutside(): void {
    const active = this.windows.find(w => w.active), doc = active?.host.ownerDocument;
    const on = !!doc && this.tracked(active);
    if (on === !!this.outside) return;
    this.pendingTap = null;
    if (!on) { this.outside!.abort(); delete this.outside; return; }
    const ac = this.outside = new AbortController();
    const opts = { capture: true, passive: true, signal: ac.signal };
    // DOM ancestry, never geometry: a press is inside a window iff its host is on the composed path.
    const outside = (e: Event): boolean => {
      const path = e.composedPath();
      return !this.windows.some(w => path.includes(w.host));
    };
    // The active window may have been inserted into a closed shadow root since the last sync (HP47).
    const live = (): boolean => { const a = this.windows.find(w => w.active); if (a && this.tracked(a)) return true; this.syncOutside(); return false; };
    doc!.addEventListener('pointerdown', (e) => {
      this.pendingTap = null; // a later press of any pointer discards a pending tap (HP39)
      if (!e.isPrimary || !outside(e) || !live()) return;
      if (e.pointerType === 'touch') this.pendingTap = e.pointerId; else this.deactivate();
    }, opts);
    doc!.addEventListener('pointercancel', (e) => { if (e.pointerId === this.pendingTap) this.pendingTap = null; }, opts);
    doc!.addEventListener('click', (e) => {
      const tap = this.pendingTap;
      this.pendingTap = null;
      if (tap !== null && outside(e) && live()) this.deactivate();
    }, opts);
    for (const type of ['keydown', 'contextmenu']) doc!.addEventListener(type, () => { this.pendingTap = null; }, opts);
  }

  /** HP39: an outside press leaves no window active; the window keeps its order and renders inactive. */
  private deactivate(): void {
    const entry = this.windows.find(w => w.active);
    if (!entry) return;
    this.activationEpoch++;
    this.activeAuthority = undefined;
    entry.active = false;
    debug('focus', `${entry.opts.title ?? '(untitled)'} — deactivated by an outside press`);
    entry.host.style.zIndex = this.zIndexFor(entry);
    this.syncOutside();
    void this.render(entry);
  }

  /** Remove an overlay this render no longer has (the grow box while shaded, a scrollbar without
   *  overflow). If it held focus, the always-present move handle takes it, never <body>. */
  private dropOverlay(entry: ManagedWindow<Theme>, key: string): void {
    const el = entry.overlays?.get(key);
    if (!el) return;
    const surfaces = entry.targets?.get(el);
    for (const node of surfaces?.nodes ?? []) node.remove();
    entry.targets?.delete(el);
    entry.overlays!.delete(key);
    const focused = entry.host.shadowRoot?.activeElement === el;
    el.remove();
    if (focused) entry.overlays!.get('movehandle')?.focus({ preventScroll: true });
  }

  /** Pointer activation suppresses the browser's focus move (preventDefault), so move keyboard
   *  focus into this window ourselves unless it is already there (#533). A pointer-driven move
   *  shows no focus ring (`focusVisible`, ignored where unsupported). */
  private claimFocus(entry: ManagedWindow<Theme>, el: HTMLElement): void {
    if (!entry.host.contains((entry.host.getRootNode() as Document | ShadowRoot).activeElement))
      el.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
  }

  private notifyChange(entry: ManagedWindow<Theme>): void {
    if (!this.windows.includes(entry)) return;
    if (this.onChange) try { this.onChange(entry.host); } catch (err) { console.error('[scriptoscope] onChange threw:', err); }
  }

  /**
   * Replace the native browser scrollbar with the scheme's own scrollbar art when declared-size
   * content overflows (content-fit windows grow to fit, so they never reach here). We own the scroll:
   * `.scriptoscope-content` goes `overflow:hidden`, a gutter is reserved on the relevant side(s), and themed
   * scrollbar(s) are overlaid — dragging the thumb, the wheel, and arrow keys all set scrollTop /
   * scrollLeft and repaint the thumb (two-way). Re-run on every render() (bars are reused in place),
   * guarded against stale wins. `attempt` retries across a couple of frames for the first render, when
   * the host isn't in the document yet so nothing has layout. Detects + wires BOTH axes — vertical and
   * horizontal — independently, so a long-and-wide content gets both bars + a clear bottom-right corner.
   */
  private async wireScrollbars(entry: ManagedWindow<Theme>, win: HTMLElement, attempt: number, epoch = entry.commitEpoch): Promise<void> {
    // Staleness check: is `win` still the current chrome? See LEARNINGS 2026-05-28 "Shadow DOM
    // gotchas" — host.firstChild is the slotted .scriptoscope-slot now, not win. We resolve via shadowRoot.
    // We deliberately do NOT use win.isConnected: ScriptoscopeWindow.promote inserts the host into the
    // document AFTER manager.add returns, so the initial wireScrollbars fires while host is
    // still detached. The ch===0 retry below catches that pre-layout case; staleness is what
    // this check covers, including retries from an older commit on the retained root.
    const currentChrome = entry.host.shadowRoot?.firstChild ?? entry.host.firstChild;
    if (!this.windows.includes(entry) || currentChrome !== win || entry.commitEpoch !== epoch) {
      debug('scrollbar', `${entry.opts.title ?? ''} — stale win, bailing`);
      return;
    }
    // Tear down the previous render's scrollbar listeners (esp. the wheel listener on the persistent
    // slot) BEFORE re-wiring, so they can't accumulate across renders/re-themes.
    if (entry.scrollAbort) debug('scrollbar', `${entry.opts.title ?? ''} — tearing down previous bars`);
    entry.scrollAbort?.abort();
    // Bars this wire does not need are dropped on every exit; needed ones are reused in place.
    let needV = false, needH = false;
    try {
      if (entry.collapsed) return;                          // shaded: no body to scroll
      const composed = (win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed;
      const content = win.querySelector('.scriptoscope-content') as HTMLElement | null;
      if (!composed || !content) return;
      // Palettes / utility windows / modals / dialogs never scrolled in classic Mac — they're sized to
      // their content. Hard-clip them so neither a native nor a themed scrollbar can appear.
      const type = entry.opts.windowType ?? '';
      if (/utility|palette|floating|modal|dialog/.test(type)) {
        (entry.contentEl ?? content).style.overflow = 'hidden';
        return;
      }
      // The real scroll container is the declarative layer's slot (entry.contentEl, overflow:auto inside
      // .scriptoscope-content) when present, else .scriptoscope-content itself for plain WindowManager windows.
      const scrollEl = entry.contentEl ?? content;
      // Reset gutters and suppress native scrollbar tracks before measuring natural client dimensions.
      scrollEl.style.paddingRight = '';
      scrollEl.style.paddingBottom = '';
      scrollEl.style.overflowX = 'hidden';
      scrollEl.style.overflowY = 'hidden';
      const ch = scrollEl.clientHeight;
      const cw = scrollEl.clientWidth;
      if (ch === 0 || cw === 0) {                           // not laid out yet (first render, pre-insert)
        scrollEl.style.overflowY = '';
        scrollEl.style.overflowX = '';
        if (attempt < 4) requestAnimationFrame(() => { void this.wireScrollbars(entry, win, attempt + 1, epoch); });
        return;
      }
      const fit = (scrollEl as HTMLElement & { firstElementChild?: Element | null }).firstElementChild as HTMLElement | undefined;
      const hasFit = !!fit && !!fit.classList?.contains('scriptoscope-fit');
      const overflowsX = (): boolean => scrollEl.scrollWidth > scrollEl.clientWidth + 1 || (hasFit && fit!.scrollWidth > fit!.clientWidth + 1);
      const overflowsY = (): boolean => scrollEl.scrollHeight > scrollEl.clientHeight + 1 || (hasFit && fit!.scrollHeight > fit!.clientHeight + 1);
      needV = overflowsY();
      needH = overflowsX();
      if (!needV && !needH) {
        scrollEl.style.overflowY = '';
        scrollEl.style.overflowX = '';
        debug('scrollbar', `${entry.opts.title ?? ''} — no overflow, native behavior`);
        return;
      }
      // Reserve the gutters BEFORE creating the bars so post-gutter scrollHeight/scrollWidth are correct.
      const scale = Math.max(1, Math.round(entry.opts.scale ?? 1));
      const gutter = 15 * scale;
      if (needV) scrollEl.style.paddingRight = `${gutter}px`;
      if (needH) scrollEl.style.paddingBottom = `${gutter}px`;
      // Reserving one axis's 15px gutter shrinks the perpendicular client dimension and can expose overflow there.
      if (needV && !needH && overflowsX()) {
        needH = true;
        scrollEl.style.paddingBottom = `${gutter}px`;
      } else if (needH && !needV && overflowsY()) {
        needV = true;
        scrollEl.style.paddingRight = `${gutter}px`;
      }
      if (!needV) scrollEl.style.overflowY = '';
      if (!needH) scrollEl.style.overflowX = '';

      const ac = new AbortController();
      entry.scrollAbort = ac;

      // Wire each axis independently. The two bars share the abort signal (re-render aborts both) +
      // the scroll element (wheel listener attached by whichever fires first; the other axis still
      // gets shift+wheel and its own thumb drag). Bottom-right corner left blank so the grow box
      // sits clear — vertical bar stops above the H gutter, horizontal bar stops before the V gutter.
      debug('scrollbar', `${entry.opts.title ?? ''} — wiring`, {
        vertical: needV, horizontal: needH,
        content: `${cw}×${ch}`, scroll: `${scrollEl.scrollWidth}×${scrollEl.scrollHeight}`,
      });
      if (needV) this.wireScrollbarAxis('vertical', entry, win, scrollEl, composed, scale, ac.signal, { needV, needH });
      if (needH) this.wireScrollbarAxis('horizontal', entry, win, scrollEl, composed, scale, ac.signal, { needV, needH });
    } finally {
      if (!needV) this.dropOverlay(entry, 'window-scrollbar-vertical');
      if (!needH) this.dropOverlay(entry, 'window-scrollbar-horizontal');
      this.placeRing(entry);
    }
  }

  /**
   * Per-axis scrollbar wiring (vertical OR horizontal). The two axes share an AbortController so a
   * re-render aborts both; the bars are independent DOM elements with their own listeners.
   */
  private wireScrollbarAxis(
    axis: 'vertical' | 'horizontal',
    entry: ManagedWindow<Theme>,
    win: HTMLElement,
    scrollEl: HTMLElement,
    composed: ComposedChrome,
    scale: number,
    signal: AbortSignal,
    flags: { needV: boolean; needH: boolean },
  ): void {
    const current = (): boolean => !signal.aborted && this.windows.includes(entry)
      && (entry.host.shadowRoot?.firstChild ?? entry.host.firstChild) === win;
    if (!current()) return;
    const vertical = axis === 'vertical';
    // Per-axis dimensions (against the layout-complete scrollEl after gutter applied).
    const trackLen = vertical ? scrollEl.clientHeight : scrollEl.clientWidth;
    const contentLen = vertical ? scrollEl.scrollHeight : scrollEl.scrollWidth;
    const maxScroll = contentLen - trackLen;
    const thumbExtent = Math.max(0.08, trackLen / contentLen);
    // Clear the opposite scrollbar and actual grow-box artwork. A no-art resize target occupies
    // only the frame, so it needs no blank content clearance for a single-axis bar (#640).
    const oppositeGutter = (vertical ? flags.needH : flags.needV) ? 15 : 0;
    const zone = growZone(composed);
    const artworkClearance = composed.growBox
      ? (vertical ? zone.h - composed.frame.bottom : zone.w - composed.frame.right) : 0;
    const cornerClearance = Math.max(oppositeGutter, artworkClearance);
    const barLenCss = Math.max(32, trackLen - cornerClearance * scale);

    // The value is always derived from scrollEl's real position (#549): content also scrolls by
    // focus, scrollIntoView, find-in-page or script, never only through this bar.
    const pos = (): number => vertical ? scrollEl.scrollTop : scrollEl.scrollLeft;
    const read = (): number => maxScroll > 0 ? clamp01(pos() / maxScroll) : 0;
    let value = read();

    const bar = this.overlay(entry, win, `window-scrollbar-${axis}`, 'div');
    bar.className = `scriptoscope-window-scrollbar scriptoscope-window-scrollbar-${axis}`;
    Object.assign(bar.style, {
      position: 'absolute', zIndex: '3', lineHeight: '0', touchAction: 'none', cursor: 'default',
      ...(vertical
        ? { right: `${composed.frame.right * scale}px`, top: `${composed.frame.top * scale}px` }
        : { bottom: `${composed.frame.bottom * scale}px`, left: `${composed.frame.left * scale}px` }
      ),
    } satisfies Partial<CSSStyleDeclaration>);
    // Retained bars move before replacement paint; intersect their current box with committed S now.
    this.syncTargets(entry);
    bar.setAttribute('role', 'scrollbar');
    bar.setAttribute('aria-orientation', axis);
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-label', vertical ? 'Scroll content vertically' : 'Scroll content horizontally');
    bar.tabIndex = 0;

    let raf = 0, paintEpoch = 0;
    // The held part (#567) draws pressed; `painted` is the engine frame on screen, whose §4.8 part
    // test a press hit-tests. The procedural fallback has no part geometry (painted stays null).
    let pressed: ScrollbarPart | null = null, painted = paintedScrollbars.get(bar) ?? null;
    let endPress: (() => void) | null = null;
    signal.addEventListener('abort', () => {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      endPress?.();
    }, { once: true });
    const repaint = async (): Promise<void> => {
      if (!current()) return;
      const epoch = paintEpoch;
      try {
        const opts = { orientation: axis, length: Math.round(barLenCss / scale), value };
        // State tier (scrollbar §4.2 TR1-TR4): an inactive window's bars draw tier 0 (#594). Each
        // activation flip re-renders and re-wires, repainting the bar in place. Inactive wins
        // over a press, as in TR1, though an inactive window holds none (see pointerdown).
        const themed = await composeScrollbarFrame(entry.theme, !entry.active ? { ...opts, state: 'inactive' }
          : pressed ? { ...opts, state: 'pressed', pressedPart: pressed } : opts);
        if (!current() || epoch !== paintEpoch) return;
        painted = themed;
        paintedScrollbars.set(bar, themed);
        // thumbExtent shapes only the procedural fallback, never the engine thumb.
        const buf = themed?.buffer ?? platinumScrollbar({ ...opts, thumbExtent });
        const canvas = bufferToCanvas(buf, scale);
        const previous = bar.querySelector('canvas');
        if (previous) previous.replaceWith(canvas); else bar.prepend(canvas);
        const nextW = `${buf.width * scale}px`, nextH = `${buf.height * scale}px`;
        if (bar.style.width !== nextW || bar.style.height !== nextH) {
          Object.assign(bar.style, { width: nextW, height: nextH });
          this.syncTargets(entry);
        }
        bar.setAttribute('aria-valuenow', String(Math.round(opts.value * 100)));
      } catch (error) {
        if (current() && epoch === paintEpoch && !(error instanceof DOMException && error.name === 'AbortError'))
          console.error('[scriptoscope] scrollbar paint failed:', error);
      }
    };
    const scheduleRepaint = (): void => { if (current() && !raf) raf = requestAnimationFrame(() => { raf = 0; void repaint(); }); };
    // Repaint only when the position moved. The bar's own writes sync at once, so the
    // scroll event they cause finds nothing new (no feedback loop).
    const sync = (): void => {
      const v = read();
      if (v === value) return;
      paintEpoch++;
      value = v;
      scheduleRepaint();
    };
    // 'instant' overrides a consumer's `scroll-behavior: smooth`, so the next step reads the
    // target, not the start of an animation. Syncing at once (not on the scroll event)
    // invalidates a paint still in flight for the old value.
    const scrollToPx = (px: number): void => {
      scrollEl.scrollTo({ [vertical ? 'top' : 'left']: Math.min(maxScroll, Math.max(0, px)), behavior: 'instant' });
      sync();
    };
    const setValue = (v: number): void => scrollToPx(clamp01(v) * maxScroll);
    scrollEl.addEventListener('scroll', sync, { passive: true, signal });

    // Line and page amounts, shared by keys and the arrows/track (#567). Compatibility policy: the
    // original left them to the application's action procedure. A page keeps one line of overlap,
    // the classic application convention, so the reader keeps context across the step.
    const LINE = 24;
    const PAGE = Math.max(LINE, trackLen - LINE);
    // Steps add whole pixels to the real position (read even before its scroll event fires). Going
    // through the 0..1 value lands a hair short (123.99…), which WebKit truncates a pixel short (#556).
    const move = (px: number): void => scrollToPx(pos() + px);
    const PART_STEP: Partial<Record<ScrollbarPart, number>> = { up: -LINE, down: LINE, pageUp: -PAGE, pageDown: PAGE };

    // Press a part (#567), as the classic Control Manager tracks one: an arrow steps a line and the
    // track a page at once, then repeat while the pointer stays in that part, which draws pressed
    // meanwhile. A page part stops once the thumb reaches the pointer (the part under it changes).
    // The thumb, and any press on the procedural fallback, drags to the pointer fraction.
    const valueAtPointer = (e: PointerEvent): number => {
      const p = pointInElement(bar, e.clientX, e.clientY);
      return clamp01(vertical ? p.y / p.height : p.x / p.width);
    };
    bar.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      endPress?.();
      // A first press on an inactive window only activates it (#594). Decode: an inactive control
      // hit-tests to part 0 (scrollbar.md HT1). Compatibility policy: dropping the click mirrors the
      // classic Toolbox app behaviour of selecting the window without passing the click on.
      if (!entry.active) { this.claimFocus(entry, bar); void this.focus(entry); return; }
      // Nothing painted yet: no part to press. The procedural fallback (no frame) drags.
      const part = painted ? paintedPartAt(bar, e, painted) : bar.querySelector('canvas') ? 'thumb' : null;
      if (!part) return;                                   // part 0: outside the control
      const id = e.pointerId, step = PART_STEP[part];
      const live = new AbortController();
      let at = e, timer = 0;
      const end = (): void => {
        if (live.signal.aborted) return;
        live.abort(); clearTimeout(timer); endPress = null;
        if (bar.hasPointerCapture?.(id)) bar.releasePointerCapture(id);
        if (pressed) { pressed = null; paintEpoch++; scheduleRepaint(); }
      };
      endPress = end;
      try { bar.setPointerCapture(id); } catch { /* not an active pointer: the window listeners below still end it */ }
      const mine = (fn: (ev: PointerEvent) => void) => (ev: Event): void => { if ((ev as PointerEvent).pointerId === id) fn(ev as PointerEvent); };
      // A move with no button down means the pointerup was lost (released outside the page).
      window.addEventListener('pointermove', mine(ev => {
        if (!ev.buttons) return end();
        at = ev; if (step === undefined) setValue(valueAtPointer(ev));
      }), { signal: live.signal });
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, mine(end), { signal: live.signal });
      bar.addEventListener('lostpointercapture', mine(end), { signal: live.signal });
      // The page losing focus or visibility can swallow the pointerup: end rather than hold on.
      window.addEventListener('blur', end, { signal: live.signal });
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') end(); }, { signal: live.signal });
      if (step === undefined) { setValue(valueAtPointer(e)); return; }
      const tick = async (first: boolean): Promise<void> => {
        const over = first || paintedPartAt(bar, at, painted) === part;
        const from = pos(), was = pressed;
        if (over) move(step);
        pressed = over ? part : null;
        // Repaint only on a change (a held arrow at either end changes nothing).
        if (pos() !== from || pressed !== was) {
          // Paint now, not next frame, so the next tick hit-tests the thumb where this step left it.
          if (raf) { cancelAnimationFrame(raf); raf = 0; }
          paintEpoch++;
          await repaint();
        }
        if (!live.signal.aborted) timer = window.setTimeout(() => void tick(false), first ? REPEAT_DELAY_MS : REPEAT_INTERVAL_MS);
      };
      void tick(true);
    }, { signal });

    // Wheel (#614 IP11-IP13): without Shift the vertical bar takes deltaY and the horizontal bar
    // deltaX. With Shift the vertical bar takes nothing and the horizontal bar takes deltaX, or deltaY
    // when the browser has not converted it. Both listeners sit on the SAME scroll element; each
    // consumes the event only when its own amount counts.
    // Whole pixels, as every bar step (#556): the fraction carries to the next event, so slow
    // trackpad scrolls add up to their sum in either direction. A reversal drops the remainder,
    // so the leftover of the old direction never cancels the first step of the new one.
    let carry = 0;
    scrollEl.addEventListener('wheel', (e) => {
      const delta = e.shiftKey ? (vertical ? 0 : e.deltaX || e.deltaY) : vertical ? e.deltaY : e.deltaX;
      if (Math.abs(delta) < 0.5) return;
      e.preventDefault();
      if (carry * delta < 0) carry = 0;
      carry += delta;
      const px = Math.trunc(carry);
      carry -= px;
      if (px) move(px);
    }, { passive: false, signal });

    // Arrow keys / page keys on the bar.
    // `move` syncs first, so a step starts from the real position even before its scroll event fires.
    const KEY_PART = new Map<string, ScrollbarPart>([
      [vertical ? 'ArrowDown' : 'ArrowRight', 'down'], [vertical ? 'ArrowUp' : 'ArrowLeft', 'up'], ['PageDown', 'pageDown'], ['PageUp', 'pageUp'],
    ]);
    bar.addEventListener('keydown', (e) => {
      const part = KEY_PART.get(e.key);
      if (e.key === 'Home') setValue(0);
      else if (e.key === 'End') setValue(1);
      else if (part) move(PART_STEP[part]!);
      else return;
      e.preventDefault();
    }, { signal });

    void repaint(); // initial thumb paint (staleness-guarded inside)
  }

  /** Toggle window-shade. Built-in for windows whose collapse widget has no explicit handler. */
  private async toggleCollapse(entry: ManagedWindow<Theme>): Promise<void> {
    if (!this.effectiveCollapsed(entry, entry.theme, true)) return;
    entry.collapsed = !entry.collapsed;
    entry.gesture = undefined; // ruling A: a collapse mid-gesture restores the clip with its commit
    debug('drag', `toggleCollapse ${entry.opts.title ?? ''} → collapsed=${entry.collapsed}`);
    await this.render(entry);
    if (this.windows.includes(entry)) entry.handlers.onCollapse?.();
  }

  /** Toggle zoom: grow to fit the content (capped), or restore the user/declared size.
   *  Leaves z alone (#614 IP5): the widget click activates and raises an inactive window first. */
  private async toggleZoom(entry: ManagedWindow<Theme>): Promise<void> {
    if (entry.collapsed) entry.collapsed = false; // zooming an un-shades first
    if (!entry.zoomed) {
      entry.userSize = { width: entry.opts.width, height: entry.opts.height, outer: entry.outer }; // may be undefined — preserved
      delete entry.outer; // the zoomed size is an explicit content size
      const c = entry.contentEl;
      // Zoom-to-fit: show all content (classic "ideal size"), capped so it can't swallow the screen.
      const w = c ? Math.min(Math.max(c.scrollWidth, entry.opts.width ?? 0), 760) : Math.round((entry.opts.width ?? 240) * 1.5);
      const h = c ? Math.min(Math.max(c.scrollHeight, entry.opts.height ?? 0), 560) : Math.round((entry.opts.height ?? 120) * 1.5);
      entry.opts = { ...entry.opts, width: w, height: h };
      entry.zoomed = true;
    } else {
      // Restore the pre-zoom size, honoring undefined (delete the key) so a size-less window goes back
      // to size-less rather than sticking at the zoomed dimensions.
      const opts = { ...entry.opts };
      if (entry.userSize?.width != null) opts.width = entry.userSize.width; else delete opts.width;
      if (entry.userSize?.height != null) opts.height = entry.userSize.height; else delete opts.height;
      entry.opts = opts;
      entry.outer = entry.userSize?.outer;
      entry.zoomed = false;
    }
    debug('drag', `toggleZoom ${entry.opts.title ?? ''} → zoomed=${entry.zoomed}`, {
      w: entry.opts.width, h: entry.opts.height,
    });
    await this.render(entry);
    if (this.windows.includes(entry)) entry.handlers.onZoom?.();
  }

  /**
   * Make the window movable (drag the title bar) and resizable (drag the grow box). Move is live
   * (CSS left/top — cheap); resize draws a classic ghost OUTLINE during the drag and re-renders the
   * window at the new content size on release (faithful to the Mac grow-box, and avoids an async
   * re-render per mouse-move). Rebound on every render(), so it tracks the current chrome.
   */
  private wireMoveResize(entry: ManagedWindow<Theme>, win: HTMLElement, signal: AbortSignal): void {
    const composed = (win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed;
    if (!composed) { this.dropOverlay(entry, 'growbox'); this.dropOverlay(entry, 'movehandle'); return; }
    const scale = Math.max(1, Math.round(entry.opts.scale ?? 1));
    const host = entry.host;

    // MOVE — mousedown anywhere on the FRAME (any inset edge), not just the top. Side-titled palette
    // windows (`side-floating-utility-window`) put their title strip on the LEFT, not the top, so a
    // top-only check would leave them un-draggable. "Frame" = the window rect minus the content rect.
    // Widgets (title boxes) and the grow-box corner stopPropagation, so they don't trigger drag; the
    // themed scrollbar (when present) also stopPropagation on pointerdown for the same reason.
    const inFrame = (e: MouseEvent): boolean => {
      // Work in the window's own CSS pixels so a scaled or rotated ancestor
      // (#515, #519) doesn't shift the frame strip against the pointer.
      const { x: dx, y: dy } = viewportFrame(win).toLocal(e.clientX, e.clientY);
      const cx = composed.frame.left * scale, cy = composed.frame.top * scale;
      const cw = win.offsetWidth - (composed.frame.left + composed.frame.right) * scale;
      const ch = win.offsetHeight - (composed.frame.top + composed.frame.bottom) * scale;
      return !(dx >= cx && dx < cx + cw && dy >= cy && dy < cy + ch);
    };
    win.addEventListener('pointerdown', (e) => {
      if (!inFrame(e)) return; // inside the content body — not a drag handle
      if (e.pointerType === 'mouse' && e.button !== 0) return; // only primary mouse button initiates drag
      if (!e.isPrimary) return; // a second touch or pen contact doesn't start a second drag
      e.preventDefault();
      this.claimFocus(entry, moveBtn);
      if (entry.lifetime.signal.aborted) return;
      this.suspendClip(entry, true);
      const gesture = entry.gesture;
      void this.focus(entry);
      // Pointer positions are viewport pixels; left/top are the containing
      // block's CSS pixels. They differ inside a scaled (#515), rotated or
      // skewed (#519) ancestor, so map each position and subtract.
      const frame = viewportFrame(host);
      const start = frame.toLocal(e.clientX, e.clientY);
      const delta = (ev: PointerEvent): { x: number; y: number } => {
        const p = frame.toLocal(ev.clientX, ev.clientY);
        return { x: Math.round(p.x - start.x), y: Math.round(p.y - start.y) };
      };
      // Like DragWindow, a press that never changes the window's position is no move (#561):
      // the Posture-B handoff waits for the first move of at least 0.5 CSS px. `toAbsolute`
      // is the chokepoint — it lifts an in-flow host to `position: absolute` at its current
      // page position (canonical containing-block walker, so transformed/filtered ancestors
      // are handled) behind a same-size placeholder. No visual jump.
      let origin: { x: number; y: number } | undefined;
      // Hot-loop bypass: pointermove writes left/top directly at 60Hz for
      // smoothness. Calling setPosition() per move would fire onChange on
      // every frame and thrash persistence + consumer listeners. Acceptable
      // because pointerup commits through setPosition once below — the
      // chokepoint's contract is "every COMMITTED move", not every frame.
      const place = (d: { x: number; y: number }): void => {
        if (!origin) { if (!d.x && !d.y) return; origin = this.toAbsolute(host); }
        host.style.left = `${origin.x + d.x}px`; host.style.top = `${origin.y + d.y}px`;
      };
      trackDrag(win, e, ev => place(delta(ev)), (ev) => {
        const d = delta(ev);
        place(d);
        this.suspendClip(entry, false, gesture);
        // Never moved, or released back at the start: nothing to commit, no onChange.
        if (!origin || (!d.x && !d.y)) return;
        // Commit through the chokepoint so persistence + future v2 reflow
        // features (snap-to-grid, collision) see the move. setPosition
        // fires onChange for us; no explicit call needed.
        this.setPosition(host, origin.x + d.x, origin.y + d.y);
      }, () => {
        // Cancelled (#563): back to the start, uncommitted. Reuses the hot-loop writer, so the
        // setPosition chokepoint still sees every committed move.
        if (!entry.lifetime.signal.aborted) {
          place({ x: 0, y: 0 });
          this.suspendClip(entry, false, gesture);
        }
      }, entry.lifetime.signal);
    }, { signal });

    // KEYBOARD MOVE HANDLE — focusable transparent button overlaying the title region. Closes the
    // a11y gap from the 2026-05-28 DOM-twin audit: pointer-drag was the only way to move a window
    // before this. Mirrors the grow box's arrow-key resize pattern (8px steps, Shift × 4). CSS-only
    // updates to host.style.left/top — no render, preserving the render-frequency contract. We place
    // the handle at the top frame strip; for side-titled palettes that have left-side titles, the
    // top strip is usually 1-2px (still reachable but visually subtle) and tab-discoverability still
    // works. A11y purists may want a side variant for those palettes later; first alpha consumer can
    // tell us if it matters. (closes #169)
    const moveBtn = this.overlay(entry, win, 'movehandle', 'button');
    moveBtn.type = 'button';
    moveBtn.className = 'scriptoscope-movehandle';
    moveBtn.setAttribute('aria-label', 'Move window');
    Object.assign(moveBtn.style, {
      position: 'absolute', left: '0', top: '0',
      width: '100%', height: `${Math.max(1, composed.frame.top * scale)}px`,
      padding: '0', margin: '0', border: '0', background: 'transparent',
      cursor: 'inherit', zIndex: '1',
      pointerEvents: 'none',                 // pointer drag stays on the win listener above
      outlineOffset: '2px',
    } satisfies Partial<CSSStyleDeclaration>);
    moveBtn.tabIndex = 0;                    // Tab-reachable even with pointer-events:none
    moveBtn.addEventListener('keydown', (e) => {
      const step = (e.shiftKey ? 32 : 8);
      let dx = 0, dy = 0;
      if (e.key === 'ArrowRight')      dx =  step;
      else if (e.key === 'ArrowLeft')  dx = -step;
      else if (e.key === 'ArrowDown')  dy =  step;
      else if (e.key === 'ArrowUp')    dy = -step;
      else return;
      e.preventDefault();
      void this.focus(entry);
      // Posture B handoff: same as pointer-drag above — `toAbsolute` is the
      // chokepoint that converts an in-flow host on first move. After the
      // first arrow keypress the host stays absolute; subsequent steps are
      // pure left/top math.
      const { x: x0, y: y0 } = this.toAbsolute(host);
      // setPosition is the chokepoint — it fires onChange so persistence
      // + consumer listeners see the new position. The contract is the
      // same as the pointer-drag mouseup: CSS-only update, no render,
      // single commit point.
      this.setPosition(host, x0 + dx, Math.max(0, y0 + dy));
      debug('drag', `keyboard move ${entry.opts.title ?? ''}`, { dx, dy, x: x0 + dx, y: y0 + dy });
    }, { signal });

    // Double-click any frame edge to window-shade (the classic Mac WindowShade gesture, side palettes
    // included — the side title strip is the natural target for a vertical title bar). Ignores
    // double-clicks on the widgets, the scrollbar, and the grow-box corner.
    win.addEventListener('dblclick', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.scriptoscope-titlewidget') || t.closest('.scriptoscope-window-scrollbar')) return;
      if (!inFrame(e)) return;
      e.preventDefault();
      void this.toggleCollapse(entry);
    }, { signal });

    // A shaded window has no content area to resize. Its bottom-right resize
    // overlay would cover the title widgets (and intercept the restore click).
    if (entry.collapsed) { this.dropOverlay(entry, 'growbox'); return; }

    // RESIZE — drag ONLY the bottom-right corner (the grow-box gripper), like classic Mac. NOT the
    // right/bottom edges: those run the length of the borders where the scrollbar tracks sit, and a
    // resize band there would steal their clicks. Artwork reserves its own corner clearance;
    // without artwork the button is clipped to the frame strips of its corner box (#640).
    // Ghost outline; commit on release.
    // Mac OS hard minimum window width is 110px (native): clamp the CONTENT width so the FULL window
    // (content + chrome, chrome being constant) never drops below it.
    const minContentW = Math.max(40, 110 - (composed.fullWidth - (entry.opts.width ?? 240)));
    const zone = growZone(composed);
    const cw = zone.w * scale, ch = zone.h * scale;
    const corner = this.overlay(entry, win, 'growbox', 'button');
    corner.type = 'button';
    corner.className = 'scriptoscope-growbox';
    corner.setAttribute('aria-label', 'Resize window');
    Object.assign(corner.style, {
      position: 'absolute', right: '0', bottom: '0', width: `${cw}px`, height: `${ch}px`,
      cursor: 'nwse-resize', zIndex: '4', touchAction: 'none', // touch-drag must not page-scroll
      padding: '0', margin: '0', border: '0', background: 'transparent',
      outlineOffset: '2px',
      // Retained buttons must reset the clip when rethemed to a scheme with grow-box artwork.
      clipPath: composed.growBox ? '' : `polygon(${15 * scale}px 0, 100% 0, 100% 100%, 0 100%, 0 ${15 * scale}px, ${15 * scale}px ${15 * scale}px)`,
    } satisfies Partial<CSSStyleDeclaration>);
    // Keyboard alternative for the pointer-driven resize: arrow keys nudge size by 8px; Shift×4.
    // (Scriptoscope's growbox is otherwise pointer-only — and an a11y dead-end if a keyboard user wants to
    // resize. Production WMs do this; we should too.)
    corner.addEventListener('keydown', (e) => {
      const step = (e.shiftKey ? 32 : 8);
      let dw = 0, dh = 0;
      if (e.key === 'ArrowRight')      dw =  step;
      else if (e.key === 'ArrowLeft')  dw = -step;
      else if (e.key === 'ArrowDown')  dh =  step;
      else if (e.key === 'ArrowUp')    dh = -step;
      else return;
      e.preventDefault();
      const w0 = entry.opts.width ?? 240, h0 = entry.opts.height ?? 120;
      const nw = Math.max(minContentW, w0 + dw), nh = Math.max(40, h0 + dh);
      // A step clamped to the current size is no resize (#552): no handoff, no latch.
      if (nw === w0 && nh === h0) return;
      // Same Posture-B handoff as the pointer grow box — see comment below.
      this.toAbsolute(host);
      entry.opts = { ...entry.opts, width: nw, height: nh };
      delete entry.outer; // the user's grow-box size is an explicit content size
      void this.render(entry);
      // Signal to the declarative layer that the user owns the size now.
      // ScriptoscopeWindow's auto-fit ResizeObserver disconnects on this
      // event — otherwise the "only grows" auto-fit fights the user's
      // shrink (e.g. narrowing a wrapping picker grows the height to fit
      // more rows, undoing the user's intent). 2026-05-31 user fix.
      host.dispatchEvent(new CustomEvent('scriptoscope:userresize', {
        detail: { w: nw, h: nh }, bubbles: true,
      }));
    }, { signal });
    // Swallow dblclick on the gripper too, else "inFrame at the bottom-right" would shade-on-dblclick.
    corner.addEventListener('dblclick', (e) => { e.stopPropagation(); }, { signal });
    corner.addEventListener('pointerdown', (e) => {
      if ((e.pointerType === 'mouse' && e.button !== 0) || !e.isPrimary) return;
      e.preventDefault(); e.stopPropagation();
      // #614 IP14: read before claimFocus, whose focusin activates. A first press on an inactive
      // window only activates it and focuses the grow box: no resize and no frame drag.
      const inactive = !entry.active;
      this.claimFocus(entry, corner);
      if (entry.lifetime.signal.aborted) return;
      if (inactive) { void this.focus(entry); return; }
      this.suspendClip(entry, true);
      const gesture = entry.gesture;
      void this.focus(entry);
      // Viewport to the host's CSS pixels under a transformed ancestor (#515, #519).
      // Taken before any handoff: toAbsolute doesn't move the host, so the map holds.
      const frame = viewportFrame(host);
      const start = frame.toLocal(e.clientX, e.clientY);
      const w0 = entry.opts.width ?? 240, h0 = entry.opts.height ?? 120;
      let nw = w0, nh = h0;
      let outline: HTMLElement | undefined, hw0 = 0, hh0 = 0;
      // Like GrowWindow, a press that never changes the integer content size is no resize
      // (#552): handoff, outline, commit and event wait for it (>= 0.5 * scale CSS px).
      const mv = (ev: PointerEvent): void => {
        const p = frame.toLocal(ev.clientX, ev.clientY);
        // A window already under a minimum is not snapped up to it: the floor is the smaller.
        nw = Math.max(Math.min(w0, minContentW), w0 + Math.round((p.x - start.x) / scale));
        nh = Math.max(Math.min(h0, 40), h0 + Math.round((p.y - start.y) / scale));
        if (!outline) {
          if (nw === w0 && nh === h0) return;
          // Posture-B handoff: lift an in-flow host to absolute so it sizes to the chrome;
          // toAbsolute leaves a same-size placeholder so the page doesn't shift.
          this.toAbsolute(host);
          hw0 = win.offsetWidth; hh0 = win.offsetHeight;
          outline = document.createElement('div');
          Object.assign(outline.style, {
            position: 'absolute', left: '0', top: '0', width: `${hw0}px`, height: `${hh0}px`,
            border: '1px dotted #000', zIndex: '10', pointerEvents: 'none',
          } satisfies Partial<CSSStyleDeclaration>);
          // HP31: decoration, unclipped and outside the content box, in both modes.
          entry.layers!.decor.appendChild(outline);
        }
        outline.style.width = `${hw0 + (nw - w0) * scale}px`;
        outline.style.height = `${hh0 + (nh - h0) * scale}px`;
      };
      trackDrag(corner, e, mv, () => {
        outline?.remove();
        // Unchanged size (never moved, or dragged back to the start): no commit, no event; HP49
        // restores the clip in this task.
        if (nw === w0 && nh === h0) { this.suspendClip(entry, false, gesture); return; }
        entry.opts = { ...entry.opts, width: nw, height: nh };
        delete entry.outer; // the user's grow-box size is an explicit content size
        // HP49: the clip stays suspended until this render commits, which restores the new S. If the
        // render fails or is superseded without a commit, restore the last committed path then.
        if (entry.gesture === gesture && gesture) gesture.ending = true;
        void this.render(entry).finally(() => { if (entry.gesture === gesture && gesture?.ending) this.suspendClip(entry, false, gesture); });
        // Same userresize signal as the keyboard path — the declarative
        // layer's auto-fit disconnects on this event.
        host.dispatchEvent(new CustomEvent('scriptoscope:userresize', {
          detail: { w: nw, h: nh }, bubbles: true,
        }));
      }, () => {
        outline?.remove();
        if (!entry.lifetime.signal.aborted) this.suspendClip(entry, false, gesture);
      }, entry.lifetime.signal); // cancelled (#563): no commit, no event
    }, { signal });
  }

  /** Overlay transparent hit buttons for any title-bar widget with a handler. */
  private overlayWidgets(entry: ManagedWindow<Theme>, win: HTMLElement, signal: AbortSignal): void {
    const composed = (win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed;
    // Widgets this render has no button for (no handler, or absent from this chrome) are dropped below.
    const unwired = new Set<TitleWidget>(['close', 'zoom', 'collapse']);
    const slug = this.effectiveSlug(entry);
    const scale = Math.max(1, Math.round(entry.opts.scale ?? 1));
    // Per-widget action: an explicit handler wins; otherwise collapse/zoom get a built-in (window-shade
    // / zoom-to-fit) so the widgets work out of the box. Close has no built-in (the manager doesn't own
    // what "close" means — the declarative layer wires onClose=unmount), so a close widget without a
    // handler stays inert. Existing callers that pass handlers (demo/diagnostic.html) keep their behavior.
    const builtin: Partial<Record<TitleWidget, () => void>> = {
      collapse: () => { void this.toggleCollapse(entry); },
      zoom: () => { void this.toggleZoom(entry); },
    };
    // Widget gating: if `enabledWidgets` is set, only widgets in the set get
    // a handler. Widgets NOT in the set are inert (no handler → no transparent
    // overlay button → click does nothing; cicn art still painted). Default
    // (no set) → every widget gets its handler — preserves the pre-2026-05-31
    // behavior for callers that don't pass the option.
    const isOn = (w: TitleWidget): boolean =>
      entry.enabledWidgets === undefined || entry.enabledWidgets.has(w);
    const cb: Record<TitleWidget, (() => void) | undefined> = {
      close: isOn('close') ? entry.handlers.onClose : undefined,
      zoom: isOn('zoom') ? (entry.handlers.onZoom ?? builtin.zoom) : undefined,
      collapse: isOn('collapse') ? (entry.handlers.onCollapse ?? builtin.collapse) : undefined,
    };
    // To show the PRESSED state on mousedown we repaint the live chrome canvas with a pre-rendered
    // pressed variant (renderWindow's pressedWidget), then restore a snapshot of the normal chrome
    // on release. Cheap + lag-free after the first press (the pressed render is cached per widget).
    const chrome = win.querySelector('.scriptoscope-chrome') as HTMLCanvasElement | null;
    const cctx = chrome?.getContext('2d') ?? null;
    const currentChrome = (): boolean => this.windows.includes(entry)
      && entry.host.shadowRoot?.firstChild === win
      && (win as unknown as { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed === composed;
    // No composed chrome (baseline procedural window): no cicn widget rects.
    const placed: HTMLElement[] = [];
    for (const hit of readingOrder(composed ? titleWidgetHits(entry.theme, slug, composed, scale, entry.active ? 'active' : 'inactive') : [])) {
      const handler = cb[hit.role];
      if (!handler) continue;
      unwired.delete(hit.role);
      const btn = this.overlay(entry, win, `titlewidget-${hit.role}`, 'button');
      placed.push(btn);
      btn.type = 'button';
      btn.className = `scriptoscope-titlewidget scriptoscope-titlewidget-${hit.role}`;
      // Friendlier labels than the bare role string ("close" → "Close window" etc.) so screen
      // readers announce the action, not just the technical name. aria-pressed is intentionally
      // omitted — these are momentary actions, not toggles (window-shade collapses the WINDOW, not
      // the button itself; AT users hear the new window state via the host's aria-label changing).
      const label = (
        hit.role === 'close'    ? 'Close window' :
        hit.role === 'zoom'     ? 'Zoom window'  :
        hit.role === 'collapse' ? 'Collapse window' :
        hit.role
      );
      btn.setAttribute('aria-label', label);
      Object.assign(btn.style, {
        position: 'absolute', left: `${hit.rect.x}px`, top: `${hit.rect.y}px`,
        width: `${hit.rect.w}px`, height: `${hit.rect.h}px`,
        padding: '0', margin: '0', border: '0', background: 'transparent',
        // WM381 modern policy: title buttons take priority over enlarged resize overlays.
        cursor: 'default', zIndex: '5',
      } satisfies Partial<CSSStyleDeclaration>);
      // HT7: inside the rect, only the pressed strip's mask hits; elsewhere the event passes to the window.
      const onWidget = (e: MouseEvent): boolean => {
        if (!composed?.hitWidget) return true;
        const point = viewportFrame(win).toLocal(e.clientX, e.clientY);
        return composed.hitWidget(Math.floor((point.x - win.clientLeft) / scale),
          Math.floor((point.y - win.clientTop) / scale)) === hit.role;
      };
      // A keyboard or assistive-technology click (detail 0) has no pointer position: it always acts (DECISIONS #12).
      // A pointer click ending a press that began on an inactive window runs nothing (#614 IP1).
      btn.addEventListener('click', (e) => {
        const suppressed = entry.inertClick;
        entry.widgetGesture?.abort();
        if (e.detail !== 0 && (suppressed || !onWidget(e))) return;
        e.stopPropagation();
        if (!currentChrome()) return;
        // IP5: zoom and collapse activate and raise an inactive window first; close does not.
        if (hit.role === 'close' || entry.active) handler();
        else void this.focus(entry).then(() => { if (this.windows.includes(entry)) handler(); });
      }, { signal });
      // IP1: read the window's state before anything activates it. On an inactive window the press is
      // a frame press: it propagates to the frame's drag handler and the host, which activate and
      // raise, and draws no pressed art. On the active window, stopPropagation keeps the host's
      // focus handler from re-rendering (rebinding this button) mid-press.
      let pressArt: (() => Promise<void>) | undefined;
      btn.addEventListener('pointerdown', (e) => {
        entry.widgetGesture?.abort();
        entry.inertClick = !entry.active;
        if (entry.inertClick) {
          const gesture = entry.widgetGesture = new AbortController();
          const doc = entry.host.ownerDocument;
          const clear = (): void => gesture.abort();
          let timer: ReturnType<typeof setTimeout> | undefined;
          gesture.signal.addEventListener('abort', () => {
            clearTimeout(timer); entry.inertClick = false;
            if (entry.widgetGesture === gesture) delete entry.widgetGesture;
          }, { once: true });
          // A native click follows pointerup in the same task. Keep its verdict through that click,
          // then expire even when capture retargets it away from the widget or no click is generated.
          doc.addEventListener('pointerup', ev => {
            if (ev.pointerId === e.pointerId) timer = setTimeout(clear, 0);
          }, { capture: true, signal: gesture.signal });
          doc.addEventListener('pointercancel', ev => { if (ev.pointerId === e.pointerId) clear(); }, { capture: true, signal: gesture.signal });
          for (const type of ['pointerdown', 'keydown', 'contextmenu'])
            doc.addEventListener(type, clear, { capture: true, signal: gesture.signal });
        }
        if (entry.inertClick || (e.button ?? 0) !== 0 || (e.pointerType !== '' && !e.isPrimary) || !onWidget(e)) return;
        e.preventDefault(); e.stopPropagation(); void pressArt?.();
      }, { signal });
      if (chrome && cctx) {
        let pressedCanvas: HTMLCanvasElement | null | undefined;
        let cacheEpoch = -1, pressEpoch = -1, pressGeneration = 0;
        let normalSnap: HTMLCanvasElement | null = null;
        const press = async (): Promise<void> => {
          if (!currentChrome()) return;
          const generation = ++pressGeneration;
          const epoch = pressEpoch = entry.renderEpoch;
          // A focus-strip swap keeps the chrome node but changes its pixels.
          // Capture the current normal face at press time, not overlay creation.
          if (!normalSnap) {
            normalSnap = document.createElement('canvas');
            normalSnap.width = chrome.width; normalSnap.height = chrome.height;
            normalSnap.getContext('2d')?.drawImage(chrome, 0, 0);
          }
          if (cacheEpoch !== epoch) pressedCanvas = undefined;
          if (pressedCanvas === undefined) {
            try {
              const { reuseCanvas: _callerCanvas, ...options } = entry.opts;
              const shut = this.effectiveCollapsed(entry);
              const pwin = await renderWindow(entry.theme, {
                ...options,
                windowType: shut ? slug : (options.windowType ?? 'document-window'),
                collapsed: shut,
                state: entry.active ? 'active' : 'inactive',
                pressedWidget: hit.role,
              });
              if (!currentChrome() || epoch !== entry.renderEpoch || generation !== pressGeneration) return;
              pressedCanvas = pwin.querySelector<HTMLCanvasElement>('.scriptoscope-chrome');
              cacheEpoch = epoch;
            } catch {
              if (!currentChrome() || epoch !== entry.renderEpoch || generation !== pressGeneration) return;
              pressedCanvas = null; cacheEpoch = epoch;
            }
          }
          if (currentChrome() && epoch === entry.renderEpoch && generation === pressGeneration && pressedCanvas) cctx.drawImage(pressedCanvas, 0, 0);
        };
        const release = (): void => {
          pressGeneration++;
          if (currentChrome() && pressEpoch === entry.renderEpoch && normalSnap) cctx.drawImage(normalSnap, 0, 0);
          normalSnap = null;
        };
        pressArt = press;
        btn.addEventListener('pointerup', release, { signal });
        btn.addEventListener('pointerleave', release, { signal });
        btn.addEventListener('pointercancel', release, { signal });
      }
    }
    for (const role of unwired) this.dropOverlay(entry, `titlewidget-${role}`);
    // Tab order follows reading order (#537). Move nodes only when the order changed (a retheme), and
    // never the focused one: moving a focused node blurs it. The rest are placed around it.
    if (placed.some((btn, i) => i > 0 && !(placed[i - 1]!.compareDocumentPosition(btn) & Node.DOCUMENT_POSITION_FOLLOWING))) {
      const pivot = Math.max(0, placed.indexOf(entry.host.shadowRoot?.activeElement as HTMLElement));
      const layer = entry.layers!.hit;
      for (const btn of placed.slice(0, pivot)) layer.insertBefore(btn, placed[pivot]!);
      placed.slice(pivot + 1).reduce((prev, btn) => { layer.insertBefore(btn, prev.nextSibling); return btn; }, placed[pivot]!);
    }
  }
}
