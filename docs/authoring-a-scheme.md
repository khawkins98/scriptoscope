# Authoring a Kaleidoscope scheme in code

Create a real Kaleidoscope resource fork with the tools in
[`tools/theme-author/`](../tools/theme-author/). It loads in Scriptoscope and
can be packaged for Kaleidoscope 2.3.1 on a classic Mac.

Use [frame rules](./authoring-exotic-frames.md) for
recipe mechanics, [visual design](./authoring-visual-design.md) for art decisions
and [AI art routes](./authoring-art-with-ai.md) when choosing an art tool.
The [folder guide](../authoring/README.md) describes what to commit.

| Your task | Read next |
|---|---|
| Build and preview the example | [Quick start](#2-quick-start) |
| Make your first scheme | [Start from the reference](#start-your-own-scheme), then follow the [workflow](#4-the-workflow) |
| Find encoders, control IDs or checks | [Toolkit](#5-the-toolkit-toolstheme-author), [IDs](#7-id-cheat-sheet) or [checks](#8-what-the-checks-catch) |
| Import an existing scheme instead | [Porting guide](./porting-a-kaleidoscope-scheme.md) |

The workflow owns commands and acceptance steps. Frame mechanics and visual
judgment live in their linked references; keep scheme-specific decisions in its
brief and exact-build native observations in its `classic/` record.

## 1. What you are making

A scheme is a resource fork: entries have a four-character **type**, signed
numeric **id**, optional name and bytes. The important types are:

| Type | Purpose |
|---|---|
| `cicn` | indexed colour art with a binary transparency mask |
| `wnd#` | frame cells, content/title rectangles and widget positions |
| `cinf` | control slicing geometry and sampled colour coordinates |
| `ppat` | opaque repeating patterns |
| `Colr`, `vers` | scheme flags and version metadata |

Each entry also has an **attribute byte** that tells classic Mac OS where to load
it. Use `0x60`, as original schemes do. Without its system-heap bit a scheme can crash
classic Kaleidoscope while looking perfect in the browser. The toolkit sets it for
you; [§4.8](#48-test-in-real-kaleidoscope) has the evidence.

The runtime reads these resources; it does not interpret your drawing code.
Resource omissions may use a fallback or become unavailable, depending on
the family. A successful load alone does not establish a complete scheme.

## 2. Quick start

Use [Node.js 26](./contributor-workflow.md#set-up-a-checkout) in the repository
root. First build the reference scheme unchanged so you can check your setup.

```sh
npm ci
npm run author -- authoring/schemes/scriptoscope
npm run dev
```

Open [the authoring preview](http://localhost:5173/authoring-preview.html) on
the development server. If Vite chose another port, use the address it printed
with the same path. Look for `Loaded /authoring/schemes/scriptoscope/scheme.rsrc`
and try dragging the Tools window by its frame.

`author` runs `buildScheme()`, serializes the resources, reloads them through
the runtime converter and checks them. With no errors it writes:

- `scheme.rsrc`: raw resource bytes for Scriptoscope; commit this file.
- `scheme.bin`: generated MacBinary with Finder type `Colr`, creator `Acid`
  and the custom-icon flag; use it for a classic Mac, but do not commit it.

The native filename uses the first 31 characters of `meta.name`; the full display
name stays in metadata. Native filenames must be printable ASCII without `:`.
MacBinary preserves the resource fork and Finder information in one file.
StuffIt Expander, MacBinary utilities or `hcopy -m` restore a classic file.
Warnings require inspection even when the command exits successfully.

### Start your own scheme

1. [Write a brief](#41-write-the-brief). Pick a new folder name such as
   `paper` under `authoring/schemes/`. Keep authored schemes outside the
   community corpus in `themes/`.
2. From the [worked reference](../authoring/schemes/scriptoscope/), copy
   `scheme.mjs`, `palette.mjs`, `parts/` and `meta.json` into that folder.
   These files hold only the art and colours. Resource ids, names, states and
   slicing come from the [shared builders](#64-shared-control-family-builders),
   so fixes there reach your scheme too.
   Update identity, metadata, version/About and credits. Retain attribution
   for inherited art until replaced. Leave the reference captures and
   classic validation records behind.
3. [Build](#45-build-and-check) and [preview](#46-preview-and-capture) with
   your folder name in place of `<slug>`. Check that the preview reports your
   own path. The default preview still loads the reference.
4. Simplify the frame into a working skeleton before
   [making the concept image](#42-make-the-concept-image). Rebuild and reload
   after each change. Scheme checks and the showcase's first-party list both
   find new directories automatically. The list needs `meta.json`, a built
   `scheme.rsrc` and the picker icon family, and credits `author.name` and
   `author.year`.

## 3. Five ideas you need

### 3.1 A window is one small image plus a stretching recipe

Draw a **source template**, not a full-size window. Each edge's `wnd#` list
cuts that template into cells: fixed pieces, repeating growers, a title plate
and optional ornaments. Use [`frameLayout()`](./authoring-exotic-frames.md#8-framelayout-and-windowlayout)
for explicit named cells; `windowLayout()` is the simpler rounded-frame helper.

Cells describe fixed art, repeated material, title plates/caps and optional
ornaments. A grower repeats source pixels rather than interpreting illustration.
Use the [cell-code reference](./authoring-exotic-frames.md#1-cell-codes-rules-r1r12)
to choose behavior before painting an unusual edge.

Keep the source compact: store one material period and repeat it. Reserve
fixed cells for distinctive silhouettes. Check `layout.minWidthForTitle(px)`;
fixed art consumes title room even when much of its cell is transparent.

### 3.2 The content area is a hole

Rectangle-list part 0 is the content area; leave its pixels transparent for
live HTML. Parts 1, 2, 3 are close, zoom, collapse; part 4 is the title.
Widgets belong inside fixed cells. Ornaments outside the body must still fit
inside the template's rectangular bands; they cannot draw beyond its bounds.

### 3.3 Some colours live on hidden pixels

The engine samples RGB while ignoring the mask:

| Colour | Sample |
|---|---|
| title text | `(content.left, content.top)` |
| title shadow | one pixel to its right; same colour means no shadow |
| button label / face | the `cinf`'s `textPixel` / `bgPixel` |

Write hidden pixels with `raster.swatch()` **after** painting. Popup windows
use a lower sample row ([R25](./authoring-exotic-frames.md#6-popup-and-side-floating-windows-r25r26)).
`Raster` coordinates are whole pixels; floor computed centers. Clipping past
an edge is allowed, but fractional coordinates are not.

### 3.4 Type the colour you want to see

Encoders pre-compensate for the loader's classic-Mac-to-modern display gamma.
Use display sRGB in artwork; `{ gamma: false }` is for deliberately raw stored
values. Exact brand colours may move under native 8-bit palette mapping; inspect
the final result rather than assuming a display hex value is a device entry.

Prefer system-palette entries for procedural controls and desktop patterns:
the 6×6×6 cube (`00 33 66 99 cc ff`) plus grey/channel ramps. Extracted
illustrations may retain source-derived palettes to preserve shading. Every
compiled `cicn` must still fit 256 colours. The reference checks require exact
stored system-palette entries for desktop patterns and native cursors; use
`gamma: false` for those deliberate raw values. Check `author --palette` and the
8-bit simulation for hue shifts, collapsed ramps and lost outlines; neither
palette choice guarantees identical display conditions on every machine.

### 3.5 Smooth edges, dithering and the colour budget

A `cicn` mask is binary. Smooth helpers blend against existing opaque pixels
or an explicit matte; against an unknown desktop, keep hard silhouette edges.
This limits the scheme resource, not all classic graphics: QuickDraw had
deep-mask blending from System 7 ([Apple technical journal, p.26](https://vintageapple.org/develop/pdf/develop-06_9104_Spring_1991.pdf)).

Keep imported PNG alpha at 0/255. Alpha 1–127 means a **hidden swatch** to the
encoder, so accidental partial alpha can make coloured edge pixels invisible.

A 1px grower must be one colour per row, not a dithered column that becomes
stripes. Multi-pixel textures must wrap at their repeat boundary. `fitPalette`
can merge rare colours while preserving swatches, but may remove a deliberate
one-pixel highlight; simplify ramps before relying on it.

## 4. The workflow

Brief → skeleton → concept → extraction → clean-up → build → browser/8-bit
review → exact-build classic test. Probe unfamiliar geometry in classic early;
do not wait for finished illustration to discover a source-template problem.

### 4.1 Write the brief

Use the [template](../authoring/concept-brief-template.md). Record the defining
silhouette, materials/light, palette roles, target outer size and measured
feature sizes. Reserve a representative title and widget rectangles. Keep
concept crop/grid/mask decisions and deliberate departures reproducible.

### 4.2 Make the concept image

Build a skeleton, then generate its geometry reference:

```sh
node scripts/authoring-concept.mjs authoring/schemes/<slug> --out /tmp/geometry.html
```

Supply its SVG, the brief, title/widget reservations and a target outer size
to the artist. It shows **source cells before stretching**, not the final
composition. Revise the skeleton if the concept needs larger forms; do not
squeeze a strong concept into inherited dimensions to preserve old tests.
Save the selected image and exact prompt under `concept/`. Measure the finished
concept and complete the brief’s defining-feature inventory before painting;
the initial skeleton is a proposal, not a fidelity constraint.

### 4.3 Paint over the concept

Extract strong illustration before reconstructing it. Generated pixel art often
has a regular grid, though rarely a whole number of image pixels per art pixel.
Find the scale and origin first:

1. Measure the distance between edges far apart in the image and divide by the
   number of art pixels between them. A small error adds up: across 230 art
   pixels, a scale that is 0.02 off is wrong by more than a full pixel.
2. Sample every art pixel once at its centre, taking the median of a few points
   to avoid JPEG noise, and look at the result enlarged. Doubled or missing rows
   mean the scale or origin is off.
3. Build the frame at that art-pixel scale. If the ornaments then look too
   small, only whole-number enlargement keeps them crisp.

[Midnight 2027's script](../authoring/schemes/new-year-2027/concept/extract-assets.mjs)
does this for a 3.742px grid and [Bonn's](../authoring/schemes/bonn/concept/extract-assets.mjs)
for a 3px grid. Remove the backdrop with a binary mask and preserve proportions
and outlines. Repair only detail the source cannot supply.

Give each extracted sprite its own small source-derived palette, and keep the
total for one frame under 256 colours. `fitPalette` on a finished frame merges
the rarest colours first, and those are often the accents that make an ornament.

For soft or irregular sources without a usable grid, the palette-voting tool is:

```sh
# Convert JPEG to lossless PNG first, e.g. with sips or ImageMagick.
npm run paint-over -- /tmp/concept.png --crop 40,10,300,190 --scale 3 \
  --palette authoring/schemes/scriptoscope/palette.mjs --key '#c8d4e4' --out /tmp/ornament.png
```

`mode` preserves the most common palette colour per sampled block; `mean`
helps soft areas. Record crop, scale, masks and palette changes. Thin rays,
stars and glyphs may require whole-pixel repairs rather than downsampling.
Keep approved assets stable: adding an unrelated sprite should not requantize
illustrations already reviewed.

### 4.4 Clean up by hand

Keep detailed illustrations as transparent 1× PNGs; use short grids for small
glyphs and code for geometry/repeating surfaces. Import with `decodePng` and
`Raster.fromRgba`; reject a nonzero returned `snapped` count, and keep active/
inactive art dimensions matched. Apply hidden swatches in the frame painter.

Remove background contamination and JPEG speckles without erasing intentional
outlines. Place sparks after outline passes. Keep distinctive shapes in fixed
cells, paint repeats by named cell positions and run `layout.lint(raster)` on
every frame/state. Use `uniform` groups for matching 1px growers; mark a
multi-pixel title plate `tiled: true` when only its title rows must be uniform.

Put a render beside the concept at the same art-pixel scale after every change
to the art **or the geometry**, dialogs and utility windows included. Shrinking
or dropping an ornament to gain title room is a design change, so review it as one.

Review silhouette/spacing before surface contrast, then fine detail. Structural
checks cannot decide whether glass still reads as glass or a landmark keeps
its identity. Use the [visual checklist](./authoring-visual-design.md#4-review-checklist).

### 4.5 Build and check

```sh
npm run author -- authoring/schemes/<slug> --sheet --palette
npm run check:schemes
```

Read diagnostics, sampled title/button colours and the largest frame image, not
only the exit code. A frame over 32,767 bytes gets a warning, because classic redraws
it several times slower ([§4.8](#48-test-in-real-kaleidoscope)).
`--sheet` writes a gitignored contact sheet with an 8-bit comparison;
`--palette` reports palette mappings, collapses and contrast. Declare important
colour pairs in `palette.mjs`'s `CONTRAST` export.

Rebuild `scheme.rsrc` after changes. Shared authored-scheme tests check clean
builds, runtime conversion, committed bytes, packaging and common assets. They
also check rules that hold for every scheme:

- a 90px title fits a 360px document, a 260px movable dialog and a 210px utility window;
- fixed bottom cells total no more than 170px, so narrow windows keep their left corner;
- the utility pressed strip matches the widgets drawn in the utility frame;
- every `cicn` and `cinf` the reference ships is present;
- every resource loads into the system heap and is purgeable ([§4.8](#48-test-in-real-kaleidoscope));
- frame images fit classic's 32,767-byte limit; Bonn and Brickworks are listed exceptions.

A budget failure usually means a fixed cell is too wide. Narrow the cell, or
make spare width a code-0 skip, before removing the ornament.
Keep scheme-specific tests for meaningful behavior, not incidental illustration
pixels or every template dimension. Run the relevant tests and repository gates
before submitting. Community-corpus gates alone do not cover authored schemes.

### 4.6 Preview and capture

With `npm run dev` running, open
`http://localhost:5173/authoring-preview.html?scheme=/authoring/schemes/<slug>/scheme.rsrc`.
Reload after rebuilding. Use `&layout=/authoring/preview-layouts/sizes.html`
for narrow/wide windows and long titles; `&active=<title or window type>`
selects the active window. Inspect pressed widgets and collapse/restore too.

For matched composition, capture the live control scene:

```sh
npm run capture:authoring -- authoring/schemes/scriptoscope --concept \
  --width 400 --height 204 --out /tmp/window.png
node scripts/authoring-concept.mjs authoring/schemes/scriptoscope \
  --render /tmp/window.png --concept authoring/schemes/scriptoscope/concept/concept.png \
  --crop 190,180,1242,762 --out /tmp/comparison.html
```

The self-contained comparison matches **outer widths**, preserves both aspect
ratios and shows the source geometry separately. Also match the scene’s control
layout and inspect enlarged corners/rails against the brief’s feature inventory. The crop includes the full
concept window. Capture `--width`/`--height` are **content** pixels; defaults
are 380×210. `--document` uses the ordinary content instead of live controls,
progress and active scrollbars. The comparison script's `--concept <path>`
selects a different source image; it is not the capture script's scene flag.

Capture final `preview.png` and `preview-sizes.png` with
`npm run capture:authoring -- authoring/schemes/<slug>` (`--base` changes port).
Temporary comparison files belong outside the committed scheme.

### 4.7 Check it at 8 bits

```sh
npm run sim8 -- /tmp/window.png /tmp/window-8bit.png --zoom 2
# For the standard DPR-2 preview.png, also pass --dpr 2.
```

The simulation approximates classic palette mapping in stored colours;
`--capture` uses the recorded emulator's display levels. Inspect lost detail,
colour shifts and collapsed ramps. It is a review aid, not native fidelity
evidence. Recheck after palette or art changes.

### 4.8 Test in real Kaleidoscope

First test novel geometry with a skeleton, then test the finished **exact
bytes**. Keep repeated source periods compact and probe unusually large source
templates early. Browser validation does not establish native compatibility;
there is no established universal source-size limit to substitute for testing.

Use the [private maintainer environment](./maintainer-reference-environment.md)
when available; it is not a public build dependency:

1. Include classic extras, finish browser/8-bit review, build and run
   `check:schemes`. Record SHA-256 of both `.rsrc` and `.bin`; freeze the batch.
2. Copy immutable seeds. Stage the exact MacBinary files with the isolated
   `hcopy -m` wrapper only while the VM is stopped; unmount HFS before boot.
   Never boot or modify the seeds themselves.
3. Record OS/Kaleidoscope version, depth, resolution and sound condition.
   Quit helper/test apps before selecting a scheme; do not switch while a
   native fixture is running.
4. Exercise normal/narrow/wide, active/inactive, pressed and collapsed states,
   plus About, menus, picker and cursor. State what was actually tested;
   a sound-off run does not verify audible sounds or an unused progress bar.
5. Preserve captures, frozen hashes, observations and private raw-receipt
   location in `classic/README.md`. Stop before HFS inspection/export; verify
   exported resource bytes and unchanged seeds where that procedure applies.

A run that stops needs a cause before it counts for or against the scheme. Boot
one guest at a time, and wait for the scheme to finish loading before sending
input. A busy host can take many seconds to repaint, so capture a step more than
once before calling it frozen. If the guest or its host fails, repeat the same
steps with a scheme that is known to work.

**Scheme resources must load into the system heap.** A resource carries an
attribute byte. Original schemes set it to `0x60` (system heap and purgeable) on
nearly every resource. The toolkit used to write `0x00`, and schemes with large
frames then crashed the guest or stopped the Finder with error 25.
`writeResourceFork` now writes `0x60` by default. Leave `attributes` unset, and
check it if you edit a scheme with another tool.

Changing only that byte changed the result. Each run used the steps in this
section with three overlapping windows: drag, Find File, then duplicate a file.

| Scheme | `0x00` | `0x20` purgeable only | `0x40` system heap only | `0x60` |
|---|---|---|---|---|
| Bonn | 0 of 7 | 0 of 3 | 3 of 3 | 6 of 6 |
| Brickworks | 0 of 6 | 0 of 3 | 3 of 3 | 7 of 7 |
| Midnight 2027 | 0 of 4 | 0 of 3 | 3 of 3 | 6 of 6 |
| Castle, test build with 40 empty rows on top | 0 of 3 | – | – | 3 of 3 |
| Castle | 2 of 2 | – | – | 4 of 4 |
| Reference scheme | 3 of 3 | – | – | 3 of 3 |
| Crayon OS (community) | 0 of 6 | – | – | 3 of 3 |
| 1990 (community) | 0 of 6 | – | – | 3 of 3 |

Numbers are runs that finished without a crash, hang or error. Three `0x60` runs
(two Bonn, one Brickworks) are left out: they were still redrawing at the last
capture, with no sign of a fault. In six of the counted `0x60` runs of the first
three schemes, the drag did not register because the guest was still painting.

Giving the Finder a 1 MB partition did not cure the `0x00` builds (0 of 10 runs).
Header height, image size and silhouette only affected which `0x00` schemes failed.

**Keep each frame image within 32,767 bytes.** Count 8 bits a pixel: round the width
up to a multiple of 4, then multiply by the height. Past that, Kaleidoscope runs out
of memory on every redraw and takes roughly ten times as long. `npm run author` prints
the largest frame and warns about any over the limit.

| Frame image (width × height) | Bytes | Median redraw after a drag |
|---|---:|---:|
| Reference with empty rows added, 171×189 | 32,508 | 0.3 s |
| Reference with three more empty rows, 171×192 | 33,024 | 3.4 s |
| Castle with empty rows added, 138×234 | 32,760 | 0.5 s |
| Castle with one more empty row, 138×235 | 32,900 | 3.8 s |
| Brickworks, 184×190 | 34,960 | 3.3 s |
| Bonn, 302×206 | 62,624 | 3.0 s |

These are medians of 5 or 6 drags in one run each, at 8 bits a pixel with 64 MB of
guest memory, measured on document windows. The reference pair was run twice. All 18 community schemes stay within
the limit. The likely cause is a size kept in a signed 16-bit number; we did not trace it.

- Transparent rows count. Storing fewer bits a pixel does not help. Silhouette and window size made no difference.
- To save space, look first at the empty content hole. A side cell stores a full-width
  row for each of its pixels, so a plain grower needs only 1px.
- Bonn and Brickworks are over the limit. They work, but open in about 12 seconds
  and redraw in about 3. Don't use them as a model for frame size.

**More guest memory makes an oversized frame slower.** Bonn took 1.2 s with 16 MB, 1.8 s
with 32 MB, 3.0 s with 64 MB and 5.4 s with 128 MB. Host load matters far less: three
guests at once added about 10%, and each uses one processor core. If a scheme is slow,
check its frame size first. Wait for the redraw to end before sending input.

A later byte change needs a new native result. A focused recheck may cite a
broader earlier run, but must identify both hashes and the checks each covers.
Compatibility smoke tests do not admit fidelity evidence or refresh goldens.

### 4.9 Add the classic extras

Copy the reference’s `parts/classic.mjs`: `aboutBox`, `arrowCursors`, `shadeSounds` build
the About dialog/panel strings, cursor and WindowShade sounds. Include them
before the final freeze. `aboutBox` wraps/sizes for the panel's small font
(Geneva 9 in the reference environment), not Chicago title text. Inspect its
fit and test cursor contrast on the actual desktop. See [§7.2](#72-control-panel-extras)
for the resources that enable each control-panel option.

## 5. The toolkit (`tools/theme-author/`)

The remaining sections are reference for a scheme already following the workflow.

Start at [`index.js`](../tools/theme-author/index.js) and the chosen scheme's
`buildScheme()`. Encoders and drawing helpers document their own inputs;
round-trip tests check them against the community corpus. The main groups are:

- `raster.js`, `color.js`, `fit-palette.js`: pixels, colours and budget.
- `frame-layout.js`, `window-layout.js`: recipes, named cells and pressed strips.
- `encode-*.js`: images, patterns, records, icon families and classic extras.
- `resource-fork-writer.js`, `macbinary.js`: packaging.
- `check-scheme.js`, `contact-sheet.js`, `palette-report.js`: diagnostics.
- `assemble-scheme.js`: turns windows, a frame painter and family modules into
  the resource list, with one owner per id.
- `control-families.js`: one builder per control family; see
  [§6.4](#64-shared-control-family-builders).
- `raster-ops.js`, `pixel-shapes.js`: transforms, hidden samples, and
  whole-pixel button, popup and disc shapes.
- `picker-icon.js`: cuts the small icon-only fork the showcase picker loads.
- `finder-icons.js`: folder and Trash icons; see [§6.6](#66-finder-icons).

Do not duplicate an encoder or PNG reader in a scheme. Keep scheme-specific
illustration and palette decisions in its folder.

## 6. Control families

### 6.1 Push buttons and the default ring

Author push faces and rings with same-id `cicn` and `cinf`. The engine also
supports `cinf 0` fallback; without either metadata record, an available face
can become unavailable. The engine copies corners, stretches/tiles bands
according to `tileSides`, and fills the center from `bgPixel`; a painted
center gradient is lost. Use a multi-pixel band for a repeating stud row.

The default ring is drawn outside and after the face. Its corner blocks reach
inward: keep everything inside the ring transparent so it cannot erase the
button. Check short, wide, default, disabled and pressed controls.

### 6.2 Checkboxes and radio buttons

Their ids are `-9504 + 12·kind + 3·value + tier`: kind 0 checkbox/1 radio;
value 0 off/1 on/2 mixed; tier 0 disabled/1 normal/2 pressed. This gives 18
images. Choose sizes from the design, not a presumed platform limit; odd
sizes make centered dots easier. Verify state masks and glyph alignment.

### 6.3 Rules for the other families

- **Scrollbars:** paint track under opaque thumb edges; the track reaches only
  one pixel beneath each end. Keep the stretched track uniform along its axis.
- **Sliders:** leave pixels outside track/thumb masks transparent; they expose
  the body. Keep track pixels under thumb edges to avoid a white matte box.
- **Progress:** frame corner and side thickness should match. Fill/track
  `cinf.tileSides` controls repeating versus stretched source. Use a multi-pixel
  repeat for segmented fills. Indeterminate frames must loop cleanly.
- **Tab panes:** `textPixel` and `bgPixel` must not sample the same colour.
- **Menus:** same-id `cinf` supplies fill/text samples; test in classic.
- **Desktop:** `ppat` must be opaque and power-of-two; prefer system colours.
- **Window widgets:** keep authored rectangles in fixed cells, match normal and
  pressed masks, and generate pressed strips with `stripLayout` /
  `pressedStripFrom`. Document and utility forms have different resource lookup
  and offsets; follow [R24](./authoring-exotic-frames.md#5-pressed-widgets-r24)
  and test each layout rather than duplicating strip rules here.

### 6.4 Shared control-family builders

[`control-families.js`](../tools/theme-author/control-families.js) has one
builder per family. It owns the resource ids, names, states and slicing. Your
scheme supplies functions that return the art. For example, to give a copy of the
reference plain bevel buttons, replace the `addBevelButtons` call in its
`parts/controls.mjs`:

```js
import { addBevelButtons, bevelButtonFace } from '../../../../tools/theme-author/index.js';
// BEVEL.on and BEVEL.off each hold inactive, normal and pressed: { outline, hi, lo, face, text }
import { BEVEL } from '../palette.mjs';

export function build(add) {
  addBevelButtons(add, {
    side: 2,
    face: (size, on, tier) => bevelButtonFace(size, BEVEL[on ? 'on' : 'off'][tier]),
  });
}
```

| Builder | Family |
|---|---|
| `addPushButtons` | push faces and default ring |
| `addCheckables` | all 18 checkbox and radio images |
| `scrollTracks`, `addScrollbars` | tracks, thumbs, ghosts and little arrows, both sizes |
| `addSliders` | tracks, thumb strips and ticks |
| `addTabs` | tabs and panes |
| `addBevelButtons`, `addPopupButtons` | bevel buttons and popup pieces |
| `addMenus` | menu bar and menus |
| `addProgress` | frame, fill, track and indeterminate steps |
| `addListHeaders`, `addDisclosures`, `addGrowBoxes`, `addFinderColours` | Finder pieces |

Each builder's comment says which pixels are copied 1:1 and which are stretched
from a single row or column. Only copied pixels can carry detail.

Don't copy another scheme's ids or slicing into yours. When a family needs
something the builder cannot express, add an option to the builder with a test
and keep the other schemes' bytes unchanged. Inspect the result with the frame:
a button should belong to the same material family, not merely share its accent colour.

### 6.5 Reference implementation layout

[`scheme.mjs`](../authoring/schemes/scriptoscope/scheme.mjs) paints the push
buttons and checkables, then loads every `parts/` module in name order. It adds
its records to `resourceCollector()` directly, and `parts/frames.mjs` adds the
frame pairs and pressed strips.

The other schemes use the shorter `assembleScheme()`. Pass it the window types, a
frame painter, a pressed-strip painter and the family modules; it adds the version
and flag records, frame pairs and both pressed strips. Your window types must
include the document and the titled utility, which the strips are cut from.
[Midnight 2027](../authoring/schemes/new-year-2027/scheme.mjs) is a compact example.

With either one, a duplicate type/id pair is an error that names both owners.
Keep frame geometry, brand artwork and control art in separate files.

### 6.6 Finder icons

Without them, a scheme's windows open onto the system's plain folders. A scheme
draws one folder, one Trash (empty and full) and an emblem for its System Folder,
each at 32×32 and 16×16. [`addFinderIcons`](../tools/theme-author/finder-icons.js)
builds the 17 families from those: it owns the ids and names, and adds the small
emblems for Extensions, Fonts, Preferences and the rest.

- Draw the 16×16 icon separately; a scaled-down 32×32 one turns to mush.
- Keep the folder's front plain where the emblem goes, and pick an `ink` that
  still stands out from it in black and white. The tests compare every plane,
  including the 1-bit one, and fail if two icons come out the same.
- Give the shape a dark outline or a bright rim, so it shows on both a white
  window and your own desktop pattern.
- The Finder can use one icon for two folders: Startup Items and Shutdown Items
  share -3981, so its emblem must suit both.
- Folders without a family here, such as Launcher Items, keep the system's icon.

**To test them, restart the Mac after choosing the scheme.** In System 7.5.5 the
Finder keeps drawing its old icons until then, for bundled schemes too. The
control panel's **Finder Icons** box should be available and ticked as soon as the
scheme is open; if it is greyed out, Kaleidoscope found no icons.

[Castle's](../authoring/schemes/castle/finder-icons.mjs) are a compact example.

## 7. Id cheat-sheet

### 7.1 What the first-party schemes ship

| Id | Resource role |
|---|---|
| `-14336` | document `wnd#`; same-id inactive `cicn`, active id + 1 |
| `-14332`, `-14328`, `-14326`, `-14324`, `-14322` | collapsed document, dialog, alert, movable modal, movable alert |
| `-14304`, `-14300` | titled utility and collapsed titled utility |
| `-14330`, `-14298` | document / classic utility pressed-widget `cicn` strips |
| `-10240`, `-10239`, `-10238` | inactive / normal / pressed push `cicn` + `cinf` |
| `-10232`, `-10231` | inactive / normal default-ring `cicn` + `cinf` |
| `-10080 … -10075` | active/inactive progress frame, fill and track `cicn` + `cinf` |
| `17`, `42` | desktop / utility `ppat` |
| `-16455` | picker icon family |
| `-14320` | About `DLOG`/`DITL` and panel `STR#` |
| `129`, `1` | `Colr` flags / `vers` metadata |

For other families, copy the named resources from their existing builders
and consult the [asset catalog](./kaleidoscope-asset-catalog.md) or
[corpus labels](./spec/corpus-corroborated-ids.md). Window identities live in
[`window-type-identities.js`](../tools/theme-loader/window-type-identities.js).
Active/inactive frame pairs must have equal dimensions.

### 7.2 Control-panel extras

| Option | Required resource / constraint |
|---|---|
| Desktop Pattern | opaque power-of-two `ppat 17` |
| About This Scheme | `DLOG -14320` → `DITL`; `STR# -14320` name/description; icon or picture item must name supplied art |
| Arrow Cursor | `crsr 0`; helper also supplies Finder variants |
| WindowShade Sounds | `snd -14336/-14335`; user must enable sounds too |
| Finder Colors | `cicn` + `cinf -9552 … -9548`; panel disables this under System 7 |
| Finder Icons | complete families at system ids; not just the picker icon. Use `addFinderIcons` ([§6.6](#66-finder-icons)) |
| Accent Color | flag alone is insufficient; modern-family menus do not acquire per-accent art from it |
| Alternate Checkboxes | value-3 checkbox set; not shipped by the examples |

## 8. What the checks catch

`checkScheme` reports missing/mismatched frames, invalid content/widget
rectangles, missing metadata/states, invisible sampled labels, recipe clipping,
images kept out of the system heap, frames over the classic size limit and broken
About references. `frameLayout` validates cell allocations and
`layout.lint` checks repeated cells and drawable extent. See the diagnostics
and [`check-scheme.js`](../tools/theme-author/check-scheme.js) rather than
maintaining a second rule list here. Design contrast floors are stricter
than corpus-calibrated warning floors; visual acceptance remains separate.

## 9. Not covered yet

- The declarative preview does not expose mixed checkbox state.
- Text fields are CSS in the web; popup-button pieces, menus and several
  classic control variants are not exposed by the authoring preview.
- `--concept` calls public `composeSlider` and `composeProgress` for sized
  specimens alongside live buttons/checkables/tabs; there is no declarative
  progress element. A browser preview is not proof that the same native control
  was exercised in a VM run.
- Window grow-box art and control-panel extras need native review. Popup and
  side-floating windows have [additional runtime limits](./authoring-exotic-frames.md#6-popup-and-side-floating-windows-r25r26).
- Ordinary classic content is owned by the application, not a scheme body
  pattern. Dialog/alert colours use `dctb`/`actb -14336` or Kaleidoscope grey.
- The toolkit has no `PICT` encoder. `addFinderIcons` covers folders and the Trash,
  not disks, documents, applications or alert icons.

## 10. Where the rules come from

- [Compositor model](./spec/compositor-spec.md) and [window widgets](./spec/engine/window-widgets.md).
- [Control family specs](./spec/README.md), linked by each source painter.
- [Resource catalog](./kaleidoscope-asset-catalog.md) and [Apple ids](./spec/apple-primary-source.md).
- Scheme `classic/README.md` files: exact-build compatibility observations, not admitted fidelity evidence.
