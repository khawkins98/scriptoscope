# Menu observations, 29 December 2026

For spec writers and independent verifiers investigating [#705](https://github.com/khawkins98/scriptoscope/issues/705).
These exploratory observations do not promote fidelity status or define a
public renderer.

## Who draws a menu

A screenshot of an open menu combines the work of several owners. Decide which
one you are measuring.

| Question | Owner |
| --- | --- |
| Can a command be chosen? | The application sets its state. The Menu Manager tracks selection. |
| Where does a title sit, and what surrounds an open menu? | The menu bar definition function (`MBDF`) |
| Where do commands and dividers sit? | The menu definition procedure (`MDEF`), then any clip or border drawn over it |
| Which colors and artwork? | The active system appearance and the scheme |
| What reaches the display? | QuickDraw and the Font Manager, for the current device |

[Inside Macintosh, Menu Manager](https://dev.os9.ca/techpubs/mac/Toolbox/Toolbox-91.html)
describes this division. Schemes and applications can replace either procedure.

When you add a finding, record the OS, application, appearance, scheme selection
order and display condition, and a comparison that could disprove it.

- Compare a fresh first selection with the same scheme after a switch. Menus can
  keep parts of the previous scheme.
- Measure a divider at several widths, with uniquely colored source columns.
  Clipping an end and painting a border over it can leave the same pixels.
- Remove one color role at a time before inferring a fallback order.
- Keep authored RGB, the device index and the captured RGB separate.
- Measure text advance separately from visible ink.

## Conditions and controls

The prior survey opened Finder's File menu in 18 bundled schemes and Reference.
It used System 7.5.5 with Kaleidoscope 2.3.1 in Basilisk II, 640 × 480,
indexed color. Those browser comparisons used the earlier draft at
`ff54eac1`. The current browser experiment has since changed. A subsequent
marker study retained the colors and changed the divider metadata. A later
selection sometimes retained a previous divider period even while the text
changed. The cause remains open. Use the first scheme selected from a fresh
copy of the same boot seed for disputed cases.

For this follow-up, a new classic Toolbox application displayed read-only
queries and two menus. File included two copies of Print, one disabled.
Edit used a single-letter label to exercise a narrow menu. The application
also drew Print, File and Edit in font 0 at size 12, plain. The tool queried
`GetGray` with replicated eight-bit RGB components, followed by
`Color2Index` and `Index2Color`. It did not intercept Finder calls.
Queries on failure report the unchanged input. They are not measurements
of a menu's disabled color.

## What the earlier survey established

Every scheme showed a divider in Finder. Fourteen supplied dedicated art.
In the other five the two bar palette samples predicted both rows at
three positions per File menu, across 3,720 sampled pixels under the
indexed simulation. Reversing the samples failed in four schemes.
Platinum 8 used the same color twice, so it could not distinguish order.
Apple Lisa combined older colors with dedicated divider art. A host that
chooses a single rendering mode for an entire scheme misses that combination.

Marker 22 had separate palettes for the bar, highlights and ordinary menu.
Removing just the ordinary palette in 23 changed the dropdown paper, ink
and shadow to the bar samples. The selected colors stayed fixed. Adding a
dedicated divider to 22 in marker 26 preserved its text colors. On markers
20, 22 and 23 a shadow offset one pixel down and right behind the ink
matched all 12 sampled regions. Moving on one axis alone failed.
These tests concern specific roles and labels.

Across the original 14 dividers with artwork, a retrospective comparison
of the visible interior agreed with the proposed split at sampled opaque
positions in 11 cases. Several centers were constant. In 1990, 240 of
496 positions were white on one checkerboard parity. In Crayon OS, six
of 372 differed in gray level. Windows 3.1 shared the preceding scheme's
band. These counts describe the old comparison, with different mask sizes
and a phase inferred from the same observations. They are unsuitable as
a fidelity score.

## Separator source and destination

On the earlier 11 × 3 markers, changing only tiling or end width gave periods
of one, five and seven columns across File, Edit and Special. Untiled
marker 20 extended column 3. Tiled marker 21 repeated columns 3–7 and
tiled marker 25 repeated 2–8, inclusive. In the sequence 21 → 25 → 24,
the period stayed at five. Starting instead at 25 gave seven even after
selecting 24. Marker 24 requested an untiled divider. Its distinctive red
text appeared in both sessions. The first selections distinguish the
middle from a stretch of the entire image. The visible ends still need
an explanation.

The real Floppies image is 33 pixels wide with 17-pixel ends.
Columns 16 and 17 have identical colors on all six rows, so the center
approximation and an offset of 17 cannot be distinguished there.

The new 5 × 3 marker has five unique columns, numbered from zero, and an
end width of three. Its ends overlap even before the menu is drawn. With
tiling off, the long run used column 3 (yellow), while the browser's center
approximation would choose column 2 (blue). The runs measured 136, 122 and
133 pixels in Finder and 112 and 29 in the application's File and Edit
menus. In each case the visible sequence was column 1, column 2, the
yellow run, then column 2. These observations cannot distinguish
clipping from later painting or establish behavior when the destination
itself is narrower than both ends together.

Marker 30 is the untiled case. Marker 31 changed the tiling flag. On
System 7 the interior then matched the paper (FFFFDA) on all three rows
at all five widths. The flanking columns remained green, blue and blue.
The captures rule out a continuous yellow extension and a blue center
fill for this tiled case. They cannot distinguish untouched background
from a fill in the same color. The additional masked marker 32 failed
the menu-open check. It supplies no evidence about the ends.

## Disabled text and the graphics device

These seven queries were visible on the eight-bit guest. Hex triplets in the
input column use one byte per channel. The application expanded each byte to
a repeated pair before the call. The device column records the index and
the high bytes returned by the palette lookup. The last column samples the
corresponding solid patch after capture. Keep these stages distinct.

| Paper and ink | GetGray | Index and device RGB | Captured patch |
| --- | --- | --- | --- |
| White and black | true | 249 · 888888 | A5A5A5 |
| Black and black | false | 255 · 000000 | 000000 |
| 000000 and 777777 | true | 172 · 333333 | 545454 |
| 666633 and 000000 | false | 255 · 000000 | 000000 |
| 009999 and 006600 | false | 203 · 006600 | 008700 |
| FF3300 and CC99CC | true | 21 · FF6666 | FF8787 |
| FFFFCC and 660099 | true | 49 · CC99CC | DAB3DA |

Two failing pairs correspond to 1990 and marker 22. In the previous Finder
study the 182 glyph positions of Print and its shortcut split into 89 ink and
93 background pixels on alternating parity. The two successful marker pairs
at the end of the table matched the solid disabled text in markers 23 and 20.

## Fresh System 7 selections

Each repeat used a new boot copy. We compared the first highlighted
File menu with the earlier multi-scheme sessions. The fixed mask for
Print and its shortcut uses marker 30's DAB3DA positions at x 46–169,
y 52–67. Coordinates here and below are zero-based screen pixels.
For comparison with the older palette bands we used x 40–163, y 92–93.
The separate artwork test centers the image at y 92. A two-row image
therefore uses rows 91–92.

Dolphin SOM and 1991 evolution declare the same ordinary black and
777777 pair, with different background patterns. In the first survey
the disabled samples were 545454 and 969696 respectively. On fresh
boots **both** were 545454. For 1991 evolution all 182 positions changed,
while 411 sampled enabled Close Window positions stayed 969696 and all
248 divider samples stayed the same. The older session had a different
selection order, activation delay and surrounding Finder content.
The result undermines an explanation based solely on a fixed difference
in the two patterns. It cannot identify a cache or explain the earlier
reading.

Windows 3.1 switched from the earlier gray pair at 92–93 to black and
white at 91–92. With the original artwork test unchanged, agreement
went from 0 to 248 of 248 positions. Stretching the whole image also
matched all 248 on the fresh run, so this scheme cannot decide between
the two drawing methods. Its disabled Print samples stayed unchanged.
The earlier discrepancy is no longer evidence for a correction to the
Windows 3.1 artwork.

Markers 22 and 23 reproduced the previous Print and divider samples.
Marker 22 had the same 89 odd-parity ink positions and 93 even-parity
paper positions. The optional follow-up launch stopped when the selection
guard failed after Finder sampling. No application result from that run
is used. The separate 1990 repeat was interrupted before the session
completed. The 1990 observations above come only from the earlier study.

## Font and ink

On System 7.5.5 the probe reported Chicago for font 0. At size 12 the
reported ascent, descent, maximum width and leading were 12, 3, 14 and 1.
The advances for Print, File and Edit were 32, 23 and 25 pixels. The visible
ink spanned 30, 21 and 23 pixels. On marker 30 the enabled and disabled
Print masks matched the application sample at all 112 foreground positions
after translation. Selecting the enabled ink color on the disabled line
failed. The enabled menu also had a separate shadow. Do not equate advance
with ink width or extend a three-word measurement to a complete font.

## Mac OS 9.2.2 baseline

QEMU 8.2 on Linux booted an installed Mac OS 9.2.2 system on an emulated
PowerPC G4 with 256 MiB RAM. The unthemed comparison here means **without
Kaleidoscope**. Finder's menu and the same classic Toolbox application were
captured at 800 × 600. The application reported system 0922 and a 32-bit
main device. This is a feasibility observation. No before-and-after
row-byte or pixel-type telemetry was taken for individual menu draws.
Do not pool this run with the indexed evidence or admit it as a calibrated
direct-color reference.

- Font 0 at size 12 reported Charcoal. The same four font metrics were
  12, 3, 16 and 1. Advances were 30, 22 and 24. Print's 29 × 9 visible
  bounds contained 102 black pixels and 25 additional edge pixels.
  The disabled command had the same translated mask with 777777 at the
  102 core positions over DDDDDD. The pointer touched the enabled line,
  so it was excluded from that comparison. The System 7 mask failed the
  same comparison.
- In both application menus the central separator samples at screen rows
  54 and 55 were 888888 and FFFFFF. File and Edit had different widths.
  These measurements describe the baseline only.
- The 1990 and marker 22 pairs failed on the indexed guest and succeeded here.
  The patches were 333319 and 00804C. The black-on-black negative control
  still returned false. White and black gave 808080. The application's
  separate `grayishTextOr` test also drew 808080 at core pixels over white. These colors
  do not justify substituting a fixed gray for all disabled commands.

System software, emulator, pixel depth, background, font and scheme changed
between environments. Neither font choice nor device depth was isolated as
the sole cause of the differences.

## Mac OS 9.2.2 with Kaleidoscope 2.3.1

The original 2.3.1 Easy Install completed on a separate disposable copy.
After restart the control panel's instructions appeared. Finder showed the
test scheme's colored titles, window frame and distinctive divider after
opening marker 30. The bundled Read Me names systems through 9.1. This run
extends our observations to one 9.2.2 installation. It cannot extend the
vendor's stated compatibility.

The application showed the same system version, depth, font and advances
as before installation. Its interior at x 37–594, y 127–427 was byte
identical across the baseline and all three themed readings. The menus
changed. The two baseline separator rows became three rows of artwork.
The same green, blue, yellow run, blue sequence appeared as on System 7.
The yellow run spanned 175 pixels in Finder and 116 and 36 in the test
application. Finder had a different selection, so command states were
compared in the application only.

The application supplied the 102 black positions in the plain Print sample,
independently of menu colors. Translate this mask from (43,159) to (31,39)
to measure the disabled label. The table gives captured RGB, with no gamma
adjustment. The marker order was 30, 22, 23 in one session. Each transition
changed the ordinary menu ink and background as predicted. Only 30 was
the first selection.

| Marker | Paper and requested ink | Solid patch from the query | Disabled pixels at the 102 positions |
| --- | --- | --- | --- |
| 30, paired artwork | FFFFCC and 660099 | B380B3 | 102 matched |
| 22, older palette | 009999 and 006600 | 00804C | 102 matched |
| 23, dropdown palette omitted | FF3300 and CC99CC | E66666 | 77 matched and 25 were E66565 |

The third sample used the bar colors when the ordinary dropdown palette
was absent. Its enabled ink also varied by one step in two channels at
the same 25 positions after translation. The enabled label in marker 22
also had 11 pixels at 006500. A sampled foreground and the pixels
produced by transferring a glyph are separate observations. None of the
three disabled masks matched the corresponding enabled color or a displaced
query row. These comparisons support a role for intermediate color
selection. They do not prove a specific call path or explain every pixel.

## Rechecking the observations

The follow-up used checkout `7a242c64`. Keep private media, raw traces,
captures, probe and measurement scripts with the research owner. The
SHA-256 identifiers below refer to private manifests. They allow a reviewer
with access to check which inputs and results were used.

| Record | Manifest SHA-256 |
| --- | --- |
| Original survey | `ef6ef73cb2d3d19dde36aa8045e30f092edf67d0538314a5e0f3f468e298900e` |
| Earlier marker study | `daf988894aa6e4124b7cff5967d686539b195c266f7020fb2a224d4d9bb0ae5a` |
| Follow-up input freeze | `23cb1800f2d6873c1f2f3909e3867e30e624dcdd983c72051460a339182d12b0` |
| Follow-up observations | `759b24e8c51b9c38c23c014edee748d5376aae4273603590379b2f24d9702769` |

For System 7 use the first highlighted File frames. Check visible activation
as well as both stability counters. A stable frame can still show the wrong
state. For PowerPC use runs 5 and 7 for the comparison and run 6 for the
installation record. Runs 1–4 encountered missing video firmware, an
interrupted session and unsuitable boot media. They provide no menu results.
The first selection attempt in run 7 went to the startup document. The
later Finder selection and visible marker establish activation.

Next, hold the boot image, window contents and activation delay constant
while varying selection order. Test one masked divider against two known
backgrounds. Measure the device palette and drawing conditions at the
time of the menu draw before proposing a color conversion rule.
