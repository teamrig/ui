// Which teamrig modules the pane reads teamrig's files through, and how each copy is made: teamrig's
// read entry (src/read/index.ts) and every module it reaches, so the pane parses, folds and counts
// exactly as teamrig does and never keeps a reader of its own that a format change can outgrow.
// Pure: sync-core.ts does the git and file work.

/** The module the pane reads the register through. */
export const READ_ENTRY = 'read/index.ts'

/**
 * The modules the pane imports, the read entry first; every other copy is only what they reach. The
 * last-typed record's format is one of them: the pane reads that file next to the session log, and a
 * parser of its own would outgrow teamrig's at its next format change (T5126).
 */
export const READ_ENTRIES: readonly string[] = [READ_ENTRY, 'sessions/last-typed-format.ts']

/**
 * teamrig's read entries and every module they reach, by their path under teamrig's `src/`; hooks/core
 * holds each at the same path. Listed, not discovered: a new import in teamrig fails the sync until it
 * is added here, so nothing reaches the installed pane unreviewed.
 */
export const CORE_FILES: readonly string[] = [
  READ_ENTRY,
  'budget/reasons.ts',
  'budget/rollup-file.ts',
  'budget/session-week-summary.ts',
  'budget/task-week-summary.ts',
  'budget/team-week-summary.ts',
  'changes/ids.ts',
  'chat/kind.ts',
  'composition/adapters.ts',
  'config/areas.ts',
  'config/defaults.ts',
  'config/home-path.ts',
  'config/launch.ts',
  'config/lead-tree.ts',
  'config/limits.ts',
  'config/migrate.ts',
  'config/parse.ts',
  'config/priorities.ts',
  'config/project-name.ts',
  'config/reader.ts',
  'config/roster.ts',
  'config/text.ts',
  'config/tree.ts',
  'config/types.ts',
  'core/address.ts',
  'core/clip.ts',
  'core/guards.ts',
  'core/host-session.ts',
  'core/ids.ts',
  'core/jsonl.ts',
  'core/printable.ts',
  'core/quantile.ts',
  'core/secret-patterns.ts',
  'core/secrets.ts',
  'core/time.ts',
  'core/zone.ts',
  'delivery/admission.ts',
  'delivery/line-front.ts',
  'delivery/process-request.ts',
  'delivery/targets.ts',
  'delivery/wait-cause.ts',
  'hiring/record.ts',
  'inbox/marks.ts',
  'inbox/unread.ts',
  'issues/design-label.ts',
  'issues/fields.ts',
  'issues/host.ts',
  'issues/issue.ts',
  'issues/post.ts',
  'issues/pull.ts',
  'issues/ref.ts',
  'issues/thread-read.ts',
  'names/rename.ts',
  'overlay/key-name.ts',
  'overlay/key-scanner.ts',
  'overlay/win32-input.ts',
  'owner-proof/challenge-shape.ts',
  'owner-proof/pin.ts',
  'owner-proof/port.ts',
  'owner-proof/record.ts',
  'owner-proof/state.ts',
  'permissions/allow-rules.ts',
  'permissions/service-commands.ts',
  'permissions/service-roles.ts',
  'ports/host/permissions.ts',
  'push-guard/review-paths.ts',
  'readonly-shell/rules.ts',
  'register/approval.ts',
  'register/area-stats.ts',
  'register/blocker-hold.ts',
  'register/can-move.ts',
  'register/card-digest.ts',
  'register/card.ts',
  'register/description-cut.ts',
  'register/done-groups.ts',
  'register/events.ts',
  'register/focus.ts',
  'register/fold.ts',
  'register/goal-stats.ts',
  'register/goals.ts',
  'register/hand-step.ts',
  'register/head-sha.ts',
  'register/item-types.ts',
  'register/layout.ts',
  'register/level-names.ts',
  'register/marker.ts',
  'register/model.ts',
  'register/owner-answer.ts',
  'register/owner-waits.ts',
  'register/park.ts',
  'register/policy.ts',
  'register/ranking.ts',
  'register/review.ts',
  'register/score.ts',
  'register/security-verdict.ts',
  'register/snapshot.ts',
  'register/stats-health.ts',
  'register/stats.ts',
  'register/task-line.ts',
  'register/top-due.ts',
  'register/tree.ts',
  'register/verify.ts',
  'register/views.ts',
  'register/waited-on.ts',
  'register/waited-raise.ts',
  'register/waits.ts',
  'register/week.ts',
  'register/wip.ts',
  'rules/keys.ts',
  'secret-guard/glob.ts',
  'sessions/last-typed-format.ts',
  'sessions/log.ts',
  'sync/map.ts',
  'sync/plan.ts',
  'sync/scope.ts',
  'sync/trust-rule.ts',
  'sync/trust.ts',
  'sync/watcher.ts',
  'tabs/need-kind.ts',
  'turn-log/entry.ts',
  'worktree/branch-name.ts',
]

