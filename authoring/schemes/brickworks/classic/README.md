# Brickworks in real Kaleidoscope 2.3.1

The `builders-*.png` and `refinement-*.png` captures are native 640×480, 1× visual compatibility
illustrations, **not** admitted fidelity evidence. Historical upscales and
full earlier notes remain in the
[archive](https://github.com/khawkins98/scriptoscope/tree/6c4067db5c760d617435188b5fb3e5c20a7e86d4/authoring/schemes/brickworks/classic).

## Current build: Finder icons — 2026-12-30

- `scheme.rsrc` SHA-256: `cafca48395d26a492b3f5847103541ebaf3064b76e60b529131bb673ccea9949`
- `scheme.bin` SHA-256: `b0d8c535ea130793cea944f2670c4dd16897949623580c89e9395e0ba633cc88`

This build adds 102 resources, 17 folder and Trash icon families, to the build
below. Nothing else changed, so its observations and its slow redraw still apply.

Runs of these exact bytes, on a busy host:

- One patient run dragged a window over two others, opened and quit Find File, then
  duplicated a file. Finished with the file
duplicated and no error.
- One run opened the scheme and restarted the Mac. The scheme and its icons were in
  use afterwards.
- One earlier run is not counted: input arrived while the guest was still painting,
  so the restart never happened. It showed no error.

| Capture | Observation |
|---|---|
| `icons-after-restart.png` | System Folder (partly covered) and desktop: yellow brick folders, and a brick bin with loose bricks for the full Trash |

The Finder kept its old icons until the restart, as it did with the bundled scheme
1990. Launcher Items has no icon here and keeps the system's. Not seen natively:
the empty Trash, small icons, and the private, shared, owned, drop and mounted folders.

## Build before — 2026-12-30

- `scheme.rsrc` SHA-256: `63b39c3e10942646012f1aa740976cf3a49c74a5dbadb12cc92b3c513628c7a1`
- `scheme.bin` SHA-256: `99a3961efdab321d4c74d6e60863aba298864d4a869ed341e986274d1692424b`

Only the resource attribute byte differs from the build just before
(`scheme.rsrc` SHA-256 `e1cb5df41f15c1d163e7d5e46c42ef874832e68345cfd72bbb43aefa49f66dc8`):
every resource now loads into the system heap. Resource data is identical, so
the earlier observations still describe this art. See the [system-heap fix](../../../../docs/authoring-a-scheme.md#48-test-in-real-kaleidoscope).

Each run opened the scheme file from the Finder instead of through **Select
Scheme…**. With two other Finder windows open, it dragged a window over them,
opened and quit Find File, then duplicated a file.

Seven of eight patient runs of these exact bytes ended with the file duplicated
and no error. One was still redrawing at its last capture. The drag itself did
not register in two of the seven, because the guest was still painting when the
mouse moved. The build before crashed in all six comparable runs.

**Known limitation: slow in classic.** The document frame (184×190, 34,960 bytes) is past
classic's [32,767-byte limit](../../../../docs/authoring-a-scheme.md#48-test-in-real-kaleidoscope).
With 64 MB of guest memory, opening the scheme takes about 12 seconds and a redraw
after a drag about 3. Schemes within the limit redraw in under a second. Wait for the
redraw before sending input.

| Capture | Observation |
|---|---|
| `builders-window-moved.png` | Finder window dragged over two others; crane and windows behind redraw |
| `builders-find-file.png` | Yellow brick popup buttons and the default ring |
| `builders-duplicated.png` | Finder after duplicating a file; no error |

The build before added 60 bevel-button and popup resources and two utility extras
to the one below, and corrected the utility pressed strip. Bevel buttons were not
used by any application in these runs.

## Earlier build and conditions


- `scheme.rsrc` SHA-256: `2dc4d52b498a5c274ba9c285e17f001d783a87725a96683f2e25d8d0338f9de7`
- `scheme.bin` SHA-256: `7fc014bf49f69dc05b99fc8119760ea21b4b060112fa5f47322842433a310957`

Tested with System 7.5.5 / Kaleidoscope 2.3.1 in Basilisk II JS/WASM,
8 bpp, 640×480, 64 MB, sound off. Exact packages were staged on stopped HFS
media, then selected through native **Select Scheme…** using fresh seed copies.
No loader error or guest crash occurred; guest Shutdown and audible sounds were
not tested. See the [shared conditions](https://github.com/khawkins98/scriptoscope/blob/19d09d5927aa2bce55b7b76a14e33576cccef2b5/authoring/schemes/kingfisher/classic/README.md#captured-build-and-conditions)
and [maintainer procedure](../../../../docs/authoring-a-scheme.md#48-test-in-real-kaleidoscope).

## Observations

- Panel and About load; text fits.
- Crane, brick courses and stud row over the title draw at both widths.
  Finder and picker show the red-brick icon.
- Short/wide control-panel and Standard File buttons show the revised stud
  row. Normal Desktop/Cancel, default Select and held normal/default states
  were inspected. Labels remain readable, but studs sit close to the glyph
  tops on short classic controls.
- This covers actual native control sizes, not an exhaustive synthetic
  button-size or progress-bar matrix.

| Current capture | Observation |
|---|---|
| `refinement-desktop.png` | Wide Finder frame and desktop |
| `refinement-control-panel.png` | Selected scheme; classic options enabled |
| `refinement-about.png` | Fitted text and icon |
| `refinement-scheme-picker.png` | Native picker and short/wide buttons |
| `refinement-narrow.png` | Narrow title behavior |
| `refinement-menu-open.png` | File menu held open |
| `refinement-default-pressed.png` | Default button held |
| `refinement-normal-pressed.png` | Normal Cancel held |

## Earlier evidence

The [archive](https://github.com/khawkins98/scriptoscope/tree/6c4067db5c760d617435188b5fb3e5c20a7e86d4/authoring/schemes/brickworks/classic)
retains pre-refinement captures, hashes and stud-phase comparisons. At two
widths, classic and web showed the same three-run tiling structure, with
partial tiles differing around their differently sized title plates. Chicago
12 produced a narrower plate; very narrow windows truncated the title and
allowed the crane to overhang a neighboring window. These are observations
of earlier builds, not fidelity goldens.

The palette showed no banding; crane/brick masks exposed the desktop. Finder
flags `0x0400` enable the custom Finder icon; highlighted picker rows can show
generic icons ([picker observations](../../castle/classic/README.md#earlier-evidence)).
Finder Colors is disabled under System 7; Finder Icons, Accent Color and
Alternate Checkboxes were not shipped. See
[R16](../../../../docs/authoring-exotic-frames.md#2-art-outside-the-body--irregular-silhouettes-r13r19)
for general web/classic frame differences.
