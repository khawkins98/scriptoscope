import { encodeRasterPng } from './encodeRasterPng.js';
import { snapshotCicnTransfer, bindCicnTransfer } from './cicn-transfer-results.js';
// Runtime Kaleidoscope scheme loader — the BROWSER shell over the portable
// conversion core (convert.js). A single in-browser call instead of the Node
// build pipeline: decode a dropped .ksc/.rsrc resource fork → a render-ready,
// in-memory LoadedTheme (the same theme.json the CLIs write, plus OffscreenCanvas
// blob-URL assets + the glyph map), with no build step and no macOS toolchain.
//
// Layering: convert.js does the PURE conversion (fork → theme + RGBA assets); THIS
// file is the browser I/O shell (RGBA → blob-URL via OffscreenCanvas) + the glue that
// produces the runtime's LoadedTheme contract. The Node CLIs (extract-*.mjs) are the
// parallel Node shell. See docs/superpowers/specs/2026-05-27-browser-conversion-design.md.

import { assertCinfEnvironment, bindCinfEnvironment, finalizeCinfTheme, finalizeCinfResourceOwner } from './cinf-environment.js';
import { beginLoadProvenance } from './loadProvenance.js';
import { createRasterAssetOwner, bindRasterOwner, bindRasterLifetime } from './rasterAssets.js';
import { convertScheme, convertChrome, convertIcons, joinConversion } from './convert.js';
import { parseResourceFork } from './resource-fork.js';
import { displayRealizer } from './display-profile.js';
import { unwrapContainerOrWasmPayload, detectContainer } from './containers.js';
import { buildResourceRoles, parseCicnFilename, parsePpatFilename } from './classifyResources.js';

/**
 * @typedef {object} LoadOptions
 * @property {object}  [meta]   name/author/origin merged into the theme (the binary
 *   scheme doesn't carry these).
 * @property {string}  [source] source label for the manifest (default 'resource-fork').
 * @property {boolean} [encodeAssets] encode RGBA → blob-URL assets (default: true in a
 *   browser w/ OffscreenCanvas). When false, returns the raw RGBA assets instead — for
 *   Node tests or a caller doing its own encoding.
 * @property {boolean} [provenance] Opt-in immutable decoder-input byte evidence.
 * @property {object} [sliderLayoutEnvironment] Prepared authoritative cinf-only environment for standalone group2 sliders.
 * @property {object} [cinfEnvironment] Prepared explicit standalone push/bevel body cinf environment.
 * @property {(rgba: Uint8Array, w: number, h: number, path: string) => (string|Promise<string>)} [assetUrlFactory]
 *   Custom RGBA→URL encoder. Default: OffscreenCanvas PNG blob URL (browser only).
 * @property {boolean} [yieldBetweenStages] Opt-in (any truthy value): end the current task
 *   after the StuffIt unwrap, between chrome and icon conversion, and after conversion, so
 *   one decode is several shorter tasks. Same result; it settles later. Needs
 *   MessageChannel. Absent or falsy: timing is unchanged.
 */

// A task boundary for `yieldBetweenStages`: one MessageChannel message, in every engine.
// It queues as an ordinary task, so it does not inherit the calling task's priority or
// abort signal as scheduler.yield() does, and is not clamped or throttled like a timer.
function nextTask() {
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => { port1.close(); resolve(); };
    port2.postMessage(0);
  });
}

/**
 * Decode a Kaleidoscope scheme resource fork into a render-ready in-memory theme.
 *
 * @param {Uint8Array|ArrayBuffer|Blob|string} input  a raw resource fork OR a Mac
 *   transfer container (MacBinary `.bin`, AppleSingle/Double, BinHex `.hqx`) — as
 *   bytes, an ArrayBuffer, a dropped Blob/File, or a URL to fetch. The container is
 *   unwrapped to its resource fork automatically; `.sit` lazily uses the WASM decoder.
 * @param {LoadOptions} [options]
 * @returns {Promise<object>} encodeAssets ⇒ a LoadedTheme `{ manifest, baseUrl:'', glyphs? }`
 *   whose asset refs are blob: URLs (assetUrl passes them through); otherwise the raw
 *   `{ manifest, assets, iconIndex }`.
 */
