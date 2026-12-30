# #705 promoted-select candidate acquisition — 2026-12-30

Current page-2 candidates come from [workflow 52827734594](https://github.com/khawkins98/scriptoscope/actions/runs/52827734594), input `174689aee8e8d1a845c087889556ea8eeaf8cab7`. Recording and verification passed all 54 sheets. A promoted select now draws the scheme's pop-up button, so all 18 page-2 sheets change and are 9 to 18 pixels shorter.

The audit compared each of the 630 page-2 cases at its recorded position in both captures. The 72 `declarative/select` cases, four in each scheme, changed. The other 558 are pixel-identical. The page-1 sheets and 17 of the page-3 sheets are byte-identical.

`monkey-paradise-page-3.png` keeps its committed bytes. The recording differs from it in two edge pixels of a title letter, which exact verification accepts as antialiasing. The recordings of `main` and of two other branches since 2026-12-27 have the same two pixels, so this change did not cause them.

Author QA looked at the before and after faces of all 72 changed cases. In Windows 95 the disabled label can't be seen, as in the original. In Platinum 8 the enabled label is gray, also as in the original. This is acquisition and author inspection, not independent approval or a fidelity claim. The manifest records this run; its environment block did not change.

The entries below are historical acquisitions. Their original scope and byte identities are preserved.

---

# #624/#625 font-fit candidate acquisition — 2026-11-02

Current candidates come from [workflow 41368788539](https://github.com/khawkins98/scriptoscope/actions/runs/41368788539), actual source/input `7df9bcea953e76715f80591ef2ab96d117a7842a` including main `99ca7618`. Recording and verification passed all 54 sheets. Every sheet was compared against committed `debb9186`: 49 are byte-identical and five page-3 sheets changed (1984, 1990, floppies, windows-31, windows-95). The exact RGBA audit attributes all 3,984 changed pixels to each sheet's `window/titled-utility-window/collapsed/pressed-close` case, with unchanged image dimensions and no unattributed pixels.

Author QA inspected every changed case's before/after/diff crop. These are finite same-face substitute-font fit changes under TF2–TF6; unchanged preferred styles stay intact. This is acquisition and author inspection, not independent approval or a native font-fidelity claim. A fresh reviewer owns the changed runtime/oracle/pixel decision. Full hashes, case/region bounds, original red-run attribution and historical links are in the [current acquisition receipt](../../../docs/research/widget-family-624-625-goldens.json).

The entries below are historical acquisitions, superseded as current-candidate receipts by this font-fit capture. Their original scope and byte identities are preserved.

---

# #624/#625 collapsed and alternate-widget candidate acquisition — 2026-11-02

The new page-3 sheets are regression candidates from [workflow 41362350628](https://github.com/khawkins98/scriptoscope/actions/runs/41362350628), actual input commit `0091b71e9437641b98c3de45d70e7fb44a9f5497`. Recording and exact verification passed all 54 sheets. The 36 existing controls images are byte-identical; 18 new sheets add collapsed managed documents and side utilities, plus directly rendered collapsed top/side utilities with close pressed. Source archives, fonts and case inventory remain pinned in the manifest.

Author inspection covered the 18-sheet montage, Animals and BeOS full sheets, and the 25 archive-derived alternate source strips. This is acquisition and author QA; independent visual/red-team approval belongs to a separate lane. These modern images establish regression coverage, not native fidelity. Actual checkout identity matches declarations; the acquisition verification tree is dirty from generated candidates. Clean committed-head verification is still required. See [acquisition receipt](../../../docs/research/widget-family-624-625-goldens.json) and the separate [independent behavioral report](../../../docs/research/widget-family-624-625-verification.json).

The earlier 36-sheet approval below retains its original scope.

# Reviewed #459 controls regression baseline — 2026-10-23

The retained 36 sheets are approved as bounded controls regression expectations.
This approval supersedes only the historical unapproved status below;
every historical section and acquisition narrative is preserved verbatim. It does
not rewrite provenance, establish original-engine equivalence, promote ledger
status, or declare every family complete. These are Scriptoscope outputs.

Actual acquisition remains `48cb7e1f6f2fd303609015cd8804a81d08a6424c`:
`npm ci && npm run build:themes && npm run test:rendering:goldens:update`,
exit 0, 2026-10-23 18:08:59.281Z–18:14:46.696Z, dirty after recording.
Original exact verification remains `2652bcaed771a9ef6c150e2ae10cafd253a30fe2`:
`npm ci && npm run build:themes && npm run test:rendering:goldens`, exit 0,
18:17:02.347Z–18:20:47.261Z, clean actual checkout identity.
Their full Docker argv and actual identities remain in the campaign's
`459-controls-final-capture/linux-record.json` and `linux-verify.json`.

Fresh final VERIFY used actual clean `12ff5a99826b1c0c6707573317bb9e9640e206fe`,
not a substituted declaration: the same verify command exited0 at
20:58:20.192Z–21:06:04.962Z. All 36 sheets passed exact threshold 0/maxDiffPixels 0
comparison, with 1260 cases (1164 rendered, 96 unavailable). Execution counts do
not independently establish availability or visible/native paint. The pinned
Linux/amd64 environment used Playwright 1.64.0, Chromium 156.0.8078.4, DPR1,
1280×960 and image digest
`sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f`.
All pages report git-checkout identity, matching declarations and dirty=false;
no PNG or manifest was written. Full receipt, image hashes, metadata invariants
and independent APPROVE are retained in `459-final-controls-visual-review/REPORT.md`,
`linux-verify.json` and `verification-audit.json` in the external campaign.

Ten sheets change from the preceding controls capture; 26 carry exact bytes.
The ten cover both pages of Apple Platinum2, Black Platinum, Platinum8, Slimes
and System7 Nostalgia Silver. The earlier full-sheet/source review and 40
native-size old/new consumer output crops retain their original identities and
bounded acceptance; “native-size” describes unscaled crops of modern output,
not new native-engine captures. The fallback image review accepted visible
normal/default/disabled labels and select faces, width 1248 and ordinary +2px
sheet-height flow growth. Earlier consumer visibility and duplicate form-submit
findings are resolved only within the final source/production checks recorded by
the final visual reviewer; their original failing reports remain historical.

Approval of the latest preparation delta is separately bounded to `9ec870f9352c0f4182d25de44eff35d3a172e051`
in `459-public-admission-delta-review/REPORT.md`, preserving prior source reviews’
own scopes. Its changed-input audit of all 18
public archives, 3325 elements and 1026 body requests, plus 336 parent/candidate
ordinary draws with exact pixels/dimensions/full validated traces, supports
carrying unchanged valid-input geometry/default-family evidence. Malformed,
ambiguous, unusable and mutation-sensitive preparation inputs were independently
reviewed as changed behavior; carry does not erase their historical reds or
certify native outcomes. Final 12ff source/demo/tools equal approved 9ec. Earlier
body, source, full-sheet and crop evidence carries only within those exact
unchanged-input and final visual-review boundaries.

Legacy test/docs APPROVE is separately at
`da30ea060a9b93ed3d65578cb3d263ebfded8f72`
(`459-legacy-corrective-delta-review/REPORT.md`). The one ordinary
`npm run test:rendering` run at clean actual 12ff completed exit 0, 530 passed
(14.7m), finished21:09:44.411710Z; receipt and log are
`459-final-tests-integration-review/full-receipt.json` and `full.log`.
The independently approved final test candidate
`5b65c271e5dd316831633ee57acd643ab29b4a67` adds stronger assertions in only
three sampled-admission test files relative to12ff: independent complete RGBA
planes and off-probe sensitivity. Its source/tools are unchanged; focused
source/built execution passed 2/2, exit 0
(`459-sampled-whole-plane-delta-review/REPORT.md`). The full 530 and image VERIFY
actually ran at 12ff, not 5b65. No recapture, acquisition relabelling or claim of
a full 530 rerun at 5b65 is made.

The modern 20px checkable allocation and labelled native/CSS fallback presentation
(normal/default/disabled and +2px ordinary-flow dimensions) are regression and
compatibility policies, not certification of native geometry, fonts, providers,
devices or transfer behavior. Low-level art-present/cinf-NULL transparent buffers
retain their admitted scope. Original provider/cache/System-file, depth/palette,
native typography, unsampled cases, malformed native outcomes and extreme or
multiline bounds remain unknown; 39 window rows retained as unknown and six unsupported slider cases and all ledger statuses remain unchanged. The focused native-AA
single-pixel diagnostic remains UNKNOWN. This metadata approves the reviewed
regression bytes and boundaries; merge, CI and release decisions remain separate.

# #459 consumer presentation delta: UNAPPROVED candidates

Fresh serial all36 Linux record at `48cb7e1f6f2fd303609015cd8804a81d08a6424c`
combines separately authored malformed-resource propagation and visible native/CSS
consumer fallback repairs. Ten sheets change (the five affected icon-lane themes);
26 PNGs remain byte-identical. The ten changed sheet dimensions also change as the
visible consumer fallback enters the unchanged matrix layout. Case inventory,
environment, fonts and source archive identities are unchanged.

Actual record commit/dirty state and full previous/current images, dimensions and
diffs remain preserved in the PM campaign's `459-controls-final-capture` lane.
These are unapproved regression candidates pending separate source/production/image
delta acceptance and exact verification; no native paint or ledger claim is made.
The earlier capture/review records below retain their own original scopes.

# #459 combined integration: UNAPPROVED capture candidates

The controls delivery `edd60adcaa15ebfbb5dcc529d4c1dfec390d04d7` is mechanically
integrated with accepted base `e30b7802da1973311c2c1e1a7fd531f895f1553f`.
Until fresh serial capture completes, the materialized PNGs/manifest are the exact
unapproved controls side used temporarily to resolve the binary merge. After the
coherent capture commit, use the current manifest for that new acquisition's own
identity. Neither original controls nor accepted-base capture identity is replaced.
Both complete original sets, all failures and exact capture execution provenance
are retained in the external `459-controls-integration` evidence lane.

The combined candidates require different full Tier-2/source/all36-image and actual
production review plus final CI. No approval or native fidelity claim is made here.

# Prior #459 controls branch candidates (identity preserved)

The current 36 PNGs are independent test-author candidates for the push/checkable
engine migration, recorded from `11883e85` with the separately frozen preparation
repair `fc5e96956b0541657f615602ac45aefb35a2b152`. Approval of this delta requires a
different Tier-2 reviewer and actual production demo visual review. The historical
review records below retain their original capture scopes and hashes.

Old/new/diff evidence, failed history, exact command receipts and the residual
typed-UNKNOWN blocker are described in
[the independent candidate report](../../../v2-lanes/controls-independent/REPORT.md).
Passing regression verification does not establish native glyph/device/provider
or original-engine pixel equivalence, and changes no ledger status.

# Reviewed regression seed — 2026-10-18

These 36 images record Scriptoscope output, not original-engine reference images.
Approval includes the explicit mismatches and unknowns in
[KNOWN-LIMITS.md](../KNOWN-LIMITS.md), particularly #218 and #223. Their presence
in a regression baseline does not certify historical fidelity or interaction
semantics.

The frozen capture commit is `c7899553cc41c024800c3f74354becfb83c134fa`, after
the grouped-tab fixture correction (#224) and complete slider-thumb retention
(#225). [Capture run 39109292259](https://github.com/khawkins98/scriptoscope/actions/runs/39109292259)
recorded all 36 pages, then passed a fresh exact comparison of all 36. The
committed PNGs and manifest are the downloaded bytes from that run. Later seed,
documentation and workflow commits are not the capture provenance.

The [manifest](./manifest.json) records Linux/amd64, Chromium 156.0.8078.4,
Playwright 1.64.0, the immutable container image, fonts, source archives, case
inventory and capture bundle/CSS/lockfile hashes. The runtime bundle SHA256 is
`cd40a517c956fae88331607e652ff0ba4429f44cd54459b1308ec79f0acd139a`.

Frontend and PM reviews covered both pages for all 18 themes; an independent
runtime review also checked Windows95/System7 buttons, grouped tabs and complete
slider cells. All nine first-half page1 images and nine second-half page1 images
were unchanged from the earlier reviewed capture. Page2 changes were inspected
for the corrected tab layout and slider geometry. No additional unexplained
regression blocked this seed. The earlier run 39106614957 was not approved as a
seed because its fixture and clipped slider outputs still needed correction.

The successful verification retained 36 complete page observations covering 1,260
cases: 1,168 rendered and 92 unavailable. Those counts describe execution, not
independently established resource availability. The 42 browser contracts provide
separate source-art, geometry, label-ink, DOM and keyboard evidence.

[Verification proof run 39109820394](https://github.com/khawkins98/scriptoscope/actions/runs/39109820394)
ran from later seed head `f615727524a9ad6a3f0134b1ea17635fc765e188` with recording
disabled. All 36 committed sheets passed. Separate selected-sheet probes failed
for the missing manifest, missing PNG and exactly one changed opaque pixel.
Verification did not create/update expected files; their original SHA256 values
were restored and the restored sheet passed. Expected/actual/diff evidence and
failure logs are retained in that run's negative-verification artifact.

## Reviewed solid-face delta — PR233

[Capture run 39110776093](https://github.com/khawkins98/scriptoscope/actions/runs/39110776093)
records runtime commit `777262945ed0f57733bc98136f3708ba7ba5fe1b`. All 36 pages
were recorded and then passed a fresh exact comparison. The current manifest
records this capture; its environment, case inventory, source archives, stylesheet
and lockfile identities are unchanged from the seed. The bundle SHA256 is now
`6e68ee4e7e52662b7a859d0c6fe68d21184d198260fe85e97383a34cd12c4fec`.

Only six PNGs change; the other 30 remain byte-identical:

| Sheet | Changed pixels | Reviewed change |
|---|---:|---|
| 1984 page 1 | 2,216 | First-strip edge sampling on push/default faces |
| 1984 page 2 | 632 | The same face correction on closed selects/custom foreground |
| Apple Lisa page 1 | 436 | Authored square corner blocks retained on push/default faces |
| Apple Lisa page 2 | 130 | The same corner correction on closed selects/custom foreground |
| Evolution page 1 | 90 | Independent bevel bands remove incorrect edge patches |
| Floppies page 1 | 2 | Tiny-height masked corner overlap |

Every changed region was reviewed in before/after/diff crops at integer zoom.
No unrelated text, layout, resource selection or reference-art changes were seen.
The same four theme deltas were independently inspected in a 1,296-render corpus
probe; all list-header and Crayon pattern cases in that probe were unchanged.

This update follows the independent source-coordinate and masked-overlap
requirements in [control-face geometry](../../../docs/spec/control-face-geometry.md)
and `face-bands.spec.mjs` (120 source/built cases). The screenshots are regression
expectations, not the correctness oracle for the new painter. #218 remains open
for pattern-backed/list-header/legacy faces and text policies, and #223 and the
other explicitly recorded unknowns remain unresolved.

## Reviewed direct body and label delta — 2026-10-18

[Capture run 39138845407](https://github.com/khawkins98/scriptoscope/actions/runs/39138845407)
records commit `327fda1f` (full identity in the manifest). It recorded all 36
pages and then passed exact repeat verification. Only the final combined output
is adopted: the earlier text-only candidate at `322910b5` was not approved for
publication because Crayon's authored dark text still sat on the old incorrect
purple body. Separate implementation commits preserve review of both corrections.

The combined delta changes 26 sheets, 90,472 pixels within 187 case bounds;
all sheet dimensions and case ordering are unchanged. Of these changed cases,
115 have direct resolution traces and 72 declarative integration cases do not.
The untraced cases are not assigned invented resource provenance.

The text-stage review independently joined 111 changed direct traces to raw
RGB16 samples, exact cicn/cinf payload identities, the declared display transform
and source emboss decisions. All 342 text decision records remain identical
between that intermediate candidate and the final combined capture. Against the
text-only images, body changes are confined to Animals page1 (371 pixels),
Crayon page1 (22,532 pixels) and Crayon page2 (5,701 pixels). The final review
covers their actual pattern choices, continuous inset fill and preserved label
placement. Crayon's normal/disabled bodies now use the cream pattern with authored
dark/gray text; its pressed body and dark text retain their source colors.

Independent hand-encoded palette/sentinel fixtures, literal asymmetric tile
rows, exclusive-corner/port-clip assertions, numeric-name occurrence-order
negatives, pinned actual Crayon paint dependencies and cancellation tests supply
the correctness evidence. The sheets remain regression expectations. Full
QuickDraw text transfer, original device color/palette, managed port propagation
(#270), mode5 color-icon bodies and list-header/tab behavior are not certified by
this update. See [known limits](../KNOWN-LIMITS.md) and the
[direct pattern](../../../docs/spec/control-pattern-context.md) and
[text sample](../../../docs/spec/control-text-colors.md) contracts.


## Reviewed CDEF 8 tab body delta — 2026-10-18

[Capture run 39143358902](https://github.com/khawkins98/scriptoscope/actions/runs/39143358902)
records runtime commit `a7b46ecb` (full provenance retained in the manifest).
All 36 pages passed exact repeat verification. Independent automated root and
Astra review inspected all 13 changed page-2 sheets: 24,872 pixels inside 78 tab
cases (52 direct, 26 declarative), with unchanged alpha and sheet dimensions.
The other 23 sheets are unchanged, including Crayon's retained legacy pattern
center. No tab paint-resolution trace is exposed; expected catalog source
bindings are separate evidence, not observed painting dependencies.

Changes follow the pinned CDEF 8 full-source end strips, first-column/native-tile
bands and separate solid-center contract. Hand-written literal rows, prior-code
negative tests, and exact pinned 1138/1990 source-coordinate assertions establish
the bounded body requirement independently of these regression images. The
AgjpQy checks exclude the current browser glyph ink rather than certifying fonts.
No unexplained delta was identified. Original typography, variant selection,
pattern-center phase, full layout and device/transfer behavior remain open;
these snapshots do not certify whole tabs or historical reference equality.


## Reviewed mixed CICN selection delta — 2026-10-19

[Capture run 39234502164](https://github.com/khawkins98/scriptoscope/actions/runs/39234502164) records frozen runtime commit `232d56001eaa4ed197541f52d860cc480c32d317`, bundle SHA-256 `95cd7c890607356de85c8c8a6fa6055262b598b4d0f86d3584144984901606a3`. All 36 pages were recorded and passed fresh exact repeat verification in the same pinned Linux environment. The later parser-parent squash rebase preserved the entire capture tree.

Independent frontend and PM review inspected all 26 changed before/after/diff crops. Exactly 1,861 pixels change, entirely within direct mixed checkbox/radio cells; the other 10 PNGs are byte-identical. All card/sheet bounds, cases, fonts, source archives and environment remain unchanged. Prepared artwork and retained output were checked against the pinned archives. Monkey Paradise radio selects a 12×12 mixed image instead of its former 13×13 off image: the unchanged layout policy narrows the canvas from 155×13 to 154×12 and shifts the label left/up by one pixel. Its aligned label mask is exact; antialias differences follow the stationary checkerboard. No unexplained change was found.

Correctness comes from independently reviewed kDEF `7234–7282`: value 2 selects mixed art and a miss retries value 1 in the same kind/state tier. Thirty owned cases per source/built runtime separately pin literal IDs, payload/occurrence identities and complete output, with missing-art and compatibility fallbacks explicit. These sheets expose no checkable paint-resolution trace; expected source artwork is not relabeled as an observed historical provider. Mixed-overrides-checked is modern API mapping, later active-checked/icon fallbacks are compatibility policy, and original provider/cache, decoder/device, typography and whole-control fidelity remain unresolved. This is regression-baseline approval only.


## Reviewed normal checkable icon delta — 2026-10-19

[Capture run 39240330593](https://github.com/khawkins98/scriptoscope/actions/runs/39240330593) records runtime commit `e3036225f9e04a7e43563f243fb52fe9250f356e`, bundle SHA-256 `5a902fad8582f9802c1fd6b1d89dc55c8d77d1a998a60451fc21593a01ebbc7a`. All 36 pages passed recording and fresh exact verification in the pinned Linux environment. Reviewed manifest SHA-256: `670237dc404c25387ec95221daf90f45b7400c7093fd826c7f339ba9e71f5296`.

Independent automated frontend and PM review inspected all 50 before/after/diff crops in 10 changed sheets: 4,159 pixels, entirely within stationary 16×16 normal/checked/mixed checkable glyph bounds for Apple Platinum 2, Black Platinum, Platinum 8, Slimes and System7 Nostalgia Silver. All sheet/card bounds, labels, layout and disabled cells are unchanged. The other 26 PNGs are byte-identical, including CICN themes. Expected old/new prepared ics8 artwork, mask declarations and archive hashes were independently checked; no unexplained change was found.

The pinned source table and mask-dependent retry are documented in [checkable-icons.md](../../../docs/spec/checkable-icons.md). Fifty-four owned cases per source/built runtime independently check literal row IDs, actual mask availability, decoded color occurrence/URL and complete output; retained before-results demonstrate both the normal/pressed row error and missing-mask retry. These sheets expose no checkable paint-resolution trace. Expected prepared-art comparisons do not establish historical provider order, native depth selection, decoder/device completeness, placement or typography. Manual no-inspector fallback remains unobserved compatibility. This approves regression baselines without promoting original-reference or ledger status.


## Reviewed canonical push-face selection delta — 2026-10-19

[Capture run 39277518754](https://github.com/khawkins98/scriptoscope/actions/runs/39277518754) produced candidates at commit `e3480b9dc6a67c4b54ad63ef34ee7a8fcbc20a29`, bundle SHA-256 `d3e23f97698cff6ec331beab04bb4c6255efe2e67f817317abac6b97529bea55`. The artifact contains all 36 complete ordinary-verification page observations in the pinned Linux environment; whole-workflow completion is tracked separately. Manifest SHA-256: `c68383022237a33853a6dda4ccc01aabefda58a29136bb07560580ad2db3aa7f`.

Independent automated frontend and PM review inspected all 22 changed before/after/diff cells. Exactly four Animals/Monkey Paradise sheets change, totaling 44,682 pixels; the other 32 PNGs are byte-identical. All 1,260 case statuses, canvas sizes and control rectangles remain unchanged. Normal push/default/select surfaces now use their canonical patterned normal artwork instead of the pressed green face. No unexplained visual delta was identified.

The original numeric state dispatch, rather than interpretation of resource labels, establishes selection; see [push-button-selection.md](../../../docs/spec/push-button-selection.md). Separate source/built checks match fifteen independently reviewed recorded empty faces, including Animals, under their explicit measured conditions. Monkey Paradise selection is source-backed, without an independent native pixel claim. These sheets remain regression baselines: fonts, masks, phase, providers/cache and whole-control historical fidelity are not certified.


## Reviewed window action and shell-shadow delta — 2026-10-20

[Capture run 39432211514](https://github.com/khawkins98/scriptoscope/actions/runs/39432211514) recorded and exactly verified all 36 sheets at commit `20690f31397396c175b017a5370cf39868201322`, bundle SHA-256 `7ae92ddbaee4ee8ea0dbdb3dd61216f681ea8c30cd89ad3bd121a7fa921693c7`, stylesheet SHA-256 `f675b1e9af7e6c337a58f5af8199444227605d4c9973474cf4ead2a85e04b087`. Manifest SHA-256: `9fb5c161876451e8d3f42ea9e3d9c73308490db2169b3197e51925c64e8ef67c`. The pinned Linux environment matches the previous reviewed baseline.

Independent automated frontend and PM review inspected all 62 unique before/after/diff strips. All 36 sheets change: 375,020 pixels within 306 window-bearing cells. The rectangular CSS shadow disappears at the outer right/bottom edges; Apple Platinum 2, Black Platinum, Slimes and System7 Nostalgia Silver additionally swap their synthetic corner-sprite zoom/shade glyph positions. All 1,260 case statuses, render paths, control rectangles and canvas dimensions, plus sheet/card bounds, remain unchanged. No unexplained title, content or layout change was found.

Native `wnd#` rectangle parts 1/2/3 supply close/zoom/shade identity independently of position; separate source/built interaction tests check authored right-grouped and vertical layouts, pressed pixels, shade/restore, zoom/restore, keyboard close and restored resize controls. Corner-sprite placement and opt-in shell shadows remain modern compatibility policy. These are regression baselines, not original-engine pixel, provider, font or whole-window fidelity certification; no recorded-reference or ledger status changes.


## Reviewed 11/14 tile-direction delta — 2026-10-21

**Approved as reviewed regression goldens** by the independent review of PR #373
(campaign-20261021 lanes/H/PR-REVIEW.json, reviewed head
`70e3ff92e1ecf35255fa4b15a8eca119729402f2`). The reviewer reproduced the four
sheets in the pinned container (36/36 verify) and confirmed that the changes
are confined to the five decoded 11/14 cells. The approval covers regression
stability only. No native capture exists for these cells, and no
original-engine fidelity or ledger promotion is implied.

Recorded locally with `npm run test:rendering:container -- record` in the
pinned Linux/amd64 image at runtime commit `614726da2b7a4a81ce318ad893b84234afbbe609`. The run used a git worktree,
so the container could not read git and the manifest's `gitCommit` is
`null`. The bundle SHA-256 `89c2117134402f13b80d6f31a4bb8dfb8ca2de531c7e113eba3addd9b4eb66be`
identifies the runtime. A CI "Record rendering golden candidates" run can
reproduce the bytes with full provenance. Two separate records gave
byte-identical PNGs. The reviewer confirmed that `gitCommit: null` is acceptable, because
provenance is not gated (CI.md). The environment, fonts, archives and case inventory in
the manifest are unchanged. Manifest SHA-256: `e17918e68246da5a0421f8a81d75b6c29d6816397984522470ab9f4d93cbfcc7`.

Exactly four sheets change, totalling 2,924 pixels:

| sheet | changed pixels | clusters |
|---|---:|---:|
| animals page 1 | 1,148 | 28 |
| animals page 2 | 1,640 | 40 |
| monkey-paradise page 1 | 56 | 28 |
| monkey-paradise page 2 | 80 | 40 |

The other 32 PNGs are byte-identical. Every cluster is a repeated small edge
patch in a window-bearing cell: 14×5 and 14×7 at the animals bottom edge next
to the right corner, and 3×2 plus 1×1 on the monkey-paradise right edge. That
matches the five code-11/14 cells whose anchor changed. A direct composition
diff over 13,510 compositions puts all 26,034 changed chrome pixels inside
those cells and none outside them. Before/after/diff crops and the cluster list
are in the private asset store under `campaign-20261021/lanes/H/golden-candidates/`.

The source rule is [kdef231-reference.md §5.1](../../../docs/spec/kdef231-reference.md):
the `0xfeae` direction byte `(pc==11||pc==14)?0:1` anchors 11/14 at the far
end. `window-chrome-rules.mjs` checks it per direction in Node and in the
source/built browser modes. These remain regression baselines: no native
capture confirms the pixels, and there is no original-engine or ledger
promotion.


## Reviewed window title-shadow delta — #459 / PR464

The 16 changed PNGs and their exact old/new hashes are listed in
[CANDIDATES.md](./CANDIDATES.md). Independent Tier-2 and visual review at
`56aef53df2334828774b66d861409f1c5f6a45af` inspected every changed sheet and
accepted the title-shadow/ellipsis changes: 113,968 changed pixels, +25,320
compressed bytes, unchanged dimensions and 70-case inventory. The other20 PNGs
are byte-identical. No unexplained pixel delta was found.

The original whole-batch review required a public collapsed-body repair. A
separate author fixed that DOM-only defect (`21f89d66`, integrated as
`a3636622`), and the PM independently accepted its unchanged reviewer-authored
source/built DOM regression, red-old/green-new proof and production-demo
collapse/restore. That repair changes no frame/title/progress pixels or PNGs;
the original16-sheet visual acceptance carries forward. These PNG hashes are
approved as regression baselines. Exact-head readiness/CI remain merge gates.

The original local pinned Linux record and serial36/36 verification receipts
and manifest capture identity remain unchanged. The recording used uncommitted
test/metadata changes, so gitCommit is null; this review does not relabel it a
clean execution or replace capture provenance with the later review commit.
Review reports are retained in the PM campaign's459-followup-review/REPORT.md
and459-pm/DOM-DELTA-REVIEW.md.

Raw RGB16 selection/paint order/ellipsis assertions supply separate correctness
evidence. These snapshots certify regression stability only: substitute glyphs
and alpha-over policy do not establish original typography or native srcOr,
provider/cache/device/transfer fidelity, ledger status or whole-window closure.
No utility-window golden was added; #423 DOM geometry/focus coverage is separate.


## Finite disabled modern CSS edge proposal — #459, 2026-10-24

> **Superseded 2026-10-30 (#526).** The oracle, its unit test and `disabled-css-edge-variants.json` are removed. The trigger was Chromium partial raster, and golden captures now disable it; see the last section.

This independently authored proposal extends the existing canonical stock
Playwright predicate only after it fails. It requires separate independent source,
visual and oracle review; this text grants no approval. All 36 canonical PNGs,
manifest bytes, prior review text and acquisition/verification identities above
remain unchanged. In particular acquisition48cb, verification2652 and12ff are
not relabelled as the later CI or proposal execution.

`disabled-css-edge-variants.json` binds exactly Apple Platinum2, Platinum8, Slimes
and System7 Nostalgia Silver page1, case index8,
`declarative/push/auto/ink/horizontal/0.5/true/disabled`, to their canonical PNG
SHA256, dimensions, complete canonical/alternative RGBA SHA256 and manifest
environment digest. The 27 exact before/after RGBA replacements per sheet
reconstruct one frozen complete B image from its canonical image. Reconstruction
validates every old pixel, replacement count, unique coordinate and whole-plane
hash. The additional acceptance requires equal dimensions and every RGBA byte;
there is no regional allowance, mask or additional AA tolerance. A change to any
other pixel or an unrecognized third edge value in rejected B stays rejected.

Data originates in the preserved failures of CI40038090066. Before implementation,
the author downloaded CI40042310539's `rendering-options-1` artifact (12540168781,
GitHub digest `sha256:849add71e1f483a9127a80128a4a2050eefdb21a7accc0c4dec24dee816ba2cb`)
and independently decoded its four complete images: each equals its original B
RGBA plane. The original artifact index is sealed by SHA256
`b22a1bc40a9bff7318a0627d4cbf1fe882daec9c347d5029c7e5ba34c45aa346`.
The externally frozen evidence and whole/edge visual review aids remain in
`459-css-edge-finite-oracle`; all original failures remain preserved.

The affected output is the disabled79×24 browser CSS fallback button; geometry,
labels, state, themed artwork and every pixel outside its rounded edge are
unchanged between these retained images. Public `baselineButton` uses a10px
rounded border and inset highlights/shadow. These are modern web regression
expectations, not original-native painting truth. The precise browser raster
trigger remains UNKNOWN; no claim that the two observed outputs exhaust possible
outputs is made. The failed Skia flag study is not adopted.

The stock `toHaveScreenshot` call retains animations disabled, caret hidden,
threshold0 and maxDiffPixels0. Its existing AA classifier can accept raw pixel
differences, so canonical success does not establish raw canonical equality.
The strict new branch adds only exact B planes rejected by that existing
predicate. It reuses the matcher's failed actual attachment through public
`testInfo.attachments`; no additional screenshot or settlement step is added.
Expected/actual/diff and the original canonical failure remain attached, alongside
`golden-comparison.json`. Every page observation records which branch accepted it.
Missing/ambiguous attachments or an unmatched binding preserve the original
matcher failure. Recording stays on its original separate path and never creates
alternative expectations from the current screenshot.

## Reviewed bounded tab body delta — #378, 2026-10-24

Only `crayon-os-page-2.png` is adopted from the new capture. Its PNG SHA256 changes from `7ee3e3425a287c44503e3504f90780082e96c5db5ef9415cd924efd2dc26572c` to `ad4093f7a4586a9bf5a7d8b22f9b0ed3e9f4f79069914986d9100283dd8ec655`. Independent review decoded every sheet and inspected the changed complete Crayon sheet and before/after/diff tab crops: 5,366 changed pixels, all inside the body centers of its six tab cases (four direct controls and two groups containing two tabs each). Dimensions remain 1248×2689 and alpha is unchanged; text placement, outlines and all other cells remain unchanged. The separately derived source/built tab contracts and real runtime mutation failures support the bounded body rule; this sheet remains a regression expectation, not original-native typography, layout or device proof.

Actual acquisition was `npm run test:rendering:container -- record` in a fresh clone at `c0a5682d58a7ea00f7cc9cb4f7a0260d828ff8c6`, exit0, 36/36 pages. Container preflight reported that actual head and a clean checkout; every completed page observation, including Crayon page2, truthfully reports dirty=true after recording wrote outputs. All declarations match the actual git-checkout identity. This is not a clean recording claim. The pinned Linux/amd64 image remains `mcr.microsoft.com/playwright:v1.64.0-noble@sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f`, Playwright1.64.0/Chromium156.0.8078.4/DPR1. Candidate bundle SHA256 is `d078f876b086ff5f755370e0760cc7bbf0b42109810bb82a0dd8cfe2a2202ed2`, stylesheet `f675b1e9af7e6c337a58f5af8199444227605d4c9973474cf4ead2a85e04b087` and lockfile `2d10f2c59a71894453a9abb20ea6ddb6a87fdb75e296c92c3f035ac2c55af0be`; environment, font/archive identities and case inventory equal the retained manifest exactly.

The other35 canonical PNGs and existing manifest bytes retain their original acquisition metadata/history above; they are not relabelled as acquisitions from this run. The external full record changed exactly four additional gray page1 sheets, each by the already frozen27-pixel disabled CSS edge variant. Independent reconstruction verified that all four complete raw planes exactly equal their approved finite B hashes. Those raw candidates remain external; canonical A gray images and finite-B bindings/rules remain byte-identical. No tolerance or profile is expanded. Full raw record/receipt/page observations remain in the external `tabs-pm/golden-candidate-checkout`, `golden-record-receipt.json` and `golden-record.log`; independent audit and visual aids remain in `tabs-review/linux-golden-audit.json`, `linux-page-identities.json` and `linux-crayon-comparison.png`. Final clean integrated verification is a separate gate and must retain its actual execution identity.

## Reviewed #526 outer-box delta and partial-raster determinism — 2026-10-30

All 36 sheets are re-recorded. #526 makes auto-sized declarative windows fit their frame inside the measured box, so each theme's auto "Window shadow reference" window is narrower (taller where its label wraps), and the cells after it shift. The independent Tier-2 review of #541 (dd08fed0) accepted all 36 changes as candidates after checking top/bottom bands on every sheet and side-by-side crops on dolphin-som, evolution, windows-95, apple-platinum-2, animals and apple-lisa.

The first re-record was not reproducible. The rounded anti-aliased edges of the 79×24 CSS fallback buttons varied by 1–2 levels on 28 pixels per button between runs. This happened on main too: three verifies of 8232c351 exited 0, 0, 1, and the failure was system7-nostalgia-silver page 2. Holding everything else fixed, repeated renders were stable with `--disable-partial-raster` and varied without it. The golden project now launches Chromium with that flag, and the manifest environment records it as `browserArgs`. The finite edge-B oracle is retired, and comparison is the stock exact matcher (threshold 0, maxDiffPixels 0).

Acquisition: `npm run test:rendering:container -- record` on the partial-raster harness commit (pinned Linux/amd64 image, digest in manifest.json), exit 0, 36/36. Compared with the reviewed candidates, 30 sheets are identical in RGB. Six differ only at the CSS fallback button edges (≤ 2 levels): apple-platinum-2, black-platinum, platinum-8, slimes and system7-nostalgia-silver page 2 (56 px each, two buttons), and system7-nostalgia-silver page 1 (28 px, one button). Determinism: two further records are byte-identical to the committed PNGs on all 36 sheets, and three consecutive `-- verify` runs exited 0 with every page on the canonical branch.



## Reviewed substitute-title bearing delta — #637, 2026-11-02

Only four page-3 PNGs are adopted, byte-for-byte from the actual attachments in
[CI verification artifact 13147377918](https://github.com/khawkins98/scriptoscope/actions/runs/41458229104/artifacts/13147377918),
job `125320305735`. That run checked merge preview
`8e02a35d2f1e00a43a233096edc039399d0d375d`, whose source tree equals
`fbbc5a2e4576230340d2e0aa7279a109344eb768` (tree
`9aae465b5584df2466fe74baa61706dfd6103b14`); bundle SHA256
`9683cb7917167b7dd229532d89c39225259fbf95260612934ca4d07c50afd258`.
It was a verification run with four failures, not a fresh 54-sheet recording.
The global manifest and other 50 PNGs retain their prior capture provenance.

| PNG | adopted SHA256 | changed raw RGBA pixels |
|---|---|---:|
| 1138-page-3.png | `4586b7b74e86198466146a7038c8d8888953634f27028291d71c5ebfc10676d8` | 2 |
| 1984-page-3.png | `5b2859af414fb794f822604124fab97abbedbd2e8d95d5121fa57ca5390a211c` | 1 |
| floppies-page-3.png | `29f0a0a0cafb173e2206b3ee5b81b093a7b27c6216dc67c009ee9b8ddefcc68d` | 2 |
| crayon-os-page-3.png | `b9eaab812d8c5486702b54bb0a6172f77ff3fae5ef61208e9bf6fb9803516c97` | 2 |

The seven changed pixels across the four complete sheets are confined to the
third card, `window/titled-utility-window/collapsed/pressed-close`. Case inputs
are title `Pressed inspector`, titled utility, width 180, height 100,
collapsed true, pressed widget close, default active state. The loaded preferred
stack is `"Charcoal 12", Charcoal, "Helvetica Neue", Arial, sans-serif`, bold,
preferred 16px with zero spacing; independently resolved sizes are 16/15/15/16px
in table order. Existing baselines, clips, dimensions and other cases remain
unchanged. Shadow offset (+1,+1) brings negative-left-bearing source coverage
into the clip's left column; main coverage before the pen remains clipped.

Independent review recomputed all 6,776 title-region pixels: independently
composed expected == fresh unflagged output == retained flagged CI actual,
including every nonzero alpha value. Cropping only the pre-pen source columns
reproduces the old expected regions exactly. All six alternatives (missing
shadow, zero offset, reversed order, forced opaque, half alpha and precrop)
discriminate over the complete regions. This explains the bounded delta without
claiming to reconstruct historical crop internals.

The initial proof passed but explicitly left golden approval open because its
browser state differed from old CI. The reviewer subsequently approved only
these four retained actual PNGs and withdrew the proposed extra matching-flag
replay based on complete observed-value equivalence, retaining a mandatory fresh
native CI 54-sheet seal on the final integrated candidate. No matching-flag
replay was executed. This baseline approval does not certify final exact-head
readiness, fresh native CI or final source review.

Both executions used Playwright 1.64.0, Chromium 156.0.8078.4, Linux/amd64,
DPR1 and viewport 1280×960, with matching recorded font/archive identities.
The private proof used pinned image
`mcr.microsoft.com/playwright:v1.64.0-noble@sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f`
under ARM64-host amd64 emulation, with `browserArgs: []`; old CI used
`["--disable-partial-raster"]`. These are not identical environments, and exact
observed equality does not prove flag irrelevance or historical loaded-font-state
identity. The proof also retained one unattributed `ERR_EMPTY_RESPONSE` console
entry and Canvas readback warnings; all required font/archive/render operations
completed, but the failed resource URL was not logged.

Approval is for these modern regression baselines only. The [title contract](../../../docs/spec/engine/window-title-fit.md)
retains P1's finite-envelope and chosen-placement query-equivalence assumptions;
guards, metric anchors and finite samples cannot certify arbitrary fallback
fonts or native culling. Original typography, QuickDraw transfer, whole-window
fidelity and ledger status are not promoted.
