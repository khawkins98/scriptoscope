# Castle

A stone keep with conical roofs, pennants and a red title banner. The
[concept brief](concept/brief.md) defines its art direction. `frames.mjs`
and `stone.mjs` combine repeating masonry with fixed towers and slits.

Keep interior mortar and highlights close to the stone faces so the keep
reads as large masses and the banner remains the focal point. Silhouette
outlines and openings carry the stronger contrast. The body uses a flat 8×8
parchment pattern to keep live text readable.

```sh
npm run author -- authoring/schemes/castle
npm run check:schemes
npm run capture:authoring -- authoring/schemes/castle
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
  the prompt saved beside it. All of the artwork is drawn in code to match it.
  The code was written with AI coding agents and reviewed against the concept, in a
  browser and in Kaleidoscope.
- **Free to use.** Use it, share it or change it, at no cost, under the repository's
  [MIT license](../../../LICENSE).
