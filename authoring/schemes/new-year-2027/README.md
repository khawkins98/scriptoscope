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
