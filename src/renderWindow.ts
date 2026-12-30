import type { ControlRect } from './controlComposition.js';
import type { WindowState, WindowType } from './types.js';
import { publishPixels } from './canvasPublication.js';
import { themeView, assertThemeAlive, type ThemeInput, type ThemeView } from './ownedTheme.js';
import { composeWindowChrome, layoutWindowChrome, type ComposedChrome, type TitleWidgetRole } from './composeChrome.js';
import { themeResourceChain } from './engine/resources/theme.js';
import { probeWidgetStrip, widgetCicnIds } from './engine/families/window.js';
import type { IconSource } from './raster.js';
// The built-in frame (the `wt.model === 'corner-sprite'` branch: schemes with no
// wnd# recipe) draws through the v2 engine family proceduralFrame, dynamically
// imported so the 13 wnd# themes don't load it on first paint.
import { rasterizeText } from './textRaster.js';
import { createTitleRequest, measureTitle, paintTitle, resolveTitleStyle, truncateTitle, type TitleFontStyle } from './titleFont.js';
import { TITLE_TEXT } from './engine/tables/window.js';
import { alternateWindowWidgets, resolveShadedWindow, resolveWindowSelection } from './resolveWindowType.js';
import { canonicalWindowTypeSlug } from './wndCascade.js';
import { dialogContentColour, rgbHex } from './dialogContent.js';
import { SIDE_TITLED_TYPES } from './hitRegion.js';

export interface RenderWindowOptions {
  /** Window-type slug. Default `'document-window'`. */
  windowType?: string;
  /** Chrome state. Default `'active'`. */
  state?: WindowState;
  /** Title text. Default `''`. */
  title?: string;
  /** Content-rect width in px (the user-resizable area). Default 240. */
  width?: number;
  /** Content-rect height in px. Default 120. */
  height?: number;
  /** Integer display scale (crisp upscaling via CSS). Default 1. */
  scale?: number;
  /** Render one title-bar widget in its PRESSED state (mouse held down on it): the
   *  built-in frame's pressed icon (procedural-frame §2 parts 4/5/9), or a wnd# scheme's
   *  pressed strip cicn (window-widgets WD9; none drawn when the scheme ships none). */
  pressedWidget?: TitleWidgetRole;
  /** Draw the shaded (window-shade) form. Pass the EXPANDED window type and content size: the
   *  scheme's shaded variant of that type is drawn when it has one, otherwise the expanded type's
   *  own frame. A type that is already shaded is used as given; popup windows ignore the flag.
   *  The content rect is emptied on the rendered type's title axis (window-widgets §2.1 `C`,
   *  hit-regions HP48): zero height for top-titled types, zero width for side-titled ones (the
   *  height is kept). A `wnd#` layout then draws only the title-axis sides (WD4, SR6). The CSS
   *  fallback keeps its zero-height collapse. Default false. */
  collapsed?: boolean;
  /** Optional canvas element to REUSE for the chrome painting (saves a per-render
   *  allocation). Width and height are reset to the new chrome size, which clears
   *  the buffer; we then putImageData the new pixels. WindowManager passes this
   *  from `ManagedWindow.chromeCanvas` to avoid allocating a fresh canvas on
   *  every focus / theme / size change. Demos calling renderWindow directly
   *  (no reuse) omit it and get a fresh canvas as before. (See issue #171, the
   *  2026-05-28 perf review, and the LEARNINGS "Classic Mac OS lessons" entry —
   *  pattern #5: persistent off-screen buffer.) */
  reuseCanvas?: HTMLCanvasElement;
}

export type { TitleWidgetRole };

/**
 * Title-bar widget hit areas (native pixels by default), shared by press
 * feedback and WindowManager. Rect-list types 1 close, 2 zoom, 3 collapse keep
 * their roles wherever a scheme places them. The built-in frame reports its
 * widgets as one `edge: 'widget'` placement; a wnd# window reports the widgets
 * whose `wHit` branch is reachable, at their remapped rects (window-widgets RM,
 * HT rows: cleared collapse boxes, empty rects and schemes without the pressed
 * strip have none; inactive windows keep theirs, runtime policy, see renderWindow). Inside a rect, `composed.hitWidget`
 * applies the strip's mask (HT7).
 */
export function resolveTitleWidgetRects(
  _wt: WindowType,
  composed: ComposedChrome,
  scale = 1,
) {
  const widget = (role: TitleWidgetRole, { x, y, w, h }: ControlRect) => ({
    role, rect: { x: x * scale, y: y * scale, w: w * scale, h: h * scale },
  });
  const ws = composed.placement.find((s) => s.edge === 'widget');
  if (!ws?.rects.length) return (composed.widgets ?? []).map(({ role, rect }) => widget(role, rect));
  const roles = ws.role.split('/');
  return ws.rects.flatMap((r, i) => {
    const role = roles[i];
    return role === 'close' || role === 'zoom' || role === 'collapse' ? [widget(role, r)] : [];
  });
}

