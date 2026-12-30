# Try a Kaleidoscope desktop in a browser

This [host experiment for #705](https://github.com/khawkins98/scriptoscope/issues/705)
pairs a Scriptoscope-managed Finder window with HTML menus, desktop patterns,
icons and a Control Strip. It tests how much a host can reuse through public APIs.
It reads menu colors and artwork with [`readMenuAppearance`](./runtime-api.md#menu-appearance).
The menus themselves belong to the example. It makes no claim of historical
pixel equivalence.

## Run it

Open it from [Examples](https://khawkins98.github.io/scriptoscope/showcase.html#examples)
on the project site. The site publishes these files from `main` as written, at the same relative path.
To run a checkout instead:

With Node 26, run `npm ci`, `npm run build` and
`python3 -m http.server 8000 --bind 127.0.0.1` from the repository root.
Open [1984](http://127.0.0.1:8000/examples/menu-bar/?theme=1984) or
[Crayon OS](http://127.0.0.1:8000/examples/menu-bar/?theme=crayon-os).

- Open File, press Right to reach View and use Up or Down to move.
  Enter runs a command. Escape returns focus to the title. Tab follows
  native disclosure and button order. Hovering moves the same highlight.
- Close the Finder window to see its commands become unavailable.
- Drag, resize or shade the Finder window. Use **File → Reset position**
  to retrieve it. Changing scheme or scale starts a fresh window preview.
  A closed window stays closed.
- The strip steps through schemes, toggles the desktop pattern and reopens
  Finder. **Host only** clears the scheme. Try **Platinum 8** to see a
  palette-based menu with a themed window and partial icon set.
- Hover an icon for its resource type and ID. The icons illustrate Finder
  roles and do not access your files.

## Which parts come from the scheme?

These counts describe the [18 bundled archives](../demo/themes-manifest.json)
plus [Reference](../authoring/schemes/scriptoscope/meta.json). The Appearance
panel reports each choice. A missing component falls back independently.

| Surface | Schemes | Source and limits |
| --- | ---: | --- |
| Finder window | 19 | Public `WindowManager` draws the frame and handles movement, resizing and title controls. |
| Window interior | 9 | The renderer already applies `bodyBackground.pattern`. The transparent icon grid lets it show through. |
| Desktop | 14 | Decoded [desktop pattern 17](./authoring-a-scheme.md) tiled at the selected scale. The host offers a plain background too. |
| Screen bar | 19 | 13 use artwork. Six use colors alone. |
| Dropdown | 19 | 13 use artwork, including a mixed set in Floppies. Six use colors alone. |
| Separator | 19 | 14 use divider images. Five use two rows of bar colors. |
| Finder icons | 16 | Fourteen complete sets of six, five icons in Platinum 8 and three in Slimes. |
| Control Strip | 16 | Scheme bevels for normal and pressed modules. The toolbar layout, symbols and actions belong to the host. |

The desktop tile is separate from the window fill. Crayon OS uses the same
pattern for both. In 1984 the blue desktop and the window texture differ.
The example reads the selected scheme only. It does not unwrap separate
wallpaper files, desktop clippings or companion applications from an archive.

[desktop.js](../examples/menu-bar/desktop.js) checks the decoded icon index
for Folder (−3999), System Folder (−3983), Control Panels (−3976), Extensions
(−3973), Control Strip Modules (−3962) and Trash (−3993). It prefers large
color icons and uses an explicit placeholder when absent. Named entries in
the collection inform these assignments. Individual resources can lack names.
The Control Strip Modules **folder** is separate from strip artwork. I found
no dedicated strip compositor in the public API, so the example uses
`composeBevelButton` and labels those results as scheme bevels.

## How the pieces fit together

Data flows one way, from a scheme to the page. A host that uses a framework
can call `readMenuAppearance`, take css.js and replace the rest.

| File | Responsibility |
| --- | --- |
| [`readMenuAppearance`](./runtime-api.md#menu-appearance) | Part of the package. Reads the menu resources as plain data in source pixels, with their origin. |
| [resources.js](../examples/menu-bar/resources.js) | Decodes one image. A failure costs only that part. |
| [css.js](../examples/menu-bar/css.js) | Applies scale and [legibility policy](./menu-bar-appearance.md). Returns CSS custom properties. |
| [desktop.js](../examples/menu-bar/desktop.js) | Reads icons, bevels and the desktop pattern. Mounts the Finder window. |
| [host.js](../examples/menu-bar/host.js) | Owns commands, focus, loading and disposal. Knows no resource IDs. |

Try these examples at both scales.

- **Apple Lisa** combines a palette with a separate dotted divider. The
  divider keeps its ends and repeats its middle across the available width.
  **Windows 95** extends one middle column instead. In **Floppies** the
  ends overlap. The same rule still extends the column after the first end.
- **Slimes** uses older palette images. Some colors sit under a clear mask,
  so every theme load prepares opaque companions for those images. The original
  masked images stay available for drawing. **System 7 Nostalgia Silver** borrows its
  ordinary dropdown colors from the bar.
- **Animals** puts lettering on a texture. The browser keeps real text and
  outlines each letter where the pattern would hide it. **Crayon OS** is
  quiet enough to need no outline.
- **Dolphin SOM** names a title pattern the example can't resolve. It keeps
  the border artwork and fills the center with the scheme's sampled color.

## Compared with the Finder

We drew the Finder's own File commands in this page at 1× and compared a
162 × 120 pixel crop with the [earlier System 7.5.5 survey](./research/menu-observations/2026-12-29/README.md)
for all 19 schemes. The captures are private and use an indexed display, so
their colors differ from the browser's by design.

| Measure | Result |
| --- | --- |
| Command rows and text columns | Close Window covers columns 26–114 and rows 71–79 in both, wherever a plain background allows the measurement. |
| Divider rows | Same rows in 16 schemes at the sampled column. Textured menus in Crayon OS and 1990 prevent an exact count. Windows 3.1 follows its later first-selection capture, one row above the survey. |
| Divider ends | The menu outline hides the first source column and the last two. |
| Outline | The left edge falls on the same column in all 19. |

These gaps remain.

- **Color palettes.** Finder draws a pale line inside the outline of menus
  without border artwork. We don't know which color supplies it.
- **1990.** Finder dithers unavailable commands and parts of the divider.
  The browser uses solid colors.
- **Legibility.** The browser adjusts low-contrast colors in Slimes,
  Platinum 8, 1984 and 1991 evolution. It outlines letters over artwork in
  Animals, Monkey Paradise, 1990 and 1991 evolution. Finder does neither.
- **Lettering.** Charcoal 12 stands in for the system font. Matching the
  width of a few words doesn't make the glyphs identical.
- **Not compared.** The right and bottom edges of a menu, submenus,
  keyboard shortcuts, 2× output against a real display and color accuracy.

The host prepares a replacement before swapping
the window and styles. It keeps borrowed image URLs alive until the old
manager is disposed. Superseded loads cannot replace the current desktop.
Load failure restores the HTML host.

The earlier local [Classicy trial](https://github.com/khawkins98/classicy-scriptoscope)
covered the bar only. In Classicy and Platinum 4.7.5, File retained its 35×19
bounds and opened the original menu in Chromium and Firefox. Its height
compressed Reference's two 10px edges. Escape left the pointer-opened menu
open both before and after the trial. The extended desktop has no Classicy dependency.

## Verify and decide

Install the Playwright browsers with `npx playwright install chromium firefox webkit`.
Run `node examples/menu-bar/check.mjs` and repeat with `--webkit`. After
`npm run build:demo`, add `--site` to check the published copy. Every PR checks
both copies in Chromium. The extended rendering workflow, part of the release
gate, checks the published copy in Firefox and WebKit. The suite
checks the catalog against the checkout, exercises every scheme at both scales,
checks that replaced desktops release their images and listeners,
checks decoded icons and applied styles, and samples browser pixels for
Reference and 1984. Generated palettes and dividers check colors under masks,
masked ends, partial repeats and fixed ends at two widths. Separate cases
cover touching and overlapping ends on two backgrounds. Every label must
reach 4.5 to 1 against its paper or its outline.
The suite also checks commands, keyboard focus, hover, strip actions, superseded
loading, errors and the loss of single images.

These checks describe this browser host. The reader has its own
[contract](./spec/engine/menu-appearance.md) and acceptance tests. Drawing menus
in the engine would still need independent cases for geometry, pattern
alignment and color transfer. Dedicated Control Strip
artwork and standalone desktop pictures need separate evidence and acceptance
cases. The existing procedural Platinum helpers remain available.
