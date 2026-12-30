# Apple primary-source cross-reference

Apple's Carbon / classic Mac OS headers — `Appearance.h`, `IconsCore.h`,
`MacWindows.h`, `Controls.h` — define the **role pegs** Kaleidoscope schemes
were authored against. Apple's Finder source was never publicly released, but
the supporting Carbon APIs were, and several open-source classic Mac
re-implementations (`ctm/executor`, Tk's macosx port, `elliotnunn/
UniversalInterfaces`) ship copies that survive.

*Listing-level narrative (registers, frame offsets, instruction excerpts) for this document lives in [`engine/apple-primary-source.evidence.md`](engine/apple-primary-source.evidence.md) — spec writers and verifiers only.*

This file pins the **role-peg constants** so the next time someone asks "what
role does Kaleidoscope's `-14336` play?", the answer maps to an Apple-
documented `kThemeWidget*` / `kThemeBrush*` / `kThemeTextColor*` enum value
rather than a guess.

**Mantra:** Kaleidoscope resource ids (`-14336`, `-9551`, `-10239`, `-3790`,
…) are **Kaleidoscope-private** — they don't appear in Apple's headers. What
Apple documents is the **role each slot serves**. Two corner-sprite schemes
ship the SAME `-14336` cicn id but use it as the active vs. inactive doc-
window proxy depending on draw path (see `docs/spec/kdef231-reference.md`
§2.1 corner-sprite split); the constant Apple cares about is the conceptual
peg ("the document window's active chrome") not the storage id.

## Classic control dispatch and drawing states

For spec authors checking a call, match the trap **and** selector, then check
the target library and argument type. The line numbers below refer to Apple's
Universal Interfaces (UI), under `Universal/Interfaces/CIncludes/`.

### Dispatch identities

The [3.4.1 trap table](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Traps.h#L1079-L1080)
and 3.4.2 `Traps.h` lines 1079–1080 name `$AA73` as `_ControlDispatch` and
`$AA74` as `_AppearanceDispatch`. Both releases mark the following functions
available from AppearanceLib 1.0 (non-Carbon CFM), CarbonLib 1.0 and Mac OS X
10.0. The selector numbers are decimal. The inline trap encoding identifies
the classic call. Library availability alone cannot establish what was
installed on a particular machine.

| Trap / selector | Declaration and project use | UI 3.4.1 | UI 3.4.2 (same header) |
|---|---|---|---|
| `$AA73` / 5 | `IsControlActive` → Boolean, scrollbar ST2 tests the parent | [Controls.h 1178–1186](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Controls.h#L1178-L1186) | 1209–1217 |
| `$AA73` / 6 | `IsControlVisible` → Boolean, progress DRAW1 tests the control | [Controls.h 1190–1198](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Controls.h#L1190-L1198) | 1221–1229 |
| `$AA73` / 21 (`$0015`) | `GetSuperControl` → OSErr and output parent, scrollbar ST2 | [Controls.h 2655–2665](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Controls.h#L2655-L2665) | 2688–2698 |
| `$AA73` / 29 | `SetUpControlBackground`, slider BG3. Host background selection remains external | [Controls.h 1423–1432](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Controls.h#L1423-L1432) | 1454–1463 |
| `$AA73` / −2 (`$FFFE`) | `SendControlMessage`, hit-regions slot 7. The family and message semantics remain unresolved | [Controls.h 2553–2564](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Controls.h#L2553-L2564) | 2586–2597 |
| `$AA74` / 16 | `IsWindowCollapsed`, window-widgets collapse query. The fallback is a separate path | [MacWindows.h 4357–4365](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/MacWindows.h#L4357-L4365) | 4660–4668 |

The gap in 3.0.1 is specific to `Traps.h`. Its [Appearance.h](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.0.1/Universal/Interfaces/CIncludes/Appearance.h#L371)
already names `_ControlDispatch` at line 371 and binds [5 and 6](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.0.1/Universal/Interfaces/CIncludes/Appearance.h#L1597-L1601)
and [21](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.0.1/Universal/Interfaces/CIncludes/Appearance.h#L1669-L1671).
By 3.2 these are in [Controls.h](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.2/Universal/Interfaces/CIncludes/Controls.h#L63)
(lines 63, 1639–1642 and 2034–2035). These SDKs share lineage. They establish
API identities without independently observing Kaleidoscope.

### Interpreting ThemeDrawState

| UI | Appearance.h | Names in the `kThemeState` family |
|---|---|---|
| 3.0.1 | [148–156](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.0.1/Universal/Interfaces/CIncludes/Appearance.h#L148-L156) | Disabled = 0, Active = 1, Pressed = 2 |
| 3.2 | [261–271](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.2/Universal/Interfaces/CIncludes/Appearance.h#L261-L271) | Inactive = 0, Disabled retained as an obsolete name for 0 |
| 3.4.1 and 3.4.2 | [264–276](https://github.com/elliotnunn/UniversalInterfaces/blob/328d38f2b72b2d4ceda30170eea32ca6b9de218a/3.4.1/Universal/Interfaces/CIncludes/Appearance.h#L264-L276) and 268–280 respectively | Same zero alias, Rollover = 6, Unavailable = 7, UnavailableInactive = 8 |

These snapshots bound the naming change. They do not date the first support
for each value in each drawing API. The enum gives no per-state availability.
In particular, read the rollover value in the [window-frame decode](apple-drawtheme-decode.md)
as 6 for these 3.4.x headers, despite the older text's 4. The observed frame
check still accepts only 0 and 1. The [header callback](header-surface.md)
instead distinguishes zero from every nonzero value. Neither rule converts
Control Manager hilites 254/255 into draw states or determines HTML disabled
behavior. Keep the progress visibility input and scrollbar parent test separate.

Check later APIs individually. In 3.4.2, `Appearance.h` lines 176–177 date
menu background brushes 54–55 to CarbonLib 1.6 / Mac OS X 10.1 and later.
Lines 5772–5780 of `MacWindows.h` place `SetWindowAlpha` on Mac OS X 10.2+
and exclude non-Carbon CFM and CarbonLib 1.x. Neither establishes classic
painting behavior.

### Reproducing the comparison

1. Use the [pinned mirror](https://github.com/elliotnunn/UniversalInterfaces/tree/328d38f2b72b2d4ceda30170eea32ca6b9de218a) for 3.0.1, 3.2 and 3.4.1.
   Keep all SDK material outside the checkout. The 3.4.2 comparison is for
   spec authors only. The implementer brief's permitted headers stay unchanged.
2. Split the [3.4.2 MacBinary archive](https://old.mac.gdn/apps/UniversalInterfaces3.4.2.img_.bin)
   into both forks. Expand the NDIF data using the resource fork's `bcem`
   chunk map and read the HFS+ volume. Check `Documentation/3.4.2 Release Notes`
   (June 20, 2002). Hash the download and raw header data forks before
   converting MacRoman to UTF-8 and CR to LF for line comparisons.

   | File | SHA-256 |
   |---|---|
   | UniversalInterfaces3.4.2.img_.bin | `f7cdfde72d604b8dba4a49b6e348c807894b94cb935c43e8da564fc88858f0d9` |
   | Traps.h | `346e62318602d712e166d00640b80c592795ea1a214ef39353ff7ff58b6b81d9` |
   | Controls.h | `c48a2c11cd496d7acc1aed3d6a168244fc968495287bd6e001e365dfd5d4e5a3` |
   | Appearance.h | `a7ed69e63a52a8db513b4588d2ad2af0cf2e7d2579b1e9eeedbd5088366d30b2` |
   | MacWindows.h | `d59bd36071e2125277df7c94e981d64e5eab5f257cc44212d5f36beb3f2cd2c1` |

3. Compare distinct name/code pairs using the [generator's extraction rule](../../scripts/gen-trap-table.mjs#L55-L63)
   before alias selection. Both 3.4.x sets contain all 889 pairs from 3.0.1
   plus the same 20. Only the release and copyright comments differ between
   normalized 3.4.x trap headers. Searching tracked text for those 20 names
   and hexadecimal codes found unresolved dispatch references only for
   `$AA73` and `$AA74`. The [kDEF table](kdef231-reference.md) records the
   3.0.1 lookup. Its `$AA73` entry now has a dispatcher name here, but the
   trap alone cannot identify the operation at `0x1f28` or the excluded
   checkables setup. Keep the generator's SHA-256 gate on 3.0.1.

## ThemeBrush — body-fill role pegs (`Appearance.h:99-166`)

These are the canonical "what fills the body of each window class" answers.
Kaleidoscope's `bodyBackground.pattern` / `ppat-42` / `ppat--9568` hierarchy
all map to one of these brushes per window type.

| Value | Constant | Window class served | Kaleidoscope correlate |
|---:|---|---|---|
| 1 | `kThemeBrushDialogBackgroundActive` | `kModalWindowClass` | (no current mapping — dialog cinf -9776) |
| 2 | `kThemeBrushDialogBackgroundInactive` | inactive variant | (no current mapping — dialog cinf -9775) |
| 3 | `kThemeBrushAlertBackgroundActive` | `kAlertWindowClass`, `kMovableAlertWindowClass` | |
| 4 | `kThemeBrushAlertBackgroundInactive` | inactive | |
| 5 | `kThemeBrushModelessDialogBackgroundActive` | modeless dialog | |
| 6 | `kThemeBrushModelessDialogBackgroundInactive` | inactive | |
| **7** | `kThemeBrushUtilityWindowBackgroundActive` | `kFloatingWindowClass`, `kUtilityWindowClass` | **`ppat-42` / `ppat--9568`** (our T1 / T2 in `dialog-body-bg`) |
| 8 | `kThemeBrushUtilityWindowBackgroundInactive` | inactive | |
| **15** | `kThemeBrushDocumentWindowBackground` | `kDocumentWindowClass` | **`bodyBackground.pattern`** (decoded from cinf `-9551`) |
| 16 | `kThemeBrushFinderWindowBackground` | Finder body fill | |
| 48 | `kThemeBrushNotificationWindowBackground` | notification | |
| 49 | `kThemeBrushMovableModalBackground` | movable modal | |
| 50 | `kThemeBrushSheetBackgroundOpaque` | sheet | |
| 51 | `kThemeBrushDrawerBackground` | `kDrawerWindowClass` | |
| 52 | `kThemeBrushToolbarBackground` | `kToolbarWindowClass` | |

## ThemeTextColor — title-text + label role pegs (`Appearance.h:177-236`)

The canonical "what colour is the title bar text" answer. Per window type.

| Value | Constant | Used for | Kaleidoscope analogue |
|---:|---|---|---|
| 7 | `kThemeTextColorWindowHeaderActive` | window-header generic | |
| 8 | `kThemeTextColorWindowHeaderInactive` | inactive | |
| **23** | `kThemeTextColorDocumentWindowTitleActive` | doc window title | **our `composeWindowChrome` title path** (kDEF samples cicn marker; falls back to classic black/gray default) |
| 24 | `kThemeTextColorDocumentWindowTitleInactive` | inactive | |
| 25 | `kThemeTextColorMovableModalWindowTitleActive` | movable-modal | |
| 27 | `kThemeTextColorUtilityWindowTitleActive` | utility | |
| 29 | `kThemeTextColorPopupWindowTitleActive` | popup | |
| -1 | `kThemeTextColorBlack` | hard fallback | our `state==='active' → '#000000'` |
| -2 | `kThemeTextColorWhite` | hard fallback (dark bars) | our `state==='inactive' → '#bcbcbc'` |

The pre-Appearance (Sys 7) path is documented in `ctm/executor` `windDocdef.c:201-245`: title colour = `wctb[wTextColor]` (index 2). Default `wctb` 0 ships `wTextColor = BLACK_RGB` (`windColor.c:55`); inactive computes gray. **Our classic-Mac default is independently sourced from this primary source** — black active / gray inactive.

## ThemeWidget — title-bar widget role pegs (`Appearance.h:618-623`)

The canonical "what is close vs zoom vs collapse" enum. Verified against Universal Interfaces 3.4 `Appearance.h` — the enum has exactly **four** values; 3/4/5 are NOT defined.

| Value | Constant | Kaleidoscope correlate |
|---:|---|---|
| 0 | `kThemeWidgetCloseBox` | left widget; document family `-14336`, utility family `-14320` |
| 1 | `kThemeWidgetZoomBox` | right outer (doc only) |
| 2 | `kThemeWidgetCollapseBox` | right inner |
| 6 | `kThemeWidgetDirtyCloseBox` | "modified document" variant of close — Mac OS 8.5+; **not exercised by any corpus scheme**, see `docs/spec/proxy-icon-modified-dot.md` |

```c
/* Appearance.h, exact: */
enum {
  kThemeWidgetCloseBox          = 0,
  kThemeWidgetZoomBox           = 1,
  kThemeWidgetCollapseBox       = 2,
  kThemeWidgetDirtyCloseBox     = 6
};
typedef UInt16 ThemeTitleBarWidget;
```

**Note: there is NO `kThemeWidgetProxyIcon`.** The document proxy icon is not a `ThemeTitleBarWidget` — it is rendered by the WDEF itself via `WindowsLib::GetWindowProxyIcon` + `IconServicesLib::PlotIconRef`. The 2.3.1 kDEF imports both calls (1.8.2 imports neither). See `docs/spec/proxy-icon-modified-dot.md` for the decoded call sites and the corpus survey (no shipped scheme exercises the proxy-icon path).

**The Kaleidoscope `-14336` / `-14335` / `-14334` ids store the widget BITMAPS keyed by the chrome model (corner-sprite ics4/8 family for the procedural-frame schemes; baked into the cicn for the native-recipe schemes).** Apple's enum tells you the role; the Kaleidoscope id tells you which bitmap slot.

## ThemeWindowType — window-class role pegs (`Appearance.h`)

```c
kThemeDocumentWindow       = 0
kThemeDialogWindow         = 1
kThemeMovableDialogWindow  = 2
kThemeAlertWindow          = 3
kThemeMovableAlertWindow   = 4
kThemePlainDialogWindow    = 5
kThemeShadowDialogWindow   = 6
kThemePopupWindow          = 7
kThemeUtilityWindow        = 8
kThemeUtilitySideWindow    = 9
kThemeSheetWindow          = 10
kThemeDrawerWindow         = 11
```

Each of these has a default WDEF `defProcID` (an int passed to `NewWindow`):

```c
documentProc      = 0
dBoxProc          = 1
plainDBox         = 2
altDBoxProc       = 3
noGrowDocProc     = 4
movableDBoxProc   = 5
zoomDocProc       = 8
zoomNoGrow        = 12
rDocProc          = 16
floatProc         = 1985    // + variant flags
```

**Kaleidoscope's `wnd#` resource type is private — it does NOT correspond to any Apple-documented resource.** Apple's window-def-code resource type is `'WDEF'` (`kWindowDefProcType` in `MacWindows.h:164`); WDEFs are PROCEDURAL (compiled code), not data tables. Kaleidoscope's `wnd#` data-driven recipe is its own contribution; the kDEF replays its decoded shape.

## Apple Finder system icons (`IconsCore.h` 3.4, range -3968..-4000)

The Mac OS Finder's icon-resolution fallback chain terminates at these system-icon ids registered under `kSystemIconsCreator = 'macs'`.

| id | constant | role |
|---:|---|---|
| -3968 | `kFontsFolderIconResource` | Fonts folder |
| -3969 | `kGenericMoverObjectIconResource` | Font/Sound Mover obj |
| -3970 | `kGenericSuitcaseIconResource` | Suitcase |
| -3971 | `kGenericPreferencesIconResource` | Generic prefs file |
| -3972 | `kGenericFileServerIconResource` | Generic server |
| -3973 | `kExtensionsFolderIconResource` | Extensions folder |
| -3974 | `kPreferencesFolderIconResource` | Preferences folder |
| -3975 | `kPrintMonitorFolderIconResource` | PrintMonitor folder |
| -3976 | `kControlPanelFolderIconResource` | Control Panels folder |
| -3977 | `kMountedFolderIconResource` | Mounted folder |
| -3978 | `kSharedFolderIconResource` | Shared folder |
| -3979 | `kDropFolderIconResource` | Drop folder |
| -3980 | `kOwnedFolderIconResource` | Owned folder |
| -3981 | `kStartupFolderIconResource` | Startup Items |
| -3982 | `kAppleMenuFolderIconResource` | Apple Menu Items folder |
| **-3983** | `kSystemFolderIconResource` | System Folder |
| -3984 | `kFullTrashIconResource` | Full trash |
| -3985 | `kGenericStationeryIconResource` | Stationery doc |
| -3987 | `kGenericCDROMIconResource` | CD-ROM |
| -3988 | `kGenericRAMDiskIconResource` | RAM disk |
| -3989 | `kGenericEditionFileIconResource` | Edition (publish/subscribe) |
| -3991 | `kGenericDeskAccessoryIconResource` | DA |
| -3992 | `kDesktopIconResource` | Desktop |
| **-3993** | `kTrashIconResource` | Empty trash |
| -3994 | `kPrivateFolderIconResource` | Private folder |
| **-3995** | `kGenericHardDiskIconResource` | HD volume (Apple's actual "volume info icon") |
| -3996 | `kGenericApplicationIconResource` | Generic app |
| -3997 | `kOpenFolderIconResource` | Open folder |
| -3998 | `kFloppyIconResource` | Floppy disk |
| **-3999** | `kGenericFolderIconResource` | Generic folder |
| -4000 | `kGenericDocumentIconResource` | Generic document |
| -16415 | `kGenericExtensionIconResource` | Generic extension (outlier) |
| -16506 | `kGenericQueryDocumentIconResource` | Query doc (outlier) |
| -20271 | `kHelpIconResource` | Help `?` icon (outlier) |

**Key insight:** Apple's volume-icon resolution is `GetIconRef(vRefNum, 'macs', 'hdsk') → -3995`, not `-3790`. The `-3790` slot we'd been calling "volume info icon" is in fact the **Finder window-header snap-to-grid badge** (`docs/spec/corpus-corroborated-ids.md` confirms: 3 corpus bundles label it `"Snap-To-Grid"` / `"Grid Arrangement"`).

## PlotIconID fallback rule (Inside Macintosh: More Mac Toolbox, Ch. 5)

When asked for an icon at a destination rectangle, PlotIconID picks **WITHIN family** by size + bit-depth (32 → 16 → 12 px). There is **NO documented cross-id fallback** (no "if -3999 missing, try -4000"). The only Apple-documented cross-resource fallback is `cicn` → `ICON` at the same id.

This means our codex tier hierarchies that fall back "from -3790 to -14336" have **no Apple precedent** — they were our invention to cover slots Apple's Finder source would have filled by other means we don't have access to. The reference-image pixel-probe (`scripts/probe-reference-slot.mjs`) is the way to verify what the Finder actually did.

## Window Manager mouse-down conventions (Inside Macintosh: Macintosh Toolbox Essentials, ch. 2 and 4)

Apple behaviour, not Kaleidoscope's. Used by [`engine/inactive-window-input.md`](engine/inactive-window-input.md) §3 (#614). Printed page numbers; the PDF hash is in that file's evidence appendix.

| Rule | Quote / constant | Source |
|---|---|---|
| Widget parts are active-window only | "Return the constants wInGrow, wInGoAway, wInZoomIn, and wInZoomOut only if the window is active … In an inactive document window, for example, a mouse-down event in the part of the title bar that would contain the close box if the window were active is reported as wInDrag." | p. 4-122; `MacWindows.h` `wInDrag` 2, `wInGrow` 3, `wInGoAway` 4, `wInZoomIn` 5, `wInZoomOut` 6, `wInCollapseBox` 9 (Mac OS 8) |
| FindWindow | `inGoAway` for "an active window's close box"; `inZoomIn`/`inZoomOut` for "an active window's zoom box"; Event Manager list: `inGrow`, `inGoAway`, `inZoomIn`, `inZoomOut` "(active window only)" | pp. 4-93, 2-36; `MacWindows.h` `inDrag` 4, `inGrow` 5, `inGoAway` 6, `inZoomIn` 7, `inZoomOut` 8, `inCollapseBox` 11 (Mac OS 8) |
| Press in an inactive window | `inContent` and not `FrontWindow` → `SelectWindow`; the sample "merely activates the window … it does not make a selection in the newly activated window in response to the first click" | pp. 4-43 to 4-45, Listing 4-9 |
| Close and zoom tracking | `inGoAway` → `TrackGoAway`; `inZoomIn`/`inZoomOut` → `TrackBox` | Listing 4-9; pp. 4-103 to 4-104 |
| Drag activates | `DragWindow` makes an inactive window active on release unless the Command key was down | pp. 4-45, 4-95 |
| Zoom and the front flag | `ZoomWindow(…, front)`: TRUE → "the frontmost, active window"; FALSE → list position unchanged. Sample passes `thisWindow = FrontWindow` | pp. 4-102 to 4-103, 4-56 (Listing 4-12) |

The 1994 book predates the collapse box; its active-only status in Apple's Mac OS 8 pages was not checked.

## Local primary-source decompile work

Three companion docs in `docs/spec/` cover the Apple-side reverse-engineering already done locally:

- **`apple-appearancelib-spike.md`** — AppearanceLib container located in `85-System.bin` (offset 2428848). `DrawThemeButton` decompiled (TVector → code @ 0x2ee4): it's a THIN DISPATCHER on a theme-provider object's vtable +0xCC. Confirms Apple's data/drawer split — exactly the architecture our Phase-B procedural control generator mirrors.
- **`apple-cdef-geometry.md`** — Apple Mac OS 8.5 CDEF -63 (track family) decoded geometry.
- **`apple-cdef-button-geometry.md`** — Apple Mac OS 8.5 CDEF -1 (button family) decoded geometry.

These are the **Apple-side decodes** from prior reverse-engineering sessions (May 2026). Where the raw binaries and listings live is recorded in the evidence appendix (spec writers and verifiers only).

## Citation sources

The constants in this file are verifiable in primary-source code:

- **`Appearance.h`** — phracker MacOSX SDK 10.6 mirror, or `elliotnunn/UniversalInterfaces` 3.4 mirror
- **`IconsCore.h`** — phracker mirror
- **`MacWindows.h`** — same mirror
- **`Controls.h`** — same mirror
- **`ctm/executor` `windDocdef.c` / `windColor.c`** — open-source Mac OS Toolbox re-implementation; the pre-Appearance title-color path
- **Inside Macintosh: More Macintosh Toolbox — Chapter 5 "Icon Utilities"** — Apple PDF, archived at developer.apple.com/library/archive

## How to use this file

When wondering "what role does Kaleidoscope id X play?":

1. Look up id X in `docs/spec/corpus-corroborated-ids.md` (the author labels).
2. If the author label says e.g. "Push Button Active," map that role to Apple's documented peg here — there's no `kThemeBrushPushButton*` because buttons are CDEF-rendered, but the `kThemeButton*` enum + `Controls.h` are the structural answer.
3. If id X isn't in the corroborated table, run `node scripts/dump-author-hints.mjs` to refresh — adding a new corpus bundle automatically populates new labels.
4. The reference-image pixel-probe (`scripts/probe-reference-slot.mjs`) is the structural last word for Finder UI slots where Apple's source-of-truth doesn't reach.

The structural invariant: **the Kaleidoscope id is the storage key, Apple's enum is the role peg, the bundle's author label is the bridge between them.**
