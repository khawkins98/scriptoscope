# Browser menu appearance policy

This is a design for the [desktop host experiment](./menu-bar-experiment.md).
It specifies browser presentation choices for the example only. No original
drawing or device equivalence is implied. Keep menu commands, focus, shortcuts
and labels in HTML. Apply each result only to its own scheme and scale.

## Colors and labels

[`readMenuAppearance`](./spec/engine/menu-appearance.md) decides which resources
supply each color, pattern, border and divider. This page starts from its result.
Keep a plain host fallback for any part it reports as `none`, and show in the
appearance panel whether a part is artwork, sampled colors or a host default.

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

Keep both ends of the artwork at their own width and repeat the middle between
them, cropping the last repeat. Preserve transparency. Scale in whole source
pixels at 1× and 2× and adapt to the actual HTML menu width.

Center the artwork in an ordinary command row. Lay it out one source pixel
beyond the commands on the left and two on the right, then clip those columns.
The menu outline covers them in the Finder captures.

Draw divider colors as two full-width rows, even when they are equal. Keep a
plain host rule when there is no divider. A dedicated divider can coexist with
older palettes.

This policy deliberately leaves edge clipping, indexed color realization,
checker patterns, ambiguous geometry and changes carried over from an earlier
scheme outside its historical claims. Never carry appearance across loads.