async function decodeScheme(input, options) {
  const displayProfile = options.displayProfile;
  const cicnTransfer = snapshotCicnTransfer(options.cicnTransfer, displayProfile);
  const cinfEnvironment = options.cinfEnvironment;
  assertCinfEnvironment(cinfEnvironment);
  const sliderLayoutEnvironment = options.sliderLayoutEnvironment;
  assertCinfEnvironment(sliderLayoutEnvironment);
  displayRealizer(displayProfile);
  const yields = !!options.yieldBetweenStages;
  if (yields && typeof MessageChannel !== 'function') {
    throw new Error('loadKaleidoscopeScheme: yieldBetweenStages needs MessageChannel, which this environment does not provide.');
  }
  // The caller's code runs at each boundary, so a yielding load takes what its later
  // stages use now. Otherwise these are read where they always were, from `options`.
  const copy = list => Array.isArray(list) ? list.slice() : list;
  const held = !yields ? options : { meta: options.meta, source: options.source, iconBlitCicnIds: copy(options.iconBlitCicnIds),
    unmaskedIconIds: copy(options.unmaskedIconIds), engineCinfIds: copy(options.engineCinfIds) };
  // Snapshot caller-owned byte inputs synchronously, before any await. Every
  // digest and decoder receives this same private snapshot when opted in.
  // Yielding opts in too: the caller's code runs between the stages.
  if ((options.provenance || cinfEnvironment || sliderLayoutEnvironment || cicnTransfer || yields) && input instanceof Uint8Array) input = new Uint8Array(input);
  else if ((options.provenance || cinfEnvironment || sliderLayoutEnvironment || cicnTransfer || yields) && input && typeof input.byteLength === 'number' && !ArrayBuffer.isView(input)) {
    input = new Uint8Array(new Uint8Array(input));
  }
  const bytes = await toUint8Array(input);
  if (!bytes || bytes.length === 0) {
    throw new Error('loadKaleidoscopeScheme: empty input (0 bytes) — not a theme file.');
  }
  // Unwrap a Mac transfer container down to the raw resource fork. StuffIt (.sit) needs the
  // munbox WASM decoder, lazily imported here so the conversion core stays WASM-free until a
  // .sit is actually dropped; the toolchain-free formats (MacBinary / AppleSingle·Double /
  // BinHex) and a raw fork go through the pure-JS containers.js. See tools/sit-wasm.
  const container = detectContainer(bytes);
  const evidence = options.provenance ? await beginLoadProvenance(bytes, container) : null;
  let fork, selection;
  const unwrapped = unwrapContainerOrWasmPayload(bytes, container);
  if (unwrapped.wasmBytes) {
    const { stuffItResourceForkWithSelection } = await import('../sit-wasm/index.mjs');
    ({ bytes: fork, selection } = await stuffItResourceForkWithSelection(unwrapped.wasmBytes));
    if (yields) await nextTask();
  } else {
    fork = unwrapped.fork;
    selection = { policy: container === 'raw' ? 'raw-resource-fork' : 'unverified-container-unwrapping',
      entryIndex: null, entryName: null, forkType: container === 'raw' ? 1 : null, fileType: null, creator: null };
  }
  if (cicnTransfer) fork = new Uint8Array(fork);
  if (evidence) await evidence.selectedFork(fork, selection);
  const cinfBinding = await bindCinfEnvironment(cinfEnvironment, fork);
  const sliderLayoutBinding = await bindCinfEnvironment(sliderLayoutEnvironment, fork);
  const cicnTransferBinding = await bindCicnTransfer(cicnTransfer, fork);
  let converted;
  try {
    const convertOptions = {
      meta: held.meta, source: held.source ?? 'resource-fork', displayProfile, cinfBinding, cicnTransferBinding,
      ...(held.iconBlitCicnIds ? { iconBlitCicnIds: held.iconBlitCicnIds } : {}),
      ...(held.unmaskedIconIds ? { unmaskedIconIds: held.unmaskedIconIds } : {}),
      ...(held.engineCinfIds ? { engineCinfIds: held.engineCinfIds } : {}),
      ...(evidence ? { resourceObserver: evidence.observer } : {}),
    };
    if (yields) {
      // convertScheme's two halves, each in its own task, sharing one fork parse.
      const parsedEntries = parseResourceFork(fork);
      const chrome = convertChrome(fork, { ...convertOptions, parsedEntries });
      await nextTask();
      converted = joinConversion(chrome, convertIcons(fork, { displayProfile, unmaskedIconIds: convertOptions.unmaskedIconIds, parsedEntries }));
      await nextTask();
    } else converted = convertScheme(fork, convertOptions);
  } catch (error) {
    // Preserve the primary conversion error and settle every pending digest.
    if (evidence) await evidence.settle();
    throw error;
  }
  // Complete or reject all hashing before any encoder can allocate asset URLs.
  const byteProvenance = evidence ? await evidence.finish() : undefined;
  return { converted, byteProvenance, sliderLayoutBinding };
}

