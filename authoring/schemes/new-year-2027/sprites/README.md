# Midnight 2027 concept sprites

These transparent PNGs hold pixels sampled from the original
[`concept.jpg`](../concept/concept.jpg). Nothing was redrawn or scaled.

| Asset | Position in art pixels (x, y) | Size | Palette | Used for |
|---|---|---|---|---|
| `burst.png` | 24, 0 | 49×51 | 56 | document, movable-dialog and dialog headers; scheme icon |
| `cyan-burst.png` | 172, 15 | 28×20 | 16 | above the year; utility corner |
| `year.png` | 175, 34 | 55×18 | 20 | fixed right corner |
| `clock.png` | 221, 151 | 18×19 | 20 | document's bottom-right corner |
| `watch.png` | 221, 84 | 15×20 | 20 | scroll thumb, alert crest, grow box |

The concept is pixel art on a 3.742px grid whose origin is (243.908, 200.716)
in the 1200×896 image. Each output pixel is the median of 16 samples around the
centre of its grid cell, where JPEG noise is lowest. A colour test, plus a circle
for the two clocks, separates each ornament from the navy sky. All alpha is 0 or 255.

Each sprite has its own small palette, because a frame may use at most 256
colours. One palette fitted to a whole frame merged the rare pinks into gold and
the cyans into blue. Separate palettes also mean a new sprite cannot change the
colours of existing ones.

To reproduce, convert the original JPEG losslessly first:

```sh
sips -s format png authoring/schemes/new-year-2027/concept/concept.jpg --out /tmp/concept.png
node authoring/schemes/new-year-2027/concept/extract-assets.mjs /tmp/concept.png /tmp/midnight-sprites/
```

[`art.mjs`](../art.mjs) reads the PNGs at 1×. Inactive windows use a greyscale
version of the same pixels.
