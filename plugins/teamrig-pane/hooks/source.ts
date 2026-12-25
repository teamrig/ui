// Loads the register's files for one Claude session: each file is re-read only when its size or
// mtime moved, so a poll that finds nothing new costs a few stats and no parsing. Each file is parsed
// and the register put together by teamrig's own read entry (hooks/core/read), so the pane shows what
// teamrig's commands show, on a register never rotated and on a rotated one alike.
// File access goes through `Files`, which register.tsx backs with $.fs and tests with a fake.
import type { AreaSource, DrawnSettings, FoldSnapshot, TaskRow, TeamLeads, TeamSettings, WorkMark } from '../types'
import {
  assemble,
  indexMarks,
  inboxLines,
  layoutPaths,
  MissingSegmentError,
  readEvents,
  readMarks,
  readRegister,
  readRenames,
  readSnapshotText,
  Roster,
  unreadOf,
  workingSetPlan,
  type ConfigRead,
  type EventLogRead,
  type LayoutPaths,
  type MarkLogRead,
  type ReadPlan,
  type RegisterSnapshot,
  type Rename,
  type SnapshotRead,
} from './core/read/index'
import { configReader } from './config-read'
import { lineHash } from './line-hash'
import { isHeldFinished } from './done'
import { inboxItems } from './inbox'
import { teamLeads } from './leads'
import { rowOf } from './log'
import { OlderMarks, type CoveredWindow } from './older-marks'
import type { TeamFiles } from './places'
import { taskNumber } from './task-words'
import { isActive } from './view'
import { workMarks } from './work'

const HOUR_MS = 3_600_000

export type FileStamp = { mtimeMs: number; size: number }

export interface Files {
  /** null when nothing is at the path. */
  stamp(path: string): Promise<FileStamp | null>
  read(path: string): Promise<string>
}

/** A refusal naming a file that is there but cannot be read now: locked by a writer, or denied. */
const UNREADABLE = /\b(EBUSY|EPERM|EACCES)\b/

/**
 * `call`'s answer, or `missing` when nothing is at the path. A failed stat or listing counts as
 * missing only when `exists` says so and the error names no locked or denied file: Windows answers
 * `exists` false for a file it denies (a pending delete, an ACL), and reading that as missing would
 * empty the register for a poll. Thrown instead, the poll keeps the last good tasks under the problem.
 */
export async function unlessMissing<T, M>(call: () => Promise<T>, exists: () => Promise<boolean>, missing: M): Promise<T | M> {
  try {
    return await call()
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (UNREADABLE.test(message) || (await exists())) throw error
    return missing
  }
}

/**
 * The register's files: the events the tasks are folded from (the tail, beside which a rotated register
 * keeps its snapshot and archive, named by teamrig's layoutPaths), the inbox read marks and the inbox folder. Goals and
 * what tasks cost are teamrig's to rank by: the plan document serves the order they make.
 */
export type RegisterPaths = { events: string; marks: string; inboxDir: string }

/** The register's folders: its state folder (events, inbox read marks) and its inbox folder. */
export type RegisterDirs = { tasksDir: string; inboxDir: string }

/** A path with forward slashes and no trailing one. */
export function slashed(path: string): string {
  return path.replaceAll('\\', '/').replace(/\/+$/, '')
}

/** The register's files under its folders, named as teamrig names them, with slashes made forward. */
export function registerPaths(dirs: RegisterDirs): RegisterPaths {
  const tasks = slashed(dirs.tasksDir)
  return {
    events: `${tasks}/events.jsonl`,
    marks: `${tasks}/inbox-marks.jsonl`,
    inboxDir: slashed(dirs.inboxDir),
  }
}

/**
 * The most one read copies: $.fs.read rejects a bigger file, and has no ranged read. A register never
 * rotated is one append-only file (about 320 bytes an event), so it reaches this near 13,000 events. A
 * rotated one splits its history into archive segments and keeps the working set in its snapshot, so the
 * pane reads small files: the snapshot and tail on each change, and a segment only when the snapshot
 * cannot be used or the turn log is kept past its event window (older-marks.ts), as segments never change.
 */
export const MAX_READ_BYTES = 4 * 1024 * 1024