/**
 * Start loading the lazy StuffIt decoder (module and WASM) while a `.sit` is still
 * downloading. Best effort and silent: decodeScheme's own import remains the only
 * place a decoder failure is reported. Callers must not use this for inputs that
 * are not StuffIt archives; those never request the decoder.
 *
 * The decoder has no separate warm-up entry, so its first WASM instantiation is
 * reached through its documented pass-through of a non-archive input: zero bytes
 * decode to a single empty fork, which is discarded. The decoder may replace that
 * instance later (after a crash, or when its memory passes a limit); a
 * replacement is loaded by the decode that needs it, not by this function.
 *
 * When that first instantiation fails, the Emscripten runtime logs the failure
 * with console.error and the decoder keeps the failed instantiation for the
 * page's lifetime, as it does without warming. Warming only moves that earlier:
 * to the request for a named `.sit` instead of the first decode.
 */
export function prewarmStuffItDecoder() {
  import('../sit-wasm/index.mjs').then(decoder => decoder.decodeArchive(new Uint8Array(0))).catch(() => {});
}

export async function loadKaleidoscopeScheme(input, options = {}) {
  const { converted, byteProvenance, sliderLayoutBinding } = await decodeScheme(input, options);
  const { theme, assets, ...catalog } = converted;
  const canEncode = typeof OffscreenCanvas !== 'undefined'
    || (typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined');
  const encodeAssets = options.encodeAssets ?? canEncode;
  if (!encodeAssets) {
    finalizeCinfTheme(theme);
    finalizeCinfResourceOwner(theme, sliderLayoutBinding, 'sliderLayoutEnvironment');
    const { iconIndex, iconMaskResources, iconMaskPlanes, iconColorResources, cicnResources, ppatResources, colorTables } = catalog;
    return { manifest: theme, assets, iconIndex, iconMaskResources, iconMaskPlanes, iconColorResources, cicnResources, ppatResources, colorTables, ...(byteProvenance ? { byteProvenance } : {}) };
  }

  const owner = makeOwner(assets, options);
  try {
    const result = assembleTheme(converted, await owner.imageUrls(), sliderLayoutBinding, byteProvenance, options, owner);
    owner.releasePixels();
    bindRasterLifetime(owner.dispose, owner);
    return result;
  } catch (error) { owner.dispose(); throw error; }
}

/** Render-focused contract: resource references and pixels, with lazy image exports. */
export async function loadOwnedKaleidoscopeScheme(input, options = {}) {
  const { converted, byteProvenance, sliderLayoutBinding } = await decodeScheme(input, options);
  const owner = makeOwner(converted.assets, options);
  const source = assembleTheme(converted, undefined, sliderLayoutBinding, byteProvenance, options, owner);
  delete source.baseUrl;
  delete source.dispose;
  bindRasterOwner(source, owner);
  return { kind: 'owned-theme', origin: '', source, imageUrl: owner.imageUrl, dispose: owner.dispose };
}

function makeOwner(assets, options) {
  const custom = options.assetUrlFactory;
  return createRasterAssetOwner(assets, custom ?? defaultAssetUrlFactory, !!custom);
}

function assembleTheme(converted, urlByPath, sliderLayoutBinding, byteProvenance, options, owner) {
  const { theme, assets, iconIndex, iconMaskResources, iconMaskPlanes, iconColorResources, cicnResources, ppatResources, colorTables } = converted;
  try {
    if (urlByPath) rewriteAssetRefs(theme, urlByPath);
    finalizeCinfTheme(theme);
    finalizeCinfResourceOwner(theme, sliderLayoutBinding, 'sliderLayoutEnvironment');
    const glyphs = buildGlyphMap(iconIndex, urlByPath);
    const inspector = Object.assign(
      buildInspector(theme, assets, iconIndex, urlByPath, options.meta?.name),
      { iconMaskResources, iconMaskPlanes, iconColorResources, cicnResources, ppatResources, colorTables },
    );
    return {
      manifest: theme, baseUrl: '', inspector, dispose: owner.dispose,
      ...(byteProvenance ? { byteProvenance } : {}),
      ...(Object.keys(glyphs).length ? { glyphs } : {}),
    };
  } catch (error) {
    owner.dispose();
    throw error;
  }
}

/** Build the inspector catalog from the decode output. Mirrors the on-disk JSON
 *  shape: { iconIndex, cicns, ppats, resourceRoles }. URLs (vs filesystem paths)
 *  are baked in so the panel code can render directly. */
function buildInspector(manifest, assets, iconIndex, urlByPath, slugHint) {
  // Reverse: bundle-path → URL, so the inspector can hand each row a ready URL.
  // The cicn/ppat lists come from the assets[] array (the same source that gave
  // us urlByPath). Icon list comes from convertScheme's iconIndex.
  const cicns = [];
  const ppats = [];
  for (const a of assets) {
    // Asset paths: 'cicns/cicn-n10239-…png', 'ppats/ppat-…png', 'icons/…png'.
    if (a.path.startsWith('cicns/')) {
      const file = a.path.slice('cicns/'.length);
      const parsed = parseCicnFilename(file);
      cicns.push({ ...parsed, url: urlByPath ? urlByPath.get(a.path) : a.path });
    } else if (a.path.startsWith('ppats/')) {
      const file = a.path.slice('ppats/'.length);
      const parsed = parsePpatFilename(file);
      ppats.push({ ...parsed, url: urlByPath ? urlByPath.get(a.path) : a.path });
    }
  }
  // Icon entries get a URL too (panel rendering happens off `i.url`, not a path).
  const enrichedIcons = iconIndex.map((e) => ({
    ...e,
    url: urlByPath ? urlByPath.get(`icons/${e.file}`) : `icons/${e.file}`,
    ...(e.unmaskedFile ? { unmaskedUrl: urlByPath ? urlByPath.get(`icons/${e.unmaskedFile}`) : `icons/${e.unmaskedFile}` } : {}),
  }));

  const themeSlug = (slugHint || manifest?.name || 'theme').toString();
  const cicnsSnap = cicns.slice();
  const ppatsSnap = ppats.slice();
  const iconsSnap = iconIndex.slice();

  return {
    iconIndex: enrichedIcons,
    cicns,
    ppats,
    get resourceRoles() {
      const value = buildResourceRoles(themeSlug, cicnsSnap, ppatsSnap, iconsSnap);
      Object.defineProperty(this, 'resourceRoles', { value, writable: true, enumerable: true, configurable: true });
      return value;
    },
    set resourceRoles(value) {
      Object.defineProperty(this, 'resourceRoles', { value, writable: true, enumerable: true, configurable: true });
    },
  };
}

/** Recursively replace any string value that is a known asset bundle-path with its URL. */
function rewriteAssetRefs(node, urlByPath) {
  if (Array.isArray(node)) { for (const v of node) rewriteAssetRefs(v, urlByPath); return; }
  if (node && typeof node === 'object') {
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (k === 'cicnTransfer' || k === 'displayProfile' || k === 'bodyCinf' || k === 'cinfEnvironment' || k === 'sliderLayoutEnvironment') continue; // immutable condition/evidence data, never asset references
      // Stable derivation identity is not an asset URL. Replace this immutable
      // scalar link as a unit; never recursively rewrite its derivedPath.
      if ((k === 'sampledBandAsset' || k === 'cicnBody') && v && typeof v === 'object') {
        node[k] = Object.freeze({ ...v, ...(v.asset ? { asset: urlByPath.get(v.asset) ?? v.asset } : {}) });
        continue;
      }
      if (typeof v === 'string') { if (urlByPath.has(v)) node[k] = urlByPath.get(v); }
      else if (v && typeof v === 'object') rewriteAssetRefs(v, urlByPath);
    }
  }
}

