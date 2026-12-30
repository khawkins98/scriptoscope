# Menu divider sampling

**Status: draft, not an implementation contract.** Implement the
[menu appearance reader](./menu-appearance.md) instead. It states which part of
this draft the runtime uses. The cases left open below have no agreed answer.

This draft describes how to sample a horizontal divider on first
selection of a scheme. It assumes a resolved image, its matching
geometry, a destination span and an already painted menu surface.
The caller owns the span, clipping, color preparation and menu state.
This specification introduces no public API.

## Choose a source column

Use the original pixel grid. Let `W` be the source width, `C` the width
of one end from the matching geometry and `M = W − 2C`. The middle starts
at source column `C`. Let `i` count destination pixels from the beginning
of the middle, starting at zero before clipping.

| Condition | Source for an interior pixel |
| --- | --- |
| `M > 0`, tiling off | Column `C` |
| `M > 0`, tiling on | Column `C + (i mod M)` |
| `W = 5`, `C = 3`, tiling off | Column 3 |
| `W = 5`, `C = 3`, tiling on | Show the solid menu background. There is no positive repeat length. |

Keep the source row. Crop a partial final repeat without resizing it.
For example, with an eleven-column source and three-column ends, seven
tiled interior pixels use columns 3, 4, 5, 6, 7, 3, 4. With tiling off
all seven use column 3. The calculation describes the source sequence
before frame clipping.

The two overlap cases assume a wide destination and solid paper.
An empty middle (`M = 0`), other overlaps, an out-of-range start and
destinations too short for both ends remain unspecified. Never use a
nonpositive divisor.

## Apply the mask

For a visible end pixel with a clear mask bit, leave the underlying solid
menu surface visible. For a set bit, use the resolved artwork color.
Apply the mask at the source coordinate. Do not shift the following
columns or restart the middle because an end pixel is transparent.
This rule covers a binary mask on flat paper. Patterned surfaces,
partial opacity and interactions with the border remain unspecified.

## Scope

Keep any unresolved geometry distinct from a missing divider. End placement
relative to the frame, border overpaint, the effects of earlier scheme
selections and fallback to palette-only rules are outside this calculation.
Do not infer the colors of disabled text from divider samples.
