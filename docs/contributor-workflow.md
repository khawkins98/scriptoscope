# Develop and validate a change

This is the command and PR workflow for contributors and integration owners.
Runtime implementers first follow the [implementer brief](./spec/engine/IMPLEMENTER-BRIEF.md)
and their assigned commands; this guide does not expand its exhaustive allowed
paths. Source evidence, independent tests and verifier reports keep separate
ownership. Ambiguous behavior becomes a listing-free spec question.

## Set up a checkout

Use **Node.js 26 LTS** for development. Run `nvm use` if you use nvm.
CI reads the same version from `.nvmrc`. The library's `engines` field describes
consumer compatibility. From a clone of this repository:

```sh
npm ci
npm run dev
```

Vite serves the landing page at `http://localhost:5173/`, the interactive demo at
`/showcase.html`, and diagnostics at `/diagnostic.html`. Development CSS comes
from `src/scriptoscope.css`; the production build copies that stylesheet into
`dist/`. Check production output when changing styles or integration:

```sh
npm run build:demo
npm run preview:demo
```

Open the printed `/scriptoscope/` URL. A successful development server does not
establish that minified modules, assets and base paths work after deployment.

### Enable local Git hooks

Check for an existing hook path and executable hooks first. Keep an existing
hook manager and have it call `.githooks/pre-commit` and `.githooks/commit-msg`
with their original arguments. Enable project hooks only in trusted checkouts.

```sh
git config --show-origin --get core.hooksPath
ls -la "$(git rev-parse --git-path hooks)"
```

If the first command prints nothing and only sample hooks are present, choose
the scope that fits your checkout.

- **Standalone clone** — run `git config --local core.hooksPath .githooks`.
  This applies to every linked worktree unless overridden.
- **One worktree** — first verify that `git config --bool extensions.worktreeConfig`
  prints `true`. Only then run `git config --worktree core.hooksPath .githooks`.
  Otherwise Git can apply the change across worktrees.

To undo the setting, use the same scope flag and replace `core.hooksPath .githooks`
with `--unset core.hooksPath`.

