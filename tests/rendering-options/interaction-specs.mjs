// The interaction contract suite (#598, release tier): the specs where browser
// engines genuinely differ on pointer capture, sub-pixel pointer coordinates and
// focus. Chromium runs them in the bounded shards on every PR (pr-tier.mjs decides
// which built twins and report-only specs wait for the release tier). The release
// gate (release-gate.yml) requires that the extended matrix listed and ran each
// spec in this list in Firefox and WebKit at DPR 1, except the report-only timing
// trials that Firefox runs weekly (requiredInteractionSpecs). The PR tier is
// Chromium-only.
// `npm run test:rendering:interaction` (SCRIPTOSCOPE_RENDERING_SUITE=interaction)
// runs just this list in Firefox and WebKit locally.
//
// This is the single list. The config, the npm script and the release gate's
// per-spec execution check all read it.
import { extendedIgnoredSpecs } from './pr-tier.mjs';

export const INTERACTION_SPECS = Object.freeze([
  // Title-bar drag: pointer capture, pointercancel, sub-half-pixel jitter (#561, #563).
  'window-pointer-drag.spec.mjs',
  // Grow box: zero-delta and sub-pixel presses are no resize (#552).
  'growbox-zero-delta.spec.mjs',
  // Grow-box hit zone vs the scrollbar's drawn end arrow, from element rects (#524).
  'growbox-zone.spec.mjs',
  // In-flow hosts, real-pointer drag handoff to absolute, placeholder (#536).
  'posture-b.spec.mjs',
  // Promote measurement and pointer tracking under transformed ancestors (#519).
  'transformed-ancestors.spec.mjs',
  // Frame pass-through (#597, hit-regions §9.8 HPT1–HPT38): clip-path hit testing,
  // real and synthetic pointer types, focus rings, outside-press deactivation.
  'frame-pass-through.spec.mjs',
  'frame-pass-through-recompute.spec.mjs',
  'frame-pass-through-deactivation.spec.mjs',
  'frame-pass-through-layers.spec.mjs',
  // HPT36 is gated in WebKit (every extended run) and report-only in Chromium and
  // Firefox (weekly extended run).
  'frame-pass-through-perf.spec.mjs',
  // #621 overlapping capture lifetimes and manager disposal.
  'frame-pass-through-lifecycle.spec.mjs',
  'frame-pass-through-cache.spec.mjs',
  // #621 listener cost is report-only where a real comparison exists.
  'frame-pass-through-wheel-cost.spec.mjs',
  // #631 native first/continued wheel ownership, lifetime and child-target coordinates.
  'frame-native-wheel-acceptance.spec.mjs',
  // #631 retained scrollbar placement must update native owners before asynchronous paint.
  'scrollbar-target-placement.spec.mjs',
  // Inactive-window input (#614, inactive-window-input.md §8 IPT1–IPT14): the first pointer
  // press on an inactive window's widget or grow box only activates (real mouse, synthetic pen
  // and touch, per-frame pressed-art sampling); Shift+wheel axis mapping with cancelable events.
  'inactive-window-input.spec.mjs',
  'inactive-window-wheel.spec.mjs',
  // Deterministic content Tab stops and gesture/add failure lifetime (#619, #628).
  'window-input-policy.spec.mjs',
  // Shaded window selection (#711): content hidden by a built-in shaded frame takes no focus or Tab stop.
  'shaded-window-selection.spec.mjs',
]);

/** The specs one engine's extended reports must contain. */
export const requiredInteractionSpecs = (browser, reportOnly) => {
  const ignored = extendedIgnoredSpecs(browser, reportOnly);
  return INTERACTION_SPECS.filter(name => !ignored.includes(name));
};

// Not in this list: scrollbar-parts.spec.mjs (#567) is green in Firefox and
// WebKit but its hold-to-repeat cases cost about 4.7 min per engine, more than
// the five specs above together save by staying narrow. It runs in every engine
// in the extended matrix (release tier).