/** The last part of a path. */
function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}

/** A file the pane cannot read at once, named with its size; checked on the stamp, so the read is never tried. */
function overLimit(path: string, size: number): string {
  return `${fileName(path)} is ${(size / 2 ** 20).toFixed(2)} MiB, over the 4 MiB a pane can read at once`
}

/** A log the pane cannot read at once, which a rotation would split: the register's tail. */
export function tooBig(path: string, size: number): string {
  return `${overLimit(path, size)}: it needs rotating`
}

/**
 * An archive segment over MAX_READ_BYTES. Unlike the tail, a rotation cannot shrink it: it is never rewritten, so its
 * size stays until the snapshot is usable again and the pane no longer needs it.
 */
export class SegmentTooBigError extends Error {
  readonly path: string

  constructor(path: string, size: number) {
    super(overLimit(path, size))
    this.name = 'SegmentTooBigError'
    this.path = path
  }
}

/** Why a snapshot was not used, in teamrig's served words (T5787): its reason can quote the snapshot's own fields. */
function snapshotNotUsed(snapshot: string, skipped: { readonly newerVersion: number }): string {
  const fix = skipped.newerVersion > 0 ? 'from a newer teamrig; update teamrig' : 'damaged or from an older teamrig'
  return `${fileName(snapshot)}: not used (${fix})`
}

/**
 * The lines teamrig's reader skipped, in the words of its own WARN line (register commands): damaged
 * lines, lines from a newer teamrig and events naming no task, then the inbox marks'; null when none.
 */
export function skippedText(paths: RegisterPaths, register: RegisterSnapshot, marks: MarkLogRead): string | null {
  const { unreadable, newer } = register.read
  const { orphans } = register.state
  const parts: string[] = []
  if (unreadable + newer + orphans > 0) {
    parts.push(
      `${fileName(paths.events)}: ${unreadable} unreadable line(s), ${newer} line(s) from a newer teamrig, ${orphans} event(s) naming no task`,
    )
  }
  const skipped = register.skippedSnapshot
  // Named apart from the log's lines.
  if (skipped !== null) parts.push(`${snapshotNotUsed(layoutPaths(paths.events).snapshot, skipped)}, so the whole history was read`)
  if (marks.unreadable + marks.newer > 0) {
    parts.push(`${fileName(paths.marks)}: ${marks.unreadable} unreadable line(s), ${marks.newer} line(s) from a newer teamrig`)
  }
  return parts.length > 0 ? parts.join('; ') : null
}

/** A snapshot's problem from each part's: those it has, each said once, joined as skippedText joins its own; null when none has one. */
export function joinedProblems(parts: readonly (string | null)[]): string | null {
  const named = parts.flatMap(part => (part === null ? [] : [part]))
  return named.length > 0 ? [...new Set(named)].join('; ') : null
}

/** One file's parsed content, refreshed when its stamp moves; a missing file reads as `empty`. */
export class WatchedFile<T> {
  private stampKey: string | null = null
  private value: T
  private readonly files: Files
  readonly path: string
  private readonly parse: (content: string) => T
  private readonly empty: T

  constructor(files: Files, path: string, parse: (content: string) => T, empty: T) {
    this.files = files
    this.path = path
    this.parse = parse
    this.empty = empty
    this.value = empty
  }

  get current(): T {
    return this.value
  }

  /**
   * True when the content changed. A failed read keeps the old stamp, so the next poll retries; so does
   * a file over MAX_READ_BYTES, which throws before the read, keeping the last good content drawn.
   */
  async refresh(): Promise<boolean> {
    const stamp = await this.files.stamp(this.path)
    const key = stamp ? `${stamp.mtimeMs}:${stamp.size}` : 'missing'
    if (key === this.stampKey) return false
    if (stamp && stamp.size > MAX_READ_BYTES) throw new Error(tooBig(this.path, stamp.size))
    this.value = stamp ? this.parse(await this.files.read(this.path)) : this.empty
    this.stampKey = key
    return true
  }
}

/**
 * The team's session names, as teamrig's Roster gives them over the team's config and rename log, and who leads whom
 * (leads.ts), each file re-read only when its stamp moves, so a rename or a promotion shows on the next poll. A missing
 * config, or one teamrig refuses, names no session and no lead (places.ts already refused the pane for a config it
 * cannot read).
 */
