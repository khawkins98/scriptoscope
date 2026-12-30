# Installed package consumer contract

Run `npm run test:package` with Node 26 and the pinned Playwright Chromium
installed. CI runs this in the same immutable Linux image as rendering contracts.
This verifies packaging and native browser integration, not historical pixels,
all public APIs, every bundler/browser, or readiness to publish to npm.

The npm script builds a clean library; the runner packs it, installs only the tarball into a
unique temporary consumer, resolves root/renderer/declarative/CSS/package.json exports,
and compiles the public declaration entrypoints with strict Bundler and NodeNext resolution
and `skipLibCheck: false`. A missing relative declaration must fail here even
when repository typechecking passes. Every compiled type file must belong to the
installed consumer or TypeScript's own standard libraries. The build copies the
authoritative browser loader declaration into `dist/tools/`, rebasing its
source-type reference to the emitted declarations rather than maintaining a
second public interface.

To test an existing candidate without rebuilding or repacking it, run
`npm run test:package:tarball -- /absolute/path/to/scriptoscope.tgz`. The runner
copies that artifact into its temporary workspace, records its SHA-256/integrity,
and follows its own lazy-import graph for negative cases. A local `dist/` is not
used in this mode. This can verify the same tarball later supplied to a publisher.

Every installed file must match the runtime/docs/example allowlist. Bundled
notices must include the full munbox license, and local links in the packed
README and consumer guide must resolve inside the installed package. The explicit
`package.json` files patterns exclude `dist/demo`, `dist/pages-loader`, downloaded
example themes and local example dependencies even if those exist before packing.
For local packing, the runner also inserts temporary markers in generated output
directories and requires identical packed files/integrity, then removes the markers.

The runner also copies the exact shipped `examples/npm` source from the installed
package into a separate consumer, checks its types in both modes and builds it at
`/nested/`. Compiler-only environment declarations supply the build tool's base-URL
type without letting checkout dependencies satisfy the installed declaration graph.
The browser loads a first-party `scheme.rsrc`, checks the native checkbox, clicks
the example's restore button and verifies the original input, edited checked state
and connected source DOM. Its theme is copied as external input from `sample/`
for offline CI; the example's pinned download is a separate setup step, not a CI
network dependency. Archive/metadata SHA-256 pins require those offline inputs
to match the documented download. `sample/` holds the bytes at the example's
pinned revision, so the authored reference scheme can change without it. Update
the example revision, `sample/` and the pins together when deliberately changing
the sample.

Vite builds the fixture with an explicit isolated configuration and no aliases.
Every filesystem module must belong to that consumer; tool-generated virtual
modules are separate. The installed consumer is removed before the browser starts.
An independent static-only server then serves the completed production files
under `/consumer/`. The original Windows95 and Platinum 8 archives and their
metadata are copied as external theme input; repository derivatives are not served.

The browser checks actual lazy archive decoding, stylesheet application, a
promoted window and checkbox/range/select controls, real pointer/keyboard input,
and disconnect preserving the same native nodes/current values. It also renders
one Platinum 8 document window via `loadTheme` + `renderWindow`: Platinum 8 has
no `wnd#` recipe, so its frame comes from the lazily imported built-in-frame
compositor chunk. The runner requires that canvas to be framed (larger than the
content) with opaque pixels, and its archive fetched with 200. The consumer must
fetch every browser dynamic import, including that compositor. Vite 8 also emits
an empty stub for the decoder's Node-only import. The runner checks the installed
source map, module list and incoming dynamic edge before requiring that stub to
stay unfetched. The resource-only example must skip the decoder too.
Failed resources, cross-origin requests and browser errors fail the smoke. It also repacks candidates
omitting CSS and the actual lazy decoder chunk: these must fail at export-file
resolution and bundling respectively, naming the omitted file. The decoder chunk
is identified from the dynamic target containing the munbox source in the
packed source map. The normal consumer keeps the decoder live by loading a
StuffIt archive.
A further candidate points the packed declaration at an existing repository type
file. It must fail the type-file boundary even though those types compile,
proving that checkout files cannot silently satisfy a broken tarball. A sixth
candidate omits `THIRD_PARTY_NOTICES` and must fail the contents check. macOS
AppleDouble metadata is disabled when creating these defective test archives.

Compact `result.json` evidence and failure screenshots live under
`test-results/rendering-evidence/package-consumer/`. Set
`SCRIPTOSCOPE_PACKAGE_EVIDENCE` to a separate directory for concurrent local jobs.
Records include clean/dirty git identity, tarball digest/file list, export paths,
module graph, browser/network results and negative-case outcomes. Failed runs are
incomplete. Local dirty executions remain dirty observations; they do not satisfy
the independent requirement ledger. Temporary consumers, servers and browsers are
released in `finally`.
