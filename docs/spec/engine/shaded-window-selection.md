# Shaded window selection

Modern browser API policy for #711. It decides which window type `renderWindow`
draws when a caller asks for a shaded window. It introduces no historical
rendering rule. It applies from 0.13.0.

## Rule

`collapsed: true` asks for the shaded form of a window. The caller names the
expanded type, and `renderWindow` finds the shaded one. The result is the
frame `WindowManager` already draws for the same request.

Up to 0.12.0 only the manager did this. A direct caller that passed the flag
alone got the expanded type's artwork around an empty body. In most schemes that
frame was the wrong size.

## Selection

Apply the rows in order. "Expanded selection" means the existing owner and
type selection for the requested type and state, including aliases, fallback
and the base chain
([window type selection](../compositor-spec.md#window-type-selection-before-composition)).
A type is usable only if it has artwork for the requested state or active artwork.
So SV3 applies to an active request when the expanded type has only inactive
artwork, even if a shaded type is usable.

| # | Condition | Result |
| --- | --- | --- |
| SV1 | `collapsed` is absent or false | No change. A `collapsed-*` type or state passed without the flag keeps its current meaning. |
| SV2 | The expanded selection **renders** `popup-window`, or finds no usable type for a request whose canonical name is `popup-window` | Ignore the flag ([PM2](window-widgets.md)). This includes other requests that fall back to a popup, even when a shaded variant of the requested type exists. |
| SV3 | The expanded selection finds no usable type for any other request | Draw the CSS fallback as today, with zero height. |
| SV4 | The requested type is already shaded | Use it as given. Do not look for another variant. A type is already shaded when its canonical name starts with `collapsed`, so raw keys such as `wnd--14332` count. |
| SV5 | The selected owner has a usable shaded variant | Draw that variant with the flag still set. |
| SV6 | The selected owner has none | Draw the expanded type with the flag set, as today. |

SV5 uses the manager's existing discovery without changing it. Look only in
the owner chosen by the expanded selection, so a child scheme never borrows
shaded artwork from its base while drawing its own expanded frame. Pass the
requested type, not the fallback type that rendered. Keep the search order:
exact custom names first, then known equivalent names, then the existing name
match. A variant is usable only if it has artwork for the requested state or
active artwork.

Discovery returns a name. Resolve that name from the requested theme like any
other type. If a child scheme supplies it instead of the owner that was
searched, draw the child's, as the manager does.

If the name renders a popup, `renderWindow` ignores the flag, as in SV2. Managed
windows do not handle this rare case yet: they hide the popup's content.

SV4 matters for custom names. A scheme can hold both `collapsed-my-tool` and
`collapsed-my-tool-palette`. Searching again from the first can return the
second, because the last search step matches part of a name.

## Result

For SV5 the returned element must equal a call that names the variant and sets
the flag. That covers pixels, geometry, title buttons, pressed artwork, body
background, accessibility attributes and hidden content.

- The title axis follows the type that rendered (HP48). Callers keep passing
  the expanded content size.
- `state` passes through unchanged. A `collapsed-*` state does not itself ask
  for a variant.
- A built-in shaded variant hides the content element and makes it inert.
  Today the flag alone does that only for side utilities. Recipe windows and
  SV6 frames leave the content reachable by keyboard at zero size. Direct
  callers must still hide it themselves.

## Managed windows

Managed output does not change, with one exception for schemes with custom
shaded names. Today the manager also searches again when the requested type is
already shaded, so it can draw `collapsed-my-tool-palette` for
`collapsed-my-tool`. It must follow SV4 too. No bundled scheme is affected.

The manager may keep choosing the variant itself or leave it to `renderWindow`,
but both must use one discovery function. Its expanded measurements, outer
bounds, caching and retry limits stay as
[specified](rendered-window-geometry.md#managed-sizing). A type the manager has
already chosen reaches `renderWindow` under SV4 or SV6 and is not mapped twice.

## Compatibility

Make this the default in the next minor release, with a **Changed** entry in
the changelog. Do not add an option, and do not export the discovery function
from the package entries.

- A caller that passes both the flag and the shaded type sees no change. The
  host guide has recommended this, and the Classicy demo does it.
- A caller that passes only the flag gets different pixels, and usually a
  different size, in schemes with a variant. The frame can also be wider or
  narrower. Hosts that measure each paint need no change.
- The previous flag-only frame has no direct replacement. Passing `height: 0`
  without the flag matches it in some schemes. In others it also draws the sides
  that shading omits, and it never suits side utilities, which shade to zero
  width.

An exported helper would leave the wrong frame as the default and make every
host repeat the popup and custom name rules. An opt-in would do the same. No
caller in this repository depends on the old frame. Two golden cases use the flag
alone to cover pressed artwork. The other checks that do so keep the same result.

The runtime implementer updates the `collapsed` option comment. The integrator
updates the changelog, the host guide and the external host example, which can
then drop its shaded type.

## Known limits

Discovery starts from the requested type. Reference has no untitled or side
utility, so both requests draw its titled utility. Shading them keeps that
expanded artwork (SV6), even though Reference has a shaded titled utility.
Crayon OS does the same for the untitled utility. So do Reference and the five
built-in schemes when a popup request falls back to a document window. Managed
windows behave this way now.

Generic names can shade to a different kind of window. In the five built-in
schemes, `utility` draws a movable modal when expanded and a titled utility when
shaded. In Animals it goes from the titled to the untitled utility. Managed
windows do this now, and direct callers will match them. Prefer the full type
names.

Changing either behavior would alter managed pixels and needs its own decision.

## Evidence

Measured in Chromium on `20f50324`, with 300 × 200 content at 1×. The run
covered the 18 bundled schemes and Reference, nine public window types, both
activation states, and a title and an empty title: 684 cases. Managed output
already equals this rule in all of them. These are observations of current
output and make no claim about historical fidelity.

| Requested type | Schemes with a variant | Flag alone draws different pixels | Different outer size |
| --- | ---: | ---: | ---: |
| Document | 18 | 18 | 15 |
| Titled utility | 11 | 11 | 10 |
| Untitled utility | 9 | 9 | 8 |
| Side utility | 8 | 3 | 3 |
| Dialog, alert, movable modal, movable alert, popup | 0 | 0 | 0 |

For example, a shaded Windows 95 document window is 27 px tall with its variant
and 51 px with the flag alone. The five built-in side utilities already match,
because #698 fixed that case.

## Acceptance

Independent checks should cover these cases and fail when the named rule is
removed.

1. For every bundled scheme, public type and activation state, the flag alone
   equals the explicit variant with the flag, or the unchanged frame where there
   is no variant. It also equals the managed window in pixels and geometry
   (SV5, SV6).
2. Expanded windows, `collapsed-*` types without the flag and `collapsed-*`
   states without the flag keep their pixels and geometry (SV1).
3. A scheme holds only `popup-window` and `wnd--14300`, in that order. A titled utility request
   draws the expanded popup, even though discovery would find a variant (SV2).
4. A scheme has no usable window types. A popup request keeps its height, and a
   document request has zero height (SV2, SV3).
5. With `collapsed-my-tool-palette` listed before `collapsed-my-tool`, asking
   for `collapsed-my-tool` with the flag draws `collapsed-my-tool`, both directly
   and in a managed window (SV4).
6. A child with its own document frame and no variant draws that frame, even
   when its base has a variant. A child with no window types uses its base's
   variant (SV5, SV6).
7. In each built-in scheme, a button inside a shaded document, titled utility or
   untitled utility cannot take focus.

Two golden cases use the flag alone: the pressed Close button on a shaded
titled utility and on a shaded side utility. A throwaway prototype of this rule
changed 13 of those 36 cases, on the third sheet of 10 schemes. Recut only the
sheets that change, through the usual independent golden review.
