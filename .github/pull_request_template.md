## What and why
<!-- One or two lines: the behaviour this changes and the reason. -->

## Tests
<!-- Which tests prove it. For a bug fix: the regression test, and that it fails on the old code. -->

## Checklist
- [ ] Every behaviour change has a test; a bug fix has a regression test that fails before the fix.
- [ ] The pre-push hook passed on the pushed head (the light checks; never `--no-verify`).
- [ ] `npm run check` passes locally (typecheck, the tools and plugin tests under the coverage gate, the plugin test gate, scrub).
- [ ] The plugin tests pass in CI on the pushed head (a local `npm run pane-test` is optional).
- [ ] No skipped, focused or todo tests, and no floor lowered in `tools/ci/coverage.json`.
- [ ] Every commit is signed off (`git commit -s`).
- [ ] `hooks/core/` changed only through `scripts/sync-core.ts`, never by hand, and `scripts/golden.ts` rerun after a sync.