class TeamNames {
  readonly team: string
  private readonly config: WatchedFile<ConfigRead | null>
  private readonly renames: WatchedFile<readonly Rename[]>
  private roster: Roster | null = null
  /** The lead tree of the config last read; null with none read. */
  leads: TeamLeads | null = null

  constructor(files: Files, team: TeamFiles) {
    this.team = team.team
    this.config = new WatchedFile<ConfigRead | null>(files, team.config, configReader(team.personHome), null)
    this.renames = new WatchedFile<readonly Rename[]>(files, team.renames, text => readRenames(text).renames, [])
  }

  /** True when the names or the leads may have changed: the config or the rename log moved. */
  async refresh(): Promise<boolean> {
    const configMoved = await this.config.refresh()
    const renamesMoved = await this.renames.refresh()
    if (!configMoved && !renamesMoved) return false
    const read = this.config.current
    this.roster = read?.status === 'loaded' ? new Roster(read.config, this.team, this.renames.current) : null
    this.leads = read?.status === 'loaded' ? teamLeads(read.config) : null
    return true
  }

  /** The name teamrig messages the session by; null with no config read, or for an id that is not on the team. */
  nameOf(id: string): string | null {
    return this.roster?.nameOf(id) ?? null
  }
}

/**
 * Archive segment `n` of the register at `paths`, checked on its stamp: one that is gone (MissingSegmentError) or over
 * MAX_READ_BYTES (SegmentTooBigError) throws before any read. A segment is never rewritten once rotated, so a caller
 * reads each once.
 */
export async function readSegment(files: Files, paths: LayoutPaths, n: number): Promise<EventLogRead> {
  const path = paths.segment(n)
  const stamp = await files.stamp(path)
  if (stamp === null) throw new MissingSegmentError(path)
  if (stamp.size > MAX_READ_BYTES) throw new SegmentTooBigError(path, stamp.size)
  return readEvents(await files.read(path))
}

/**
 * Why the history could not be folded: a segment the read plan needs is over MAX_READ_BYTES. teamrig itself reads it,
 * so its served documents (the task rows among them) still draw; what only this fold gives is missing.
 */
export function unfoldedText(paths: LayoutPaths, plan: ReadPlan, error: SegmentTooBigError): string {
  const why = plan.skipped === undefined ? error.message : `${snapshotNotUsed(paths.snapshot, plan.skipped)}, and ${error.message}`
  return `${why}, so the history was not read: work marks are not drawn`
}

/**
 * The register as teamrig's working-set read puts it together (core register/layout.ts): the snapshot,
 * the archive segments it does not cover, then the tail. A register never rotated has neither snapshot nor
 * segments, so it is its tail alone, as before rotation. The snapshot is refreshed before the tail, as
 * teamrig reads them: a rotation replaces the tail before it writes the snapshot, so a snapshot read first
 * never covers more than the tail read after it names.
 */
export class LayoutRegister {
  private readonly snapshot: WatchedFile<SnapshotRead>
  private readonly tail: WatchedFile<EventLogRead>
  /** The segments the last read plan named, by number: a segment is never rewritten, so each is read once. */
  private segments = new Map<number, EventLogRead>()
  private value: RegisterSnapshot = readRegister('')
  /** The last segment folded into the snapshot `value` was put together from; null when it holds the whole history. */
  private covered: number | null = null
  /** True until a read put the register together: a failed one (a segment missing or locked) is retried on the next poll, though no file moved. */
  private stale = true
  /**
   * Why the last read plan could not be folded (unfoldedText); null when it was. A segment over MAX_READ_BYTES never
   * shrinks, so it is not retried until the snapshot or the tail moves and the plan may need it no more (pane#289).
   */
  private unfolded: string | null = null
  private readonly files: Files
  private readonly paths: LayoutPaths

  constructor(files: Files, eventsPath: string) {
    this.files = files
    this.paths = layoutPaths(eventsPath)
    this.snapshot = new WatchedFile(files, this.paths.snapshot, readSnapshotText, readSnapshotText(undefined))
    this.tail = new WatchedFile(files, this.paths.tail, readEvents, readEvents(''))
  }

