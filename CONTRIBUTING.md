# Contributing

## Setup
Node.js 24.18 or later and Claude Code. Then, once per clone:

```sh
npm ci          # also points git at .githooks (npm's prepare runs the setup)
npm run setup   # the same hook setup, for a clone installed with --ignore-scripts
```

The git hooks run the scrub and DCO checks below before each commit, and the [local gate](#the-local-gate) before
each push. `npm run check` first checks that git runs them, and fails until `npm run setup` ran. Where teamrig is on
PATH, each hook first runs its secret scan (`teamrig secrets staged`, `message` and `pushed`), which refuses a commit
or push that adds a secret, named by place and shape; a machine without teamrig on PATH skips the scan with a line
saying so.

## How we work
Every contributor, and every Claude Code session opened in this repo, works the same way. [CLAUDE.md](CLAUDE.md) holds
the rules that apply on every turn, and the project skills in `.claude/skills/` the steps of each repeated job:

| Skill | Use it for |
| --- | --- |
| [`dev-write-pane-test`](.claude/skills/dev-write-pane-test/SKILL.md) | a plugin test in the engine, or a node test where the runner cannot go |
| [`dev-update-docs`](.claude/skills/dev-update-docs/SKILL.md) | the docs a change must update, and the tests that hold them to the code |
| [`dev-sync-core`](.claude/skills/dev-sync-core/SKILL.md) | moving `hooks/core/` to a new teamrig commit, and the golden capture after it |
| [`dev-ship-change`](.claude/skills/dev-ship-change/SKILL.md) | from the last commit to the merge: typed subjects, checks, push, pull request |

- **One branch per change**, cut from the newest `origin/main` (see [Branches and releases](#branches-and-releases)).
- **One logical change per commit**: a fix with its tests, a refactor apart from what it enables, a mechanical change
  alone, each committed once its step passes, so a reviewer reads one idea at a time and a bad step reverts alone. A
  commit past 400 changed non-test lines or 15 non-test files carries a `Large-commit: <reason>` line saying why it
  cannot be split; these are the limits teamrig itself applies to a team's pushes.
- **Docs in the same pull request** as the change they describe, so `main` never documents what it does not do.
- **Typed code with no casts**: no `any`, no `as unknown as`; narrow `unknown` with a type guard.
- When a step in a skill turns out wrong, fix the skill in the same pull request.

## Contributor License Agreement (CLA)
teamrig-ui is licensed under the [Apache License 2.0](LICENSE), and the agreement does not change that. Before a
pull request is merged, its author signs the teamrig Individual Contributor License Agreement, which grants the
maintainer the rights to use the contribution in the teamrig projects. One agreement covers both teamrig/teamrig and
teamrig/teamrig-pane.

You sign once, in the browser. On your first pull request the `license/cla` check stays pending and a comment links
to the agreement; read it, sign in with the GitHub account that made the commits, and the check passes on this and
later pull requests. The account holder signs, never an AI agent working in that account. If the agreement's text
changes, the check asks you to sign the new version.

## Sign-off (DCO)
Every commit must carry a `Signed-off-by:` line that matches the commit author, certifying the
[Developer Certificate of Origin 1.1](https://developercertificate.org/). Add it with:

```sh
git commit -s
```

The `commit-msg` hook and the local gate both reject a commit without it.

## Tests
Every change ships tests, so the next change cannot break it unnoticed:
- A new behaviour gets a test that would fail without it. A bug fix gets a regression test that
  fails on the old code: run it before the fix and watch it fail.
- The plugin's tests live in `plugins/teamrig-ui/tests/` and run under Claude Code's plugin test
  runner, in the environment the plugin's hooks run in, with the engine's fakes for files, git, the
  clock and the store: `npm run pane-test` (`claude plugin test plugins/teamrig-ui`). That runner
  refuses a dynamic `import()`, so a plugin script that acts only when imported (the golden capture's
  `node --import` clock preload) is tested under node in `tools/pane-scripts/`.
- The repository tools' tests live beside the code as `<name>.test.ts` under `tools/` (`node:test`):
  `npm test`. They run on Linux, Windows and macOS: build paths with `path.join`, never with literal
  separators.
- The rename from teamrig-pane is proven on a real Claude Code by `npm run rename-probe` (CI runs it
  on each OS): in a scratch config folder an install made before the rename updates onto the
  `plugins/teamrig-pane` copy, which names its successor, and `teamrig-ui` then installs beside it.
  Give another Claude Code after `--` (`npm run rename-probe -- -- <path>`), and `--keep` to look at
  the scratch folder afterwards.
- No skipped, focused or todo tests: a test that does not run catches nothing. The plugin test gate
  (`npm run plugin-tests`) fails on one in a plugin test, and on a file that imports
  `claude-code/testing` without a `*.test.ts` or `*.test.tsx` name, which the runner never runs.
- The hooks are a view model any front end can draw, so only the Claude Code dock's own files import
  the engine's module, `claude-code`. `tools/ci/engine-boundary.ts` lists them and
  `tools/ci/engine-boundary.test.ts` (in `npm test`) fails on any other hooks file that does: give
  it one of the pane's own types (`plugins/teamrig-ui/types/index.d.ts`), or keep the engine's part
  in a file on the list. The dedicated UI (`plugins/teamrig-ui/ui/`) is held from the other side by
  the same test: it runs in any terminal with no engine, so none of its files imports `claude-code`
  or one of the dock's files; what both front ends need goes in a hooks file off the list.
- The plugin contract (`types/index.d.ts` of each plugin folder) stands alone: Claude Code refuses one
  that takes a type from another file. `tools/ci/plugin-contract.test.ts` (in `npm test`) names each
  import by its line: declare the type in the contract, and import it from there in the hooks. It also
  fails on a `PluginState` whose keys are not written out one by one, since Claude Code reads their names
  off the text: a new state key goes in `PaneState` and there.
- The dedicated UI leaves the repository as one file, `teamrig-ui.json`: `npm run ui:archive` emits
  `ui/` and the hooks it imports with `tsc` (`tsconfig.ui.json`), gives each relative import the
  extension plain Node needs, and writes the scripts by path into one JSON document under
  `.tmp/ui-archive/`, printing its sha256. The document states the version of teamrig's interface the
  view model is written against (`SPEAKS` in `hooks/interface.ts`), which teamrig holds to the one it
  serves before it starts the UI: raise its minor in the change that first reads what the interface
  added in it. So a `ui/` file, and a hooks file it imports, keeps to what
  `tsc` emits and Node runs with no loader: no `.tsx`, and no import of a file that is not emitted.
  `tools/ui-archive/cli.test.ts` (in `npm test`) builds the archive of the tree and runs it under
  plain `node`.
- To try the dedicated UI of your checkout, run `npm run ui:dev` (`-- --team <team>` or
  `-- --session <id>` to pin it). It builds the UI as the archive holds it into `.tmp/ui-dev/` and
  runs it in this terminal under the same Node.js, in the folder you ran npm from, with your whole
  environment. It calls the `teamrig` command on your PATH, which is your installed teamrig. This
  replaces teamrig's `ui.path` key, which teamrig is removing so that `teamrig ui` only ever starts
  the released UI that its release pins.

`npm run check` checks that git runs the repo hooks, then runs the gates CI runs on the tree: typecheck (`tools/` under `tsconfig.json`, the plugin's
hooks, tests and scripts under `tsconfig.pane.json`), coverage, the plugin test gate and
scrub. Its coverage gate (`npm run coverage`) runs the tools tests and the plugin's `*.test.ts` under
node, with `tools/pane-kit/` standing in for the engine (`claude-code/testing` and the plugin's `.ts`
import paths), and measures both. It fails when any of those tests fails or is skipped, a source file
under `tools/` or `plugins/teamrig-ui/` is loaded by no test, or a file, or either folder's total,
falls below the floors in `tools/ci/coverage.json`. That file names, each with its reason, the code
it does not measure: `hooks/core/` (vendored; teamrig measures it), the files no node test can load
yet, and the plugin tests only the engine can run. Never lower a floor or add an entry to pass a
change: add the test. CI also runs `npm test` and the plugin tests on Linux, Windows and macOS,
under Node 24, with a pinned Claude Code release (`.github/workflows/ci.yml`), on every pull request.

`hooks/core/` is a copy of teamrig's read modules at the commit `scripts/teamrig-pin.json` names, made
by `scripts/sync-core.ts`; never edit it by hand. The `hooks/core matches the teamrig pin` check (a CI job
and a step of the local gate) runs `sync-core.ts --check` against teamrig and fails on any difference;
in CI it checks out the public teamrig repository, and the local gate reads a teamrig checkout on your
machine. The `hooks/core reads teamrig main's formats` check (a step of
that job and of the local gate) runs `sync-core.ts --formats`: it fails while a format number in
`hooks/core/` (an `export const <NAME>_VERSION` or `_FORMAT`, as teamrig declares the format of each file
it keeps) is lower than teamrig main's, or missing, so a format teamrig raised fails the next pane push
until a sync brings the pane the reader for it. After each sync, rerun `scripts/golden.ts` so
`tests/golden-register.ts` holds what teamrig at the new pin writes and prints (the plugin README says
how).

## The local gate
CI (`.github/workflows/ci.yml`) runs on each pull request and each push to `main` (every job would skip were the
repository made private, where GitHub Actions minutes bill). Its `every check passed` job passes only when every
other job did: the one check `main` requires (see [Pull requests](#pull-requests)). The `pre-push` hook that `npm ci`
sets runs the light checks (`tools/ci/local.ts --pre-push`) on the commit being pushed: every check of
`tools/ci/local-checks.ts` but the two whole suites CI runs before the pull request merges: the coverage gate, on
every OS, and the plugin tests in Claude Code's runner, whose fixed 5 s per test a busy machine crosses on time alone.
That no plugin test is skipped is still checked before the push. `claude plugin validate` on each plugin folder is left
out of the light checks too, so a push needs no Claude Code installed. A light pass is recorded apart from a full one, so it never stands in for it. Run the light checks by hand
with `node tools/ci/local.ts --light`, and every check with `node tools/ci/local.ts`.
- It refuses a push to `main`, before any check: every change lands through a pull request. On GitHub,
  `.github/workflows/main-push-alert.yml` opens an issue when main changes outside a pull request anyway (from a
  clone without the hooks), so the owner hears of it; a commit made in GitHub's web editor raises none.
- It proves a committed tree: it refuses uncommitted changes, and a pushed commit that is not checked out.
- It stops at the first failing check and prints its output.
- A pass is recorded in the clone's git folder (`local-ci/<tree>.json`, a light one in `local-ci/light/`, shared by
  its worktrees), so a tree is checked once; a new commit is checked again. A full pass proves a light one too.
- The core-sync check reads a teamrig git checkout: `--teamrig <dir>`, else the clone's
  `git config teamrig.checkout <dir>`, else a `teamrig` folder beside this repository.
- The plugin tests run in the Claude Code on your PATH, with an empty home folder as on a CI runner.
- It cannot be skipped: never push with `--no-verify`.

It runs on one machine, one Node and the Claude Code installed there; a failure that only another OS, Node version
or the pinned Claude Code release shows is CI's to catch, on the pull request.

## Branches and releases
- Every change is its own branch off `main` and lands through a pull request once every check
  passes on its head (CI's `every check passed`); it is rebase-merged and the branch is deleted.
- Each commit is one logical change. The `size rule` (`tools/ci/size-rule-cli.ts`, run by the local gate, CI
  and `npm run check`) fails a commit over 400 changed non-test lines or 15 non-test files whose message has
  no `Large-commit: <reason>` line: teamrig's push guard rule at its defaults, so a pull request meets it too.
- Each commit subject is a Conventional Commit, `<type>(<area>): <what>` with the area optional, such as
  `fix(work): ...` or `docs: ...`; the types are `feat`, `fix`, `perf`, `refactor`, `docs`, `test`,
  `build`, `ci`, `chore` and `revert`, and a `!` before the colon marks a change that breaks how people use
  the pane. The release workflow raises the version from these subjects, and a pull request is rebase-merged with its
  commits as they are, so the `commit subjects` check (`tools/ci/commit-subjects-cli.ts`, run by the local gate, CI
  and `npm run check`) fails a commit whose subject is not one, and says how to reword it.
- Nothing is pushed to `main` directly, and release tags are set only by the release workflow.
- The `release` workflow (`.github/workflows/release.yml`, run on each push to `main`) keeps one release pull request
  open through release-please (`release-please-config.json`): it raises the version in
  `plugins/teamrig-ui/.claude-plugin/plugin.json` and writes the notes, and a person reviews and merges it.
  The run that publishes a release then builds the dedicated UI from the released tag (`npm run ui:archive`) and
  adds `teamrig-ui.json` to that release; its log prints the sha256 teamrig pins. A release's archive is never
  replaced: a second upload fails.
- The same run publishes the release to the `release` branch (`tools/release/publish.ts`): the branch fast-forwards
  to the commit release-please tagged, and `v<version>` tags it, so an install that reads the branch gets only
  released commits, never every merge. The pane has no build, so that commit is main's own. Only a deploy key may
  move the branch or set a `v*` tag (the repository's rulesets); its private half is the `RELEASE_DEPLOY_KEY` secret
  of the `release` environment, which only `main` may use, and the job's own token stays read-only. The branch only
  moves forward and a tag never moves, so a run again changes nothing.
- Installs take the version in `plugins/teamrig-ui/.claude-plugin/plugin.json`, not the newest commit:
  `claude plugin update` moves an install only when that version rises. A pull request never raises it: the release
  pull request does, from the commit subjects since the last release. While it is 0.x, a `feat` or a breaking change
  raises the minor, a `fix` or `perf` the patch. A spec (`tools/ci/release-workflow.test.ts`) holds `plugin.json` and
  `.release-please-manifest.json` to one version, so a raise by hand fails, and another
  (`tools/lib/marketplace.test.ts`) fails a marketplace entry that gives a version of its own, which Claude Code
  ignores. How users update: [Update](README.md#update).

## Pull requests
- **From a fork**: fork the repository, branch off its `main`, and open the pull request against this repository's
  `main`. CI runs it with no secrets and a read-only token, and an outside contributor's run waits for the
  maintainer to approve it.
- **Your commit e-mail**: the `Signed-off-by:` line carries your commit e-mail, and the scrub refuses an e-mail
  address in a commit message unless it is one of GitHub's no-reply addresses. Before your first commit, set the
  no-reply address GitHub shows under Settings, Emails: `git config user.email <id>+<user>@users.noreply.github.com`.
- **Review**: a code owner (`.github/CODEOWNERS`: the maintainer) reviews the code and approves the last push, and a
  new push dismisses an approval given before it. A change to the git hooks, their setup, CI or the scrub
  (`.githooks/`, `.github/`, `tools/setup/`, `tools/scrub/`, `tools/ci/`) also gets a security review.
- **Rules on `main`**: `.github/rulesets/` holds the repository's two rulesets for `main`, imported under Settings,
  Rules, Rulesets. `main` lets no one push, force-push or delete it and takes a change only through a pull request,
  rebase-merged once its `every check passed` check passed on the newest `main`; `main review` asks a code owner
  to approve the last push, which only the maintainer's own pull requests skip. `tools/ci/rulesets.test.ts` holds
  them to `ci.yml` and `.github/CODEOWNERS`.

## Scrub checks
Two checks keep private data out of the history:
1. **Generic** (in this repo, run by the hooks, the local gate and CI): absolute home paths, e-mail addresses,
   IP addresses, internal host names and common secret formats.
2. **Private denylist** (optional, never committed): a file of your own terms, wired in with
   `git config --local teamrig.scrubDenylist <path>`. Once configured, the hooks fail closed if
   the file is missing.

Write test data that looks like a secret by building it at runtime (for example
`'ghp' + '_' + 'x'.repeat(36)`), so the source never holds the literal.
