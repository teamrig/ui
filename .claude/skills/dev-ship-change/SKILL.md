---
name: dev-ship-change
description: Land a finished teamrig-ui change through small signed commits, npm run check, a push through the local gate, the plugin tests in CI and a rebase-merged pull request.
---

# Ship a change

1. Work on a branch cut from the newest main: `git fetch origin && git switch -c <branch> origin/main`. A worktree
   works too (`git worktree add -b <branch> <path> origin/main`, then `npm ci` in it).
2. Commit each logical change once its step passes, with `git commit -s`. Subjects are Conventional Commits,
   `<type>(<area>): <what>` (types `feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`,
   `revert`; `!` before the colon for a breaking change); the `commit subjects` check
   (`tools/ci/commit-subjects-cli.ts`) fails one that is not, and the release pull request raises the version from them. A commit past 400 changed non-test lines or 15
   non-test files carries a `Large-commit: <reason>` line; the `size rule` (`tools/ci/size-rule-cli.ts`) fails one
   without it.
3. Never raise the version in `plugins/teamrig-ui/.claude-plugin/plugin.json`: the release pull request does, from
   the commit subjects since the last release, and a spec fails a raise by hand.
4. `npm run check` (that git runs the repo hooks, typecheck, the coverage gate, the plugin test gate, scrub, the doc
   pictures, the size rule and the commit subjects). Required CI is the gate for the plugin tests in Claude Code's runner; a
   local `npm run pane-test` is optional, for a quick answer while you work on them.
5. `git push -u origin <branch>`: the pre-push hook runs the light checks (`tools/ci/local.ts --pre-push`: every
   check in `tools/ci/local-checks.ts` but the coverage gate and the plugin tests, which CI runs) on the committed tree, and refuses a push to `main`.
   Never `--no-verify`.
6. Open the pull request and fill in the template (`.github/pull_request_template.md`). It is rebase-merged once
   every check passes on its head (CI's `every check passed`, which runs the whole suite on every OS), and the
   branch is deleted.

## Traps

- Main moved while you worked: rebase onto `origin/main`.
- The local gate proves a committed tree, so it refuses uncommitted changes, at its start and at its end: commit or
  stash first, and leave the tree alone while it runs.
- `npm run check` never runs `plugins/teamrig-ui/tests/pane.test.ts`: only CI, `npm run pane-test` and the full
  local gate (`node tools/ci/local.ts`) do, in the engine.
- `plugins/teamrig-ui/hooks/core/` changes only through a sync (`dev-sync-core`), never by hand.
- A missing sign-off: `git commit --amend -s` for the last commit; the `commit-msg` hook that `npm ci` sets catches
  it before the push.

Last verified: 2026-10-29