  get current(): RegisterSnapshot {
    return this.value
  }

  /** The current register's event window and the segments that hold the events before it; null when it holds every event. */
  get coveredWindow(): CoveredWindow | null {
    const { window } = this.value
    return this.covered === null || window === null ? null : { covered: this.covered, window }
  }

  /** Why the register drawn is not the one the files hold now: a segment too big to fold; null when it is. */
  get problem(): string | null {
    return this.unfolded
  }

  /**
   * True when the register or its problem changed. A throw keeps the last good register, so the pane keeps drawing it
   * under the problem; so does a segment too big to fold, named by `problem` instead of thrown, so the poll goes on.
   */
  async refresh(): Promise<boolean> {
    const snapshotMoved = await this.snapshot.refresh()
    const tailMoved = await this.tail.refresh()
    if (!snapshotMoved && !tailMoved && !this.stale) return false
    this.stale = true
    const plan = workingSetPlan(this.snapshot.current, this.tail.current)
    const segments = new Map<number, EventLogRead>()
    try {
      for (const n of plan.segments) segments.set(n, this.segments.get(n) ?? (await readSegment(this.files, this.paths, n)))
    } catch (error) {
      if (!(error instanceof SegmentTooBigError)) throw error
      const unfolded = unfoldedText(this.paths, plan, error)
      const isNew = unfolded !== this.unfolded
      this.unfolded = unfolded
      // The last good fold is kept; its own note on the snapshot is the old plan's, and the problem names the new one.
      this.value = { ...this.value, skippedSnapshot: null }
      this.stale = false
      return isNew
    }
    this.segments = segments
    this.value = assemble(plan, [...segments.values()], this.tail.current)
    this.covered = plan.base?.header.covered ?? null
    this.unfolded = null
    this.stale = false
    return true
  }
}

/**
 * What a live event stream that serves every register document said since the last poll: the documents its frames
 * marked with a revision the source did not hold. Absent while no such stream is followed.
 */
export type StreamMarks = { readonly marked: readonly string[] }

/** force: build a snapshot even when no file moved (after a failed poll or a new pin). stream: see StreamMarks. */
export type PollInput = { claudeSession: string; pinned: string | null; now: number; force?: boolean; stream?: StreamMarks | undefined }

/** What a poll of the files found. */
export type FilePoll = {
  readonly snapshot: FoldSnapshot
  /**
   * True when a file teamrig builds a served document from moved (the register, the config or the rename log, the
   * area's inbox, the read marks) or the area changed; false for a bare `force`. A move this fold does not read (a
   * goal's rank, what tasks cost, another team's register) is not seen here: the events stream marks the plan for it,
   * and with no stream followed the plan is asked again within the document read's 60 s.
   */
  readonly isServedMoved: boolean
  /** True when the area drawn changed: its inbox is another session's, which no frame of the stream followed marks. */
  readonly isAreaMoved: boolean
}

export class TaskRegisterSource {
  private readonly register: LayoutRegister
  private readonly marks: WatchedFile<MarkLogRead>
  /**
   * The tasks a drawing can show, as the events last folded: the active ones and those finished within HELD_DAYS of
   * the fold (done.ts isHeldFinished, teamrig's own retention), which Done today, the Done page and search read. Every
   * draw reads the snapshot, so it grows with the live tasks and the last days' finished ones, never with the
   * register's history, on a register never rotated as on a rotated one (whose working set keeps those days whole).
   */
  private tasks: TaskRow[] = []
  /** The sessions' work on their own tasks over the turn log's kept hours, as the events last folded (work.ts). */
  private work: readonly WorkMark[] = []
  /** Those of them older than the register's event window, read from its archive segments. */
  private readonly olderMarks: OlderMarks
  private inbox: WatchedFile<string[]> | null = null
  private lastArea: string | null = null
  private readonly files: Files
  private readonly paths: RegisterPaths
  /** The team config's settings each snapshot carries (places.ts teamSettings), read once when the session starts. */
  private readonly drawn: DrawnSettings
  /** The team's session names, for the area's name; null when the pane found no team. */
  private readonly names: TeamNames | null
  /** The hours the team keeps its turn log, the work marks' window; null with no team or no team config, which have none. */
  private readonly keepHours: number | null

