# Castle in real Kaleidoscope 2.3.1

The `builders-*.png` and `refinement-*.png` captures are native 640×480, 1× visual
compatibility illustrations, **not** admitted fidelity evidence. Historical upscales and
full earlier notes remain in the
[archive](https://github.com/khawkins98/scriptoscope/tree/6c4067db5c760d617435188b5fb3e5c20a7e86d4/authoring/schemes/castle/classic).

## Current build: Finder icons — 2026-12-30

- `scheme.rsrc` SHA-256: `497767214cd47d6d6ef6ac0ce66e595063d2a1e81bfb0accba279609ff8f05fb`
- `scheme.bin` SHA-256: `10cc070dee9c207ad938497e78cb53add11f5d9b815f93f1071751399380010e`

This build adds 102 resources, 17 folder and Trash icon families, to the build
below. Nothing else changed, so its observations still describe the rest.

One run of these exact bytes opened the scheme file from the Finder, dragged a
window over two others, opened and quit Find File, duplicated a file and restarted
the Mac, with no error. The scheme and its icons were in use after the restart.

| Capture | Observation |
|---|---|
| `icons-after-restart.png` | System Folder and desktop: oak gates with gold emblems, and a full barrel for the Trash |

The Finder kept its old icons until the restart, as it did with the bundled scheme
1990. Launcher Items has no icon here and keeps the system's. Not seen natively:
the empty Trash, small icons, and the private, shared, owned, drop and mounted folders.

## Build before — 2026-12-30

- `scheme.rsrc` SHA-256: `2f7b67286cf766049b4b407680e09f7de65bcc4ae3996c609e6089c496934597`
- `scheme.bin` SHA-256: `f3c357c1e5b2dd50374b93bba9d44f792369ca2976c89cb48b8b95d5366badcf`

Only the resource attribute byte differs from the build just before
(`scheme.rsrc` SHA-256 `b84c8c3460e2f04d07eb3b669642e4abb1b41900d1d610bb82261a483229de1e`):
every resource now loads into the system heap. Resource data is identical, so
the earlier observations still describe this art. See the [system-heap fix](../../../../docs/authoring-a-scheme.md#48-test-in-real-kaleidoscope).

Each run opened the scheme file from the Finder instead of through **Select
Scheme…**. With two other Finder windows open, it dragged a window over them,
opened and quit Find File, then duplicated a file.
All four runs of these exact bytes completed every step.

The build before added 60 bevel-button and popup resources to the earlier one
below.

| Capture | Observation |
|---|---|
| `builders-window-moved.png` | Finder window dragged; frame and windows behind it redraw |
| `builders-find-file.png` | Oak popup buttons with gold arrows; text and arrow pieces join without a seam |
| `builders-popup-open.png` | Popup held open over its menu |
| `builders-duplicated.png` | Finder after duplicating a file; no error |

Bevel buttons load but no application in this run used them, so their native
drawing is untested.

## Earlier build and conditions

- `scheme.rsrc` SHA-256: `5f3080458325200015549c2b53145baa33f1ee4f291644fc7eb16641b6e2ab6b`
- `scheme.bin` SHA-256: `5420a108ea7cc1a166707147bbaf0372a90355f64596c1bccc0bca92e48097cf`

Tested with System 7.5.5 / Kaleidoscope 2.3.1 in Basilisk II JS/WASM,
8 bpp, 640×480, 64 MB, sound off. Exact packages were staged on stopped HFS
media, then selected through native **Select Scheme…** using fresh seed copies.
No loader error or guest crash occurred; guest Shutdown and audible sounds were
not tested. See the [shared conditions](https://github.com/khawkins98/scriptoscope/blob/19d09d5927aa2bce55b7b76a14e33576cccef2b5/authoring/schemes/kingfisher/classic/README.md#captured-build-and-conditions)
and [maintainer procedure](../../../../docs/authoring-a-scheme.md#48-test-in-real-kaleidoscope).

## Observations

- Panel and About load; text fits.
- The revised plain body pattern is visible in the panel; Finder icon windows
  retain Finder's own body treatment.
- Tower/merlon frame and red banner draw at both captured widths. File menu,
  picker icons and held default Select button were inspected.

| Capture | Observation |
|---|---|
| `refinement-desktop.png` | Wide Finder frame and desktop |
| `refinement-control-panel.png` | Selected scheme; classic options enabled |
| `refinement-about.png` | Fitted text and icon |
| `refinement-scheme-picker.png` | Native picker and short/wide buttons |
| `refinement-narrow.png` | Narrow title behavior |
| `refinement-menu-open.png` | File menu held open |
| `refinement-default-pressed.png` | Default native button held |

## Earlier evidence

The [archive](https://github.com/khawkins98/scriptoscope/tree/6c4067db5c760d617435188b5fb3e5c20a7e86d4/authoring/schemes/castle/classic)
retains pre-refinement captures, hashes and full run notes. Repeated picker
checks found that highlighted rows lose their custom icon for that list;
this was not a Castle-specific load failure. Finder flags `0x0400` enable the
custom Finder icon, but picker icons do not require the flag.

Chicago 12 produces a narrower title plate than the browser font. Finder
Colors is disabled under System 7; Finder Icons, Accent Color and Alternate
Checkboxes were not shipped. Above-bar menu clipping was not tested. See
[R16](../../../../docs/authoring-exotic-frames.md#2-art-outside-the-body--irregular-silhouettes-r13r19)
for general web/classic frame differences.
