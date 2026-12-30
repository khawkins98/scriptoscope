// Authoring checks: mistakes that still LOAD but render wrong.
//
// The runtime loader is forgiving on purpose (it has to accept 1990s files),
// so a malformed recipe usually shows up as a glitchy window or a silent
// fallback, not an error. These checks catch common authoring mistakes up
// front. Each rule was run against all 18 corpus schemes: a rule that fires on
// original schemes is a warning at most, because the originals are what the
// runtime must accept.
//
// Rule sources: docs/spec/compositor-spec.md (side recipes, widget cells),
// docs/spec/engine/window-widgets.md TC1–TC5 (title colour swatch),
// docs/spec/engine/push-button.md (same-id cinf), docs/spec/checkable-icons.md.

import { readCicnIndexed } from '../theme-loader/decoders/cicn.js';
import { decodeWnd } from '../theme-loader/decoders/wnd.js';
import { decodeCinf } from '../theme-loader/decoders/cinf.js';
import { WINDOW_TYPE_IDENTITIES } from '../theme-loader/window-type-identities.js';
import { macChannelToSrgb } from '../theme-loader/mac-gamma.js';
import { contrastRatio } from './palette-report.js';
import { SYSTEM_HEAP } from './resource-fork-writer.js';

// Part codes that absorb extra width/height when the window grows.
const GROW_CODES = new Set([8, 11, 12, 18]);
// Part codes a widget must NOT sit in: growers, remainder cells (13/14), collapse (0),
// and 15/16/17, which collapse to zero exactly when their widget is present.
// Every other code (1–7, 9, 10, and unknown codes, which default to fixed) is drawn 1:1.
const NOT_FOR_WIDGETS = new Set([0, 8, 11, 12, 13, 14, 15, 16, 17, 18]);
const WIDGET_NAMES = { 1: 'close box', 2: 'zoom box', 3: 'collapse box' };
// Families whose images are only used together with a same-id cinf (corner,
// side and sample points). Sources: docs/spec/engine/{tab,progress,header}.md,
// the corpus menu labels in docs/spec/corpus-corroborated-ids.md.
const SAME_ID_CINF = [
  { from: -12240, to: -12232, label: 'menu image', why: 'Kaleidoscope needs it to stretch the image and read the text colour', skip: [] },
  { from: -9984, to: -9971, label: 'tab', why: 'the tab engine paints nothing without it (tab V3)' },
  { from: -9568, to: -9567, label: 'Finder header', why: 'the header body colour is read at its bgPixel' },
  { from: -10080, to: -10075, label: 'progress bar piece', why: 'the progress engine reads its corner and side sizes from it' },
];
// Contrast floors (WCAG) below which a warning fires; none fires on the corpus.
const TITLE_FLOOR = { active: 2, inactive: 1.4 };
const LABEL_FLOOR = 2; // normal and pressed push faces (inactive labels are dim by design)
const PUSH_FACES = { [-10240]: 'inactive push button', [-10239]: 'push button', [-10238]: 'pressed push button' };

/** The most bytes one window frame image may cover at 8 bits a pixel before classic Kaleidoscope redraws it slowly. */
export const FRAME_BYTES_LIMIT = 32767;
/** Bytes an image covers in classic's 8-bit drawing buffer, whose rows round up to 4 bytes. */
export const drawnBytes = ({ width, height }) => Math.ceil(width / 4) * 4 * height;

/**
 * @param {import('./resource-fork-writer.js').ResourceInput[]} resources
 * @param {object} [theme] the converted theme from convertChrome, for the summary
 * @returns {{ errors: string[], warnings: string[], summary: string[] }}
 */