  constructor(files: Files, paths: RegisterPaths, settings: TeamSettings, team: TeamFiles | null) {
    this.files = files
    this.paths = paths
    // Which waits are the owner's is teamrig's to judge: the plan document serves the cards (document-source.ts).
    const { requireDecisionCard: _judgedByTeamrig, ...drawn } = settings
    this.drawn = drawn
    this.register = new LayoutRegister(files, paths.events)
    const layout = layoutPaths(paths.events)
    this.olderMarks = new OlderMarks(n => readSegment(files, layout, n))
    this.marks = new WatchedFile(files, paths.marks, readMarks, readMarks(''))
    this.names = team === null ? null : new TeamNames(files, team)
    this.keepHours = team?.turnLog?.keepHours ?? null
  }

  /** A new snapshot when anything it draws from changed since the last poll (or `force`), else null. */
  async poll(input: PollInput): Promise<FoldSnapshot | null> {
    return (await this.pollFiles(input))?.snapshot ?? null
  }

  /** As `poll`, saying also whether what moved feeds a document teamrig serves. */
  async pollFiles({ claudeSession, pinned, now, force = false }: PollInput): Promise<FilePoll | null> {
    const registerChanged = await this.register.refresh()
    if (registerChanged) {
      this.tasks = [...this.register.current.state.tasks.values()]
        .map(task => rowOf(task))
        .filter(task => isActive(task) || isHeldFinished(task, now))
        .sort((a, b) => taskNumber(a.id) - taskNumber(b.id))
      this.work = this.keepHours === null ? [] : await this.workSince(now - this.keepHours * HOUR_MS)
    }
    const marksChanged = await this.marks.refresh()
    const { byArea, areaBySession } = indexMarks(this.marks.current.marks)
    const inboxArea = areaBySession.get(claudeSession) ?? null
    const area = pinned ?? inboxArea
    const areaSource: AreaSource | null = pinned !== null ? 'pinned' : inboxArea !== null ? 'inbox-read' : null
    const areaChanged = area !== this.lastArea
    if (areaChanged) this.inbox = area === null ? null : new WatchedFile(this.files, `${this.paths.inboxDir}/${area}.md`, inboxLines, [])
    this.lastArea = area
    const inboxChanged = this.inbox ? await this.inbox.refresh() : false
    const namesChanged = this.names ? await this.names.refresh() : false
    const isServedMoved = registerChanged || marksChanged || areaChanged || inboxChanged || namesChanged
    if (!force && !isServedMoved) return null

    // An area that never ran `inbox read` has no mark: its count is unknown, not everything.
    const mark = area === null ? undefined : byArea.get(area)
    const lines = this.inbox?.current ?? []
    const unread = area !== null && mark !== undefined ? unreadOf(area, lines, mark, lineHash) : null
    const snapshot: FoldSnapshot = {
      tasks: this.tasks,
      area,
      areaSource,
      team: this.names?.team ?? null,
      areaName: area === null ? null : (this.names?.nameOf(area) ?? null),
      leads: this.names?.leads ?? null,
      work: this.work,
      unreadInbox: unread === null ? null : unread.lines.length,
      inbox: inboxItems(lines, unread === null ? null : unread.total - unread.lines.length, now),
      problem: joinedProblems([skippedText(this.paths, this.register.current, this.marks.current), this.register.problem, this.olderMarks.problem]),
      ...this.drawn,
      plan: null,
      now,
    }
    return { snapshot, isServedMoved, isAreaMoved: areaChanged }
  }

  /**
   * The work marks at `since` (ms) or after. The working set keeps each live and recently finished task's events from
   * its window's start (layout 5: its tasks as they stood then seed the owners), or its whole history before layout 5;
   * the marks before that window come from the archive. A task a compaction retired that is touched again marks
   * nothing, its owner no longer read.
   */
  private async workSince(since: number): Promise<readonly WorkMark[]> {
    const { read, window } = this.register.current
    const older = await this.olderMarks.since(since, this.register.coveredWindow)
    return [...older, ...workMarks(read.events, since, window?.tasks)]
  }
}
