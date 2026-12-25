import { join, resolve } from 'node:path';
import type { Git } from '../lib/git.ts';
import { TSC } from '../lib/tsc.ts';
import type { LocalCheck } from './local-gate.ts';

/** The base the commit checks compare with when `--base` is not given. */
export const DEFAULT_BASE = 'origin/main';

/** The git config key naming the teamrig checkout the core-sync check reads. */
export const TEAMRIG_CONFIG_KEY = 'teamrig.checkout';

/**
 * The teamrig checkout `sync-core.ts --check` compares hooks/core with, relative to the repo root: `--teamrig`,
 * else the clone's `teamrig.checkout` git config, else a `teamrig` folder beside the repo. Throws when it is
 * not a git checkout.
 */
export async function teamrigCheckout(option: string | undefined, git: Git, root: string, exists: (path: string) => boolean): Promise<string> {
  const configured = (await git.text(['config', '--default', '', '--get', TEAMRIG_CONFIG_KEY])).trim();
  const dir = resolve(root, option ?? (configured === '' ? join('..', 'teamrig') : configured));
  if (!exists(join(dir, '.git'))) {
    throw new Error(`no teamrig checkout at ${dir}: the core-sync check reads one; pass --teamrig <dir> or run git config ${TEAMRIG_CONFIG_KEY} <dir>`);
  }
  return dir;
}

/**
 * Every check CI runs on a pull request, in the order the local gate runs them (fast ones first). The
 * coverage gate runs the whole test suite, so `npm test` is not repeated; `npm run typecheck` is its two
 * steps. Unlike CI, it runs on one machine, one Node and the Claude Code installed there (CI pins one
 * release for the plugin tests): a failure only another OS, Node or release shows goes unseen.
 */
export function localChecks(base: string, teamrig: string): readonly LocalCheck[] {
  const range = `${base}..HEAD`;
  return [
    { name: 'scrub: tree', argv: ['node', 'tools/scrub/cli.ts', '--tree'] },
    { name: 'scrub: commits', argv: ['node', 'tools/scrub/cli.ts', '--range', range] },
    { name: 'DCO', argv: ['node', 'tools/dco/cli.ts', '--range', range] },
    { name: 'size rule', argv: ['node', 'tools/ci/size-rule-cli.ts', '--base', base] },
    { name: 'commit subjects', argv: ['node', 'tools/ci/commit-subjects-cli.ts', '--base', base] },
    { name: 'plugin tests: none skipped', argv: ['node', 'tools/ci/plugin-tests-cli.ts'] },
    { name: 'doc pictures', argv: ['node', 'tools/docs/images-cli.ts', '--check'] },
    {
      name: 'hooks/core matches the teamrig pin',
      argv: ['node', '--disable-warning=ExperimentalWarning', 'scripts/sync-core.ts', '--teamrig', teamrig, '--check'],
      cwd: 'plugins/teamrig-ui',
    },
    {
      name: "hooks/core reads teamrig main's formats",
      argv: ['node', '--disable-warning=ExperimentalWarning', 'scripts/sync-core.ts', '--teamrig', teamrig, '--formats'],
      cwd: 'plugins/teamrig-ui',
    },
    { name: 'typecheck', argv: ['node', TSC, '-p', 'tsconfig.json'] },
    { name: 'typecheck: pane', argv: ['node', TSC, '-p', 'tsconfig.pane.json'] },
    ...PLUGIN_VALIDATE,
    COVERAGE_GATE,
    PLUGIN_TESTS,
  ];
}

/**
 * Claude Code's own check of each plugin folder's manifest and contract (T6532). CI does not run it: there
 * plugin-contract.test.ts holds the contract, on every OS.
 */
const PLUGIN_VALIDATE: readonly LocalCheck[] = ['plugins/teamrig-ui', 'plugins/teamrig-pane'].map((plugin) => ({
  name: `plugin validate: ${plugin}`,
  argv: ['claude', 'plugin', 'validate', plugin],
  isolatedHome: true,
}));

/** The whole test suite with its coverage floors: the slowest check, and one GitHub's required CI runs on every OS. */
const COVERAGE_GATE: LocalCheck = { name: 'coverage gate', argv: ['node', 'tools/ci/coverage-cli.ts'] };

/**
 * The plugin's own tests in Claude Code's runner, which runs every file at once and stops any test past a fixed 5 s,
 * neither of them a flag: on a busy host specs of a few ms cross it, a different few each run (T7604).
 */
const PLUGIN_TESTS: LocalCheck = { name: 'plugin tests', argv: ['claude', 'plugin', 'test', 'plugins/teamrig-ui'], isolatedHome: true };

/**
 * The light checks (T4363, as teamrig's T4344): the pre-push hook's proof of a branch, which merges only through a
 * pull request on GitHub's required checks. It is every local check in the same order but the two whole suites CI
 * runs before the pull request merges, required through `every check passed`: the coverage gate, on every OS, and
 * the plugin tests, which a loaded host fails on time alone (T7604). That none of them is skipped is still checked
 * here. `claude plugin validate` is left out too, so a push needs no Claude Code installed (T6532). The hook runs
 * `teamrig secrets pushed` before them.
 */
export function prePushChecks(base: string, teamrig: string): readonly LocalCheck[] {
  return localChecks(base, teamrig).filter((check) => check !== COVERAGE_GATE && check !== PLUGIN_TESTS && !PLUGIN_VALIDATE.includes(check));
}