/** Rendered CSS pixels from the outer top left, before external styling or transforms. */
export interface WindowGeometry {
  readonly scale: number;
  readonly width: number;
  readonly height: number;
  readonly body: ControlRect;
  /** Focus rectangles only. Pointer activation also respects the chrome mask. */
  readonly widgets: readonly { readonly role: TitleWidgetRole; readonly rect: ControlRect }[];
}

const geometries = new WeakMap<Element, WindowGeometry>();

/** Latest immutable layout of a renderWindow root, or null for any other element. */
export function getWindowGeometry(element: Element): WindowGeometry | null {
  return geometries.get(element) ?? null;
}

/** Commit a prepared window's layout and diagnostics to the retained managed root. */
export function adoptWindowLayout(live: HTMLElement, prepared: HTMLElement): void {
  Object.assign(live, { _scriptoscopeComposed:
    (prepared as HTMLElement & { _scriptoscopeComposed?: ComposedChrome })._scriptoscopeComposed });
  geometries.set(live, geometries.get(prepared)!);
}

/**
 * Build one themed window. The chrome is composed at native resolution by
 * the pixel compositor (faithful CopyBits replay), blitted to a <canvas>
 * that sits BEHIND real DOM content; CSS does only positioning + integer
 * upscale (image-rendering: pixelated = sample-and-hold). The consumer's
 * width/height is the CONTENT rect; chrome extends outside it.
 */
