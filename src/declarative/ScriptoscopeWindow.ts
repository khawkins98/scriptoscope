// ScriptoscopeWindow — promotes a single consumer element into a managed Mac window. The element's
// CHILDREN become the window's content (moved into the chrome's `.scriptoscope-content` hole as live light
// DOM — still selectable, focusable, reflowing); the chrome is the canvas behind them. Two size
// modes: declared (data-scriptoscope-width/height) or content-fit (a ResizeObserver re-renders the chrome
// when the content reflows). Built on the WindowManager's contentEl re-slot hook.

import type { LoadedTheme } from '../types.js';
import type { ThemeInput } from '../ownedTheme.js';
import type { TitleWidget, WindowManager } from '../interactive.js';
import { parseWindowAttrs } from './parse.js';
import { parseHit } from '../hitRegion.js';
import { debug } from '../debug.js';
import { sharedRO } from './sharedResizeObserver.js';
import { SCRIPTOSCOPE_SLOT_CLASS } from './markers.js';

export interface ScriptoscopeWindowDeps<Theme extends ThemeInput = LoadedTheme> {
  manager: WindowManager<Theme>;
  theme: Theme;
  /** Cancels pending preparation when its declarative mount disconnects. */
  signal?: AbortSignal;
}

// SIZE SPACES (#526). Every measured or capped size here is an OUTER-box bound (chrome
// included): the auto-captured rect, `extra-*`, px `max-*` caps and the auto-fit
// baselines in `last`. The manager derives content = bound - frame for the current
// scheme (WindowManager.setOuterSize). Only declared `data-scriptoscope-width/-height`
// are CONTENT sizes, as published.
const FIT_DEFAULT = { w: 260, h: 150 }; // provisional first-render outer size for content-fit (corrected after measure)
const FIT_MAX_W = 720; // outer cap so a wide content block doesn't yield a monster window
const MIN_W = 80, MIN_H = 40; // OUTER floors: measured boxes only, never a declared content size (#558)
/** A consumer px `max-width`/`max-height` as an outer cap. Only px values cap:
 *  percentages, em, vh/vw, calc(), none, etc. all leave the cap at Infinity.
 *  (parseFloat('100%') returns 100, not NaN, so a unit check is required —
 *  losing this bit collapsed Read Me's host to 100px wide because
 *  `.powers-inner > * { max-width: 100% }` applied via inheritance.) */
function pxCap(v: string): number {
  if (!v.endsWith('px')) return Infinity;
  const floored = Math.floor(parseFloat(v));
  return isNaN(floored) || floored <= 0 ? Infinity : floored;
}
// A cancelled mount may be replaced before its async render finishes. Only the
// current preparation owns the source's stamp; old completions cannot clear it.
const pendingPromotions = new WeakMap<HTMLElement, object>();


// findPositionedAncestor lives in ../positioning.ts so the runtime layer
// (WindowManager's drag handlers in interactive.ts) can use the same walker
// without crossing into the declarative layer. The old re-export from this
// module was never part of the public entry (src/declarative/index.ts) and had
// no importers, so it was removed.
import { findPositionedAncestor, offsetInContainingBlock, viewportFrame } from '../positioning.js';

export class ScriptoscopeWindow<Theme extends ThemeInput = LoadedTheme> {
  /** The positioned WindowManager host element (lives in the document). */
  readonly host: HTMLElement;
  private readonly fit: HTMLElement; // max-content wrapper inside the slot; the resize-observe target
  private readonly deps: ScriptoscopeWindowDeps<Theme>;
  private readonly restore: { parent: ParentNode | null; next: Node | null; el: HTMLElement };
  /** True once this window is registered with the shared ResizeObserver. We track this rather
   *  than holding a per-window ResizeObserver — sharedRO handles a single browser-side observer
   *  for all windows (closes #170). */
  private observing = false;
  private rafId = 0;
  /** Handle for the one-shot 500ms growth-diagnostic timer (set inside
   *  startGrowthObserver). Cleared in unmount() so a fast unmount-then-
   *  remount cycle doesn't leak a pending timer that fires on the dead
   *  instance. */
  private growthTimer: ReturnType<typeof setTimeout> | 0 = 0;
  private rendering = false;
  /** Most-recent OUTER size requested for the chrome (undeclared axes) — also the
   *  FLOOR for the observer-driven auto-resize. Re-fits only grow past `last`, never
   *  shrink below it: stops transient layout collapses (e.g. image
   *  flicker during reflow) from yanking the chrome smaller mid-life,
   *  and preserves `data-scriptoscope-extra-height` baselines. */
  private last = { w: 0, h: 0 };
  private unmounted = false;
  /** Set by acceptUserSize: the user owns the size, so auto-fit never runs again. */
  private userSized = false;
  /** The captured outer box the window started from, and whether it was content-fitted
   *  (no natural rect). A retheme that changes the frame re-baselines from these (#526). */
  private readonly initial: { w: number; h: number };
  private contentFit = false;
  /** Theme the current `last` was fitted under. */
  private fitTheme: Theme | undefined;

