// Public entry for the in-browser .sit/.rsrc decoder: the conversion core's
// loadKaleidoscopeScheme with the engine's loader inputs on by default, so a
// dropped or fetched archive answers the engine's cinf requests from raw bytes
// (slider G1/CF1) and carries the icon-blit metadata (depth and opaque
// companion) for the cicns the engine draws with the icon blit, the same as
// loadTheme. The conversion module itself stays default-off, so lint and local
// bakes are unchanged. An explicit `engineCinfIds`, `iconBlitCicnIds` or `unmaskedIconIds`
// (including []) overrides the default; `opaqueCicnIds` adds to whichever
// icon-blit list applies and never reaches the core.
import {
  loadKaleidoscopeScheme as loadKaleidoscopeSchemeCore, type LoadKaleidoscopeSchemeOptions,
  loadOwnedKaleidoscopeScheme as loadOwnedCore,
} from '../tools/theme-loader/loadKaleidoscopeScheme.js';
import type { LoadedTheme } from './types.js';
import type { OwnedTheme } from './ownedTheme.js';
import { engineCinfIds, engineIconBlitCicnIds, engineCheckableIconIds } from './engine/resources/ids.js';

const ENGINE_CINF_IDS = engineCinfIds();
const CHECKABLE_ICON_IDS = engineCheckableIconIds();
const ICON_BLIT_CICN_IDS = engineIconBlitCicnIds();

/** Options of the public archive loaders: the conversion core's, plus `opaqueCicnIds`. */
export interface KaleidoscopeSchemeLoadOptions extends LoadKaleidoscopeSchemeOptions {
  /** Signed cicn IDs to prepare with an opaque companion, in addition to `iconBlitCicnIds`
   *  (or the engine defaults when that is absent). Copied when the load is called. */
  opaqueCicnIds?: readonly number[];
}

/** The core's options for one load: engine defaults, caller overrides, then added opaque IDs. */
function coreOptions(input: KaleidoscopeSchemeLoadOptions | null): LoadKaleidoscopeSchemeOptions {
  const { opaqueCicnIds, ...options } = input ?? {};
  const added = [...opaqueCicnIds ?? []];
  const core: LoadKaleidoscopeSchemeOptions = { iconBlitCicnIds: ICON_BLIT_CICN_IDS, unmaskedIconIds: CHECKABLE_ICON_IDS, engineCinfIds: ENGINE_CINF_IDS, ...options };
  // An explicit `iconBlitCicnIds: undefined` replaced the defaults above: the core prepares none.
  if (added.length) core.iconBlitCicnIds = [...new Set([...core.iconBlitCicnIds ?? [], ...added])];
  return core;
}

export function loadKaleidoscopeScheme(
  input: Uint8Array | ArrayBuffer | Blob | string,
  options: KaleidoscopeSchemeLoadOptions = {},
): Promise<LoadedTheme> {
  return loadKaleidoscopeSchemeCore(input, coreOptions(options));
}

export function loadOwnedKaleidoscopeScheme(
  input: Uint8Array | ArrayBuffer | Blob | string,
  options: Omit<KaleidoscopeSchemeLoadOptions, 'encodeAssets'> = {},
): Promise<OwnedTheme> {
  return loadOwnedCore(input, coreOptions(options));
}
