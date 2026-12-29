# Try a Kaleidoscope desktop in a browser

This [host experiment for #705](https://github.com/khawkins98/scriptoscope/issues/705)
pairs a Scriptoscope-managed Finder window with HTML menus, desktop patterns,
icons and a Control Strip. It tests how much a host can reuse through public APIs.
The example is checkout-only. It makes no claim of historical pixel equivalence.

## Run it

With Node 26, run `npm ci`, `npm run build` and
`python3 -m http.server 8000 --bind 127.0.0.1` from the repository root.
Open [1984](http://127.0.0.1:8000/examples/menu-bar/?theme=1984) or
[Crayon OS](http://127.0.0.1:8000/examples/menu-bar/?theme=crayon-os).

- Open File, press Right to reach View and use Up or Down to move.
  Enter runs a command. Escape returns focus to the title. Tab follows
  native disclosure and button order.
- Drag, resize or shade the Finder window. Use **File → Reset position**
  to retrieve it. Changing scheme or scale starts a fresh window preview.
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
| Screen bar | 19 | 11 use artwork, including 1990 with a mix of artwork and solid colors. Eight use colors alone. |
| Dropdown | 19 | 12 use artwork, including a mixed set in Floppies. Seven use colors alone. |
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

## How the menu experiment works

The [appearance policy](./menu-bar-appearance.md) describes the source
roles and fallbacks used by [faces.js](../examples/menu-bar/faces.js).
Try these examples at both scales.

- **Apple Lisa** combines a palette with a separate dotted divider. The
  divider keeps its ends and repeats its middle across the available width.
  **Windows 95** extends one middle column instead. In **Floppies** the
  ends overlap, so the host approximates the divider by extending the
  center column and preserving the pixels on either side.
- **Slimes** uses older palette images. Some colors sit under a clear mask,
  so the [bundle loader](./runtime-api.md#read-colors-behind-an-icon-mask)
  requests opaque companions for those images. The original masked images
  stay available for drawing. **System 7 Nostalgia Silver** borrows its
  ordinary dropdown colors from the bar.
- **Animals** puts lettering on a texture. The browser keeps real text,
  adds a contrasting backing on patterns and corrects low-contrast ink.
  Compare the selected and idle titles while moving focus with the keyboard.

The preview uses each scheme’s own resources. CSS layout, the font, the
20px bar height at 1× and the handling of unresolved patterns are host
choices. Indexed display colors, exact clipping at narrow widths, disabled
commands and alternating pixel patterns remain outside this comparison.

The [host](../examples/menu-bar/host.js) prepares a replacement before swapping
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
Run `node examples/menu-bar/check.mjs` and repeat with `--webkit`. The suite
checks the catalog against the checkout, exercises every scheme at both scales,
checks decoded icons and applied styles, and samples browser pixels for
Reference and 1984. Generated palettes and dividers check colors under masks,
masked ends, partial repeats and fixed ends at two widths. Separate cases
cover touching and overlapping ends on two backgrounds.
The suite also checks native commands, keyboard focus, strip actions, superseded
loading, errors and fallback.

These checks describe this browser host. Engine support still needs
independent acceptance cases for geometry, partial sets, pattern alignment
and color transfer. Dedicated Control Strip
artwork and standalone desktop pictures need separate evidence and acceptance
cases. The existing procedural Platinum helpers remain available.