/** id → glyph URL, highest depth per id (mirrors src/loadTheme.loadGlyphMap). */
function buildGlyphMap(iconIndex, urlByPath) {
  const glyphs = {};
  const depthAt = {};
  for (const e of iconIndex) {
    if (e.size !== 16 && e.type !== 'ics4' && e.type !== 'ics8') continue;
    const id = String(e.id);
    const d = e.depth ?? (e.type === 'ics8' ? 8 : 4);
    if (d > (depthAt[id] ?? 0)) { glyphs[id] = urlByPath ? urlByPath.get(`icons/${e.file}`) : `icons/${e.file}`; depthAt[id] = d; }
  }
  return glyphs;
}

async function toUint8Array(input) {
  if (input instanceof Uint8Array) return input;
  if (input && typeof input === 'object' && typeof input.byteLength === 'number' && !ArrayBuffer.isView(input)) {
    return new Uint8Array(input);
  }
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    return new Uint8Array(await input.arrayBuffer());
  }
  if (typeof input === 'string') {
    const res = await fetch(input);
    if (!res.ok) throw new Error(`loadKaleidoscopeScheme: failed to fetch ${input} (${res.status} ${res.statusText})`);
    return new Uint8Array(await res.arrayBuffer());
  }
  throw new Error(`loadKaleidoscopeScheme: unsupported input type ${typeof input}`);
}

/** Browser PNG URL adapter; portable callers provide assetUrlFactory. */
async function defaultAssetUrlFactory(rgba, width, height) {
  const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(width, height)
    : typeof document !== 'undefined' && typeof HTMLCanvasElement !== 'undefined' ? document.createElement('canvas') : null;
  if (!canvas) throw new Error('defaultAssetUrlFactory: no canvas API available (need OffscreenCanvas or document.createElement) — pass assetUrlFactory or encodeAssets:false');
  return URL.createObjectURL(await encodeRasterPng(canvas, rgba, width, height));
}