export function checkScheme(resources, theme) {
  const errors = [], warnings = [], summary = [];
  const find = (type, id) => resources.find((r) => r.type === type && r.id === id);
  const cicnCache = new Map();
  const cicn = (id) => {
    if (!cicnCache.has(id)) {
      const r = find('cicn', id);
      cicnCache.set(id, r ? readCicnIndexed(r.data) : null);
    }
    return cicnCache.get(id);
  };

  // ── Every cicn should have some visible pixels ──
  for (const r of resources.filter((r) => r.type === 'cicn')) {
    const c = cicn(r.id);
    if (c && !c.maskAlpha.some((a) => a > 0)) warnings.push(`cicn ${r.id}: every pixel is transparent`);
  }

  // ── Images must load into the system heap (docs/authoring-a-scheme.md §4.8) ──
  // The writer sets this by default, so only an explicit attribute can lose it.
  // Four corpus schemes leave it off a few images, so it is only a warning.
  const appHeap = resources.filter((r) => r.type === 'cicn' && r.attributes !== undefined && !(r.attributes & SYSTEM_HEAP));
  if (appHeap.length) {
    warnings.push(`${appHeap.length} cicn(s) lack the system-heap attribute (${appHeap.slice(0, 4).map((r) => r.id).join(', ')}${appHeap.length > 4 ? ', …' : ''}); classic Kaleidoscope can crash or report error 25. Drop \`attributes\` to use the default`);
  }

  // ── Window types ──
  const known = new Map(WINDOW_TYPE_IDENTITIES.map((w) => [w.id, w.canonicalSlug]));
  for (const r of resources.filter((r) => r.type === 'wnd#')) {
    const slug = known.get(r.id);
    const label = `wnd# ${r.id} (${slug ?? r.name ?? 'custom'})`;
    const wnd = decodeWnd(r.data);
    // A wnd# pairs with cicn id (inactive) and id + 1 (active). With no id + 1
    // the loader reuses id for both states (buildThemeJson.js pairChromeStates).
    const inactive = cicn(r.id);
    if (!inactive) { errors.push(`${label}: missing frame cicn ${r.id} (the inactive frame; a wnd# pairs with cicn id and id + 1)`); continue; }
    const active = cicn(r.id + 1) ?? inactive;
    if (active === inactive) warnings.push(`${label}: no active frame cicn ${r.id + 1}; the inactive frame is used for both states`);
    const { width, height } = active.pmap;
    if (inactive.pmap.width !== width || inactive.pmap.height !== height) {
      errors.push(`${label}: active (${width}x${height}) and inactive (${inactive.pmap.width}x${inactive.pmap.height}) frames must be the same size`);
    }
    const collapsed = /collapsed/.test(slug ?? '') || (wnd.leftSide.length === 0 && wnd.rightSide.length === 0);

    const sides = { top: [wnd.topSide, width], bottom: [wnd.bottomSide, width], left: [wnd.leftSide, height], right: [wnd.rightSide, height] };
    for (const [name, [side, extent]] of Object.entries(sides)) {
      if (!side.length) continue;
      const last = side[side.length - 1].border;
      // Several corpus schemes do this and the runtime clips it, so it is only a warning.
      if (last > extent) warnings.push(`${label}: ${name} side ends at ${last}, past the ${extent}px frame image`);
      if (!collapsed && !side.slice(1).some((s) => GROW_CODES.has(s.part))) {
        warnings.push(`${label}: ${name} side has no growing cell (codes 8/11/12/18), so the window cannot get ${name === 'top' || name === 'bottom' ? 'wider' : 'taller'} without clipping`);
      }
    }

    // A side only paints [first border, last border): flag visible art outside it.
    const body = lastRect(wnd, 0);
    if (body) {
      const bands = {
        top: { side: wnd.topSide, along: 'x', rows: [0, body.top] },
        bottom: { side: wnd.bottomSide, along: 'x', rows: [body.bottom, height] },
        // The top and bottom edges already paint the corners, so the vertical
        // edges are only checked between them.
        left: { side: wnd.leftSide, along: 'y', cols: [0, body.left], span: [body.top, body.bottom] },
        right: { side: wnd.rightSide, along: 'y', cols: [body.right, width], span: [body.top, body.bottom] },
      };
      for (const [name, band] of Object.entries(bands)) {
        if (!band.side.length) continue;
        const first = band.side[0].border, last = band.side[band.side.length - 1].border;
        const lost = countOpaque(active, band, first, last);
        if (lost) warnings.push(`${label}: ${lost} visible pixel(s) of the ${name} edge lie outside its recipe [${first}, ${last}) and will never be drawn; start the side at 0 and end it at the image ${band.along === 'x' ? 'width' : 'height'}`);
      }
    }

    // Widgets must ride FIXED top-side cells, or they get tiled or collapsed.
    for (const { part, rect } of wnd.rectangles) {
      const inside = rect.left >= 0 && rect.top >= 0 && rect.right <= width && rect.bottom <= height;
      if (!inside) (collapsed ? warnings : errors).push(`${label}: rect-list part ${part} ${JSON.stringify(rect)} lies outside the ${width}x${height} frame`);
      if (!WIDGET_NAMES[part] || rect.right <= rect.left) continue;
      const moving = cellsOf(wnd.topSide)
        .filter((c) => c.start < rect.right && c.end > rect.left && c.part !== null && NOT_FOR_WIDGETS.has(c.part));
      if (moving.length) {
        (collapsed ? warnings : errors).push(`${label}: ${WIDGET_NAMES[part]} x=${rect.left}..${rect.right} overlaps a code-${moving[0].part} top cell, which stretches or collapses; keep widgets inside fixed (code 1) cells`);
      }
    }

    // Content rectangle (part 0): required, and it carries the title colour swatch.
    // The engine uses the LAST rect of a part (rectOfType), so we do too.
    const content = lastRect(wnd, 0);
    if (!content) { errors.push(`${label}: no content rectangle (rect-list part 0); the runtime cannot place the window body`); continue; }
    if (content.right <= content.left || content.bottom <= content.top) {
      errors.push(`${label}: content rectangle ${JSON.stringify(content)} is empty or inside out; it needs right > left and bottom > top`);
      continue;
    }
    const titled = wnd.rectangles.some((x) => x.part === 4 && x.rect.right > x.rect.left);
    if (titled && content.top <= 6 && !collapsed) warnings.push(`${label}: content top is ${content.top}; titled windows need more than 6px of title bar (title size = clamp(top − 6, 8, 13))`);
    if (titled) {
      // Title text colour = pixel (content.left, content.top) of each frame
      // (popup family: row content.bottom − 1), read from the palette even
      // though that pixel is usually transparent (window-widgets TC1–TC5).
      const a = titleSample(wnd, slug, active), i = titleSample(wnd, slug, inactive);
      const on = a.bar && i.bar ? ` (${a.ratio}:1 / ${i.ratio}:1 on the bar)` : '';
      summary.push(`${slug ?? r.id}: title text ${a.text} active / ${i.text} inactive${on}`);
      // Title text against the bar (WCAG, on-screen colours). The floors are
      // low on purpose: the design floors (4.5:1 active, 3:1 inactive,
      // docs/authoring-visual-design.md §2.3) fire on 5 and 6 of the 18 corpus
      // schemes; these fire on none. Below them the title is barely visible.
      for (const [state, t, floor] of [['active', a, TITLE_FLOOR.active], ['inactive', i, TITLE_FLOOR.inactive]]) {
        if (t.bar && t.ratio < floor) warnings.push(`${label}: ${state} title text ${t.text} on the ${t.bar} title bar is ${t.ratio}:1, below ${floor}:1, so the title is close to invisible; change the swatch at (${content.left}, ${content.top}) or the bar`);
      }
    }
  }

  // (Not checked, on purpose: a title-rect height rule and a per-window
  // pressed-strip offset rule both fired on 12 of 18 corpus schemes. The
  // guidance for both is in docs/authoring-exotic-frames.md R24 and R28.)

  // ── Pressed-widget strip: without it the web makes no widget clickable ──
  // (docs/authoring-exotic-frames.md R24: widgetHittable requires the strip.)
  const hasWidgets = resources.some((r) => r.type === 'wnd#' && decodeWnd(r.data).rectangles
    .some((x) => x.part >= 1 && x.part <= 3 && x.rect.right > x.rect.left));
  if (hasWidgets && !find('cicn', -14330)) {
    warnings.push('no pressed-widget strip (cicn -14330): the web runtime makes close/zoom/collapse clickable only when it exists');
  }

  // ── Push buttons: a face without a same-id cinf silently becomes Platinum ──
  const faces = Object.keys(PUSH_FACES).map(Number).filter((id) => find('cicn', id));
  for (const id of faces) {
    if (!find('cinf', id)) warnings.push(`cicn ${id} (${PUSH_FACES[id]}) has no cinf ${id}; the runtime ignores the face and draws a Platinum button`);
  }
  if (faces.length && !find('cicn', -10238)) warnings.push('push buttons: no pressed face (cicn -10238); enabled buttons fall back to Platinum');
  for (const id of faces) {
    const cinfRes = find('cinf', id);
    if (!cinfRes) continue;
    const d = decodeCinf(cinfRes.data), c = cicn(id);
    checkFaceCinf(`${PUSH_FACES[id]} (cinf ${id})`, d, c, warnings);
    const face = hexAt(c, d.bgPixel.x, d.bgPixel.y), text = hexAt(c, d.textPixel.x, d.textPixel.y);
    const ratio = face.startsWith('#') && text.startsWith('#') ? round2(contrastRatio(text, face)) : null;
    summary.push(`${PUSH_FACES[id]}: face ${face}, text ${text}${ratio ? ` (${ratio}:1)` : ''}`);
    // Lowest corpus normal/pressed label is 2.73:1 (Evolution, pressed).
    if (id !== -10240 && ratio && ratio < LABEL_FLOOR) warnings.push(`${PUSH_FACES[id]} (cinf ${id}): label ${text} on face ${face} is ${ratio}:1, below ${LABEL_FLOOR}:1, so button labels are hard to read`);
  }

  // Default-button rings use the same corner/sample layout as the faces.
  for (const id of [-10232, -10231]) {
    const cinfRes = find('cinf', id), c = cicn(id);
    if (cinfRes && c) checkFaceCinf(`default ring (cinf ${id})`, decodeCinf(cinfRes.data), c, warnings);
  }

  // ── Families the engine skips (or hands to Platinum) without a same-id cinf ──
  for (const { from, to, label, why, skip = [] } of SAME_ID_CINF) {
    for (const r of resources) {
      if (r.type !== 'cicn' || r.id < from || r.id > to || skip.includes(r.id) || find('cinf', r.id)) continue;
      warnings.push(`cicn ${r.id} (${label}) has no cinf ${r.id}; ${why}, so check how it renders (several Platinum-based corpus schemes rely on a base scheme here)`);
    }
  }

  // (Scrollbar transparency is a guide gotcha, not a rule: 12 of 18 corpus
  // schemes ship scroll pieces with transparent pixels and still render.)

  // ── Text that samples the same colour as its background is invisible ──
  for (const r of resources.filter((x) => x.type === 'cinf')) {
    const c = cicn(r.id);
    if (!c) continue;
    const d = decodeCinf(r.data);
    // Default-button rings (-10232…-10230) never draw text.
    if ((!d.textPixel.x && !d.textPixel.y) || (r.id >= -10232 && r.id <= -10230)) continue;
    const text = hexAt(c, d.textPixel.x, d.textPixel.y), bg = hexAt(c, d.bgPixel.x, d.bgPixel.y);
    if (text === bg && text.startsWith('#')) warnings.push(`cinf ${r.id}: textPixel and bgPixel both sample ${text}, so any text drawn on this piece is invisible`);
  }

  // ── Progress frame: corner > side leaves columns unpainted (docs/spec/engine/progress.md) ──
  for (const id of [-10080, -10077]) {
    const res = find('cinf', id);
    if (!res || !find('cicn', id)) continue;
    const d = decodeCinf(res.data);
    if (d.cornerSize > d.sideThickness) warnings.push(`cinf ${id} (progress frame): cornerSize ${d.cornerSize} > sideThickness ${d.sideThickness} leaves columns between the side band and the fill unpainted`);
  }

  // ── Checkboxes and radios: id = -9504 + 12·kind + 3·value + tier ──
  const checkables = [];
  for (let kind = 0; kind < 2; kind++) for (let value = 0; value < 3; value++) for (let tier = 0; tier < 3; tier++) {
    checkables.push(-9504 + 12 * kind + 3 * value + tier);
  }
  const shipped = checkables.filter((id) => find('cicn', id));
  if (shipped.length && shipped.length < checkables.length) {
    warnings.push(`checkables: ${checkables.length - shipped.length} of ${checkables.length} checkbox/radio cicns are missing (${checkables.filter((id) => !find('cicn', id)).join(', ')})`);
  }

  // What classic Kaleidoscope will show beyond the windows (not warnings:
  // plenty of corpus schemes skip these).
  const has = (type, id) => !!find(type, id);
  const yes = (b) => (b ? 'yes' : 'no (system default)');
  // Classic reads utility windows' pressed widgets from -14298, not -14330 (R24,
  // WD11 altWidgets); the web never does.
  const utilityWidgets = resources.some((r) => r.type === 'wnd#' && /utility/.test(known.get(r.id) ?? '')
    && decodeWnd(r.data).rectangles.some((x) => x.part >= 1 && x.part <= 3 && x.rect.right > x.rect.left));
  const utilityStrip = utilityWidgets ? `; pressed utility widgets (cicn -14298) ${has('cicn', -14298) ? 'yes' : 'no (classic reads utility windows\' pressed art from it)'}` : '';
  // The control panel's "Use This Scheme's" options and buttons, and what
  // enables each (the panel's own help, TEXT 1005 "Using the Control Panel";
  // docs/authoring-a-scheme.md §7.2). Finder Colors stays greyed on System 7
  // whatever the scheme ships.
  const finderColours = [-9552, -9551, -9550, -9549, -9548].every((id) => has('cicn', id));
  const finderIcons = ['ICN#', 'icl8', 'ics#', 'ics8', 'icns'].some((t) => resources.some((r) => r.type === t && r.id >= -4000 && r.id <= -3700));
  const colr = find('Colr', 129);
  const accent = !!colr && colr.data.length > 3 && colr.data[3] !== 0;
  const sounds = [has('snd ', -14336), has('snd ', -14335)];
  summary.push(`classic extras: desktop pattern (ppat 17) ${yes(has('ppat', 17))}; picker icon (ICN# -16455) ${yes(has('ICN#', -16455))}; menus (cicn -12240) ${yes(has('cicn', -12240))}${utilityStrip}; ` +
    `about box (DLOG -14320) ${yes(has('DLOG', -14320))}; panel strings (STR# -14320) ${yes(has('STR#', -14320))}; arrow cursor (crsr 0) ${yes(has('crsr', 0))}; ` +
    `WindowShade sounds (snd -14336/-14335) ${sounds.every(Boolean) ? 'yes' : sounds.some(Boolean) ? 'only one of the pair' : 'no (system default)'}; ` +
    `Finder colours (cicn -9552…-9548) ${finderColours ? 'yes (Mac OS 8 only)' : 'no (system default)'}; Finder icons ${yes(finderIcons)}; accent colours (Colr 129 flag) ${accent ? 'yes' : 'no'}`);

  // Past the limit, classic redraws a window several times slower, so the
  // largest frame is worth seeing on every build (authoring guide §4.8). Only
  // the pixel area counts: transparent rows cost the same as drawn ones, and
  // storing fewer bits a pixel does not help.
  const frames = resources.filter((r) => r.type === 'wnd#')
    .flatMap((w) => [w.id, w.id + 1].map((id) => ({ w, image: find('cicn', id), pmap: cicn(id)?.pmap })))
    .filter((f) => f.image && f.pmap)
    .sort((x, y) => drawnBytes(y.pmap) - drawnBytes(x.pmap));
  const [largest] = frames, count = (n) => n.toLocaleString('en-US');
  if (largest) {
    summary.push(`largest frame image: ${known.get(largest.w.id) ?? largest.w.name ?? largest.w.id}, ${largest.pmap.width}x${largest.pmap.height} ` +
      `covers ${count(drawnBytes(largest.pmap))} of ${count(FRAME_BYTES_LIMIT)} bytes`);
  }
  for (const f of frames.filter((f) => drawnBytes(f.pmap) > FRAME_BYTES_LIMIT)) {
    warnings.push(`frame image cicn ${f.image.id} is ${f.pmap.width}x${f.pmap.height}, ${count(drawnBytes(f.pmap))} bytes at 8 bits a pixel; ` +
      `past ${count(FRAME_BYTES_LIMIT)} classic Kaleidoscope redraws windows several times slower. Drop rows or columns (docs/authoring-a-scheme.md §4.8)`);
  }

  // The about box must hang together: the DLOG names its DITL, and a DITL icon
  // or picture item names a cicn/ICON or PICT the scheme ships (the Dialog
  // Manager draws nothing for a missing one).
  const dlog = find('DLOG', -14320);
  if (dlog && dlog.data.length >= 20) {
    const ditlId = (dlog.data[18] << 24 >> 16) | dlog.data[19];
    const ditl = find('DITL', ditlId);
    if (!ditl) warnings.push(`DLOG -14320 (the about box) names DITL ${ditlId}, which the scheme doesn't ship`);
    else {
      const d = ditl.data;
      for (let i = 0, o = 2, n = ((d[0] << 8) | d[1]) + 1; i < n && o + 14 <= d.length; i++) {
        const type = d[o + 12] & 0x7f, len = d[o + 13];
        if ((type === 32 || type === 64) && len === 2) {
          const id = (d[o + 14] << 24 >> 16) | d[o + 15];
          const ok = type === 32 ? has('cicn', id) || has('ICON', id) : has('PICT', id);
          if (!ok) warnings.push(`DITL ${ditlId} item ${i + 1}: its ${type === 32 ? 'icon (cicn/ICON)' : 'picture (PICT)'} ${id} isn't in the scheme`);
        }
        o += 14 + len + (len & 1);
      }
    }
  }

  if (theme) {
    const types = Object.keys(theme.windowTypes ?? {});
    summary.unshift(`chrome elements: ${Object.keys(theme.chromeElements ?? {}).length}`);
    summary.unshift(`window types: ${types.length ? types.join(', ') : 'none'}`);
  }
  return { errors, warnings, summary };
}

