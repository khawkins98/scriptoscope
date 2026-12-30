# Menu appearance reader

This is a browser API contract. It says how the runtime reads a scheme's menu
artwork into plain data. It draws nothing and makes no claim about historical
rendering. The host keeps its labels, layout, focus, shortcuts and commands,
and decides about contrast. Resource roles and fallbacks here are compatibility
policy for this API.

## Public surface

Export the function and its types from the renderer entry, so the main entry
carries them too.

```ts
readMenuAppearance(theme: ThemeInput): Promise<MenuAppearance>

type MenuColor = readonly [number, number, number];   // display RGB, 0 to 255

interface MenuBorder {
  readonly pixels: PixelBuffer;                       // transparent where the body shows
  readonly corner: number;                            // size of the four corner squares
  readonly side: number;                              // thickness of the bands between them
  readonly tile: boolean;                             // repeat the middle, or extend its first strip
}
interface MenuSurface {
  readonly fill: MenuColor;
  readonly pattern?: PixelBuffer;                     // one repeat
  readonly border?: MenuBorder;
}
interface MenuLabelSurface extends MenuSurface {
  readonly ink: MenuColor;
  readonly shadow?: MenuColor;
}

type MenuBarAppearance =
  | { readonly source: 'artwork' | 'colors'; readonly surface: MenuSurface;
      readonly title: MenuLabelSurface; readonly selectedTitle: MenuLabelSurface }
  | { readonly source: 'none' };
type DropdownAppearance =
  | { readonly source: 'artwork' | 'colors'; readonly surface: MenuLabelSurface;
      readonly selectedItem: MenuLabelSurface }
  | { readonly source: 'none' };
type MenuDividerAppearance =
  | { readonly source: 'artwork'; readonly pixels: PixelBuffer; readonly corner: number;
      readonly middle: { readonly x: number; readonly width: number } }
  | { readonly source: 'colors'; readonly rows: readonly [MenuColor, MenuColor] }   // upper, lower
  | { readonly source: 'none' };

interface MenuAppearanceIssue {
  readonly resourceId: number;                        // the color icon that names the part
  readonly part: 'face' | 'border' | 'pattern' | 'palette' | 'divider';
  readonly reason: 'ambiguous' | 'missing' | 'size-mismatch' | 'decode-failed';
  readonly error?: unknown;                           // decode-failed only
}
interface MenuAppearance {
  readonly bar: MenuBarAppearance;
  readonly dropdown: DropdownAppearance;
  readonly divider: MenuDividerAppearance;
  readonly issues: readonly MenuAppearanceIssue[];
}
```

Lengths and coordinates are source pixels, zero based. A manifest without any
chrome elements gives `none` for every part and no issues. Omit an optional field
that has no value. Do not set it to `undefined`.

## Resources

Match color icons by their signed source ID in the theme's own manifest. Never
parse names or asset paths, and never consult the base theme.

| Color icon | Role | Read as |
| --- | --- | --- |
| −12240 | bar surface | paired face |
| −12239 | title | paired face |
| −12238 | selected title | paired face |
| −12237 | dropdown surface | paired face |
| −12236 | selected item | paired face |
| −12235 | divider | paired divider |
| −12288 | bar and title | older palette |
| −12287 | selected title and selected item | older palette |
| −12272 | dropdown surface | older palette |

| # | Condition | Result |
| --- | --- | --- |
| R1 | No element has the ID | The resource is absent. Report no issue. A load creates no element for an icon it can't decode, so that icon counts as absent. |
| R2 | More than one element has the ID, or the only one declares its color samples unavailable | Unusable. Report `ambiguous` with part `face`, `palette` or `divider` by role. Check this before R3. |
| R3 | A paired role whose element has a geometry record ID other than its own ID, or none | Unusable. Report no issue. |

## Paired faces

| # | Condition | Result |
| --- | --- | --- |
| F1 | No background sample | No face. Don't read its artwork or pattern, and report no issue for them. |
| F2 | A role that carries a label has no text sample | No face, as in F1. The bar surface carries no label: never give it ink or a shadow. |
| F3 | Otherwise | `fill` and `ink` are the display RGB of the background and text samples. |
| F4 | The emboss decision is `present` and the sample exists | `shadow` is its display RGB. Any other decision gives no shadow. |
| F5 | The corner is a positive integer, the side is an integer of 0 or more, and both dimensions exceed twice the corner | Read the artwork. Otherwise the face has colors only: no border and no pattern, and no issue. |
| F6 | The artwork decodes at the declared size | `border.pixels` is a copy in which every body pixel is fully transparent, as defined below. Keep every other pixel and its alpha. `corner`, `side` and `tile` follow the geometry record. |
| F7 | The artwork fails to decode or has another size | Colors only, and no pattern. Report `decode-failed` or `size-mismatch` with part `border`. |
| F8 | F6 applies and the element names a body pattern present in the manifest's catalog | `pattern` holds its decoded pixels. If decoding fails, omit it and report `decode-failed` with part `pattern`. |
| F9 | F6 applies and the named body pattern is not in the catalog | Omit it and report `missing` with part `pattern`. |

A pixel belongs to the border when it lies in one of the four `corner` squares,
or in a band between them: within `side` pixels of the top or bottom edge and
outside the corner columns, or within `side` pixels of the left or right edge
and outside the corner rows. Every other pixel is body. The side can be smaller
or larger than the corner. Color samples in the body never reach a host, but one
that a scheme places in the border is part of its artwork.

