# Rendered window geometry

Modern browser API policy for #695. This describes existing layout outputs and
introduces no historical rendering rules.

## Public contract

Both package entries (root and renderer) expose `getWindowGeometry(element)`
and the `WindowGeometry` type. The accessor accepts an Element. For a window
root returned by renderWindow, even before mounting, return an immutable
snapshot of its latest committed layout. Other elements, including clones,
return null. Older snapshots remain unchanged after managed repaint.
The native element return type and rendering behavior stay unchanged.

All rectangles use x, y, w, h in CSS pixels from the outer top left before
external styling, scrolling or transforms. Scale is already applied once.
Device pixel ratio has no effect. Report the normalized renderer scale as
`scale` and outer dimensions as `width` and `height`.

| Field | Source |
| --- | --- |
| body | The same origin and dimensions as the rendered content area, including any emptied axis after shading. |
| widgets | Ordered list of role and rect pairs from the same title widget resolver used for managed buttons, scaled once. Preserve inactive availability. Omit missing roles. |

For the CSS baseline use the existing border and title dimensions (one CSS
pixel per border, scaled title height, content-box title). No managed widgets
exist there. Expose no artwork, theme references, masks or mutable layout
objects. Widget rectangles describe focus placement only.

## Shared use

Managed title buttons use these same rectangles. Preserve existing mask,
activation, keyboard, reading order and command policy. Keep titleWidgetHits
compatible for callers composing independently. In-place managed adoption
must update the retained root's geometry together with its composition.
Discarded candidates have no effect on the live root. Avoid repeat layout,
theme lookup for already rendered widgets, and global strong references.

## Managed sizing

For a prepared root, the unscaled chrome extent on each axis is the rounded
difference between the outer size and body size divided by the normalized
scale. Use the snapshot directly for these sizes and for the zero-width
shaded body check. Preserve hidden-content policy, expanded extent caching
and sizing retries. Keep measurements of externally styled live elements
separate. Pressed art must still use the applicable collapsed variant.
Keep the selected shaded variant and activation state consistent throughout
all sizing passes of one asynchronous preparation.

## Collapsed records

A built-in frame can collapse through a shaded state or a collapsed window
type even when the caller supplied expanded dimensions and omitted the
collapse flag. For a composition with hidden content, publish the actual
composed body dimensions (outer size less the corresponding frame insets,
then scaled). This preserves the retained axis and empties the shaded axis.
Keep the existing pixels, hidden content and manager interaction policy.

For a shaded window with an outer width bound, distinguish visible empty
side bodies from hidden built-in content. A visible zero-width body can
skip expanded measurement. A hidden built-in body still needs its expanded
extent cached on the first sizing pass for a new theme, even if its composed
width is zero. Measure once on a cache miss, reuse on restore and leave the
saved content width unchanged when the shaded body has zero width.

## Built-in side utility shading (#698)

This is the browser policy for the built-in frame. Apply the title axis of
the **resolved** type ([HP48](hit-regions.md)), including its equivalent
names. For a side utility, the title runs vertically along the left edge.
[Procedural frame UI4 and UG1–UG3](procedural-frame.md) describe its bar
and the degenerate content rectangle at the left edge. Preserve the
expanded content height so the bar spans the same height when shaded.

| Built-in side utility input | Content size before display scaling |
| --- | --- |
| Expanded type and ordinary state, flag absent or false | Expanded width and height |
| Collapse flag true, collapsed type, or collapsed state | Zero width and expanded height |
| Any combination of collapse selectors | Zero width and expanded height |

A false flag does not cancel an explicitly collapsed state or record.
Preserve activation and use the same shaded composition for direct rendering,
managed shading and pressed artwork. The content stays mounted and hidden.
Restore uses the saved expanded dimensions. Derive the frame, button and
hit geometry from that composition without clipping or shifting a widget
to compensate for an incorrect title span.

This supersedes the zero-height flag exception for built-in side utilities
only. Keep top-titled built-ins, recipe windows, popups and the CSS fallback
on their existing policies until [shaded window selection](shaded-window-selection.md)
is implemented. It then decides which type the collapse flag draws. Retain the bounded retheme and cache rules above.

For a shaded built-in side utility the retained height still follows the
manager's outer height bound. This applies at add, resize and retheme, with
or without a width bound. Compute the content height from that bound and
the shaded vertical extent using the same units and minimum as expanded
sizing. Preserve the saved width and expanded cache behavior (#566).
Restoring refits all bounded axes to the expanded frame. Avoid an additional
paint when the requested size is already correct.

For the built-in side strip the vertical extent is unchanged by collapse
(UG1–UG3). Use the expanded extent to fit a bounded height before painting
the shaded strip. On a new theme with both bounds this needs only the one
expanded measurement and one shaded render. A cached extent needs no new
measurement. Preserve the width-only caching rule and the existing behavior
of all other kinds. Retain the saved width for restoration.

Use the cached expanded extent as a sizing estimate. If a custom name
resolves to unlike expanded and shaded frame kinds, the estimate can differ
from the actual strip. Check the prepared strip's vertical extent against
the estimate and refit only if the resulting content height differs.
Keep the expanded measurement in the cache for restoration.
