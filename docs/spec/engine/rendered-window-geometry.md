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
