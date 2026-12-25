// Git over repos a spec names, beneath the mounted plugin (pane.test.ts) and the pane without the engine (shown-pane.ts).
import type { GitRun } from '../hooks/changes'

/**
 * The repos a fake git knows: each folder's root, each root's `status --porcelain=v1 -b -z` output, the
 * line counts' outputs (`diff --numstat -z`, `grep -c -z`; none by default), and each file's diff by its path
 * (none by default). Tests change it as they go.
 */
export type GitRepos = {
  roots: Record<string, string>
  statuses: Record<string, string>
  numstats?: Record<string, string>
  greps?: Record<string, string>
  patches?: Record<string, string>
  /** No git to start: every run rejects as a spawn of a missing program does. */
  isMissing?: boolean
}

/** What git prints between the fields of a `-z` record, and after each record. */
const NUL = String.fromCharCode(0)

/** The repo /work on branch pane-v2: a file changed, one renamed and staged, and a new folder of two files. */
export const WORK_REPO: GitRepos = {
  roots: { '/work': '/work' },
  statuses: { '/work': ['## pane-v2', ' M hooks/a.ts', 'R  hooks/new.ts', 'hooks/old.ts', '?? tests/', ''].join(NUL) },
  numstats: { '/work': ['4\t1\thooks/a.ts', '2\t2\t', 'hooks/old.ts', 'hooks/new.ts', ''].join(NUL) },
  greps: { '/work': [['tests/a.test.ts', '6'].join(NUL), ['tests/b.test.ts', '3'].join(NUL), ''].join('\n') },
}

const answer = (stdout: string, exitCode = 0, stderr = ''): GitRun => ({ exitCode, stdout, stderr, isStdoutTruncated: false })

/** Git over `repos`, a folder it does not know being outside any repo. */
export class FakeGit {
  /** Each run as `<command> <cwd>`, `git --version` as `--version `. */
  readonly runs: string[] = []
  private readonly repos: GitRepos

  constructor(repos: GitRepos) {
    this.repos = repos
  }

  /** What `git <args>` answers in `cwd`; throws as a spawn of a missing program when there is no git to start. */
  run(args: readonly string[], cwd: string): GitRun {
    const { repos } = this
    const command = args.find(arg => !arg.startsWith('-')) ?? args[0] ?? ''
    this.runs.push(`${command} ${cwd}`)
    if (repos.isMissing === true) throw new Error('spawn git ENOENT')
    if (command === '--version') return answer('git version 2.47.1')
    const root = repos.roots[cwd]
    if (command === 'rev-parse') return root === undefined ? answer('', 128, 'fatal: not a git repository') : answer(`${root}\n`)
    if (command === 'diff' && args.includes('--numstat')) return answer(repos.numstats?.[cwd] ?? '')
    // A file's diff, named last; `--no-index` exits 1 on finding a difference.
    if (command === 'diff') return answer(repos.patches?.[(args.at(-1) ?? '').replace(':(literal)', '')] ?? '', args.includes('--no-index') ? 1 : 0)
    if (command === 'grep') return repos.greps?.[cwd] === undefined ? answer('', 1) : answer(repos.greps[cwd])
    return answer(repos.statuses[cwd] ?? `## main${NUL}`)
  }
}
