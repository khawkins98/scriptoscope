# Try a scheme on an HTML menu bar

[Experiment #705](https://github.com/khawkins98/scriptoscope/issues/705)
asks how far a browser host can get with the existing public APIs. This
checkout example makes no changes to the renderer or the Platinum helpers.

From the repository root with Node 26, run `npm ci`, `npm run build` and
`python3 -m http.server 8000 --bind 127.0.0.1`. Open the
[example](http://127.0.0.1:8000/examples/menu-bar/). Select 1984, open File,
then use Right, Down and Enter to choose Undo. Escape returns focus to the
title. Try resizing, doubling the scale and returning to **Host only**.

## What supplies each pixel?

The [Reference authoring recipe](../authoring/schemes/scriptoscope/parts/menus.mjs)
names three roles. The table records the paired image (`cicn`) and geometry
(`cinf`) IDs found through the public manifest. Sizes are source pixels.

| Scheme | Background −12240 | Idle −12239 | Selected −12238 |
| --- | --- | --- | --- |
| [Reference](../authoring/schemes/scriptoscope/meta.json), Scriptoscope contributors | 22×22 | 22×22 | 22×22 |
| [1984](../themes/1984/meta.json), Geoffrey Hamilton | 15×15 | 14×15 | 14×15 |
| [Platinum 8](../themes/platinum-8/meta.json), Russell Silver Jr. | absent | absent | absent |

Platinum 8 exposes a different 20×8 image at −12288 without a paired
`cinf`. It stays unused. Absence here means no matching triplet in the
decoded catalog. No rule for another resource or classic OS fallback is implied.

- **Decoded** — [faces.js](../examples/menu-bar/faces.js) uses the loader's URL, pixel buffer,
  slice size and text/background sample coordinates. Only the two tested
  sets with equal corner and side sizes and solid, stretchable faces are used.
- **Derived** — The example fills the center of a copy with the background
  sample to keep text swatches out of stretched pixels. CSS border images
  stretch the borders around each host box. A 20 CSS pixel bar, label spacing,
  system fonts and 2× CSS scaling are host choices. There is no menu renderer
  scale parameter. The example uses black for 1984's idle text because the
  sampled foreground falls below 4.5:1 against the sampled fill.
- **Host** — Native disclosures and buttons own names, focus, Tab order and
  activation. The host adds arrow navigation and Escape. It supplies plain
  dropdowns and records commands locally. Decorative CSS adds no focus or
  pointer targets. Missing or failed art clears the decorations. A late
  load cannot overwrite a newer choice. Each owned theme is released after
  its independent image copies are prepared.

## What would justify engine work?

This works for the two bounded examples. An arbitrary host still has to
infer roles, interpret sample wells and decide what to do with missing or
incompatible art. The catalog cannot tell it whether those choices match
Kaleidoscope. A future renderer would need independently specified cases for
the three roles, filled versus tiled interiors, label colors and whether to
decline a partial set. Keep a missing triplet distinguishable from a failed
load. Establish those rules through the listing-free spec and independent
acceptance process before adding a runtime API. Dropdowns and popup controls
are separate questions.

In a local [Classicy demo](https://github.com/khawkins98/classicy-scriptoscope)
trial with Classicy and Platinum 4.7.5, I applied these same three border
images to the bar, enabled titles and open title. File kept its 35×19 CSS
pixel bounds inside a 20px bar and opened its original dropdown in Chromium
and Firefox. The 19px box compresses Reference's two 10px edges. Classicy's
own styles and disabled items still need consideration. Escape left the
pointer-opened menu open both before and after the trial. No Classicy code
or selector is needed by the standalone example.

## Repeat the checks

After installing the Playwright browsers with `npx playwright install chromium firefox`,
run `node examples/menu-bar/check.mjs` from the root. The test samples browser
screenshots at both scales, checks label colors, exercises commands and
focus, and tests missing art, failure and superseded loading. These are
browser regressions for a proposed host treatment. No native capture or
historical fidelity claim is involved.
