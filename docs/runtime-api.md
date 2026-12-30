# Render and manage windows in application code

For a complete application with attachment and cleanup, start with the
[npm guide](./npm-consumer.md). For individual operations, choose by what
your application already has.

| Starting point | Recipe |
|---|---|
| A URL for a theme bundle | [Load and render a window](#load-and-render), [select the archive](#choose-the-archive) or [split decode work](#shorter-decode-tasks-yieldbetweenstages) |
| A loaded theme | [Render directly](#renderer-only-entry) or [manage owned assets](#owned-raster-loading) |
| An external window manager | [Keep focus and commands in your app](#host-owned-windows) |
| Existing DOM | [Attach controls](#attach-native-form-controls) or [promote and restore a window](#guarded-promotion-and-restoration) |
| A managed window | [Update its state](#managed-window-state) or [observe changes](./interaction.md#callbacks-imperative) |
| A rendering issue | [Title fitting and errors](#title-fitting-and-errors), [header surfaces](#whole-header-pixel-surfaces) or [button labels](#button-label-sizing) |

## Renderer-only entry

Renderer-only consumers that already have a `LoadedTheme` or `OwnedTheme` can
import the shared rendering API from `@khawkins98/scriptoscope/renderer`. The full
`@khawkins98/scriptoscope` entry continues to support theme loaders and declarative DOM
integration; use it when your application needs those features.

```ts
import { renderWindow, type ThemeInput } from '@khawkins98/scriptoscope/renderer';

async function showWindow(theme: ThemeInput, container: HTMLElement) {
  container.append(await renderWindow(theme, {
    title: 'Hello', width: 240, height: 120,
  }));
}
```

## Host-owned windows

Try the [plain HTML note](../examples/external-host/index.html) from a checkout.
With Node 26 and dependencies installed, run `npm run build`, then
`python3 -m http.server 8000 --bind 127.0.0.1` from the repository root.
Open [the note](http://127.0.0.1:8000/examples/external-host/). Scheme links
start fresh notes. The import map points public package names at the local build.
With Playwright Chromium and Firefox installed, run
`node examples/external-host/check.mjs` from the root to exercise the example.

Choose who should handle interaction before choosing a renderer.

- **Your app** can call `renderWindow` for artwork and own placement, stacking,
  activation, keyboard focus and commands. Inactive artwork alone changes no
  input policy. The note aligns a native Close button
  over active artwork and keeps Shade in the toolbar.
- **Scriptoscope** can [manage the window](#managed-window-state) if you need
  [aligned widget buttons, keyboard controls and frame pass-through](./interaction.md).
  Wire handlers with `WindowManager.add`. Use `retheme` to repaint the manager's
  windows in place. `chromeExtent` gives expanded frame totals for sizing,
  insufficient to locate an asymmetric body. Remove hosts and dispose the manager
  before releasing borrowed themes.

### Keep the editor mounted

The [note script](../examples/external-host/note.js) leaves the textarea in
light DOM. Mount the entire returned element inside the host's shadow root.
Its default slot places the field inside the content area, including at 2×.
This relies on observed slot behavior. Moving the field between frames can
blur it. Copying one canvas loses layers such as Platinum 8's grow box.
Use exposed parts such as `::part(window)`, `::part(chrome)` and
`::part(growbox)` for styling where present. They give no widget coordinates.

Render each candidate separately. Supplying the live canvas as `reuseCanvas`
can resize or detach it before you decide which paint wins. Commit only the
latest successful request, keeping the previous view on failure. Close
invalidates pending results. Release the owned theme once all paints settle
and the frame is disconnected.

Keep passing the expanded window type and content dimensions when shaded, and
add `collapsed: true`. The renderer picks the scheme's shaded frame, or keeps
the expanded artwork if there is none. Popups ignore the flag. Version 0.12.0
and earlier also need the shaded type, such as
`windowType: 'collapsed-document-window'`. Passing both still works.

Make the editor inert and hide it explicitly, since some frames leave
the content focusable and borders can outlive a zero-height body. Keep
Restore reachable outside the host. Move focus out before shading a focused
editor and avoid stealing it back when restoring.

### Align a host control with a painted window

Both the full package and the renderer export `getWindowGeometry` and the
`WindowGeometry` type. Read the result before mounting and commit the frame
and controls together. The example uses a positioned parent and a sibling
button so replacing the frame preserves keyboard focus.

```ts
import { getWindowGeometry, renderWindow } from '@khawkins98/scriptoscope/renderer';

const frame = await renderWindow(theme, { title: 'Note', scale: 2 });
const layout = getWindowGeometry(frame);
const close = layout?.widgets.find(item => item.role === 'close')?.rect;
```

Pass the exact root from the same package instance. Unrelated elements,
clones and the manager's outer host return `null`. The accessor reads the
last rendered layout even when detached. Read again after a managed repaint
to get the new snapshot. Previous snapshots stay immutable.

- `width` and `height` describe the outer frame. `body` and each widget's
  `rect` contain `x`, `y`, `w`, `h` from its top left, before external CSS
  or transforms. All values are CSS pixels with `scale` already applied.
  Do not multiply by device pixel ratio. A shaded side utility keeps its
  content height and has zero content width. For example, a 380 × 174
  Platinum 8 side utility at 1× shades to a 15 × 183 frame with a 0 × 174
  body. Keep the expanded dimensions for restore. Equal left and right
  insets cannot be assumed (try 1984).
- `widgets` lists available title regions. Roles are `close`, `zoom` and
  `collapse`. The CSS fallback has no managed widgets. A region can persist
  without visible inactive art, as in Platinum 8. The note uses a visible
  standalone button when inactive or missing Close.
- Widget rectangles can overlap or extend outside the frame. In Reference
  at 1×, a 65 px content width puts Close and Collapse in the same rectangle.
  At 40 px, Zoom starts at x = −2. Check for intersections and out-of-bounds
  rectangles before placing buttons. Enforce a usable minimum size or move
  affected commands to a keyboard-accessible toolbar. The renderer preserves
  the artwork's coordinates.
- These rectangles align controls and focus outlines. The example accepts
  rectangular clicks. Use WindowManager for mask-aware hits, activation
  policy and transparent frame pass-through. Applications already using
  `composeWindowChrome` can continue to call `titleWidgetHits` directly.

### Size a window from host measurements

Pass the **expanded content size** to `renderWindow` in native pixels. If
your host measures the editor in CSS pixels, divide each dimension by the
renderer scale once and round to whole pixels. For example, a 760 × 348 CSS
pixel editor at 2× takes `{ width: 380, height: 174, scale: 2 }`. Keep those
inputs while shaded. Feeding the decorated outer size back as content size
adds the frame again on every repaint.

For a host that needs CSS padding around its content, use the snapshot of
the frame you are about to show.

```ts
if (layout) {
  const { body, width, height } = layout;
  const left = body.x, top = body.y;
  const right = width - left - body.w;
  const bottom = height - top - body.h;
}
```

With a slotted editor the renderer already positions the content. Skip the
extra padding in that case.

Read the borders again after every paint. They depend on the scheme and the
window type, and some schemes use different borders when shaded. For the same
content width, 1138's document frame is one pixel narrower when shaded. An
empty title makes a Platinum 8 titled utility two pixels shorter. A
measurement saved from another paint can leave the frame at the wrong size.

If your host fixes the **outer width**, render once, then correct the content
width if the frame missed the target. This works for top-titled windows,
expanded or shaded. Correct the height the same way when expanded, and let the
shaded height follow the frame. The content width can then differ while shaded,
so keep the saved expanded size for restore.

```ts
import { getWindowGeometry, renderWindow, type RenderWindowOptions, type ThemeInput } from '@khawkins98/scriptoscope/renderer';

async function renderAtOuterWidth(theme: ThemeInput, options: RenderWindowOptions, outerWidth: number) {
  let frame = await renderWindow(theme, { ...options, width: outerWidth });
  const { width, body, scale } = getWindowGeometry(frame)!;
  const borders = (width - body.w) / scale;
  if (borders) frame = await renderWindow(theme, { ...options, width: outerWidth - borders });
  return frame;
}
```

`outerWidth` is a whole number of native pixels, before `scale`. Before showing
the frame, check that its geometry `width` equals `outerWidth * scale`. A target
narrower than the borders returns a wider frame. Check the button rectangles too,
as described above. `WindowManager.setOuterSize` does this fitting for managed windows.

The [Classicy demo](https://github.com/khawkins98/classicy-scriptoscope) maps
these roles to Classicy's own commands while Classicy keeps control of focus
and stacking. Follow-up work for external hosts is tracked in
[#711](https://github.com/khawkins98/scriptoscope/issues/711).

Thanks to Robbie Byrd and the [Classicy contributors](https://github.com/robbiebyrd/classicy).
Their [appearance packages](https://classicy.ing/docs/appearance-packages/writing-a-package)
and [window architecture](https://classicy.ing/docs/contributing/architecture/windows)
inspired this separation of artwork, layout and host commands.

## Owned raster loading

`loadOwnedTheme()` and `loadOwnedKaleidoscopeScheme()` return a distinct
`OwnedTheme`. `createOwnedThemeResolver()` provides owned loading. The explicit page host
uses that resolver and owns its selected source lifetimes. Window/control composition
and interactive promotion accept owned inputs;
selected images export asynchronously through `themeImageUrl()`. Its `source`
fields contain local resource paths, including fields historically named `url`.
Existing loaders retain ready image URLs. See the [owned API and lifecycle
contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/v2/owned-theme-api.md) for examples and the current adoption boundary.
Existing raw loading and factory APIs remain available. Registered themes are borrowed; release them only after host dependents are disconnected.

## Attach native form controls

Use native checkbox/radio inputs, labels, initial `checked` state and native
`change` listeners instead of the retired `interactiveCheckbox` and `radioGroup`
factories. Shared
radio `name` values give the browser ownership of group selection and keyboard
behavior. Explicit hosts promote the native inputs selected by the application.

For standalone controls using an already loaded `OwnedTheme` named `theme`,
mount an empty attached container, register the borrowed theme, then append the
controls. This reuses the theme without another load:

```js
import { mountExplicitPage } from 'https://khawkins98.github.io/scriptoscope/explicit-host.mjs';

const root = document.createElement('div');
document.body.append(root);
const handle = await mountExplicitPage({
  root, pageThemeDefault: 'session', bootAffordance: 'none',
});
handle.registerTheme('session', theme);
root.addEventListener('change', event => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement)) return;
  console.log(input.name, input.type === 'checkbox' ? input.checked : input.value);
});
root.insertAdjacentHTML('beforeend', `
  <label><input type="checkbox" name="invisibles" checked>Show invisibles</label>
  <label><input type="radio" name="mode" value="on" checked>On</label>
  <label><input type="radio" name="mode" value="off">Off</label>
`);

await handle.attach({controls: [...root.querySelectorAll("input")]});

// Before replacing the container or its controls:
handle.disconnect();
root.replaceChildren();
```

The native inputs retain their identity, form association and values. Checkboxes
and radios may move into a themed carrier label while mounted; do not depend on
their parent markup. `disconnect()` does not dispose a registered borrowed theme;
its owner releases it after its last consumer finishes.

`interactiveButton(theme, options)` and its `onClick` option remain available,
and the returned themed element is an actual `HTMLButtonElement` with
`type="button"`. Native click, Space, Enter, focus and disabled-fieldset behavior
apply, including programmatic `.click()`. Enter activation can occur on keydown;
do not depend on the former pointerup/keyup callback timing, wrapper spans or
internal ARIA structure. Decorative pointer/key handlers only update paint feedback;
activation follows the native button.

Closed selects keep the native `<select>` as their sole interaction surface;
themed art is passive. Low-level `composeCheckable`, `composeButton` and raster
APIs, the managed button binder, and standalone `interactiveSlider` and
`interactiveScrollbar` APIs (including vertical scrollbars) remain available.

<a id="load-and-render"></a>

## Imperative — `loadTheme()` + `renderWindow()`

Pass the [bundle directory](./theme-bundle-layout.md) to `loadTheme()`.
It decodes the original Kaleidoscope archive in the browser and eagerly
encodes its image assets. Direct calls load independently. The declarative
resolver caches bundle loads. Run this example in a browser module.

```ts
import { loadTheme, renderWindow } from 'https://khawkins98.github.io/scriptoscope/scriptoscope.js';

const theme = await loadTheme('https://khawkins98.github.io/scriptoscope/themes/beos-r503');
const win = await renderWindow(theme, {
  title: 'Hello!',
  width: 320, height: 200,
  state: 'active',
});
document.body.appendChild(win);
```

### Choose the archive

By default, `loadTheme()` tries `scheme.sit` first and falls back to
`scheme.rsrc`. If you know the filename, set `source` to request only that
file. This avoids an initial 404 for a resource-only bundle.

```ts
const theme = await loadTheme('/themes/1990', { source: 'scheme.rsrc' });
```

Picker `name`, `author`, and `year` are display labels. The loader fetches the complete
`meta.json` sidecar alongside the archive to retain source and license provenance.
If your catalog already includes that complete sidecar, pass it as `ThemeEntry.meta`
(or `loadTheme`’s `meta` option) to avoid the metadata request.

### Title fitting and errors

Window titles use substitute browser fonts. Recipe titles fit every nonzero-alpha
main glyph pixel of the complete request vertically before horizontal truncation.
They retain the preferred family and required face, choosing the largest fitting
eligible size; one resolved style governs advance, layout, prefix/ellipsis
measurement and painting. A demonstrated impossible slot omits ink while
preserving the full accessibility title. Procedural frames retain their own
font, geometry, baseline and truncation policies.

Coverage relies on the explicit modern **P1 finite envelope and guarded-placement
query-equivalence assumptions** for stable loaded text state. The signed actual
bounds expand on each side by the candidate size plus one internal-raster pixel.
Bounded guarded paint windows draw the complete request at translated coordinates;
owned query pixels must retain the original pen/baseline phase and coverage.
Geometric containment, a metric anchor or transparent readback cannot prove this
premise for arbitrary fonts, fallback sequences or native culling. This is
conditional modern compatibility, not native typography equivalence.

Every consumed measurement must be usable, including metrics-only advance,
prefix/ellipsis and procedural measurements. Unusable metrics/coordinates,
unsupported observation state, known envelope or placement violations, or host
allocation/readback/security failure reject the render/update with an error named
`TitleCoverageUnavailableError`. Handle that operation's failure; unresolved
coverage cannot silently select a smaller style, ellipsis or TF5 ink omission.
Existing non-DOM and null-Canvas-context fallbacks remain unchanged.

Coverage scratch is one canvas of at most 4096×32 pixels plus same-size RGBA
readback: at most 1,048,576 bytes across those two explicit RGBA planes.
Destination-sized publication/frame output, input strings, opaque host memory,
garbage collection and cumulative readback traffic are separate. Work is finite
but can be quadratic, with no hard realtime or total-memory guarantee.
[Measured long-title costs](https://github.com/khawkins98/scriptoscope/blob/main/LEARNINGS.md#2026-11-02--bounded-title-coverage-needs-a-declared-raster-envelope-637)
include seconds-scale regressions with guarded observation. See the
[title-coverage contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/engine/window-title-fit.md) for support
premises, placement, failure semantics and resource limits.

### Shorter decode tasks: `yieldBetweenStages`

Decoding one archive is a single main-thread task by default: the StuffIt unwrap,
the chrome conversion, the icon conversion and whatever your code does with the
result all run before the browser can handle input or paint. Pass
`yieldBetweenStages: true` to end the task at three points instead: after the
StuffIt unwrap (only for a `.sit`), between chrome and icon conversion, and after
conversion.

```ts
const theme = await loadOwnedTheme('/themes/1984', { source: 'scheme.sit', yieldBetweenStages: true });
// or once for every load a resolver makes:
const resolver = createOwnedThemeResolver({ themeBaseUrl: '/themes', themes, yieldBetweenStages: true });
```

`loadTheme`, `loadOwnedTheme`, `loadKaleidoscopeScheme`, `loadOwnedKaleidoscopeScheme`,
`createThemeResolver` and `createOwnedThemeResolver` accept it.

**What it does**

- The decoded theme is the same object graph as without the option, and every
  other option, including `displayProfile`, `cicnTransfer`, `cinfEnvironment`,
  `sliderLayoutEnvironment`, `provenance` and `assetUrlFactory`, works with it.
- The same decode work still runs on the main thread. Waiting between tasks
  can increase elapsed time. Each stage is still one task: on a slow device the
  StuffIt unwrap or the chrome conversion of a large scheme can exceed 50 ms by
  itself.
- Each boundary is one `MessageChannel` message, in every browser. The decode
  continues when that message's task runs, so it takes its turn with whatever the
  page already had queued; it does not jump ahead of it. Measured in Chromium,
  Firefox and WebKit on an idle page, each boundary resumed within 0–9 ms and a
  pending frame, timer or key event ran in most of them. On a page saturated with
  back-to-back 8 ms tasks each boundary waited 8–57 ms, behind the one to six
  tasks queued before it, and the load took 55–212 ms against 31–82 ms without
  the option. So the load settles later, and later still on a busy page.
- A boundary is an ordinary task. It does not inherit the priority or abort
  signal of the task that started the load, so a load started from
  `requestIdleCallback` or `scheduler.postTask(..., { priority: 'background' })`
  is not held back behind normal-priority work, and aborting that task's signal
  does not reject it. A message task is not clamped or throttled in background
  tabs the way timers are. `scheduler.yield()` is not used.
- A decode error from a later stage is reported after the tasks that ran at the
  boundaries before it. Input and option validation errors are thrown before the
  first boundary, as before.

**What it reads, and when**

- Any truthy value opts in, the same as `provenance`: `'false'`, `{}` and `[]`
  turn it on. Pass a boolean.
- `loadKaleidoscopeScheme` and `loadOwnedKaleidoscopeScheme` read it once, when
  called. `loadTheme` and `loadOwnedTheme` read it after the archive and sidecar
  requests have completed, next to `provenance`, so a value set on your options
  object while those requests are pending is the one used. A resolver reads it
  once, when it is created.
- It needs `MessageChannel`. Where that is missing an opted-in load rejects with
  `Error: loadKaleidoscopeScheme: yieldBetweenStages needs MessageChannel, which
  this environment does not provide.` before any decoding (for `loadTheme` and
  `loadOwnedTheme`, after their requests). Existing option validation errors
  still come first. Loads without the option never touch `MessageChannel`.
- Because your code now runs between the stages, an opted-in load takes these
  when it is called, not later: a private copy of `Uint8Array` or `ArrayBuffer`
  input bytes; `meta` and `source`; and copies of `iconBlitCicnIds`,
  `unmaskedIconIds` and `engineCinfIds` when they are arrays. You may reuse the
  buffer or change those lists and options straight away. Three things are not
  copied: the contents of the `meta` object, which the chrome stage reads; an id
  list that is not an array; and a `Blob`, which is read through its own
  `arrayBuffer()`. Leave those unchanged until the load settles.
  `provenance`, `encodeAssets` and `assetUrlFactory` are read as the load
  proceeds, as they are without the option.
- Without the option nothing changes: a load settles on the same microtask tick
  and reads its options in the same order and at the same points, plus one read
  of `yieldBetweenStages` after the existing option validation.

The eager loaders (`loadTheme`, `createThemeResolver`) spend most of their time
exporting every asset as a PNG after the decode. That already runs as many short
tasks and is not changed by this option; use the owned loaders to avoid it.

The `LoadedTheme` returned carries optional `dispose()` to revoke its blob URLs and evict its raster-cache entries; call it after its last consumer permanently unmounts.

The released control facades include `composeScrollbar` / `composeSlider` with
optional `pressedPart` (a pressed state without a part means the thumb).
`composeProgress` accepts normalized `value` or signed 16-bit native `range`,
never both, plus `indeterminate` and a phase byte. `composeProgressFrame` returns
the phase after drawing; `ProgressIdle` handles idle advancement in the interactive
layer. These are public exports; `src/engine/` remains internal. The option types
in [`src/controls.ts`](https://github.com/khawkins98/scriptoscope/blob/main/src/controls.ts) describe the released wrapper contract.

See [`demo/diagnostic.html`](https://github.com/khawkins98/scriptoscope/blob/main/demo/diagnostic.html) for the full integration, [`docs/spec/compositor-spec.md`](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/compositor-spec.md) for the chrome model, and [`docs/scene-slot-spec.md`](https://github.com/khawkins98/scriptoscope/blob/main/docs/scene-slot-spec.md) + [`docs/scene-codex.md`](https://github.com/khawkins98/scriptoscope/blob/main/docs/scene-codex.md) for the per-theme tier resolution of every Scene visual slot.

## Optional measured display preparation

Load raw scheme colors through an explicit finite display profile when you have
reviewed mappings for a particular device/producer environment:

```js
import { prepareDisplayProfile, loadTheme } from '@khawkins98/scriptoscope';
const data = await fetch('/my-reviewed-display-profile.json').then(r => r.json());
const displayProfile = await prepareDisplayProfile(data);
const theme = await loadTheme('/themes/windows-95', { displayProfile });
```

The same option is available to `loadKaleidoscopeScheme` and the example host resolver.
Missing exact RGB16 mappings reject the load before asset URLs are allocated;
base themes must use the same profile. Omitting the option preserves the default
colors and reviewed goldens. A profile is finite environment data, not a general
original-device emulator or whole-theme fidelity claim. See the
[display-profile contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/display-profile.md) for producer tables,
fixed-icon conventions, ownership and unsupported inputs.

## Whole-header pixel surfaces

`composeHeaderSurface` draws a whole Appearance header rectangle without labels
or column layout. `composeListHeader` and `platinumListHeader` retain their
existing multi-column behavior. The new API requires explicit dimensions, raw
state and a declared coordinate/clip context:

```js
import { composeHeaderSurface, bufferToCanvas } from 'https://khawkins98.github.io/scriptoscope/scriptoscope.js';

const result = await composeHeaderSurface(theme, {
  kind: 'list-view-header', width: 180, height: 18, drawState: 1,
  compositionContext: {
    controlOrigin: [12, 24], portOrigin: [0, 0],
    patternOrigin: { status: 'unknown' },
    clip: { kind: 'rect', rect: { x: 12, y: 24, w: 180, h: 18 } },
  },
});
if (result.status === 'rendered') document.body.append(bufferToCanvas(result.buffer));
```

Handle `unavailable` and `unsupported` explicitly. The initial supported subset
uses solid bodies, binary masks and verified current-display sampling; patterns,
device caches and recording remain outside it. See the [header-surface contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/header-surface.md)
for state selection, list-view extension before clipping, diagnostics and limits.

## Menu appearance

**Experimental.** The shape may change in a minor release before 1.0.

`readMenuAppearance(theme)` reads a scheme's menu bar, dropdown and divider
as plain data. It draws nothing. Your page keeps its own menus, with their
labels, keyboard handling and commands, and applies the colors and artwork.

```js
import { bufferToCanvas, loadOwnedTheme, readMenuAppearance } from '@khawkins98/scriptoscope';

const theme = await loadOwnedTheme('/themes/1984', { source: 'scheme.sit' });
const { bar, dropdown, divider, issues } = await readMenuAppearance(theme);
theme.dispose(); // the result doesn't need the theme

if (dropdown.source !== 'none') {
  const { fill, ink, pattern, border } = dropdown.surface;
  menu.style.background = pattern ? `url(${bufferToCanvas(pattern).toDataURL()})` : `rgb(${fill})`;
  menu.style.color = `rgb(${ink})`;
  if (border) {
    const art = bufferToCanvas(border.pixels).toDataURL();
    menu.style.borderImage = `url(${art}) ${border.corner} / ${border.corner}px ${border.tile ? 'repeat' : 'stretch'}`;
  }
}
```

| Result | Contents |
| --- | --- |
| `bar` | `surface`, `title` and `selectedTitle` |
| `dropdown` | `surface` and `selectedItem` |
| `divider` | Artwork with two fixed ends and a middle to repeat, or two rows of color |
| `issues` | Resources that were present but unusable. The rest of the result still works. |

- `source` is `artwork`, `colors` or `none`. Use your own appearance for
  `none`. Each part is decided separately, and a base theme is never used.
- Each surface has a `fill`. Labels add `ink` and sometimes a `shadow`.
  A `pattern` and a `border` are there only when the scheme has them.
- Paint the `pattern` over the whole surface, or the `fill` when there is none.
  Then draw the `border` on top. It is transparent where the surface shows.
- An untiled border extends the first strip of its middle. CSS stretches the
  whole middle instead, as this sample does. The
  [desktop example](../examples/menu-bar/css.js) shows the exact way.
- Lengths are source pixels. Multiply them by your display scale.
- **Check contrast yourself.** Colors are the scheme's own, and some are too
  faint to read. The [desktop example](./menu-bar-experiment.md) shows one policy.
- Use the normal loaders with no extra options. If you replace
  `iconBlitCicnIds`, some older schemes lose their menu colors.

The [contract](./spec/engine/menu-appearance.md) lists every rule. The
`platinumMenuBar`, `platinumMenu` and `platinumPopupMenu` helpers are separate:
they draw a generic Platinum look and ignore the scheme.

### Pop-up buttons

**Experimental.** `composePopupButton(theme, options)` draws the closed button that
shows the current choice of a pop-up menu. Every bundled scheme has artwork for it.

```js
import { bufferToCanvas, composePopupButton, platinumPopupMenu } from '@khawkins98/scriptoscope';

const label = select.selectedOptions[0].text;
const face = await composePopupButton(theme, { label, minWidth: 144 })
  ?? platinumPopupMenu({ label, minWidth: 144 });
button.replaceChildren(bufferToCanvas(face));
```

| Option | Default | Meaning |
| --- | --- | --- |
| `label` | none | One line of text. The button grows to fit it. |
| `pressed`, `disabled` | `false` | The state to draw. `disabled` wins. |
| `minWidth` | 56 | Source pixels |
| `height` | 20 | Source pixels, at least 15. The original size is 20. |
| `fontSize` | 12 | At least 6 |

- It returns `null` when the scheme has no usable artwork for that state. A base
  theme is never used. It rejects when artwork fails to load, or when the theme is
  disposed first.
- Label colors come from the scheme. Windows 95 gives a disabled label the button's
  own gray, so it can't be seen there, as in the original.
- It draws a picture only. Keep a native `<select>` for the list, keyboard and
  accessible name. The [desktop example](../examples/menu-bar/desktop.css) puts the
  picture behind one.
- A `<select>` that Scriptoscope promotes uses this face too. For a state without
  usable pop-up art it keeps its push button face. That includes art that fails to
  load, which does not reject. `setDebug({ categories: ['promote'] })` logs the reason.

The [contract](./spec/engine/popup-button.md) says which rules were measured in
Kaleidoscope and which are choices of this API.

## Button label sizing

Themed push and bevel buttons accept an explicit `fontSize` (finite, at least
6px), with a 12px compatibility default independent of face height. See the
[font-size policy and source boundary](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/control-font-size.md).

Plain push buttons also accept an opt-in caller-owned `bitmapFont`, prepared with
`prepareBitmapFont`. It keeps advances, line metrics and signed ink bearings
separate and uses the bounded source-derived single-line layout. Browser fonts
remain the default; see [the prepared-strike contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/prepared-bitmap-font.md).

## Managed button pattern context

Push buttons promoted inside a window owned by the same declarative mount follow
that content viewport's logical position and scroll. Standalone controls keep
local context. Imperative consumers opt in explicitly:

```ts
import { interactiveButton, WindowManager, bindButtonToContentPort } from '@khawkins98/scriptoscope';

const content = document.createElement('div');
const button = await interactiveButton(theme, { label: 'OK', default: true });
content.append(button);
const manager = new WindowManager();
const host = await manager.add(theme, { width: 320, height: 180, scale: 2 }, {}, { contentEl: content });
document.body.append(host);
const binding = bindButtonToContentPort(button, manager.contentPort(host)!);
await binding.refresh();
// binding.state separates requested measurement from committedContext/pending/error.
// Before releasing the theme:
await binding.dispose();
manager.remove(host);
host.remove();
```

Import these functions from `@khawkins98/scriptoscope`. Binding adopts the committed window
scale by default, so a 1x button deliberately grows to 2x in this example; ordinary
HTML siblings do not. `{ scale: 'preserve' }` keeps the caller's size and reports
incompatible units explicitly. A direct `setButtonCompositionContext(button,
context)` replaces provider ownership. Unbind preserves newer consumer style
edits. Unsupported mappings use explicit compatibility defaults; measured browser
coordinates do not establish original GrafPort state. See the
[managed-context contract](https://github.com/khawkins98/scriptoscope/blob/main/docs/spec/managed-control-context.md) for lifetimes,
coordinate limits and automatic/foreign-manager boundaries.


For the complete application lifecycle, start with the [npm integration guide](./npm-consumer.md). For declarative markup and the hosted helper, see [decorate a page](./decorate-a-page.md).

## Guarded promotion and restoration

A custom host owns the source selection, attempt signal, theme generation and
completion policy. The root and declarative entries export
`promoteGuardedButton(source, theme, signal, canCommit)` and
`promoteGuardedControl(source, theme, signal, canCommit)`, returning
`Promise<HTMLElement | null>`. Controls support native checkbox/radio/range/select.
The synchronous predicate must be side-effect-free and require a live host,
current attempt/theme and containment in the owned root. False releases pending
preparation without insertion; a thrown value rejects after releasing preparation.
Signal and parent-location checks still apply.

Await `ScriptoscopeWindow.promote(source, { manager, theme, signal })` before
recording success. Use `restoreOriginalElement()` to restore live children without
a user-close event, or `unmount()` for close semantics. Cancel pending work when
source or ancestor ownership changes; removal/reparenting cancels preparation.

After a successful guarded button refresh, transfer focus as appropriate and
call `disposePromotedButtonFace(source, previousFace)` to release only the old
face. A failed refresh retains the preceding face. Controls replace/dispose their
old faces internally. A revoked preparation predicate does not disable an already
committed face; it stays synchronized until replacement or teardown.

Abort before calling `restoreButton`, `restoreControl`, `restoreField` or
`restoreTabs`. Restore functions are idempotent, preserve live native nodes and
values, and roll back only still-owned mutations. Tabs cancel pending selection
commits and return face focus to the native tab; repeated promotion retains the
rollback baseline. Release faces/windows before disposing their theme/resolver.
Registered themes/base chains are borrowed. The [hosted ownership reference](./hosted-reference.md#ownership-and-completion)
defines the example helper's completion/error policy; custom hosts must choose
and document their own policy.

## Managed window state

`WindowManager.applyState(host, state, signal?)` returns a promise for its chrome
commit. `ManagedWindowState` has optional `width`, `height`, `z` and `collapsed`;
width/height are content dimensions and numeric values must be finite. Omitted
fields retain their values. Title-widget callbacks are not invoked. Native content
stays attached, z-only updates avoid repainting, and focus advances above restored
z values. Position uses `setPosition(host, x, y)`; content-only changes can await
`refreshScrollbars(host)` after attachment.

Render failure rejects while preserving committed geometry. Removed hosts,
aborted calls and superseded preparation are no-ops; a later render-affecting
operation can supersede a pending call. This does not change activation policy.
See [interaction callbacks](./interaction.md#callbacks-imperative) for state
inspection and change notifications.