export async function renderWindow(
  input: ThemeInput,
  opts: RenderWindowOptions = {},
): Promise<HTMLElement> {
  const theme = themeView(input);
  assertThemeAlive(theme);
  const state: WindowState = opts.state ?? 'active';
  // Everything below follows the selected type, so shading equals naming the variant (SV5).
  const shaded = resolveShadedWindow(theme, opts.windowType ?? 'document-window', state, opts.collapsed === true);
  const slug = canonicalWindowTypeSlug(shaded.windowType);
  const title = opts.title ?? '';
  const expandedH = Math.max(0, Math.round(opts.height ?? 120));
  const expandedW = Math.max(0, Math.round(opts.width ?? 240));
  const scale = Math.max(1, Math.round(opts.scale ?? 1));

  // Find the first theme in the base chain with renderable chrome for this slug.
  // Some schemes ship NO window-frame chrome (e.g. "Apple Platinum 2": its window
  // resources are 16px proxy icons, no wnd# side recipe). They DEFER to their base
  // theme's window chrome (the real Platinum baseline); the resolved `owner` is the
  // bundle the chrome + body assets are loaded from. With nothing in the chain, a
  // procedural default window from the (original) scheme's header colors renders
  // (North Star: render any scheme).
  const resolved = resolveWindowSelection(theme, shaded.windowType, state);
  const key = resolved?.renderedType ?? slug;
  // PM2: normalize before emptying either content dimension (a variant can itself fall back to a popup).
  const collapsed = shaded.collapsed && key !== 'popup-window';
  // HP48 and UG3: keep the full vertical title bar when shading a resolved side utility.
  const renderedSlug = canonicalWindowTypeSlug(key);
  const sideTitle = !!resolved && SIDE_TITLED_TYPES.has(renderedSlug);
  const contentW = collapsed && sideTitle ? 0 : expandedW;
  const contentH = collapsed && !sideTitle ? 0 : expandedH;
  if (!resolved) {
    const utility = /utility|mini|floating|palette/.test(slug); // (no-chrome baseline window; not the title gate)
    return buildBaselineWindow(theme, { title, state, contentW, contentH, scale, utility, slug });
  }
  const { owner, wt, cicnPath } = resolved;
  const altWidgets = wt.model !== 'corner-sprite' && alternateWindowWidgets(key);

  // The sliced path walks the chrome cicn; the built-in frame loads its own art by id.
  const cicn = wt.model === 'corner-sprite' ? null : await owner.asset(cicnPath).pixels();

  // Utility / mini / floating / palette windows usually carry NO visible title — the label is
  // screen-reader-only via aria-label. EXCEPT `titled-utility-window` (literally named for having
  // one): classic Mac apps put a short title in its small horizontal bar — Inspector / Tool /
  // Options windows all had labels. side-floating-utility / no-title-utility / mini / palette
  // types stay headless (they either have a vertical side strip with no room for horizontal text,
  // or are named "no-title" for a reason).
  // `isUtility` (body treatment, window root class) uses UTILITY_SLUG_RE below. The
  // title gate is deliberately NARROWER (HEADLESS_TITLE_SLUG_RE): movable modals,
  // movable alerts and popups keep their title. The kDEF draws the title whenever the
  // window has one and a chrome template (window-widgets TX2), and corpus movable-
  // modal / popup recipes carry a title rect (part 4) and plate (code 5) for it.
  // Sharing one regex for both (7ef7c373) hid those titles as a side effect. Plain
  // `dialog` / `alert` stay headless: Toolbox alerts have no title bar, callers pass
  // a title only for aria-label, and 1984's alert title rect sits on its right
  // border (a visible title would draw a 1px-wide sliver there).
  const isUtility = UTILITY_SLUG_RE.test(slug);
  // The shaded form keeps its title bar, so it keeps its title too.
  const isTitledUtility = /^(collapsed-)?titled-utility/.test(slug);
  const showTitle = !!title && (!HEADLESS_TITLE_SLUG_RE.test(slug) || isTitledUtility);

  // ── title width: measure the title BEFORE composing; its width is the layout's
  // `SW` (window-widgets LS6, TT rows), which sizes the code-5 plate. ──
  const frameTop = wt.parts['part-0']?.rect[1] ?? 0;
  const builtInFrame = wt.model === 'corner-sprite';
  let textH = 0;
  let titleStyle: TitleFontStyle | undefined;
  let omitTitleInk = false;
  const titleRequest = createTitleRequest();
  // Pen advance (StringWidth) and baseline row; the pixel rasterizer (non-DOM) has neither, so its box stands in.
  const measure = (text: string): { ascent: number; advance: number } => {
    const measured = measureTitle(text, textH, { bold: altWidgets, style: titleStyle, request: titleRequest });
    if (measured) return measured;
    const b = rasterizeText(text, textH, '#000000');
    return { ascent: b.height, advance: b.width };
  };
  let measured: ReturnType<typeof measure> | null = null;
  if (showTitle && frameTop > 6 && !builtInFrame) {
    textH = Math.max(8, Math.min(13, frameTop - 6)); // ~Chicago 12px, never frame-scaled
    // Canvas text only uses a font that's ALREADY loaded — so ensure the
    // "Charcoal" @font-face is ready before we rasterize, else ctx.font silently
    // falls back to sans-serif. The face caches after the first load.
    if (typeof document !== 'undefined' && document.fonts?.load) {
      try { await document.fonts.load('16px "Charcoal 12"'); } catch { /* ignore */ }
      try { await document.fonts.load(`${textH}px Charcoal`); } catch { /* ignore */ }
    }
  }
  // Built-in frame windows (no wnd# recipe: apple-platinum-2, black-platinum,
  // platinum-8, slimes, system7-nostalgia-silver) draw through the v2 engine
  // (docs/spec/engine/procedural-frame.md), title text and pressed widget included.
  let composed;
  let contentCollapsed = false;
  if (builtInFrame) {
    const { composeProceduralFrameChrome } = await import('./proceduralFrameChrome.js');
    // The built-in utility frame derives its bar height from the title (procedural-frame §9.1
    // UI10), and collapsing does not change the window record, so the collapsed titled utility
    // keeps its title. Scoped to the built-in frame; wnd# schemes keep the showTitle gate.
    const builtInTitled = !!title && /^(collapsed-)?titled-utility/.test(renderedSlug);
    const frameState = collapsed && sideTitle
      ? (state.endsWith('inactive') ? 'collapsed-inactive' : 'collapsed-active')
      : state;
    composed = await composeProceduralFrameChrome(owner, renderedSlug, frameState, contentW, contentH, {
      title: showTitle || builtInTitled ? title : '',
      ...(opts.pressedWidget ? { pressedWidget: opts.pressedWidget } : {}),
    });
    contentCollapsed = composed.contentCollapsed;
  } else {
    // popup-window requests are service slot 8 (procID 1008 + varCode, family 63: window-widgets AP1).
    // The pressed strip (WD11) gates every widget hit and draws the pressed widget (WD9, HT7).
    // Accessibility divergence (DECISIONS #12): `active` is deliberately not passed. The decode
    // makes an inactive window's widgets inert (window-widgets HT2); we keep focusable, operable
    // buttons so keyboard and assistive-technology users can act on background windows. Pointer
    // presses follow the decode in the interactive layer instead (#614 IP1). Widget art still
    // follows the decode.
    const widgetFlags = { sideTitle, altWidgets };
    const ids = widgetCicnIds(widgetFlags);
    const strip = probeWidgetStrip<IconSource>(await themeResourceChain(owner, ids.map((id) => ({ type: 'cicn', id }))), widgetFlags);
    const chromeOptions = {
      cinf: wt.cinf ?? null, popupFamily: key === 'popup-window',
      widgetCicn: strip?.value.pixmap ?? null, collapsed, ...widgetFlags,
      ...(opts.pressedWidget ? { pressedWidget: opts.pressedWidget } : {}),
    };
    if (textH) {
      // TF6: candidate advances prepare only geometry through the final layout constructor.
      const resolvedTitle = resolveTitleStyle(title, textH, advance =>
        layoutWindowChrome(cicn!, wt, contentW, contentH, {
          ...chromeOptions, titleWidthPx: advance, titleLength: title.length,
        }).titleRect, { bold: altWidgets, request: titleRequest });
      titleStyle = resolvedTitle.style;
      omitTitleInk = resolvedTitle.omitInk;
      measured = measure(title);
    }
    composed = composeWindowChrome(cicn!, wt, contentW, contentH, {
      ...chromeOptions, titleWidthPx: measured?.advance ?? 0, titleLength: measured ? title.length : 0,
    });
  }
  const { frame, fullWidth, fullHeight } = composed;

  // Title text (window-widgets §4.12): in `t4p`, the remapped title rect (TX3); nothing for an
  // empty title (TX2) or an empty `t4p`. Left-aligned, baseline 4 above its bottom (TX8),
  // clipped to `t4p` widened by 2 on the right (TX4). The layout centres `t4p` on the content
  // (TT6/TT7). DIVERGENCES (runtime): TX5 condenses before TruncString, but the runtime has
  // no condensed face, so it only truncates (required face, ellipsis); the text is drawn
  // after every side, not right after the side holding T4 (TX1).
  const t4p = composed.titleRect;
  if (measured && !omitTitleInk && t4p && t4p.w > 0 && t4p.h > 0) {
    // DECISIONS #13: the plate fits the text as drawn. TX5's truncation room is the title rect
    // + 2; where the rect ends flush with the plate (dolphin-som, evolution) that put ink 1 px
    // past it, so the room stops at the plate's right edge, but never below the title rect's own
    // width (floppies and 1138's titled utility have plates 1-2 px narrower than the rect).
    const plateRight = composed.titleRegion.x + composed.titleRegion.w;
    const room = Math.min(t4p.w + TITLE_TEXT.TX4.widenRight, Math.max(plateRight - t4p.x, t4p.w));
    const dispTitle = truncateTitle(title, room, text => text === title ? measured.advance : measure(text).advance);
    const base = dispTitle === title ? measured : dispTitle ? measure(dispTitle) : null;
    if (base) {
      // DECISIONS #13 (2): the decoded baseline (TX8) and clip (TX4) are kept, except that our
      // title font is taller than the original's: when its ascent would start above the title
      // rect, the baseline moves down by exactly that overflow, so every glyph stays inside.
      const baseline = Math.max(t4p.y + t4p.h - TITLE_TEXT.TX8.baselineAbove, t4p.y + base.ascent);
      const x0 = t4p.x;
      const clip = { x: t4p.x, y: t4p.y, w: t4p.w + TITLE_TEXT.TX4.widenRight, h: t4p.h };
      // TC1–TC5: samples belong to the selected template, before remapping or PNG
      // transport. Compare full RGB16, even when display conversion merges colours.
      const sampleState = wt.chrome[state] ? state : 'active';
      const samples = wt.titleSamples?.[sampleState];
      const paint = (sample: NonNullable<typeof samples>['text'], dx: number, dy: number): void => {
        if (!sample) return; // unspecified input: never invent a swatch colour
        const hex = `#${sample.displayRgb.map(v => v.toString(16).padStart(2, '0')).join('')}`;
        const painted = paintTitle(composed.buffer, dispTitle, textH, hex, x0 + dx, baseline + dy,
          clip, { bold: altWidgets, style: titleStyle, request: titleRequest });
        // Substitute-font policy: transparent coverage, alpha-over (control-text-colors
        // Runtime painting). Native TX6 TextMode srcOr is not a bitwise RGB operation here.
        if (!painted) {
          const glyph = rasterizeText(dispTitle, textH, hex);
          composed.buffer.drawOver(glyph, x0 + dx, baseline - glyph.height + dy, clip);
        }
      };
      if (samples?.text && samples.shadow && samples.text.rgb16.some((v, i) => v !== samples.shadow!.rgb16[i])) {
        paint(samples.shadow, TITLE_TEXT.TX7.offsetX, TITLE_TEXT.TX7.offsetY);
      }
      paint(samples?.text ?? null, 0, 0);
    }
  }

  // ── window root: bounds the FULL window footprint (chrome included), so the
  // element's box encloses everything it draws. The canvas fills the root at
  // 0,0 and the content is INSET by the frame thickness. ──
  const background = await bodyBackgroundStyle(owner, scale, slug);
  assertThemeAlive(theme);
  const win = windowRoot(title, state, isUtility, slug);
  // A shaded built-in frame can empty one axis while the hidden slot keeps its requested size.
  const body = Object.freeze({
    x: frame.left * scale, y: frame.top * scale,
    w: (contentCollapsed ? fullWidth - frame.left - frame.right : contentW) * scale,
    h: (contentCollapsed ? fullHeight - frame.top - frame.bottom : contentH) * scale,
  });
  const widgets = resolveTitleWidgetRects(wt, composed, scale);
  for (const widget of widgets) {
    Object.freeze(widget.rect);
    Object.freeze(widget);
  }
  const geometry = Object.freeze({
    scale, width: fullWidth * scale, height: fullHeight * scale, body, widgets: Object.freeze(widgets),
  });
  geometries.set(win, geometry);
  Object.assign(win.style, {
    position: 'relative',
    // touch-action: none — block the browser's default touch gestures
    // (page scroll, pinch zoom, double-tap zoom) on the chrome region
    // so pointer-drag works on iOS without a 150ms tap-delay or a
    // mid-drag scroll hijack. The slot inside (.scriptoscope-content)
    // has its own overflow:auto + restores touch-action to 'pan-y' so
    // consumer content inside still scrolls naturally. FE-reviewer
    // follow-up 2026-05-31.
    touchAction: 'none',
    width: `${geometry.width}px`,
    height: `${geometry.height}px`,
  } satisfies Partial<CSSStyleDeclaration>);

  // ── chrome canvas: native-res buffer, CSS-scaled, behind content ──
  // Pool the canvas if the caller passed one (WindowManager does this on every
  // re-render; see RenderWindowOptions.reuseCanvas). Setting width/height
  // resets the buffer to transparent black — desired, since we paint the whole
  // chrome via putImageData on the next line. Width-reset is also necessary
  // because the new chrome may have different dimensions than the previous
  // render (e.g. resize, shade/zoom).
  const canvas = opts.reuseCanvas ?? document.createElement('canvas');
  canvas.className = 'scriptoscope-chrome';
  canvas.setAttribute('part', 'chrome');
  canvas.width = fullWidth;
  canvas.height = fullHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('renderWindow: no 2d context');
  publishPixels(ctx, composed.buffer);
  Object.assign(canvas.style, {
    position: 'absolute',
    left: '0',
    top: '0',
    width: `${geometry.width}px`,
    height: `${geometry.height}px`,
    imageRendering: 'pixelated',
    zIndex: '0',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);

  // ── content body, inset by the frame so it sits over the chrome's hole ──
  // The inner <slot> is the Shadow-DOM seam: when the WindowManager mounts this
  // window into a shadow root, the consumer's content lives in the HOST's light
  // DOM and is rendered HERE via the slot. Host CSS still reaches the consumer's
  // content (slotted children stay light-DOM-styled); the chrome is shielded
  // from host CSS by the shadow boundary. When this window is used WITHOUT a
  // shadow root (the demo's direct renderWindow path), the slot is a no-op and
  // .scriptoscope-content can still receive direct children — no behavioural change.
  const content = document.createElement('div');
  content.className = 'scriptoscope-content';
  content.tabIndex = -1; // Anonymous viewport: click/programmatic focus, never an inferred Tab stop.
  // The decoded collapsed frame has no content region (§3.3 / §9.2). Keep the
  // slot and caller-owned children, but remove their layout and interaction.
  content.hidden = contentCollapsed;
  content.inert = contentCollapsed;
  Object.assign(content.style, {
    ...(contentCollapsed ? { display: 'none' } : {}),
    position: 'absolute',
    left: `${body.x}px`,
    top: `${body.y}px`,
    width: `${contentW * scale}px`,
    height: `${contentH * scale}px`,
    boxSizing: 'border-box',
    overflow: 'auto',
    zIndex: '1',
    // Restore default touch behaviour inside the content area: the
    // parent `.scriptoscope-window` sets `touch-action: none` to block
    // iOS gestures during chrome drag, but content (consumer prose,
    // forms, scrollable lists) needs normal touch scrolling back.
    touchAction: 'auto',
    ...background,
  } satisfies Partial<CSSStyleDeclaration>);
  content.appendChild(document.createElement('slot'));

  win.append(canvas, content);

  // ── grow box overlay: stacked ABOVE the content so the resize control sits
  //    just inside the bottom-right frame corner, over the body — the chrome
  //    canvas is behind the content, so a grow box drawn into it (at the inner
  //    corner) would be hidden. The built-in frame returns it as its own sprite
  //    (with any procedural handle baked in) precisely so it can stack on top. ──
  if (composed.growBox) {
    const gb = composed.growBox;
    const gcv = document.createElement('canvas');
    gcv.className = 'scriptoscope-growbox';
    gcv.setAttribute('part', 'growbox');
    gcv.width = gb.w;
    gcv.height = gb.h;
    const gctx = gcv.getContext('2d');
    if (gctx) {
      publishPixels(gctx, gb.buffer);
      Object.assign(gcv.style, {
        position: 'absolute',
        left: `${gb.x * scale}px`,
        top: `${gb.y * scale}px`,
        width: `${gb.w * scale}px`,
        height: `${gb.h * scale}px`,
        imageRendering: 'pixelated',
        zIndex: '2',
        pointerEvents: 'none',
      } satisfies Partial<CSSStyleDeclaration>);
      win.append(gcv);
    }
  }
  // Expose the composed result (incl. the slice placement map) for diagnostics.
  (win as unknown as { _scriptoscopeComposed?: typeof composed })._scriptoscopeComposed = composed;
  return win;
}

/** Common shell identity and accessible title for raster and baseline windows.
 * Modal classes expose aria-modal alongside openModal's keyboard focus trap. */
function windowRoot(title: string, state: WindowState, utility: boolean, slug: string): HTMLDivElement {
  const win = document.createElement('div');
  win.className = 'scriptoscope-window';
  win.setAttribute('part', 'window');
  win.dataset.scriptoscopeCurrentState = state;
  if (title) {
    win.setAttribute('role', utility ? 'dialog' : 'group');
    win.setAttribute('aria-label', title);
    if (utility && /modal|alert|dialog/.test(slug)) win.setAttribute('aria-modal', 'true');
  }
  return win;
}

/**
 * Procedural DEFAULT window for schemes that ship no window-frame chrome
 * (they inherit the OS-default Platinum window). DOM/CSS only — analogous
 * to the baseline controls. Uses the scheme's declared header colors for
 * the titlebar fill/text so it still reads as that scheme. Returns the same
 * `.scriptoscope-window` / `.scriptoscope-content` structure consumers expect.
 */
async function buildBaselineWindow(
  theme: ThemeView,
  opts: { title: string; state: WindowState; contentW: number; contentH: number; scale: number; utility?: boolean; slug?: string },
): Promise<HTMLElement> {
  const { title, state, contentW, contentH, scale, utility, slug = '' } = opts;
  const background = await bodyBackgroundStyle(theme, scale, dialogContentColour(theme, slug) ? slug : utility ? 'utility' : undefined,
    theme.manifest.bodyBackground?.pattern ?? null);
  assertThemeAlive(theme);
  const hc = (state === 'inactive' ? theme.manifest.headerColors?.inactive : theme.manifest.headerColors?.active) ?? {};
  const fill = hc.fill ?? '#cccccc';
  // Title text contrasts with the bar (white on a dark fill, else black). NOT
  // `hc.text` — the clut part-2 entry is a frame tint, not the title colour
  // (platinum → #555 grey vs. BLACK on screen); see docs/tracking/title-text-color.md.
  const fm = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(fill);
  const fillLum = fm ? 0.299 * parseInt(fm[1]!, 16) + 0.587 * parseInt(fm[2]!, 16) + 0.114 * parseInt(fm[3]!, 16) : 255;
  const text = fillLum < 128 ? '#ffffff' : '#000000';
  const frameC = hc.frame ?? '#555555';
  // Active titlebar shows the Platinum racing-stripe pinstripe; inactive is
  // flat (the OS active/inactive cue). The faithful classic-Platinum bar is a
  // three-tone gradient: lightTinge highlight → fill mid → darkTinge shadow,
  // which gives the bar its "polished metal" depth. Previously we only used
  // darkTinge — a flatter two-tone bar. Read both when they differ from fill;
  // fall back to the two-tone (and finally a single darkenHex'd fill) when the
  // scheme didn't ship distinct tinges (apple-platinum-2: darkTinge == fill).
  const active = state !== 'inactive';
  const stripe = hc.darkTinge && hc.darkTinge !== fill ? hc.darkTinge : darkenHex(fill, 0.14);
  const highlight = hc.lightTinge && hc.lightTinge !== fill ? hc.lightTinge : null;
  const barBg = active
    ? (highlight
        // 3-tone pinstripe: highlight on top, fill mid, darkTinge below — repeats
        // every 3px (1px highlight + 1px fill + 1px stripe), matching the classic
        // Platinum metal grain. Visible on every theme whose clut ships a distinct
        // lightTinge (most do per the codex header-state-variants flag).
        ? `repeating-linear-gradient(0deg, ${highlight} 0 1px, ${fill} 1px 2px, ${stripe} 2px 3px)`
        : `repeating-linear-gradient(0deg, ${fill} 0 1px, ${stripe} 1px 2px)`)
    : fill;
  const titleH = 19;

  const win = windowRoot(title, state, !!utility, slug);
  // Explicit footprint (border-box) so callers can read the window's full size
  // — `width`/`height` match the cicn path, e.g. the scene sizes its desk to it.
  const fullW = contentW + 2; // 1px frame each side
  const fullH = titleH + 1 + contentH + 2; // bar + bar border-bottom + top/bottom frame
  // Only the title and content scale. The frame and title rule stay one CSS pixel each.
  const body = Object.freeze({ x: 1, y: titleH * scale + 2, w: contentW * scale, h: contentH * scale });
  const geometry = Object.freeze({
    scale, width: fullW * scale, height: fullH * scale, body, widgets: Object.freeze([]),
  });
  geometries.set(win, geometry);
  Object.assign(win.style, {
    position: 'relative',
    border: `1px solid ${frameC}`,
    background: fill,
    boxSizing: 'border-box',
    width: `${geometry.width}px`,
    height: `${geometry.height}px`,
  } satisfies Partial<CSSStyleDeclaration>);

  // titlebar: horizontal pinstripe (Platinum racing stripes) in the header
  // fill, centered title in the header text color, close + zoom/collapse boxes
  const bar = document.createElement('div');
  Object.assign(bar.style, {
    position: 'relative', height: `${titleH * scale}px`,
    borderBottom: `1px solid ${frameC}`,
    background: barBg,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    font: `${Math.round(11 * scale)}px Charcoal, Chicago, Geneva, sans-serif`,
    color: text,
  } satisfies Partial<CSSStyleDeclaration>);
  const widget = (left: number): HTMLDivElement => {
    const w = document.createElement('div');
    Object.assign(w.style, {
      position: 'absolute', top: '50%', transform: 'translateY(-50%)',
      [left >= 0 ? 'left' : 'right']: `${Math.abs(left) * scale}px`,
      width: `${11 * scale}px`, height: `${11 * scale}px`,
      border: `1px solid ${frameC}`, background: fill,
      boxShadow: `inset 0 1px 0 rgba(255,255,255,0.5)`,
    } satisfies Partial<CSSStyleDeclaration>);
    return w;
  };
  // Document windows: close (left) + zoom & windowshade (right). Utility /
  // "mini" windows: close (left) + a single windowshade (right), no zoom.
  bar.appendChild(widget(5)); // close box (left)
  bar.appendChild(widget(-5)); // windowshade (right)
  if (!utility) bar.appendChild(widget(-18)); // zoom box (right) — doc windows only
  // Visible title on document windows only; utility/mini windows are
  // label-free in a modern context (the aria-label carries it for AT).
  if (title && !utility) {
    const t = document.createElement('span');
    t.textContent = title;
    Object.assign(t.style, { background: fill, padding: `0 ${4 * scale}px`, position: 'relative', zIndex: '1' });
    bar.appendChild(t);
  }
  win.appendChild(bar);

  const content = document.createElement('div');
  content.className = 'scriptoscope-content';
  content.tabIndex = -1;
  Object.assign(content.style, {
    position: 'relative', width: `${body.w}px`, height: `${body.h}px`,
    overflow: 'hidden', boxSizing: 'border-box',
    ...background,
  } satisfies Partial<CSSStyleDeclaration>);
  content.appendChild(document.createElement('slot'));
  win.appendChild(content);
  return win;
}

/** Canonical "this windowType is a utility / dialog / palette" predicate, shared
 *  by `isUtility` (window root class) and `bodyBackgroundStyle` (Icon-View ppat
 *  gate) so the two never drift. The title gate uses HEADLESS_TITLE_SLUG_RE. Extended over the previous narrower set to also catch
 *  `movable-modal` and `popup-window` — those windowTypes ship in the corpus and
 *  also wanted the utility body treatment (the prior regex left them painting
 *  the Finder Icon-View ppat as their body, same regression class as the
 *  Options dialog before the slug gate landed). */
const UTILITY_SLUG_RE = /utility|mini|floating|palette|dialog|alert|modal|popup/;

/** Window types whose title text is screen-reader-only (no visible title): the
 *  utility / palette family plus the plain (non-movable) dialog and alert. A strict
 *  subset of UTILITY_SLUG_RE; keep it separate so body-background changes cannot
 *  hide titles again (see the showTitle gate). */
const HEADLESS_TITLE_SLUG_RE = /utility|mini|floating|palette|^dialog$|^alert$/;

/**
 * Content-area background style. Two paths:
 *
 *   - Document windows tile the scheme's Icon-View body pattern
 *     (`bodyBackground.pattern` — decoded from cinf -9551's bgPatternId).
 *
 *   - Utility / dialog / palette / mini / floating / movable-modal / popup
 *     windows walk a separate UTILITY hierarchy:
 *       T1  `patterns['utility-pattern']`  — explicit author-declared utility
 *                                            interior (monkey-paradise +
 *                                            animals ship `ppat-42`).
 *       T2  `patterns['ppat--9568']`       — canonical kDEF utility-window
 *                                            cinf slot.
 *       T3  flat fill                      — white, except for dialog and
 *                                            alert kinds (below).
 *
 *   - Dialog and alert kinds (`dialog`, `alert`, `movable-modal`,
 *     `movable-alert`) fill with the content colour Kaleidoscope gives them
 *     (`dialogContentColour`, procedural-frame §3.6): entry 0 of the scheme's
 *     `dctb` / `actb` -14336, else Kaleidoscope's own grey. It is the flat fill
 *     and the colour under a T1/T2 pattern; entry 2 of the same table is the
 *     inherited text colour. Consumers override them with
 *     `--scriptoscope-dialog-background` / `--scriptoscope-dialog-text`;
 *     slotted content paints over the fill.
 *
 * The earlier "flat white for everything utility-ish" rule was over-applied:
 * verified against the user's reference screenshots, monkey-paradise + animals
 * SHOW themed beige/cream utility-pattern bodies, not flat white. Reading
 * `utility-pattern` from the manifest's `patterns` map is the codex move:
 * the bundle author declared the slot explicitly; the runtime was ignoring it.
 *
 * The Icon-View ppat (`bodyBackground.pattern`) is STILL kept off utility
 * windows even when it's the only candidate left — that one was the
 * army-camo-wrapping-the-Options-dialog regression class; document-window
 * texture was never meant for utility interiors.
 */
/** Find a pattern by canonical RESOURCE ID rather than friendly key — the decoder
 *  assigns friendly keys from the `ppat`'s resource name (1984's `ppat-42` ships
 *  named "blue utility"; monkey-paradise's same-id ppat ships named "utility
 *  pattern"). Both are the canonical utility-window slot; both decode to the
 *  same `ppat-42` id. Reading `sourcePpatId` is the same trick `elementById`
 *  uses for chromeElements — it survives the Option-A blob-URL rewrite that
 *  replaces `asset` paths with `blob:` URLs at runtime (the alternative,
 *  parsing the id out of the asset path, breaks once `asset` becomes a blob URL). */
function patternByResourceId(theme: ThemeView, id: number): string | null {
  const patterns = theme.manifest.patterns ?? {};
  const abs = Math.abs(id);
  for (const v of Object.values(patterns)) {
    if (typeof v?.sourcePpatId === 'number' && Math.abs(v.sourcePpatId) === abs) return v.asset;
  }
  return null;
}

async function bodyBackgroundStyle(theme: ThemeView, scale: number, slug?: string, sizingPattern?: string | null): Promise<Partial<CSSStyleDeclaration>> {
  const isUtility = !!slug && UTILITY_SLUG_RE.test(slug);
  const ref = isUtility
    ? patternByResourceId(theme, 42) ?? patternByResourceId(theme, -9568)
    : theme.manifest.bodyBackground?.pattern;
  const content = slug ? dialogContentColour(theme, slug) : null;
  const fill = content ? `var(--scriptoscope-dialog-background, ${rgbHex(content.rgb)})` : '#ffffff';
  // The paired text colour (entry 2) keeps default text readable on a dark fill (1984).
  const text = content ? { color: `var(--scriptoscope-dialog-text, ${rgbHex(content.text)})` } : {};
  if (!ref) return { background: fill, ...text };
  // Baseline windows historically size from the document pattern, including
  // utility windows. Preserve that policy separately from CSS tile selection.
  const sizeRef = sizingPattern === undefined ? ref : sizingPattern;
  const [url, tile] = await Promise.all([theme.asset(ref).imageUrl(),
    scale > 1 && sizeRef ? theme.asset(sizeRef).dimensions().catch(() => undefined) : undefined]);
  return {
    ...text,
    backgroundColor: fill,
    backgroundImage: `url("${url}")`,
    backgroundRepeat: 'repeat',
    imageRendering: 'pixelated',
    ...(tile ? { backgroundSize: `${tile.width * scale}px ${tile.height * scale}px` } : {}),
  };
}

/** Darken a hex color by `amt` (0..1). Used for the baseline pinstripe. */
function darkenHex(hex: string, amt: number): string {
  const [r, g, b] = hexToRgb(hex);
  const d = (c: number) => Math.max(0, Math.round(c * (1 - amt)));
  return `#${[d(r), d(g), d(b)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

/** `#rgb` / `#rrggbb` → [r,g,b]; falls back to gray. */
function hexToRgb(hex: string): [number, number, number] {
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) return [204, 204, 204];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

