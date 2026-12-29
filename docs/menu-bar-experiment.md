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
  host menu bar with a themed window and partial icon set.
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
| Screen bar | 10 | Background, idle and selected title together. |
| Dropdown | 11 | Menu background and selected row together. |
| Separator | 14 | Divider image stretched horizontally at its own height. |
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

[faces.js](../examples/menu-bar/faces.js) uses the roles in the
[Reference recipe](../authoring/schemes/scriptoscope/parts/menus.mjs).
The bar uses paired image and geometry IDs −12240 through −12238, the dropdown
uses −12237 and −12236, and the divider uses −12235. Platinum 8 has a different
20×8 image at −12288 without a matching geometry record. Its presence does
not establish how the original system painted the bar.

CSS slices a copy of each decoded image. The host replaces the center sample
well with a solid fill or uses the loader's bound pattern. It declines shapes
without room for a center and unresolved fills. CSS repetition, tile origins,
corner sizing, 20px bar height, system fonts and contrast corrections are
host choices. For example, 1984 uses black idle text for contrast. Patterned
labels get a light backing. The artwork adds no duplicate labels or hit targets.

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
Reference and 1984. It also checks native commands, keyboard focus, strip
actions, superseded loading, errors and fallback.

These checks describe this browser host. Before putting menu composition
into the engine, establish independent listing-free rules for role selection,
geometry, partial sets, pattern alignment and colors. Dedicated Control Strip
artwork and standalone desktop pictures need separate evidence and acceptance
cases. The existing procedural Platinum helpers remain available.