/** Static imports and re-exports (`import x from '…'`, `export { y } from '…'`), across lines. */
const FROM_CLAUSE = /^\s*(?:import|export)\s[^;]*?\sfrom\s*['"]([^'"]+)['"]/gm
/** A side-effect import, `import '…'`. */
const BARE_IMPORT = /^\s*import\s*['"]([^'"]+)['"]/gm
/** A dynamic import, `import(…)`: its target cannot be checked, so a module holding one is refused. */
const DYNAMIC_IMPORT = /\bimport\s*\(/

/**
 * `source` with its comments and the text of its string and template literals blanked to spaces, so prose
 * such as "a team import (T5950)" is never read as code. A template's `${…}` stays code, so an import there
 * is still found. Regex literals stay as they are: one holding `import(` refuses the module, the safe side.
 */
export function codeOf(source: string): string {
  let out = ''
  // Each open template literal's `${` brace depth; the innermost is last.
  const templates: number[] = []
  let depth = 0
  let i = 0
  const blankUntil = (end: number): void => {
    out += source.slice(i, end).replace(/[^\n]/g, ' ')
    i = end
  }
  const inTemplateText = (): void => {
    // From inside a template's text: to its closing backtick, or into a `${` that opens code.
    for (let j = i; j < source.length; j++) {
      if (source[j] === '\\') j++
      else if (source[j] === '`') {
        blankUntil(j)
        out += '`'
        i = j + 1
        return
      } else if (source[j] === '$' && source[j + 1] === '{') {
        blankUntil(j)
        out += '${'
        i = j + 2
        templates.push(depth)
        depth++
        return
      }
    }
    blankUntil(source.length)
  }
  while (i < source.length) {
    const char = source[i]
    const next = source[i + 1]
    if (char === '/' && next === '/') {
      const end = source.indexOf('\n', i)
      blankUntil(end === -1 ? source.length : end)
    } else if (char === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2)
      blankUntil(end === -1 ? source.length : end + 2)
    } else if (char === "'" || char === '"') {
      let j = i + 1
      while (j < source.length && source[j] !== char && source[j] !== '\n') j += source[j] === '\\' ? 2 : 1
      out += char
      i++
      blankUntil(Math.min(j, source.length))
      if (i < source.length && source[i] === char) {
        out += char
        i++
      }
    } else if (char === '`') {
      out += '`'
      i++
      inTemplateText()
    } else if (char === '{') {
      depth++
      out += char
      i++
    } else if (char === '}') {
      depth--
      out += char
      i++
      if (templates.length > 0 && templates[templates.length - 1] === depth) {
        templates.pop()
        inTemplateText()
      }
    } else {
      out += char
      i++
    }
  }
  return out
}

export type Vendored = { ok: true; text: string } | { ok: false; reason: string }

/** The header every copy starts with, naming where it comes from. */
export function headerOf(path: string): string {
  return `// Copied from teamrig's src/${path} by scripts/sync-core.ts: change it there, then run the sync.\n`
}