The optional hooks check staged whitespace and conflict markers, then check
the [commit message](#commit-messages--conventional-commits). Git's merge,
revert and autosquash subjects are allowed. CI and review still apply.

## Choose the validation for your change

Start with a reproducer and the affected test. Before requesting review, run one
finished-candidate chain appropriate to the change; do not repeat successful
suites unless new changes, failures or unresolved concerns justify it. Required
CI, evidence checks and independent visual review remain mandatory.

Before running browser checks, including `npm run test:package`, install Chromium
with `npx playwright install --with-deps chromium`. See the browser CI procedure
for additional engines.

| Change or task | Command / canonical procedure |
| --- | --- |
| TypeScript check | `npm run typecheck` |
| Node tests | `npm test`; a single file: `node --experimental-strip-types --test path/to/file.test.mjs` |
| Finished runtime/theme candidate | `npm run build:themes`, `npm run build`, then `npm run gates` |
| Controls, CSS, fonts or DOM promotion | Also run `npm run test:rendering`; use affected browser contracts while iterating and required CI for the final full matrix |
| Package exports, declarations, lazy assets or shipped consumer guide/example | Also run `npm run test:package`; [installed-package contract](../tests/package-consumer/README.md) |
| Browser engines, golden review, sharding or failure artifacts | [Browser CI procedure](../tests/rendering-options/CI.md) |
| Diagnostic Scene image changes | [Scene baseline procedure](../tests/visual-baselines/README.md) |
| Source/evidence or fidelity status changes | [Fidelity batch requirements](./contributor-fidelity.md) and the role-gated [requirement ledger](../tests/rendering-requirements/README.md) |
| Documentation | [Maintenance policy](./doc-sweep.md), links/anchors, changed command names and any affected executable example |
| Benchmark runtime rendering | [Performance harness](../tools/performance/README.md) |

Theme extraction supplies the ignored local derivatives used by diagnostics and
scene audit. `gates` runs the checks declared in [package.json](../package.json),
including typechecking, clean-room and ledger-related validation, unit tests,
strict theme lint and scene audit; do not maintain a second script expansion here.

## Review dependency updates

[Dependabot](../.github/dependabot.yml) checks the root package, npm example
and GitHub Actions weekly. It groups minor and patch updates and leaves majors
for separate review. Keep the example's Scriptoscope version aligned with the
[release procedure](./contributor-release.md).

Use TypeScript 7 for builds, typechecking and installed-package checks.
Test loaders and analysis tools that use the legacy compiler API import
`@typescript/typescript6`. Keep its `@typescript/old` dependency nested so
the legacy `tsc` cannot overwrite the primary CLI. If a lockfile refresh
hoists it, remove and reinstall the compatibility package with
`npm install --save-dev --install-strategy=nested @typescript/typescript6`.
Run `node --test scripts/typescript-cli.test.mjs` after `npm ci`.

Upgrade Playwright in a dedicated PR. For any Playwright security PR, apply
the same checks before merging. Update the exact `@playwright/test` pin and
lockfile together with the matching image tag and verified digest in the CI
workflows and local container runner. Run `npm run test:rendering:container`
and follow the [browser CI procedure](../tests/rendering-options/CI.md) for
independent golden review. Preserve the provenance of existing baselines.

## Theme and diagnostic commands

| Task | Command |
| --- | --- |
| Port one scheme | `npm run import -- <slug>`; [porting workflow](./porting-a-kaleidoscope-scheme.md) |
| Decode all bundled archives locally | `npm run build:themes` |
| Verify archive hashes | `npm run lint:themes` |
| Verify decoding and the strict baseline | `npm run lint:themes -- --strict` (add `--decoded` for the release check) |
| Refresh a reviewed lint baseline after a relevant rule/renderer change | `npm run lint:themes -- --update` |
| Inspect a rendered window / placement | [Diagnostic prerequisites and complete example](./diagnostic-tooling.md#headless--node-clis-no-browser); the render CLI requires a scheme slug |
| Check scene slots / regenerate the scene catalog | `npm run audit:scenes -- --check` / `npm run audit:scenes -- --write` |
| Create a new scheme | [Authoring workflow](./authoring-a-scheme.md) |

Do not commit `dist/`, `node_modules/` or generated theme working files.
Original archives, metadata and provenance remain the theme bundle source of
truth; [bundle layout](./theme-bundle-layout.md) explains the distinction.

## Branching

Branch from `main` for engine migrations, docs, release work and hotfixes. Use a
short task name such as `fix/close-box` or `docs/install`; research-only branches
can use `spike/` and must not be merged as implementation. The former `v2`
integration branch is retired; [DECISIONS #1/#8](./v2/DECISIONS.md) own integration policy.

## Commit messages — Conventional Commits

Use [Conventional Commits](https://www.conventionalcommits.org/):
`<type>(<optional scope>): <summary>`, for example
`fix(chrome): correct close-box placement`. Common types are `feat`, `fix`,
`docs`, `chore`, `refactor`, `test`, `ci` and `build`. Use `!` or a
`BREAKING CHANGE:` footer for breaking changes. Do not add a `Co-Authored-By:` line.
Source attribution, copyright and required third-party notices are separate from
commit trailers; retain those credits when using or adapting others' work.

## Pull requests

Open a focused PR to `main` with a Conventional Commit title. CI checks the title
on creation, edits, reopening and new pushes. The local merge, revert and
autosquash exceptions apply only to commits. To check a title locally, run
`.githooks/check-subject 'docs: clarify the setup steps'`.

Describe the problem, resulting behavior, related issues, checks, limits and
remaining evidence gaps. Obtain independent review and do not self-approve.
Carry approval over provably unchanged content. Material changes and unresolved
findings reopen the affected review.

The existing [fidelity workflow](./contributor-fidelity.md#evidence-and-batch-requirements)
retains the exact-head `lane:ready` receipt, engine-diff declarations, runtime LOC
report, review tiers and evidence requirements. That section is mandatory where
applicable, not replaced by this quick path. Runtime implementers receive only
listing-free spec clarifications, never independent test sources or review reports.

### Merging

Squash larger or noisy branches into a Conventional Commit. A small branch with
one well-formed commit may use a regular merge. Rebase private branches instead
of merging `main` into them. Do not bypass required checks or review.

## CI tiers

The required PR check is **Gates + build + browser contracts**. The PR matrix is
bounded and Chromium-only; the release matrix adds the extended engines and
required interaction-coverage checks. [Browser CI](../tests/rendering-options/CI.md)
owns the tier details and artifact procedure.

The **Release gate** is a release prerequisite, not a branch-protection check for
ordinary PRs. Tagging requires a successful dispatch/scheduled gate on the exact
commit; a green PR merge preview is insufficient. Follow the
[release procedure](./contributor-release.md) for npm candidate integrity, tags,
registry smoke and coordinated Pages publication.
