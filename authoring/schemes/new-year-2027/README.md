# Midnight 2027

A night sky at the stroke of midnight, for Happy New Year 2027. A gold and pink
firework breaks out of a navy title bar beside a foil title plate, and a solid
**2027** stands on the right under a cyan burst. The corner clock strikes twelve and
the scroll thumb is a pocket watch.

- [Art direction and geometry](concept/brief.md)
- [Sprites and how they were extracted](sprites/README.md)
- [Native compatibility checks and exact build hashes](classic/README.md)

The fireworks, year, clock and watch are the selected concept's own pixels, so
the frame is drawn at the concept's scale: a 54px document header with 15px
window buttons. Sky, stars, confetti, rules, the foil plate and every control
are drawn in code. The year sits in the fixed right corner, so documents and
movable dialogs always keep it. The burst drops whole in windows too narrow for it.

```sh
npm run author -- authoring/schemes/new-year-2027
npm run check:schemes
npm run capture:authoring -- authoring/schemes/new-year-2027
```

`preview.png` and `preview-sizes.png` show the browser render.

## About this theme

- **Made for Scriptoscope in 2026.** It is new work, not a conversion of an existing
  Kaleidoscope scheme.
- **Kaleidoscope-compatible.** `scheme.rsrc` is a real scheme file. It has been opened
  in Kaleidoscope 2.3.1 on an emulated System 7.5.5; the [native checks](classic/README.md)
  say what was tested. Scriptoscope is not affiliated with Kaleidoscope or its authors.
- **How it was made.** An AI image model generated the [concept](concept/brief.md) from
  the prompt saved beside it. The fireworks, year, clock and watch are that image's own pixels; everything else is
  drawn in code. See [the sprites](sprites/README.md).
  The code was written with AI coding agents and reviewed against the concept, in a
  browser and in Kaleidoscope.
- **Free to use.** Use it, share it or change it, at no cost, under the repository's
  [MIT license](../../../LICENSE).
