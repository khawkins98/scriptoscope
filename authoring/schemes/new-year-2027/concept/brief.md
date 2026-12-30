# Midnight 2027 — concept brief

## Art direction

The window is the night sky at midnight: a luminous gold-and-pink firework
left of a foil title plate, large gold **2027** numerals under a cyan burst on
the right, a corner clock striking twelve and a pocket watch on the scroll bar.

One light comes from the upper left. Midnight navy carries the celebration;
gold highlights stay clear, pink and cyan belong to the bursts and confetti, and
the live content stays white. Inactive windows keep the same silhouettes in
slate and silver.

The selected target is `concept.jpg`, generated from `brief-concept.txt`.
A full active-window crop is `245,205,895,632`. The image includes imagined
controls and painted text; its composition and ornaments are the target, not
its lettering.

## Composition

The concept is pixel art on a 3.742px grid, so its features can be measured in
whole art pixels. The frame uses those sizes directly:

| Feature | Geometry | Behavior |
|---|---|---|
| Document header | 54px: 12px of open sky above a 42px navy bar | fixed height |
| Gold/pink burst | 49×51px, breaking out of the bar's top edge | code 10, drops whole |
| Year | 55×18px, standing on the gold rule | in the fixed right corner, always visible |
| Cyan burst | 28×20px, above the year | shares that corner |
| Title plate | 19px foil gradient, one colour per row | code 5 between 7px code-6 caps |
| Widgets | 15px gold rings on navy, 1px glyphs | fixed cells; pressed inverts |
| Sky | 48px period of twinkles and confetti | codes 11 / 8, phase-locked across cells |
| Sides / bottom | 9px / 22px navy with a gold rule | growing bands and fixed twinkles |
| Corner clock | 18×19px | fixed bottom-right corner |
| Scrollbars | 16px wide, 15×20px pocket watch | native resource art |
| Determinate progress | 20px frame, 14px fill rows, 8px champagne segments | `cinf.tileSides=1`, SLICE6/7 |

A 90px title fits an outer width of 244px in documents, 223px in movable dialogs
and 157px in utility windows. The caps leave with the title plate.
The bottom band's spare source width is a code-0 skip, not a wide fixed cell:
fixed cells wider than the window run off its left corner.

## Painting decisions

- The fireworks, year, clock and watch are extracted from the concept, one
  sample per art pixel ([sprites](../sprites/README.md)). An earlier build
  redrew them in code at a larger size. It passed every check, but lost the
  rays, the foil reflections and the clock face.
- Each sprite has its own small palette. Fitting one palette to a whole frame
  merged pink into gold and cyan into blue.
- The year sits in the fixed corner because it identifies the scheme. Leaving
  both ornaments off dialogs to gain title room was tried and rejected: the
  dialogs stopped looking like this scheme.
- Stars and confetti keep clear of the plate, burst and year, and repeat on one
  long period so a wide bar does not become a dotted line.
- The determinate-fill tiler repeats lit champagne segments instead of
  stretching one flat gold column. Indeterminate progress keeps confetti.

## Review and deliberate departures

- The title plate widens with its title. The concept paints one fixed plate.
- The browser's title and content fonts differ from the generated lettering.
- Native menu bars can cover the open sky above a window at the top of the screen.
- The web may fit the watch into a narrower native scrollbar and squash it. No
  runtime override is added; check the original art in the classic VM.

Compare concept and render at the same art-pixel scale, not only at equal window
widths. Then inspect dialogs, narrow and wide windows, and the 8-bit simulation.
Build hashes and tested native states belong in [`classic/README.md`](../classic/README.md).