/** Every module `source` imports or re-exports from, as written. */
export function importsOf(source: string): string[] {
  return [...source.matchAll(FROM_CLAUSE), ...source.matchAll(BARE_IMPORT)].flatMap(match => (match[1] === undefined ? [] : [match[1]]))
}

/** A relative import's target as a path under `src/`; null when it is not relative or climbs out of `src/`. */
export function resolveImport(from: string, target: string): string | null {
  if (!target.startsWith('./') && !target.startsWith('../')) return null
  const parts = from.split('/').slice(0, -1)
  for (const part of target.split('/')) {
    if (part === '..') {
      if (parts.pop() === undefined) return null
    } else if (part !== '.') parts.push(part)
  }
  return parts.join('/')
}

/**
 * The copy of teamrig's `src/<path>` that hooks/core holds: the header, then the module byte for byte.
 * Refused when it reaches past the copied set (a `node:` module, a package, a dynamic import, or a
 * teamrig module not in CORE_FILES), so a new dependency in teamrig fails the sync, not the installed pane.
 */
export function vendoredText(path: string, source: string): Vendored {
  if (DYNAMIC_IMPORT.test(codeOf(source))) return { ok: false, reason: `teamrig's src/${path} has a dynamic import, which hooks/core cannot check` }
  const copied = new Set(CORE_FILES)
  for (const target of importsOf(source)) {
    const resolved = resolveImport(path, target)
    if (resolved === null || !copied.has(resolved)) return { ok: false, reason: `teamrig's src/${path} imports ${target}, which hooks/core does not copy` }
  }
  return { ok: true, text: headerOf(path) + source }
}

/**
 * The read entries and every module they reach, by path under `src/`, each with its source as `read` gives it;
 * a module `read` has no source for (undefined) reaches nothing and is held as ''.
 */
export function reachedModules(read: (path: string) => string | undefined): Map<string, string> {
  const reached = new Map<string, string>()
  const queue = [...READ_ENTRIES]
  for (let path = queue.pop(); path !== undefined; path = queue.pop()) {
    if (reached.has(path)) continue
    const source = read(path) ?? ''
    reached.set(path, source)
    for (const target of importsOf(source)) {
      const resolved = resolveImport(path, target)
      if (resolved !== null) queue.push(resolved)
    }
  }
  return reached
}

/** The CORE_FILES the read entries no longer reach through `sources` (teamrig's modules by path), so a dropped import drops its copy too. */
export function unreachedFiles(sources: ReadonlyMap<string, string>): string[] {
  const reached = reachedModules(path => sources.get(path))
  return CORE_FILES.filter(path => !reached.has(path))
}

/** What a sync changes in hooks/core: the copies to write, and the files there it does not write. */
export type SyncPlan = { write: [path: string, text: string][]; strays: string[] }

/** The copies that are missing or differ from `expected`, and the files `present` holds that no copy names; both by path under hooks/core. */
export function planSync(expected: ReadonlyMap<string, string>, present: ReadonlyMap<string, string>): SyncPlan {
  return {
    write: [...expected].filter(([path, text]) => present.get(path) !== text),
    strays: [...present.keys()].filter(path => !expected.has(path)).sort(),
  }
}

/** The pin file (scripts/teamrig-pin.json): the teamrig commit hooks/core is copied from. */
export type Pin = { commit: string }

const FULL_SHA = /^[0-9a-f]{40}$/

/** The pin in a pin file's text, or why it cannot be used. */
export function parsePin(text: string): { ok: true; pin: Pin } | { ok: false; reason: string } {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { ok: false, reason: 'the pin file is not JSON' }
  }
  const commit = typeof raw === 'object' && raw !== null && 'commit' in raw ? raw.commit : undefined
  if (typeof commit !== 'string' || !FULL_SHA.test(commit)) return { ok: false, reason: 'the pin file needs "commit": a full 40-digit teamrig commit sha' }
  return { ok: true, pin: { commit } }
}

/** The pin file's text for a commit, as sync-core.ts writes it. */
export function pinText(pin: Pin): string {
  return `${JSON.stringify(pin, null, 2)}\n`
}