/**
 * A button face's cinf points at pixels of its cicn and says how big the
 * fixed corners are. Points outside the image read garbage; corners bigger
 * than half the face overlap each other. (No corpus face does either.)
 */
function checkFaceCinf(label, d, c, warnings) {
  const { width: W, height: H } = c.pmap;
  for (const key of ['bgPixel', 'textPixel', 'embossPixel']) {
    const { x, y } = d[key];
    if (x < 0 || y < 0 || x >= W || y >= H) warnings.push(`${label}: ${key} (${x}, ${y}) is outside the ${W}x${H} image`);
  }
  if (2 * d.cornerSize > Math.min(W, H)) warnings.push(`${label}: cornerSize ${d.cornerSize} is more than half the ${W}x${H} image, so the corners overlap`);
}

function lastRect(wnd, part) {
  const all = wnd.rectangles.filter((x) => x.part === part);
  return all.length ? all[all.length - 1].rect : undefined;
}

/** On-screen colour at a pixel, ignoring the mask (as the engine does). */
function hexAt(c, x, y) {
  if (!c || x < 0 || y < 0 || x >= c.pmap.width || y >= c.pmap.height) return 'out of bounds';
  const index = c.indices[y * c.pmap.width + x];
  const e = c.colorTable.entries.find((en) => en.value === index) ?? c.colorTable.entries[index];
  if (!e) return 'missing palette entry';
  return '#' + [e.r, e.g, e.b].map((v) => macChannelToSrgb(v >> 8).toString(16).padStart(2, '0')).join('');
}

