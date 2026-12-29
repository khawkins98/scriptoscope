# Browser menu appearance policy

This is a design for the [desktop host experiment](./menu-bar-experiment.md).
It specifies browser presentation choices for the example only. No original
drawing or device equivalence is implied. Keep menu commands, focus, shortcuts
and labels in HTML. Apply each result only to its own scheme and scale.

## Colors and labels

Use signed source identities in the active manifest. Accept only usable,
unambiguous resources. Prefer the existing paired menu faces and resolved
patterns. Read display colors from their paired color samples, including
text and a present emboss sample. When a pair has usable colors but no
safe center geometry, a solid color preview is sufficient. When its pattern
is unresolved, keep the border and fill the center with the sampled color.
Do not invent a pattern. Treat the bar and dropdown as separate groups.

For older artwork use these fixed palette layouts. Coordinates are zero-based
(x, y). Request opaque companions for the three source IDs in the bundle load.
An ordinary pixel is usable if opaque. Never take transparent black from a
canvas as evidence of black ink. Reject missing or unusable samples.

| Color icon | Dimensions | Surface | Text | Shadow |
| --- | --- | --- | --- | --- |
| −12288, bar and idle titles | 20 × 8 | (8,1) | (8,2) | (8,3) |
| −12287, selected title and command | 8 × 4 | (1,0) | (2,1) | (6,3) |
| −12272, ordinary dropdown | 8 × 4 | (1,0) | (2,1) | (6,3) |

Use bar colors for an absent ordinary dropdown palette. Keep a plain host
fallback if a group cannot provide usable normal and selected colors.
Distinguish artwork, sampled colors and host defaults in the appearance panel.

Labels need at least 4.5 to 1 contrast. Depart from the scheme as little as
that allows, in this order.

1. Keep authored ink that already reads against the solid color, or against
   nine tenths of a pattern's pixels. Apply the same test to border artwork
   that reaches behind the letters in any command.
2. On a solid color, move the ink away from its paper just far enough. If no
   ink in that direction works, move the paper instead. Border artwork is
   drawn around its paper, so leave that paper alone.
3. Otherwise outline each letter by one source pixel. Prefer the sampled
   paper color, then the authored shadow, then black or white.

Add the authored shadow one source pixel down and right only when distinct,
available and compatible with readability. An unavailable command uses the
midpoint of the ink and paper on screen at a 1.8 display gamma, with no
shadow. This approximates the [observed gray](./research/menu-observations/2026-12-29/README.md#disabled-text-and-the-graphics-device).
It isn't the original calculation. Do not infer a historical font from
these choices.

## Layout and focus

At 1× the bar is 20 pixels high and each command 16. Commands grow to at
least 40 CSS pixels for a coarse pointer. A menu shares its top outline with
the last row of the bar. Border artwork brings its own outline, so draw one
only when it is absent.

Show one highlight per menu. Hover moves focus to a command, and the highlight
marks both. If a solid highlight matches the menu, swap the menu's ink and
paper, then make the result readable by the same rules. Focused titles get a dotted outline. In forced colors, draw menu edges,
separators and pressed buttons with system colors.

## Separators

For a matched −12235 color icon and geometry record, keep the source height
and the two corner-width ends. Repeat the middle horizontally from its left
edge when tiling is requested, cropping the last repeat. Otherwise extend its
first column. Preserve transparency. Scale in whole source pixels at 1× and 2×
and adapt to the actual HTML menu width.

Center the artwork in an ordinary command row. Lay it out one source pixel
beyond the commands on the left and two on the right, then clip those columns.
The menu outline covers them in the Finder captures.

The middle starts at the column after the first end, even when the ends touch
or overlap. Untiled, extend that column. Tiled, leave the middle transparent,
because nothing is left to repeat. The [sampling draft](./spec/engine/menu-divider.md)
measured this for a five-column divider with three-column ends. Applying it to
other widths is a host choice. In Floppies the choice is invisible, since the
center columns match. Require the end to be narrower than the image.

With no dedicated divider, use two full-width rows from the older
bar at (8,4) and (8,5), upper first, even when equal. Keep a plain host
rule when neither source works. A dedicated divider can coexist with older
palettes.

This policy deliberately leaves edge clipping, indexed color realization,
checker patterns, ambiguous geometry and changes carried over from an earlier
scheme outside its historical claims. Never carry appearance across loads.
