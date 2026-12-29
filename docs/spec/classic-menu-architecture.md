# How classic Mac OS and Kaleidoscope draw menus

For spec writers and independent verifiers investigating [#705](https://github.com/khawkins98/scriptoscope/issues/705).
Use this page to decide which part of the system to measure. It is an architecture
guide. Runtime implementers follow their [brief](./engine/IMPLEMENTER-BRIEF.md).

## Follow one menu selection

Consider opening File and moving over a disabled Print command. On a classic Mac
the application supplies the item and its enabled state. The appearance of the
word, the shape of the menu and the decision to run a command have different
owners. A screenshot records their combined output.

| Question | Where to look |
| --- | --- |
| Can Print be chosen? | The application sets the command state. The Menu Manager tracks selection. [DisableItem](https://macrewind.com/techpubs/mac-toolbox/disableitem/) makes an unavailable item dim and unselectable. |
| Where does File start? | The menu bar definition function (`MBDF`) positions titles, highlights the active one and manages the background and shadow around an open menu. |
| Where does the divider end? | The menu definition procedure (`MDEF`) measures the menu, draws its items and identifies the item under the pointer. Check its drawing rectangle, the [QuickDraw clip](https://dev.os9.ca/techpubs/mac/QuickDraw/QuickDraw-19.html) and any later border drawing. |
| What supplies the appearance? | Identify the active system appearance and scheme. [Scheme Factory](./scheme-factory-vocabulary.md) distinguishes bars, titles, selected items, dividers, borders and masks. A role name alone cannot identify the procedure that used it. |
| What reaches the display? | QuickDraw draws text using the Font Manager, combines source and destination pixels and converts colors for the current device. Record the graphics port, font request, background, transfer mode and display condition together. |

Apple describes this division in [Inside Macintosh, Menu Manager](https://dev.os9.ca/techpubs/mac/Toolbox/Toolbox-91.html).
It allows custom definition procedures. The [window renderer](./kdef-architecture.md)
answers different questions. Matching the result of a window border primitive
does not identify the menu caller or its arguments.

## Keep the operating system in the comparison

The [Appearance Manager](https://savagetaylor.com/til/KB024453.html) shipped with
Mac OS 8 and could also be installed on earlier systems. On Mac OS 9, record its
presence and version, the active theme and the chosen system font. The
[Appearance Manager reference](https://leopard-adc.pepas.com/documentation/Carbon/Reference/Appearance_Manager/index.html)
describes separate measurement and drawing services such as
`GetThemeMenuSeparatorHeight` and `DrawThemeMenuSeparator`. A theme switch
can change font and menu metrics as well as color.

[Apple's Mac OS 9 notes](https://leopard-adc.pepas.com/technotes/tn/tn1176.html)
also describe changes specific to Carbon applications. Our classic Toolbox
probe uses the older Menu Manager interfaces. A Mac OS 9 desktop, a Mac OS 9
application using Carbon and a System 7 Finder with Kaleidoscope are distinct
test conditions. Confirm the loaded scheme with a visible marker before
attributing any change to Kaleidoscope.

## How to distinguish competing explanations

**Divider geometry.** Measure a run of uniquely colored source columns at
several destination widths. Compare the first and last visible columns as well
as the period. Stretching the whole image, extending one column and repeating
a strip have different signatures. When the ends overlap in the source,
test tiled and untiled cases separately. A short *destination* is another
case. Clipping and painting a border over an end can leave the same pixels.

**Disabled text.** Apple documents the Menu Manager's use of
[GetGray](https://dev.os9.ca/techpubs/mac/QuickDraw/QuickDraw-236.html).
It requests a distinct intermediate color for a device. Failure leaves the
foreground unchanged. A query made by a test application can establish that
result for supplied colors. It cannot tell us whether the menu code called
the function, which colors it passed or what it did on failure. Compare the
same label enabled and disabled. Check alternating pixels against both the
ink and the actual background before describing the result as a solid gray.

**Indexed color.** Keep authored RGB, the requested drawing color, the
[device index and palette entry](https://dev.os9.ca/techpubs/mac/QuickDraw/QuickDraw-15.html)
and the captured RGB separate. The same index can mean another color after
a palette change. Scriptoscope's [display profiles](./display-profile.md)
can represent measured mappings under a named condition. An eight-bit
screenshot alone cannot populate a profile. Preserve direct-color observations
separately.

**Fonts.** [QuickDraw requests glyphs from the Font Manager](https://dev.os9.ca/techpubs/mac/Text/Text-128.html).
Measure advance width independently of the visible ink bounds. Compare aligned
glyphs and shadows separately. A matching word is evidence about that word
at that size. It cannot identify every glyph or the underlying font file.

## What changed when Kaleidoscope was installed?

The [paired observations](../research/menu-observations/2026-12-29/README.md)
use the same classic application on two copies of one Mac OS 9.2.2 installation.
One copy ran Kaleidoscope 2.3.1 with a deliberately recognizable test scheme.
The application declared Print twice so both states could be seen at once.

| Observation | What it tells us |
| --- | --- |
| The plain text in the application and its font metrics stayed the same. The menu divider changed from two rows to three and took on the scheme's column colors. | The menu can change independently of the application's own text drawing. Measure each surface. |
| The same disabled Print took on three different colors across three scheme selections. Its core pixels closely followed the device's intermediate colors. | Record the actual paper and ink for each state. A fixed disabled color loses information. The experiment cannot identify the procedure that chose the color. |
| In the absence of the ordinary dropdown palette, the test menu showed the bar's color pair. | Try removing one role at a time before inferring which other role supplies missing colors. This one pair cannot establish a full fallback order. |
| An untiled divider with overlapping source ends showed the same interior column on System 7.5.5 and Mac OS 9.2.2. With tiling on under System 7, the interior matched the menu background color. | Keep the tiling flag even when there is no positive repeat width. A gap can be a result of the drawing operation. Checking whether the scheme contains artwork alone misses this case. |

These observations concern one classic application and selected Finder menus.
The [fresh System 7 selections](../research/menu-observations/2026-12-29/README.md#fresh-system-7-selections)
changed the Windows 3.1 divider while preserving the sampled disabled ink.
In 1991 evolution the disabled ink changed while the sampled divider stayed
the same. One matching surface cannot confirm the rest of the menu.
Compare a fresh first selection with the same scheme after a switch before
treating a retained pattern as part of the scheme.

## What can be reused across selections?

In a [controlled System 7 comparison](../research/menu-observations/2026-12-29-controlled/README.md)
the same target acquired different divider periods depending on the
previous scheme. The target's selected text color appeared in both cases.
Measure the title, command and divider separately. Record both the initial
selection and the route to a later state. A menu that looks partly old
does not by itself identify a particular cache or a faulty image decoder.

The [divider sampling draft](./engine/menu-divider.md) covers a fresh
selection. On two solid menu surfaces a clear mask bit at a visible end
matched the paper while the repeat stayed in place. The frame can still
hide outer columns. Keep sampling the image separate from deciding where
the frame clips it.

The same study measured both device colors and displayed patches.
A 256-entry palette can agree exactly with a prior measurement while
most requested RGB16 triples are absent from its lookup table. Check
the exact source keys before reusing a [display profile](./display-profile.md).
A successful isolated image conversion cannot establish coverage of
every resource in a scheme.

## What this means for Scriptoscope

The [browser example](../menu-bar-experiment.md) leaves command state, labels,
focus and keyboard navigation with the host. It can use scheme artwork and
palette samples independently. Text contrast correction, letter outlines,
browser fonts and a fresh style reset on every scheme change are host choices.
Keep them separate from reconstructions of the original drawing rules.

See the [dated observations and unresolved cases](../research/menu-observations/2026-12-29/README.md).
For a new finding, record the OS, application, appearance, scheme selection
order, display condition and comparison that could disprove it. Add a dated
record and link it here. Change an engine rule only through a separately
reviewed, listing-free contract.