/** Opaque pixels in an edge band that fall outside [first, last) along the edge. */
function countOpaque(c, band, first, last) {
  let n = 0;
  const W = c.mask.width, H = c.mask.height;
  const on = (x, y) => x >= 0 && y >= 0 && x < W && y < H && c.maskAlpha[y * W + x] > 0;
  if (band.along === 'x') {
    for (let y = band.rows[0]; y < band.rows[1]; y++) for (let x = 0; x < W; x++) if ((x < first || x >= last) && on(x, y)) n++;
  } else {
    for (let x = band.cols[0]; x < band.cols[1]; x++) for (let y = band.span[0]; y < band.span[1]; y++) if ((y < first || y >= last) && on(x, y)) n++;
  }
  return n;
}

/** Turn a side recipe into cells. The leading/trailing corners have part null. */
export function cellsOf(side) {
  if (!side.length) return [];
  const cells = [{ start: 0, end: side[0].border, part: null }];
  for (let i = 1; i < side.length; i++) cells.push({ start: side[i - 1].border, end: side[i].border, part: side[i].part });
  cells.push({ start: side[side.length - 1].border, end: Infinity, part: null });
  return cells;
}

/**
 * Title text against the title bar, per titled window and state, from the
 * colours the engine uses: the text colour is the swatch pixel at
 * (content.left, content.top) (popup windows: row content.bottom − 1), the
 * bar colour is the most common opaque colour of the same frame in the rows
 * the glyphs cover: the title rect (part 4) from 12px above its bottom to the
 * baseline, 4px above it (window-widgets TX8). Ratios are WCAG, on the on-screen (gamma-corrected) colours.
 * @returns {Array<{ window: string, state: 'active'|'inactive', text: string, bar: string, ratio: number }>}
 */
