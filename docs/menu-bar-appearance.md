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
safe center geometry or resolved fill, a solid color preview is sufficient.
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

Keep authored lettering where readable. Ensure at least 4.5 to 1 contrast on
solid surfaces, choosing the better of black and white if necessary. For
patterns keep a contrasting backing on the label, preferably preserving
authored ink. Use a one-source-pixel shadow down and right only when distinct,
available and compatible with readability. Keep the focus outline visible.
Do not infer disabled rendering or a historical font from these choices.

## Separators

For a matched −12235 color icon and geometry record with a positive middle,
keep the source height and the two corner-width ends. Repeat the middle
horizontally from its left edge when tiling is requested, cropping the last
repeat. Otherwise extend its first column. Preserve transparency. Scale in
whole source pixels at 1× and 2× and adapt to the actual HTML menu width.
Reserve space for the ends or use a safe fallback at very narrow widths.

A five-column divider with three-column ends has no repeatable middle.
Following the [sampling draft](./spec/engine/menu-divider.md), extend
source column 3 (counting from zero) when untiled. When tiled, leave the
middle transparent so the menu background shows through. The host reserves
three columns at each end and also lets patterns show through. These are
browser layout choices. Exact frame clipping remains unresolved.

For other dividers with no positive middle, the host extends the center
column and keeps the remaining pixels as ends. This approximation includes
Floppies. With no dedicated divider, use two full-width rows from the older
bar at (8,4) and (8,5), upper first, even when equal. Keep a plain host
rule when neither source works. A dedicated divider can coexist with older
palettes.

This policy deliberately leaves edge clipping, indexed color realization,
checker patterns, ambiguous geometry and changes carried over from an earlier
scheme outside its historical claims. Never carry appearance across loads.
