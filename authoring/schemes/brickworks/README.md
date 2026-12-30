# Brickworks

Glossy toy bricks with a crane, a studded title bar and a green baseplate.
The [concept brief](concept/brief.md) defines the art direction. Plastic
surfaces, studs and the crane are procedural; `concept-pieces.mjs` holds the
small corner sprite with shared active/inactive palette roles.

Button faces use `cinf.tileSides` to repeat a complete stud band. A 26px source
with 9px fixed corners leaves an 8px repeat: one 6px stud and its 2px gap.
Keep the full stud inside the 6px side thickness. Check short and long labels,
pressed/disabled states and the separate default ring when editing it.

```sh
npm run author -- authoring/schemes/brickworks
npm run check:schemes
npm run capture:authoring -- authoring/schemes/brickworks
```

`preview.png` and `preview-sizes.png` show the browser render.
[Native checks](classic/README.md) record capture conditions and build hashes.

## About this theme

- **Made for Scriptoscope in 2026.** It is new work, not a conversion of an existing
  Kaleidoscope scheme.
- **Kaleidoscope-compatible.** `scheme.rsrc` is a real scheme file. It has been opened
  in Kaleidoscope 2.3.1 on an emulated System 7.5.5; the [native checks](classic/README.md)
  say what was tested. Scriptoscope is not affiliated with Kaleidoscope or its authors.
- **How it was made.** An AI image model generated the [concept](concept/brief.md) from
  the prompt saved beside it. Nearly all of the artwork is drawn in code to match it; the small corner sprite is
  placed pixel by pixel. It is a generic building toy, with no
  brand name, logo, minifigures or lettering from any toy maker.
  The code was written with AI coding agents and reviewed against the concept, in a
  browser and in Kaleidoscope.
- **Free to use.** Use it, share it or change it, at no cost, under the repository's
  [MIT license](../../../LICENSE).