  /** Consumer-declared dimensions, preserved across observer-driven re-fits so
   *  a `data-scriptoscope-width="400"` window doesn't shrink to its content
   *  if the un-declared `height` happens to trigger a re-fit. */
  private readonly declaredW?: number;
  private readonly declaredH?: number;

  private constructor(
    host: HTMLElement, fit: HTMLElement, deps: ScriptoscopeWindowDeps<Theme>,
    restore: { parent: ParentNode | null; next: Node | null; el: HTMLElement },
    declared: { w?: number; h?: number } = {},
    initial: { w: number; h: number } = { w: 0, h: 0 },
  ) {
    this.host = host; this.fit = fit; this.deps = deps; this.restore = restore;
    if (declared.w !== undefined) this.declaredW = declared.w;
    if (declared.h !== undefined) this.declaredH = declared.h;
    // Seed `last` so the floor-only auto-fit doesn't shrink below what the
    // manager just rendered. Without this seed, `last={0,0}` and the first
    // scheduleFit would happily shrink the chrome to the inner content size.
    this.last = { w: initial.w, h: initial.h };
    this.initial = initial;
    this.fitTheme = deps.manager.describe(host)?.theme;
  }

  /** Promote `el` into a window. When position attrs (`data-scriptoscope-x`/`-y`) are omitted,
   *  the window appears where the element naturally sat in the page. When size attrs are omitted,
   *  the window inherits the element's rendered width/height. `fallbackPos` is only used when
   *  the element has no bounding rect (e.g. `display:none` at promotion time). */
  static async promote<Theme extends ThemeInput = LoadedTheme>(
    el: HTMLElement, deps: ScriptoscopeWindowDeps<Theme>, fallbackPos: { x: number; y: number } = { x: 24, y: 24 },
  ): Promise<ScriptoscopeWindow<Theme>> {
    if (deps.signal?.aborted) throw new DOMException('Window promotion cancelled', 'AbortError');
    const parsed = parseWindowAttrs(el.dataset as Record<string, string | undefined>);
    // hit-regions HP10: absent, empty or unknown values inherit the manager default.
    const hit = parseHit(el.dataset.scriptoscopeHit, 'data-scriptoscope-hit');
    // ── POSTURE B: in-flow host by default; absolute opt-in via -x/-y ─────────
    // The host is created as a `position: static` block element sitting in the
    // same DOM position the source element occupied. The browser's own layout
    // engine places it correctly (CSS grid/flex/normal flow all respected), and
    // siblings push down naturally without any min-height pin / cumulative-shift
    // gymnastics in the scanner.
    //
    // When the consumer declares `data-scriptoscope-x` or `data-scriptoscope-y`,
    // they're explicitly opting INTO an absolute-positioned floater (overlay
    // windows, Mac-style desktop scatters, etc.) and the runtime switches the
    // host to `position: absolute` at those coordinates. The drag handler also
    // flips host → absolute lazily on the first drag (it captures the current
    // page rect and converts), so a window that started in-flow becomes a
    // floater once the user yanks it.
    //
    // Width/height still come from the source element's bounding rect (JIT
    // measure — no scanner pre-capture needed because we're not racing absolute
    // positioning of siblings any more). That rect is the window's OUTER box: the
    // chrome is fitted inside it, never added around it (#526). Edge case: an
    // element with display:none or 0-rect falls through to FIT_DEFAULT.
    const wantsAbsolute = parsed.x !== undefined || parsed.y !== undefined;
    const elRect = el.getBoundingClientRect();
    // The element's own CSS size: under a scaled or rotated ancestor the
    // bounding rect is its transformed screen bounds (#519).
    const elFrame = viewportFrame(el, elRect);
    const naturalW = Math.round(elFrame.size.width);
    const naturalH = Math.round(elFrame.size.height);
    const hasNaturalRect = naturalW > 0 && naturalH > 0;
    // Only computed when absolute mode is requested — it's the only path that
    // needs them. Default in-flow positioning is the browser's job.
    let naturalX = 0, naturalY = 0;
    if (wantsAbsolute) {
      const offset = offsetInContainingBlock(elFrame.origin, findPositionedAncestor(el));
      naturalX = Math.round(offset.x);
      naturalY = Math.round(offset.y);
    }
    const preparation = {};
    pendingPromotions.set(el, preparation);
    el.dataset.scriptoscopePromoted = ''; // stamp BEFORE mutating (MutationObserver re-entrancy guard)

    // Persistent slot → fit wrapper holding the consumer's moved children.
    // SCRIPTOSCOPE_SLOT_CLASS is the published structural marker — consumer
    // CSS scopes off it to tell "is this content currently inside chrome?".
    const slot = document.createElement('div');
    slot.className = SCRIPTOSCOPE_SLOT_CLASS;
    slot.tabIndex = -1; // Themed bars own keyboard scrolling; descendants retain their Tab order.
    Object.assign(slot.style, { width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'auto' });
    const fit = document.createElement('div');
    fit.className = 'scriptoscope-fit';
    // Content padding — classic Mac windows always had a small inset before
    // the body content, so the text/widgets didn't butt against the chrome.
    // Default 6px vertical / 8px horizontal (the Apple Human Interface
    // Guidelines 1989 default for window content). Consumers can override
    // via the custom property at any scope:
    //   :root { --scriptoscope-content-padding: 12px 16px; }
    //   .scriptoscope-fit { padding: 0; }  /* opt out entirely */
    // Padding lives on `.scriptoscope-fit` rather than `.scriptoscope-slot`
    // so the scrollbar (when content overflows) appears OUTSIDE the padded
    // area, not inside it — matches Finder window behavior.
    const padding = 'var(--scriptoscope-content-padding, 6px 8px)';
    // Two modes for the fit wrapper:
    //   - `max-content` only when we have NO natural rect to anchor against
    //     (display:none + no declared dims). In that case fit shrink-wraps
    //     its content; the OUTSIDE world (slot, host, chrome) then sizes
    //     to it. Pre-2026-05-30 we used this whenever sizeMode==='fit',
    //     which silently meant `fit.scrollWidth` returned the longest
    //     unwrapped line of consumer prose — the auto-resize observer
    //     then grew the card to that width, overflowing its grid cell.
    //   - `100%/100%` whenever there IS a natural rect (or any declared
    //     dimension). fit fills the slot; scrollHeight reflects content
    //     overflow within the bounded width; scrollWidth doesn't shoot
    //     past slot.clientWidth on long prose lines.
    const useContentFit = parsed.sizeMode === 'fit' && !hasNaturalRect;
    if (useContentFit) {
      Object.assign(fit.style, { width: 'max-content', maxWidth: `${FIT_MAX_W}px`, height: 'max-content', padding, boxSizing: 'border-box' });
    } else {
      Object.assign(fit.style, { width: '100%', minHeight: '100%', padding, boxSizing: 'border-box' });
    }
    // Keep the consumer's children connected while chrome prepares asynchronously.
    // Moving them into this detached wrapper now collapses the source element for
    // every paint before manager.add resolves (and loses content if rendering fails).
    slot.append(fit);

    const restore = { parent: el.parentNode, next: el.nextSibling, el };
    const wasConnected = el.isConnected;
    // Initial size: declared > inherited from DOM rect > content-fit default.
    // A declared size is the CONTENT size (chrome drawn around it); the other
    // two are OUTER bounds the chrome fits inside (#526).
    // `extraWidth` / `extraHeight` pad the auto-captured rect for the
    // "runtime adds content after promote" case (e.g. a theme-picker whose
    // tiles are populated by the runtime itself — bare-HTML rect doesn't
    // reflect the final content size). Skipped when explicit width/height
    // is set (declared dimensions are absolute by definition). Parse: see
    // `data-scriptoscope-extra-width` / `-extra-height` in parse.ts. Added
    // 2026-05-30 for the picker overlap / nested-scroll edge case.
    // The outer floors apply to the outer bounds only. A declared axis is content and gets
    // the renderer's own content clamp (1 px, as contentFor), so a persisted 30 px content
    // height restores as 30, not as the 40 px outer floor (#558).
    const w0 = parsed.width !== undefined ? Math.max(1, parsed.width)
      : Math.max(MIN_W, (hasNaturalRect ? naturalW : FIT_DEFAULT.w) + (parsed.extraWidth ?? 0));
    const h0 = parsed.height !== undefined ? Math.max(1, parsed.height)
      : Math.max(MIN_H, (hasNaturalRect ? naturalH : FIT_DEFAULT.h) + (parsed.extraHeight ?? 0));
    const outerSize = {
      ...(parsed.width === undefined ? { width: w0 } : {}),
      ...(parsed.height === undefined ? { height: h0 } : {}),
    };

    let inst: ScriptoscopeWindow<Theme> | undefined;
    // Close is universal in semantics: WHEN the close widget is wired (i.e.
    // 'close' is in the enabled-widgets set), clicking it always restores
    // the bare HTML — the runtime's standard 'close = unmount this window'
    // contract, matching the Mac OS 'close means close' convention. The
    // consumer narrows the wired set via `data-scriptoscope-widgets` (e.g.
    // `widgets="zoom,collapse"` on a Read Me); widgets the cicn art still
    // paints but that aren't in the set are inert. The pair (window-type +
    // widget set) is the two-axis lever for "looks like X, behaves like Y."
    // The `data-scriptoscope-no-close` attribute is NOT the way (briefly
    // shipped 2026-05-31, reverted same day after the reviewer round
    // surfaced the wider widget-subset need).
    const enabledWidgets = (parsed.enabledWidgets as ReadonlySet<TitleWidget> | undefined);
    let host: HTMLElement | undefined;
    let committed = false;
    const cancel = (): void => {
      if (committed) inst?.restoreOriginalElement();
      if (pendingPromotions.get(el) === preparation) {
        pendingPromotions.delete(el);
        delete el.dataset.scriptoscopePromoted;
      }
    };
    deps.signal?.addEventListener('abort', cancel, { once: true });
    const assertCurrent = (): void => {
      if (deps.signal?.aborted || pendingPromotions.get(el) !== preparation
          || (!committed && (el.parentNode !== restore.parent || el.isConnected !== wasConnected))) {
        throw new DOMException('Window promotion cancelled', 'AbortError');
      }
    };
    try {
      host = await deps.manager.add(
        deps.theme,
        {
          // A bounded (outer) axis ignores its width/height here.
          windowType: parsed.windowType, width: w0, height: h0,
          ...(parsed.state ? { state: parsed.state } : {}),
          ...(parsed.title != null ? { title: parsed.title } : {}),
        },
        { onClose: () => inst?.unmount() },
        {
          contentEl: slot, outerSize,
          ...(parsed.z != null ? { z: parsed.z } : {}),
          ...(parsed.collapsed ? { collapsed: true } : {}),
          ...(enabledWidgets !== undefined ? { enabledWidgets } : {}),
          ...(hit ? { hit } : {}),
        },
      );
      inst = new ScriptoscopeWindow(
        host, fit, deps, restore,
        // Spread to omit undefined fields — exactOptionalPropertyTypes:true.
        {
          ...(parsed.width !== undefined ? { w: w0 } : {}),
          ...(parsed.height !== undefined ? { h: h0 } : {}),
        },
        { w: w0, h: h0 },
      );

      // Position handling — Posture B.
      //   - Absolute opt-in (consumer declared -x or -y): use the declared
      //     coordinates, falling back to the captured natural position for
      //     whichever axis the consumer omitted, falling back further to
      //     fallbackPos for the display:none / detached case.
      //   - Default (no -x/-y): leave the host as a normal in-flow block.
      //     The browser's own layout puts it where the source element was —
      //     no top/left needed, no flow disruption, no pin/shift gymnastics.
      //     (See WindowManager.add — it sets position:absolute initially;
      //     we override here for the in-flow case.)
      if (wantsAbsolute) {
        // Route initial absolute placement through the WindowManager chokepoint
        // so v2 reflow features (snap-to-grid, collision detection) see boot
        // positions too. Without this, persistence-restore positions skipped
        // the seam future features intercept at. FE-reviewer 2026-06-01.
        const x = parsed.x ?? (hasNaturalRect ? naturalX : fallbackPos.x);
        const y = parsed.y ?? (hasNaturalRect ? naturalY : fallbackPos.y);
        deps.manager.setPosition(host, x, y);
      } else {
        // In-flow path. WindowManager.add sets `position: absolute` inline
        // unconditionally (line ~636 of interactive.ts — the historical
        // default before Posture B). CLEAR the inline value so it falls
        // back to consumer-class CSS (if any) or the UA default `static`.
        // Setting `'static'` inline here would CLOBBER a consumer's class-
        // based positioning intent (e.g. `.my-window { position: relative }`
        // for stacking-context purposes); clearing the inline value lets
        // that intent through. Drag handler flips to absolute on first
        // drag/move (interactive.ts).
        host.style.position = '';
      }
      // Carry consumer-side identity from the source element to the runtime
      // host so CSS / JS / AT that targeted the source (`.my-class`,
      // `#my-id`, `[data-foo]`, `aria-label`, etc.) keeps working post-
      // promote. Without this, any consumer style/script was orphaned when
      // the original was removed below.
      //
      // `classList.add` (not `host.className = el.className`) so runtime-
      // added classes survive — assignment was a latent clobber bug. ID is
      // only copied if the host doesn't already have one; ARIA + non-
      // scriptoscope `data-*` + `lang` / `dir` / `title` likewise. Lib-
      // reviewer follow-up 2026-05-30.
      //
      // CAVEAT: consumer classes carry their CSS verbatim, including
      // LAYOUT-affecting properties (display:grid on `.powers-card`,
      // flex/contain/etc). Those would re-size the host's box and break
      // the host↔chrome-canvas correspondence. So we force the layout-
      // critical properties on the host directly — these win over inherited
      // class CSS via inline-style specificity. Consumer styles for color,
      // font, position offsets, custom properties, etc. all still apply.
      if (el.id && !host.id) host.id = el.id;
      for (const cls of el.classList) host.classList.add(cls);
      for (const attr of ['lang', 'dir', 'title']) {
        const v = el.getAttribute(attr);
        if (v != null && !host.hasAttribute(attr)) host.setAttribute(attr, v);
      }
      for (const a of Array.from(el.attributes)) {
        if (host.hasAttribute(a.name)) continue;
        if (a.name.startsWith('aria-')) host.setAttribute(a.name, a.value);
        else if (a.name.startsWith('data-') && !a.name.startsWith('data-scriptoscope-')) {
          host.setAttribute(a.name, a.value);
        }
      }
      // Lock down layout + decoration properties AFTER inheriting the
      // consumer's classes — inline styles override class-based CSS via
      // specificity. Without these, consumer styling intended for the
      // bare-HTML state of the source element bleeds onto the host where
      // it no longer makes sense:
      //   - `display: grid/flex` collapses the host's box, decoupling it
      //     from the chrome canvas it's supposed to wrap.
      //   - `padding` offsets the canvas inside the host's box, leaving
      //     stripes of host-background showing around the chrome edges.
      //   - `border` draws a second frame around the canvas — the chrome
      //     IS the intended visual frame; the consumer's border was for
      //     the bare HTML, not the chromed state.
      //   - `background` paints under the chrome — invisible if chrome is
      //     opaque, ugly if chrome has any transparent corners.
      // Consumer styles for color, font, position offsets, custom
      // properties, etc. still apply (they're not in this lockdown set).
      Object.assign(host.style, {
        display: 'block',
        boxSizing: 'border-box',
        padding: '0',
        border: '0',
        background: 'transparent',
        // The WindowManager pins the host's width/height to the full chrome
        // on every render (#526), so the box and canvas match. A consumer-
        // class `overflow: auto/hidden` could still clip the canvas if a
        // consumer `max-width`/`max-height` (not locked: auto-fit reads
        // them as caps) squeezed the box below a declared size plus its
        // frame. Force visible so the canvas always paints fully. The slot
        // inside still has its own overflow:auto for content scrolling.
        overflow: 'visible',
        // The next-to-bite predictions from the 2026-06-01 FE review.
        // `margin` on the consumer's source class would shift the host
        // relative to its neighbours (DOM-position-respect contract);
        // `transform`/`filter` would silently make the host its own
        // containing block for absolute descendants (positioning.ts:28
        // even calls this out as the iOS scroll-perf-hack pattern). The
        // lockdown set grows monotonically as new consumer-CSS patterns
        // emerge — same shape as the previous six properties.
        margin: '0',
        transform: 'none',
        filter: 'none',
        // `contain: layout` / `contain: paint` create a containing block
        // the same way transform/filter do (per CSS Containment spec).
        // Material + Tailwind v4 utilities both ship `contain` rules now —
        // worth pre-empting before the bleed surfaces. FE-reviewer P1
        // 2026-06-01.
        contain: 'none',
      });
      // Commit the live content and prepared host in the same task. No placeholder
      // or style pin is needed: the original element held its natural footprint
      // throughout preparation. Capture focus now, since the user may have moved
      // it while chrome was loading. Moving nodes keeps listeners and selection,
      // but append removes focus, so restore it without scrolling the page.
      // Consumer removal/reparenting during the await cancels preparation.
      // Never move live children or restore a stale parent in that case.
      assertCurrent();
      const active = document.activeElement;
      const focused = active instanceof HTMLElement && el.contains(active) ? active : null;
      fit.append(...Array.from(el.childNodes));
      if (restore.parent) restore.parent.insertBefore(host, restore.el);
      restore.el.remove();
      committed = true;
      focused?.focus({ preventScroll: true });
      // HP42: a window promoted into an already open modal wrap is exempt from region mode.
      host.dispatchEvent(new Event('scriptoscope:modalchange'));

      // Once the user manually resizes the window via the chrome grow box
      // (or the keyboard arrow-resize), they OWN the size. Auto-fit's
      // "only grows" rule × flex-wrap content × user shrink = feedback
      // loop where shrinking width re-wraps the content taller, then
      // auto-fit grows the window back to fit the new taller content
      // (the user's bug report — "whenever I try to make smaller it just
      // gets bigger"). Fix: on userresize event, disconnect the observer
      // + pin last to the user's choice so future scheduleFit calls are
      // no-ops. The grow box dispatches this event from interactive.ts.
      host.addEventListener('scriptoscope:userresize', (e) => {
        if (inst) inst.acceptUserSize((e as CustomEvent).detail.w, (e as CustomEvent).detail.h);
      });

      // Content-fit only when NEITHER w/h was declared AND we didn't capture a natural rect:
      // the captured rect already gives the right initial size, and triggering a fit-to-content
      // pass would override it with content's max-content size (often smaller than the
      // visually-occupied element). When the natural rect is missing (display:none, etc.),
      // fall back to content-fit so the window at least picks up the body's intrinsic size.
      if (parsed.sizeMode === 'fit' && !hasNaturalRect) {
        inst.contentFit = true;
        await inst.fitToContent(true);
      } else if (parsed.width === undefined || parsed.height === undefined) {
        // The window was sized from a natural rect (or partly-declared), AND
        // at least one dimension is open. Observe `fit` for post-promote
        // growth — the picker case (runtime populates tiles after promote)
        // and the "image loaded inside content" case both get auto-resized
        // without consumer intervention. Declared dimensions are preserved
        // inside fitToContent (declaredW / declaredH). FE-reviewer follow-up
        // 2026-05-30 P1.
        // The host now carries the consumer's classes, so its px caps are readable:
        // apply them to the captured bound before anyone measures the window.
        await inst.fitInitialCaps();
        assertCurrent();
        inst.startGrowthObserver({
          initialH: h0, initialW: w0,
          ...(parsed.title !== undefined ? { title: parsed.title } : {}),
        });
      }
      assertCurrent();
      return inst;
    } catch (error) {
      // add() owns cleanup when its first render fails. Later failures (including
      // content-fit rendering) must also release the host and return the same
      // live content to the source element, without reporting a user close.
      if (committed) inst?.restoreOriginalElement();
      else if (host) deps.manager.remove(host);
      cancel();
      throw error;
    } finally {
      deps.signal?.removeEventListener('abort', cancel);
      if (pendingPromotions.get(el) === preparation) pendingPromotions.delete(el);
    }
  }

