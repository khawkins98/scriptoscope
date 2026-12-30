# Try a Kaleidoscope desktop in a browser

This example for [#705](https://github.com/khawkins98/scriptoscope/issues/705)
pairs a Scriptoscope-managed Finder window with HTML menus, desktop patterns,
icons and a Control Strip. It shows how much a page can reuse through public APIs.
It reads menu colors and artwork with [`readMenuAppearance`](./runtime-api.md#menu-appearance).
The menus themselves belong to the example. It makes no claim of historical
pixel equivalence.

## Run it

Open it from [Examples](https://khawkins98.github.io/scriptoscope/showcase.html#examples)
on the project site, which publishes these files from `main` as written.
To run a checkout instead, use Node 26. Run `npm ci`, `npm run build` and
`python3 -m http.server 8000 --bind 127.0.0.1` from the repository root.
Open [1984](http://127.0.0.1:8000/examples/menu-bar/?theme=1984) or
[Crayon OS](http://127.0.0.1:8000/examples/menu-bar/?theme=crayon-os).

- Open File, press Right to reach View and use Up or Down to move.
  Enter runs a command. Escape returns focus to the title.
- Drag, resize, shade or close the Finder window. **File → Reset position**
  retrieves it.
- The strip steps through schemes, toggles the desktop pattern and reopens
  Finder. **Host only** clears the scheme.
- Hover an icon for its resource type and ID. The icons illustrate Finder
  roles and do not access your files.

## Which parts come from the scheme?

These counts describe the [18 bundled archives](../demo/themes-manifest.json)
plus the five [first-party schemes](../authoring/schemes/). The Appearance
panel reports each choice. A missing part falls back independently.

| Surface | Schemes | Source and limits |
| --- | ---: | --- |
| Finder window | 23 | Public `WindowManager` draws the frame and handles movement, resizing and title controls. |
| Window interior | 13 | The renderer already applies `bodyBackground.pattern`. The transparent icon grid lets it show through. |
| Desktop | 18 | Decoded [desktop pattern 17](./authoring-a-scheme.md) tiled at the selected scale. |
| Screen bar | 23 | 17 use artwork. Six use colors alone. |
| Dropdown | 23 | 17 use artwork, including a mixed set in Floppies. Six use colors alone. |
| Separator | 23 | 18 use divider images. Five use two rows of bar colors. |
| Pop-up buttons | 23 | `composePopupButton` draws both selects in the Appearance panel, at 1×. The native controls keep the list and keyboard. |
| Finder icons | 20 | Eighteen complete sets of six, five icons in Platinum 8 and three in Slimes. |
| Control Strip | 20 | `composeBevelButton` faces. There is no public API for dedicated strip artwork. The layout, symbols and actions belong to the host. |

## How the pieces fit together

Data flows one way, from a scheme to the page. A host that uses a framework
can call `readMenuAppearance`, take css.js and replace the rest.

| File | Responsibility |
| --- | --- |
| [`readMenuAppearance`](./runtime-api.md#menu-appearance) | Part of the package. Reads the menu resources as plain data in source pixels, with their origin. |
| [`composePopupButton`](./runtime-api.md#pop-up-buttons) | Part of the package. Draws one closed pop-up button. |
| [resources.js](../examples/menu-bar/resources.js) | Decodes one image. A failure costs only that part. |
| [css.js](../examples/menu-bar/css.js) | Applies scale and the choices below. Returns CSS custom properties. |
| [desktop.js](../examples/menu-bar/desktop.js) | Reads icons, bevels, pop-up buttons and the desktop pattern. Mounts the Finder window. |
| [host.js](../examples/menu-bar/host.js) | Owns commands, focus, loading and disposal. Knows no resource IDs. |

The host prepares a replacement before swapping the window and styles. A
superseded load cannot replace the current desktop, and a failed one restores
the plain host.

## Choices this page makes

These are browser choices. They are not reconstructions of the original drawing.

**Legibility.** Labels need at least 4.5 to 1 contrast. The page departs from
the scheme as little as that allows, in this order.

1. Keep authored ink that already reads against the solid color, or against
   nine tenths of a pattern's pixels. Border artwork that reaches behind the
   letters gets the same test.
2. On a solid color, move the ink away from its paper just far enough. If no
   ink in that direction works, move the paper, unless border artwork was drawn
   around it.
3. Otherwise outline each letter by one source pixel.

An authored shadow stays when it is distinct and readable. An unavailable
command uses the midpoint of ink and paper at a 1.8 display gamma. That
approximates the [observed gray](./research/menu-observations/2026-12-29/README.md#disabled-text-and-the-graphics-device).

**Layout.** At 1× the bar is 20 pixels high and each command 16. Commands grow
to at least 40 CSS pixels for a coarse pointer. A menu shares its top outline
with the last row of the bar. Border artwork brings its own outline.

**Highlight.** A menu shows one, and hover moves focus with it. If a solid
highlight matches the menu, the page swaps ink and paper. Forced colors use
system colors for edges, separators and pressed buttons.

**Separators.** Both ends keep their width and the middle repeats between them,
with the last repeat cropped. The artwork starts one source pixel left of the
commands and ends two to the right, and those columns are clipped, because the
menu outline covers them in the Finder.

## Compared with the Finder

We drew the Finder's own File commands in this page at 1× and compared a
162 × 120 pixel crop with the [System 7.5.5 survey](./research/menu-observations/2026-12-29/README.md)
for the bundled archives and Reference. The captures are private and use an indexed display, so
their colors differ from the browser's by design.

Command rows, text columns and the left outline fall in the same place wherever
a plain background allows the measurement. Divider rows match in 16 schemes.
Textured menus in Crayon OS and 1990 prevent an exact count, and Windows 3.1
follows its later first-selection capture, one row above the survey.

These gaps remain.

- **Color palettes.** Finder draws a pale line inside the outline of menus
  without border artwork. We don't know which color supplies it.
- **1990.** Finder dithers unavailable commands and parts of the divider.
  The browser uses solid colors.
- **Legibility.** The browser adjusts low-contrast colors in Slimes,
  Platinum 8, 1984 and 1991 evolution. It outlines letters over artwork in
  Animals, Monkey Paradise, 1990 and 1991 evolution. Finder does neither.
- **Lettering.** Charcoal 12 stands in for the system font.
- **Not compared.** The right and bottom edges of a menu, submenus,
  keyboard shortcuts, 2× output against a real display and color accuracy.

## Check it

Install the Playwright browsers with `npx playwright install chromium firefox webkit`.
Run `node examples/menu-bar/check.mjs` and repeat with `--webkit`. After
`npm run build:demo`, add `--site` to check the published copy. Every PR checks
both copies in Chromium. The extended rendering workflow, part of the release
gate, checks the published copy in Firefox and WebKit.

These checks describe this browser page. The reader has its own
[contract](./spec/engine/menu-appearance.md) and acceptance tests.