export function titleContrast(resources) {
  const known = new Map(WINDOW_TYPE_IDENTITIES.map((w) => [w.id, w.canonicalSlug]));
  const find = (type, id) => resources.find((r) => r.type === type && r.id === id);
  const out = [];
  for (const r of resources.filter((x) => x.type === 'wnd#')) {
    let wnd;
    try { wnd = decodeWnd(r.data); } catch { continue; }
    const content = lastRect(wnd, 0), title = lastRect(wnd, 4);
    if (!content || !title || title.right <= title.left || title.bottom <= title.top) continue;
    const slug = known.get(r.id) ?? String(r.id);
    const frames = { inactive: find('cicn', r.id), active: find('cicn', r.id + 1) ?? find('cicn', r.id) };
    for (const [state, res] of Object.entries(frames)) {
      if (!res) continue;
      let c;
      try { c = readCicnIndexed(res.data); } catch { continue; }
      if (!c) continue;
      const { text, bar, ratio } = titleSample(wnd, slug, c);
      if (bar) out.push({ window: slug, state, text, bar, ratio });
    }
  }
  return out;
}

/** Title text colour, bar colour and their contrast for one frame (see titleContrast). */
function titleSample(wnd, slug, c) {
  const content = lastRect(wnd, 0), title = lastRect(wnd, 4);
  const row = /popup/.test(slug ?? '') ? content.bottom - 1 : content.top;
  const text = hexAt(c, content.left, row);
  if (!title || title.right <= title.left || title.bottom <= title.top || !text.startsWith('#')) return { text, bar: null, ratio: null };
  const glyphRows = { ...title, top: Math.max(title.top, title.bottom - 12), bottom: title.bottom - 4 };
  const bar = modeColour(c, glyphRows.bottom > glyphRows.top ? glyphRows : title);
  return { text, bar, ratio: bar ? round2(contrastRatio(text, bar)) : null };
}

const round2 = (x) => Math.round(x * 100) / 100;

/** Most common opaque on-screen colour inside a rect of a cicn. */
function modeColour(c, rect) {
  const W = c.pmap.width, H = c.pmap.height, counts = new Map();
  for (let y = Math.max(0, rect.top); y < Math.min(H, rect.bottom); y++) {
    for (let x = Math.max(0, rect.left); x < Math.min(W, rect.right); x++) {
      if (x < c.mask.width && y < c.mask.height && !c.maskAlpha[y * c.mask.width + x]) continue;
      const hex = hexAt(c, x, y);
      if (hex.startsWith('#')) counts.set(hex, (counts.get(hex) ?? 0) + 1);
    }
  }
  let best = null, n = 0;
  for (const [hex, k] of counts) if (k > n) { best = hex; n = k; }
  return best;
}