  /** Wire the shared ResizeObserver on `fit` so post-promote content growth
   *  (e.g. theme-picker tiles populated by the runtime; images that finish
   *  loading; async-rendered child components) auto-resizes the chrome
   *  without consumer intervention. Emits a single console.warn at the 500ms
   *  deadline if the content grew SIGNIFICANTLY — informs the dev they could
   *  pre-declare the size to avoid the visual pop. Threshold tuned to skip
   *  routine browser settling (scrollbar gutters, sub-pixel rounding, grid
   *  layout finalisation) and only surface cases worth acting on. */
  private startGrowthObserver(opts: { initialW: number; initialH: number; title?: string }): void {
    if (this.observing || this.unmounted) return;
    sharedRO.observe(this.fit, () => this.scheduleFit());
    this.observing = true;
    // One-shot growth diagnostic. 30px threshold filters out browser
    // settling noise (we routinely see 5-25px width/height shifts from
    // grid/flex layout finalising); anything past that is consumer-
    // visible and worth a hint.
    this.growthTimer = setTimeout(() => {
      this.growthTimer = 0;
      if (this.unmounted) return;
      const grewH = this.last.h - opts.initialH;
      const grewW = this.last.w - opts.initialW;
      const EPS = 30;
      if (grewH < EPS && grewW < EPS) return;
      const title = opts.title ?? this.host.id ?? '(untitled)';
      const hint: string[] = [];
      if (grewH > EPS) hint.push(`data-scriptoscope-extra-height="${Math.ceil(grewH)}"`);
      if (grewW > EPS) hint.push(`data-scriptoscope-extra-width="${Math.ceil(grewW)}"`);
      console.warn(
        `[scriptoscope] Window "${title}" content grew past its bare-HTML measurement ` +
        `(captured ${opts.initialW}×${opts.initialH}px → settled ${this.last.w}×${this.last.h}px). ` +
        `The runtime auto-resized; to avoid the visual pop, pre-declare via ${hint.join(' / ')} ` +
        `on the source element.`
      );
    }, 500);
  }