A host paints `pattern`, or `fill` when there is none, over the whole surface and
draws the border on top. Between the corners a tiled border repeats all of its
middle. An untiled one extends the first middle column of the top and bottom
bands and the first middle row of the side bands. This is the geometry of
[other control faces](../control-face-geometry.md), applied to menus as policy.

The body pattern is the element's `bodyPattern` key, never `bgPattern`. A pattern
has no declared size to compare with. An element that names no body pattern gives
no pattern and no issue. Loaders clear the key when the scheme lacks the pattern,
so F9 covers manifests from other sources.

## Older palettes

Each palette is a small color icon with colors at fixed points (x, y).

| Color icon | Required size | Fill | Ink | Shadow | Divider rows, upper then lower |
| --- | --- | --- | --- | --- | --- |
| −12288 | 20 × 8 | (8, 1) | (8, 2) | (8, 3) | (8, 4), (8, 5) |
| −12287 | 8 × 4 | (1, 0) | (2, 1) | (6, 3) | |
| −12272 | 8 × 4 | (1, 0) | (2, 1) | (6, 3) | |

| # | Condition | Result |
| --- | --- | --- |
| P1 | The declared size differs from the table | Unusable. Don't decode it. Report `size-mismatch` with part `palette`. |
| P2 | The element has an opaque companion | Sample the companion. Do not fall back to the ordinary image if the companion fails. |
| P3 | It has none, as with a one-bit icon or a load that did not prepare one | Sample the ordinary image. |
| P4 | The image fails to decode, or decodes at another size than declared | Unusable. Report `decode-failed` or `size-mismatch` with part `palette`. |
| P5 | The sampled pixel is not fully opaque | That color is missing. Transparent black is not evidence of black. |
| P6 | Fill and ink are both present | The palette gives a face with those colors, and a shadow when that color is present. An opaque companion always supplies one. |
| P7 | Fill or ink is missing | No face. Report no issue. |

Some palettes store these colors under a clear mask, so every ordinary theme
load must prepare an opaque companion for the three palette IDs. Register them
with the engine's other loader needs. This needs no loader option. An explicit
`iconBlitCicnIds` list still replaces the defaults, and P3 then applies.

## Choosing a set

Never mix paired and older faces inside one group. Choose each group separately.

| # | Group | Condition | Result |
| --- | --- | --- | --- |
| G1 | bar | paired bar surface, title and selected title all give faces | Use them. |
| G2 | bar | otherwise, −12288 and −12287 both give faces | `surface` has the −12288 fill only. `title` is the −12288 face. `selectedTitle` is the −12287 face. |
| G3 | dropdown | paired dropdown surface and selected item both give faces | Use them. |
| G4 | dropdown | otherwise, the ordinary palette and −12287 both give faces | Use them. The ordinary palette is −12272. Use −12288 in its place only when no element has ID −12272. |
| G5 | either | none of the above | `{ source: 'none' }` |

`source` is `artwork` when at least one face in the group has a border, and
`colors` when none has.

## Divider

| # | Condition | Result |
| --- | --- | --- |
| MD1 | −12235 is usable, its corner is an integer from 0 to one less than its width, and its artwork decodes at the declared size | `artwork`. `pixels` keeps its transparency. |
| MD2 | Its corner is outside that range or absent | Not usable. Report no issue. |
| MD3 | Its artwork fails to decode or has another size | Not usable. Report `decode-failed` or `size-mismatch` with part `divider`. |
| MD4 | MD1 does not apply and both divider rows of −12288 have opaque colors | `colors`, even when the two are equal. The palette's own fill and ink do not matter here. |
| MD5 | Otherwise | `{ source: 'none' }` |

`middle.x` is the corner. `middle.width` is 1 when the geometry record doesn't
tile. When it does, it is the image width less two corners, or 0 when that is
negative. A host repeats those columns between two ends that are each `corner`
wide, and leaves the space empty when the width is 0. The
measurements cover ends that overlap by one column. Using the same rule for
other overlaps, and for a middle of exactly 0, is this API's policy.

## Issues, failures and lifetime

| # | Requirement |
| --- | --- |
| L1 | One unusable resource costs only its own part. It never rejects the call. This assumes a manifest that matches its types. A malformed one may reject. |
| L2 | Report each resource and part at most once, including −12288, which serves several roles. Order issues as in the resource table. |
| L3 | Report an issue even when an older palette or another part covers for it, and even when the palette it names was not chosen. |
| L4 | If the theme is already disposed, or is disposed before the result settles, reject with an `AbortError`. Never report disposal as an issue or as `none`. A disposed base rejects the call too, as in every other renderer, even though this API never reads from it. A decode that itself rejects with an `AbortError` rejects the call. |
| L5 | Read the manifest and capture every asset before the first asynchronous step. Changes to the manifest after the call have no effect. |
| L6 | Every returned buffer belongs to the caller. Changing one affects neither the theme, a later call nor another part of the same result. The same holds for every other returned object, including color arrays: share none between parts, and none with the manifest. An issue's `error` is the original object, so two issues may share one. |
| L7 | The result stays usable after the theme is disposed. |
| L8 | Accept both owned and URL-backed themes, with the same result. |

## Not covered

Drawing, menu metrics, contrast adjustment, dimmed text, submenu arrows,
check marks, command keys, fonts, dithering and the effects of an earlier
scheme are outside this contract. The procedural `platinumMenuBar`,
`platinumMenu` and `platinumPopupMenu` helpers do not change.
