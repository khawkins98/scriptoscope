# Bonn

Bonn landmarks above a sandstone title bar, cherry blossoms at the left corner,
and a bridge over the Rhine below. The Minster, Rathaus, Post Tower, bough and
bridge are extracted from the selected concept; repeating canopy, masonry and
water stay in code.

- [Art direction and geometry](concept/brief.md)
- [Editable PNGs and reproducible extraction](sprites/README.md)
- [Native compatibility checks and exact build hashes](classic/README.md)

The landmark caps move with the title and disappear at narrow widths. Fixed
corners retain the bough and Post Tower. Custom 26px window medallions have
matching pressed masks; the bridge's transparent arch reveals the river.

```sh
npm run author -- authoring/schemes/bonn
npm run check:schemes
npm run capture:authoring -- authoring/schemes/bonn
```

This is an original, unofficial scheme with no connection to the City of Bonn
or the institutions depicted. Its shield is a stylised emblem inspired by the
city's arms. The buildings are concept-derived pixel art, not traced photographs.

## About this theme

- **Made for Scriptoscope in 2026.** It is new work, not a conversion of an existing
  Kaleidoscope scheme.
- **Kaleidoscope-compatible.** `scheme.rsrc` is a real scheme file. It has been opened
  in Kaleidoscope 2.3.1 on an emulated System 7.5.5; the [native checks](classic/README.md)
  say what was tested. Scriptoscope is not affiliated with Kaleidoscope or its authors.
- **How it was made.** An AI image model generated the [concept](concept/brief.md) from
  the prompt saved beside it. The landmarks, cherry bough and bridge are that image's
  own pixels; everything else, including Beethoven, is drawn in code. See [the sprites](sprites/README.md).
  The code was written with AI coding agents and reviewed against the concept, in a
  browser and in Kaleidoscope.
- **Free to use.** Use it, share it or change it, at no cost, under the repository's
  [MIT license](../../../LICENSE).
