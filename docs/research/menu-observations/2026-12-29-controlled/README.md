# Controlled menu comparisons, 29 December 2026

For spec writers and independent verifiers following [#705](https://github.com/khawkins98/scriptoscope/issues/705).
The [earlier study](../2026-12-29/README.md) found different results in
different sessions. This follow-up holds more of the environment constant.
It concerns the indexed System 7 guest only. The earlier study also
has the Mac OS 9 comparison and explains [who draws a menu](../2026-12-29/README.md#who-draws-a-menu).

## Conditions

Each run starts from the same System 7.5.5 and transfer disk copies,
Kaleidoscope 2.3.1, a fixed Finder folder and the same disk image loaded in memory.
The display is 640 × 480 at eight bits per pixel in Basilisk II. We used
the first highlighted File frame, then Edit and Special. The protocol
checks visible selection, the open menu and stable frame data. The study
compares captured RGB without another gamma adjustment. It makes no claim
about physical displays or direct color.

## How to read the color measurements

The classic test application asks the device for the RGB16 value of every
index. It asks for the index of each returned value and of 256 more source
colors. For each of 128 RGB8 samples, one source repeats each byte into
both halves of a 16-bit channel and the other clears the low byte.
The application records the numbers as black and white bits beside two
solid patches. We can therefore read the device's answers separately from
the colors that reach the screen. We compare the same panel before, during
and after menu tracking. These are application queries. They do not trace
the calls made by Kaleidoscope.

The encoded data and patches agreed on markers 32 and 33, both before
and after opening the menus. The panel stayed visible and unchanged
while each menu was open. We did not reissue queries during tracking.

For example, a request for 7777 in each channel (hex) gave
index 250. That index returned 7777 in each channel. Its patch appeared
as 969696. Applying a second display conversion to 969696 would count the
display transformation twice.

| Check on marker 32 | Result |
| --- | --- |
| Palette lookups and reverse queries | 256 distinct RGB16 triples, all returned their starting index |
| Additional source queries | 256 requests, 251 distinct RGB16 triples, 107 output indices |
| Source RGB16 differed from the returned palette color | 229 requests |
| Source patch matched the patch at the returned index | 256 of 256 |
| Changing the low byte changed the index | 0 of 128 pairs |

Only 16 different high bytes per channel occur in the palette. These
samples cannot establish the remaining entries of a full channel table.
The low-byte result applies to this set of pairs. Keep all 16 bits in
lookup keys.

### What the existing profile can express

An independent check compared these readings with the
[measured display profile](../../../spec/display-profile.md#evidence-and-the-measured-test-input).
The palette and observed channel values agreed. Of the 251 distinct
requests, only 19 already had an exact key in the 194-entry input.
Including the reverse queries gives 485 distinct keys (251 + 256 − 22).
Of these, 173 occur in the older input.

For a separate private check the reviewer used the new 485 keys and
palette with the existing producer tables. The source and built
`prepareDisplayProfile` agreed. With that profile, `convertScheme`
reproduced the patches for 485 single-pixel indexed patterns and
rejected unmapped inputs. The older profile accepted the 173 common
keys and rejected the remaining 312. The new one rejected all 21 keys
unique to the older profile. The two sets remain separate.

The new profile covered the six isolated menu images in each of the
three test schemes. Neither profile covered a whole test scheme. One
missing RGB16 triple was (1799, 1542, 1285). This explains why a small
successful color test cannot justify enabling the profile for a full
theme. The check neither changes the shipping defaults nor admits a
historical reference.

## Masked divider ends

The test image has 11 distinct columns on each of three rows. Three
columns are reserved at each end. The five interior columns repeat.
All column numbers start at zero. Markers 32 and 33 clear the mask at
columns 1 and 8. Only the ordinary dropdown background differs between
those schemes. Marker 34 has the opaque art of the earlier marker 21.

We used the following visible spans. Each includes the center row and
the rows immediately above and below it. The rectangles deliberately
exclude the menu frame.

| Menu | First x | Center y | Width |
| --- | ---: | ---: | ---: |
| Finder File | 34 | 92 | 139 |
| Finder Edit | 70 | 44 | 125 |
| Finder Special | 201 | 60 | 136 |
| Probe File | 10 | 60 | 115 |
| Probe Edit | 46 | 60 | 32 |

The masked ends matched the paper on both backgrounds, FFFFDA and
005487. Exactly 30 positions differed across the 1,641 samples per
scheme. These are the two end positions on three rows across five
widths. Column 2 remained blue. Columns 3–7 repeated from their first
pixel, stopping partway through the final cycle where necessary.
A one-column phase shift and a constant interior both failed.

The opaque control was the first selection of 21. Its resource fork is
byte-identical to 34. In the three Finder menus, the same two positions
were green and purple. The other 1,182 pixels of the three-row bands
agreed with both masked cases. The experiment supports binary masking on
solid backgrounds. It cannot say whether clipping or later drawing hides
the remaining outer columns. We have no opaque control for the two probe
menus.

## Selection order on a fixed disk

One session loaded marker 21 then 24. A second loaded 25 then 24.
The disk, Finder layout, menu actions and requested waits were the same.
The first choice differed. After both switches, all 263 sampled yellow
pixels in New Folder and its shortcut became red. This is the target's
distinctive selected ink. Marker 24 asks for an untiled divider.

| First selection | File, Edit and Special after switching to 24 | Differences from the first band in each menu |
| --- | --- | --- |
| 21, five-column repeat | Five-column repeat | 0 of 1,200 pixels combined |
| 25, seven-column repeat | Seven-column repeat | 0 of 1,200 pixels combined |

Comparing the two resulting sets of bands for 24 changed 1,002 of the
1,200 pixels. In the 1,128 interior positions away from the ends, the
constant-column prediction failed at 906 and 972 positions respectively.
Of the three predictions, only the predecessor's repeat matched every
interior pixel. This result depends on the earlier selection under these
conditions. It cannot identify where state was retained.

### Windows 3.1

After System 7 Nostalgia Silver, Windows 3.1 showed Silver's gray pair
(545454 over E7E7E7) on rows 92 and 93. After Dolphin SOM it showed black
over white on rows 91 and 92. The second and third dividers repeated
the distinction 96 and 144 rows below the first. Looking only at row 92
would miss the displacement. Windows 3.1 as the first selection matched
the Dolphin SOM route throughout the measured interior.

In the interior at x 40–163 and y 21–277, every one of the 1,116
differences was in those three bands. The 182 disabled Print positions
and 411 enabled Close Window positions agreed, including their shortcuts.
The bar crop at x 0–289 and y 0–17 was identical. The sides of the
dropdown outside the measured interior also differed. These results do
not establish equivalence of the entire menu.

### 1991 evolution

On first selection and after either predecessor, all 182 sampled disabled
positions were 545454 and all 411 enabled positions were 969696. The
entire measured interior agreed. Neither predecessor reproduced the
earlier session's 969696 disabled ink. Its cause remains unknown.

## Closed pop-up buttons, 30 December

These captures support the [pop-up button contract](../../../spec/engine/popup-button.md).
Find File in the same System 7.5.5 guest shows three pop-ups, 144, 140 and
224 pixels wide and 20 high. We loaded each of the 18 shipped schemes and
Reference in a fresh guest and captured four things: the window at rest, two of the
pop-ups held open, and the window inactive behind the Finder.

We drew the predicted button from each scheme's raw resources and compared it with
the capture. The display is indexed, so the test asks whether each source color
always became the same screen color. It ignores the label area, and
the part of an open button that its menu covers.

| Artwork | Schemes | Pixels compared | Different |
| --- | ---: | ---: | ---: |
| Text and arrow sections | 13 | 181,140 | 268 |
| One-piece button | 6 | 83,470 | 0 |

- **Label.** In all 19 schemes the word “name” covers the same pixels relative to its button.
  With the control inactive, the word can't be seen in Windows 95 or 1984.
  Slimes and 1991 evolution show the shadow one pixel right and down.
- **Both kinds of art.** BeOS has both. Kaleidoscope drew the sections.
- **Crayon OS.** It has no arrow section and no pressed glyph. The text section
  covered the whole button. Its pattern needed one offset, the same for every
  button and state.
- **Monkey Paradise.** All 268 differences are in its normal state. Its sections name
  background pattern 128. The capture shows a pale texture instead of the scheme's
  own brown pattern, and the ordinary button beside it does too. We don't know
  where that texture came from. The runtime uses the scheme's pattern.

An earlier rule copied the right end of a one-piece button whole. It differed by five pixels
in Platinum 8 and one in System 7 Nostalgia Silver, which led to the separate
arrow block in the contract. The inactive capture of Animals came from a second
run, because its window was still active in the first.

The built runtime gave the same result. Buttons drawn by `composePopupButton` in
Chromium matched in 17 schemes. Monkey Paradise differed as above. Crayon OS
differed only in where its pattern starts, because the runtime starts it at the button.

We did not see the arrow-only faces, the small glyphs or any other height.

## Rechecking this study

The source checkout was `b0aa167c`. Both the input and result manifests
remain private with the research owner, including the test application,
generated inputs, event traces and measurements. Check the screen state
alongside both stability counters. A stable screenshot of the wrong window
is still the wrong sample.

The initial attempt at 33 began a Finder drag instead of opening File.
It is excluded. A bounded diagnostic waited for the pointer at File before
pressing, checking its shape against 36 pixels of the idle cursor. The
safety check remained in place for the later comparisons. The earlier 32
run therefore had a different delay before pressing. The separate 34
session was interrupted before the menu opened. It yielded no measurement.
Three intermediate frames were unstable and excluded. These showed
Dolphin SOM on the way to 1991 evolution, and 1991 evolution both on
first selection and after Silver. All subsequent measured menu frames
passed both checks.

| Private manifest | SHA-256 |
| --- | --- |
| Frozen inputs | `7aace77b567a02cebdb3402951cf2ff341fa217d3061183fe94cccabc54a55a3` |
| Pre-press diagnostic | `9d63fd64582710c5c2ee0eb4f3075ded034ac35d285edb0c738e333d5da3f0ed` |
| Independent profile checks | `cd11ce035bfcffb8e283f2aa59ba55d33b43e10d1da03b17a77b96530b239485` |
| Controlled comparisons | `8269995cc00c8de4558bcb656b5fdb361897a59a3e4dec596b46cdcd76fc1b73` |
| Pop-up button captures | `05f5ab0dec963e03b23d58beca8c1b544dc7c0166063d0482dee477ff01a9f43` |