  /** The user explicitly chose this size via the chrome grow box / keyboard
   *  arrow-resize. Stop auto-fitting from now on — the user OWNS the size.
   *  Without this, the "only grows" auto-fit would fight a shrink that
   *  reflows content (e.g. flex-wrap picker tiles becoming taller as the
   *  window narrows). Idempotent: subsequent calls update last to the
   *  newest user size. */
  acceptUserSize(w: number, h: number): void {
    // `w`/`h` are the grow box's CONTENT size; `last` holds outer sizes (#526).
    const ext = this.deps.manager.chromeExtent(this.host) ?? { x: 0, y: 0 };
    this.last = { w: w + ext.x, h: h + ext.y };
    this.userSized = true;
    // A re-fit already queued for the next frame would re-impose an outer bound.
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = 0; }
    if (this.observing) {
      sharedRO.unobserve(this.fit);
      this.observing = false;
    }
    if (this.growthTimer) { clearTimeout(this.growthTimer); this.growthTimer = 0; }
  }

  /** Measure the content and re-render the chrome to fit it; optionally start observing reflow.
   *  Declared dimensions (`data-scriptoscope-width` / `-height`) are preserved — a window with
   *  `width="400"` but no declared height keeps its width and only fits the height. */
  private async fitToContent(startObserving: boolean): Promise<void> {
    this.rendering = true;
    try {
      const { w: measuredW, h: measuredH } = this.measureOuter();
      const w = this.declaredW ?? measuredW;
      const h = this.declaredH ?? measuredH;
      this.last = { w, h };
      await this.applySize(w, h);
    } finally {
      this.rendering = false;
    }
    if (this.unmounted) return;
    if (startObserving && !this.observing) {
      sharedRO.observe(this.fit, () => this.scheduleFit());
      this.observing = true;
    }
  }

  /** Debounced, loop-guarded re-fit on content reflow. Observes the max-content `fit` wrapper (whose
   *  natural size is independent of the `.scriptoscope-content` box we resize), with an epsilon + re-entrancy
   *  flag + disconnect-during-render so our own size changes can't re-trigger it.
   *  Only GROWS — never shrinks past the captured/declared baseline — so transient layout
   *  collapses (e.g. images flickering during reflow) don't yank the chrome smaller.
   *  Respects consumer-imposed CSS max-width / max-height on the host: when the
   *  consumer set those (e.g. `.powers-card-row.heavy .powers-card { max-height: 280px }`),
   *  they explicitly opted in to slot-scrolling for overflow. The cap bounds the OUTER
   *  box (chrome included, #526), so the window never paints past it. */
  private scheduleFit(): void {
    if (this.rendering || this.rafId || this.userSized) return;
    this.rafId = requestAnimationFrame(() => {
      void (async () => {
        this.rafId = 0;
        if (this.unmounted || this.userSized) return;
        const prevLast = this.last;
        const prevFitTheme = this.fitTheme;
        const theme = this.deps.manager.describe(this.host)?.theme;
        const rethemed = theme !== this.fitTheme;
        this.fitTheme = theme;
        let { w: measuredW, h: measuredH } = this.measureOuter();
        if (rethemed) {
          // A retheme can change the frame (#526). Re-baseline exactly as a direct load of
          // the new scheme would: from the captured box (the observer re-fires after this
          // render and grows it if the reflowed content needs more), or from the intrinsic
          // measure for a content-fitted window. Without this, the grow-only floor keeps
          // the previous scheme's size, and `fit`'s min-height:100% tracks that old bound.
          if (!this.contentFit) ({ w: measuredW, h: measuredH } = this.initial);
          this.last = { w: 0, h: 0 };
        }
        // Cap grow by consumer-imposed PIXEL max-width / max-height (see pxCap).
        const cap = this.hostCaps();
        const w = this.declaredW ?? Math.min(cap.w, Math.max(measuredW, this.last.w));
        const h = this.declaredH ?? Math.min(cap.h, Math.max(measuredH, this.last.h));
        if (Math.abs(w - this.last.w) < 1 && Math.abs(h - this.last.h) < 1) {
          // Window dimensions are stable but the fit's content changed
          // (e.g. picker tiles populated AFTER mount, growing the slot's
          // scrollHeight past the declared height). Nudge the runtime to
          // re-check scrollbars even though no chrome re-render is needed:
          // the initial wireScrollbars (from render(), before tiles loaded)
          // saw no overflow and bailed. Without this re-check, themed
          // scrollbars never appear on a declared-height window whose
          // content grows after promote. (2026-05-31 user-caught regression.)
          void this.deps.manager.refreshScrollbars(this.host);
          return;
        }
        this.rendering = true;
        // Unobserve ONLY this window's fit (not the whole shared observer) so OUR own
        // size-change can't re-trigger fitToContent. Other windows' observations continue.
        if (this.observing) sharedRO.unobserve(this.fit);
        try {
          this.last = { w, h };
          await this.applySize(w, h);
        } catch (error) {
          if (!this.userSized) {
            this.last = prevLast;
            this.fitTheme = prevFitTheme;
          }
          if (!this.unmounted && !(error instanceof DOMException && error.name === 'AbortError')) throw error;
        } finally {
          if (this.observing && !this.unmounted) sharedRO.observe(this.fit, () => this.scheduleFit());
          this.rendering = false;
        }
      })();
    });
  }

  /** The host's px `max-width`/`max-height` as outer caps (Infinity when absent). */
  private hostCaps(): { w: number; h: number } {
    const cs = getComputedStyle(this.host);
    return { w: pxCap(cs.maxWidth), h: pxCap(cs.maxHeight) };
  }

  /** Fit the captured outer bound inside the host's px caps before promotion resolves.
   *  The captured rect is the SOURCE's border box, and a `max-height` on a content-box
   *  source bounds only its content, so that rect can exceed the cap by the source's
   *  padding and border (the showcase's heavy cards: 280 + 2 × 12 + 2 × 1 = 306). The
   *  host inherits the cap but is border-box, so the box stopped at 280 while the first
   *  render's canvas was 306 tall. The growth observer applies the cap, but only from a
   *  rAF after the first ResizeObserver delivery, and WebKit sometimes delays that past a
   *  second (release-gate run 41867122386). Until then the chrome hung out of its host.
   *  Same caps, same outer-box rule as scheduleFit; one extra render, only when capped. */
  private async fitInitialCaps(): Promise<void> {
    const cap = this.hostCaps();
    const w = this.declaredW ?? Math.min(cap.w, this.last.w);
    const h = this.declaredH ?? Math.min(cap.h, this.last.h);
    if (w === this.last.w && h === this.last.h) return;
    this.last = { w, h };
    await this.applySize(w, h);
  }

  /** The fit wrapper's scroll size is a CONTENT measurement; add the current frame so
   *  it compares against outer baselines and caps (#526). */
  private measureOuter(): { w: number; h: number } {
    const ext = this.deps.manager.chromeExtent(this.host) ?? { x: 0, y: 0 };
    return {
      w: Math.min(FIT_MAX_W, Math.max(MIN_W, this.fit.scrollWidth + ext.x)),
      h: Math.max(MIN_H, this.fit.scrollHeight + ext.y),
    };
  }

  /** Re-render with the undeclared axes as outer bounds; declared axes keep their content size. */
  private applySize(w: number, h: number): Promise<void> {
    return this.deps.manager.setOuterSize(this.host, {
      ...(this.declaredW === undefined ? { width: w } : {}),
      ...(this.declaredH === undefined ? { height: h } : {}),
    });
  }

  /** Restore the original DOM: move the content back into the original element and remove the window. */
  unmount(): void {
    if (this.unmounted) return; // idempotent: onClose AND disconnect() may both call this
    debug('unmount', `ScriptoscopeWindow: ${this.host.querySelector('[aria-label]')?.getAttribute('aria-label') ?? ''}`);
    // Dispatch the bubbling close event BEFORE teardown so handlers can
    // still read host state (e.g. the modal wrap pattern uses this to
    // close its backdrop without observing shadow-root removal). Per
    // architect-reviewer 2026-05-31: deletes the consumer's
    // MutationObserver-on-shadow-root recipe + closes a whole class of
    // "close-button-doesn't-close-the-wrap" bugs. The event bubbles so
    // consumers can listen on any ancestor (wrap, app root, document).
    this.host.dispatchEvent(new CustomEvent('scriptoscope:close', {
      bubbles: true, composed: true,
    }));
    this.restoreOriginalElement();
  }

  /** Shared rollback/unmount cleanup; failed promotion must not dispatch close. */
  restoreOriginalElement(): void {
    if (this.unmounted) return;
    this.unmounted = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.growthTimer) { clearTimeout(this.growthTimer); this.growthTimer = 0; }
    if (this.observing) { sharedRO.unobserve(this.fit); this.observing = false; }
    this.deps.manager.remove(this.host); // stop the manager re-rendering/re-theming a closed window
    const { el, parent, next } = this.restore;
    const active = document.activeElement;
    const focused = active instanceof HTMLElement && this.fit.contains(active) ? active : null;
    el.append(...Array.from(this.fit.childNodes));
    delete el.dataset.scriptoscopePromoted;
    // The captured nextSibling may itself have been removed (e.g. an adjacent promoted window) —
    // only insert before it if it's still a child of the parent, else append.
    if (this.host.parentNode === parent && parent) {
      parent.replaceChild(el, this.host);
    } else if (parent && el.parentNode !== parent) {
      if (next && next.parentNode === parent) parent.insertBefore(el, next);
      else parent.appendChild(el);
    }
    this.host.remove();
    focused?.focus({ preventScroll: true });
  }
}
