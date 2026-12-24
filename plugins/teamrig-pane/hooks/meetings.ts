// The Meetings view's source (T1359): the team's meeting schedule, read through the teamrig CLI (teamrig-cli.ts) and
// never from its file, whose format is teamrig's own. `teamrig meeting list --all --json` prints the scheduled and
// started meetings and those done or dropped in the last week, by time (the view shows the day's: meetings-rows.ts); this reads each with type guards, counting the ones it cannot read (a newer teamrig's), and writes
// the list only when it changed. It reads every TICK_MS (live.ts) and only while the view shows (a missed mark moves
// with the clock, and a meeting is added or moved from elsewhere), at once when the person switches to the view, and
// right after a press ran. A card's presses (T2778) run the CLI on its meeting, one run at a time, telling what it
// answered: [Start meeting] `meeting start <id>`; Move `meeting move <id> --at`, Postpone (a started one)
// `meeting postpone <id> --at`, an hour from the press or tomorrow at the meeting's time; Drop `meeting drop <id>
// --note <why>`; End `meeting end <id>`. Move, Postpone, Drop and End first ask a second line on the card, so one
// stray press never moves or ends a meeting. A run's meeting is drawn at the press as teamrig will leave it (T7888),
// marked saving: a list read begun after the run passed settles it, a refusal or a timeout takes it back.
// While the team's publisher keeps `meetings` written (published-documents.ts), the list is its file's in place of a run
// (T7917, meetings-document.ts): read when the index moved, at once (moved), and passed over while it was built before the
// last press's run ended, when it may still hold the old state; the list run then answers, as with no live index. Each run passes `--session`, the caller the CLI asks for. Runs the CLI
// only; no model calls.
import type { DropWhy, Meeting, MeetingAnswer, MeetingAsked, MeetingPress, MeetingRun, MeetingStatus, MeetingTo, MeetingsView } from '../types'
import { messageOf } from './errors'
import type { IndexMoves } from './index-watch'
import { TICK_MS, type Timer } from './live'
import { meetingsOf, withMissed, type MeetingRows, type TeamHome } from './meetings-document'
import { publishedMark, type PublishedFiles } from './published-documents'
import { cliArgv, failureLines, linesOf, type CliRun, type CliSource } from './teamrig-cli'
import type { Clock } from './zone'

/** A list read takes no lock: far under this, unless the machine is swamped. */
export const LIST_TIMEOUT_MS = 30_000
/** A run waits for the schedule's lock; a start then brings the session's tab to the front or opens one. */
export const RUN_TIMEOUT_MS = 60_000
const STATUSES: readonly MeetingStatus[] = ['scheduled', 'started', 'done', 'dropped']
const HOUR_MS = 60 * 60 * 1000
const MINUTE_MS = 60 * 1000
/** The word each run prints first, before the meeting as `meeting list` shows it, which the view already draws. */
const FIRST_WORD: Readonly<Record<MeetingRun['verb'], string>> = { start: 'STARTED ', end: 'ENDED ', drop: 'DROPPED ', move: 'MOVED ', postpone: 'POSTPONED ' }

export type MeetingsPorts = {
  /** Runs `argv`, the teamrig CLI and its words (teamrig-cli.ts cliArgv); rejects when it cannot start or outlasts `timeoutMs`. */
  run: (argv: readonly string[], timeoutMs: number) => Promise<CliRun>
  /** The session the CLI runs as (its `--session`); null when the tab knows none, and the CLI asks its own variable. */
  caller: () => Promise<string | null>
  /** True while the pane shows the Meetings view, open (not minimized). */
  isShown: () => Promise<boolean>
  /** Now, in the team's zone: where a Move or Postpone press moves a meeting to. */
  clock: () => Promise<Clock>
  publish: (view: MeetingsView) => Promise<void>
  /** Writes what the last run press answered. */
  tell: (answer: MeetingAnswer) => Promise<void>
  /** Writes the second line a card shows; null closes it. */
  ask: (asked: MeetingAsked | null) => Promise<void>
  /** What the team's publisher wrote, and the team's folder its names start from; null where the pane reads only through runs. */
  published: (PublishedFiles & { readonly home: TeamHome }) | null
}

type JsonRecord = Readonly<Record<string, unknown>>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isStatus(value: unknown): value is MeetingStatus {
  return STATUSES.some(status => status === value)
}

function isTexts(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

/** A printed time as epoch ms; null for none (an older teamrig prints no start or end), undefined for a value that is no time. */
function printedTime(value: unknown): number | null | undefined {
  if (value === undefined || value === null) return null
  const time = typeof value === 'string' ? Date.parse(value) : Number.NaN
  return Number.isNaN(time) ? undefined : time
}

/** A meeting as the CLI prints it; null for one missing a field or holding one of another type. */
export function parseMeeting(value: unknown): Meeting | null {
  if (!isRecord(value)) return null
  const { id, atText, minutes, session, tasks, about, brief, status, missed } = value
  const joining = value['with']
  const at = printedTime(value['at'])
  const startedAt = printedTime(value['startedAt'])
  const endedAt = printedTime(value['endedAt'])
  if (typeof at !== 'number' || startedAt === undefined || endedAt === undefined) return null
  if (typeof id !== 'string' || typeof atText !== 'string' || typeof minutes !== 'number') return null
  if (typeof session !== 'string' || !isTexts(joining) || !isTexts(tasks) || typeof about !== 'string') return null
  if ((brief !== null && typeof brief !== 'string') || !isStatus(status) || typeof missed !== 'boolean') return null
  return { id, at, atText, minutes, session, with: joining, tasks, about, brief, status, missed, startedAt, endedAt }
}

/** The meetings `meeting list --all --json` printed and how many of them it could not read; null for output that is no list. */
export function readMeetingList(stdout: string): { meetings: Meeting[]; unreadable: number } | null {
  let printed: unknown
  try {
    printed = JSON.parse(stdout)
  } catch {
    return null
  }
  const rows = isRecord(printed) ? printed['meetings'] : undefined
  if (!Array.isArray(rows)) return null
  const meetings = rows.map(parseMeeting).filter(meeting => meeting !== null)
  return { meetings, unreadable: rows.length - meetings.length }
}

/** The view a list run draws: its meetings, or why there are none to show. */
export function listView(run: CliRun): MeetingsView {
  if (run.exitCode !== 0) return { kind: 'failed', reason: failureLines(run, 'meeting list').join(' ') }
  const read = run.isStdoutTruncated ? null : readMeetingList(run.stdout)
  if (read === null) return { kind: 'failed', reason: 'teamrig printed no meeting list the pane can read: update teamrig' }
  return { kind: 'list', ...read }
}

/**
 * Where a Move or Postpone press moves a meeting, from `clock`'s now: an hour on, to the whole minute after; or
 * tomorrow, on the team's calendar, at the wall time the meeting has now (a clock change between keeps the wall time).
 */
export function movedAt(to: MeetingTo, { now, zone }: Clock): number {
  if (to.kind === 'in-1h') return Math.ceil((now + HOUR_MS) / MINUTE_MS) * MINUTE_MS
  const at = zone.wall(new Date(to.from))
  const today = zone.wall(new Date(now))
  const tomorrow = new Date(Date.UTC(today.year, today.month - 1, today.day + 1))
  return zone.instant({ year: tomorrow.getUTCFullYear(), month: tomorrow.getUTCMonth() + 1, day: tomorrow.getUTCDate(), hour: at.hour, minute: at.minute }).getTime()
}

/** A run with the time its Move or Postpone goes to worked out, so the time drawn is the time sent. */
export type TimedRun =
  | { readonly verb: 'start' | 'end' }
  | { readonly verb: 'drop'; readonly why: DropWhy }
  | { readonly verb: 'move' | 'postpone'; readonly at: number }

/** `run` with its time from `clock` (movedAt), when it has one. */
export function timedRun(run: MeetingRun, clock: Clock): TimedRun {
  switch (run.verb) {
    case 'start':
    case 'end':
    case 'drop':
      return run
    case 'move':
    case 'postpone':
      return { verb: run.verb, at: movedAt(run.to, clock) }
  }
}

/**
 * `meeting` as teamrig leaves it once `run`, pressed at the clock's now, passed: its time printed in the clock's zone as
 * the CLI prints it, its start and end at the press. One dropped before it started has no end; one moved or postponed
 * has neither. A postponed one keeps its tasks: teamrig drops those already answered, which only the list read after
 * the run can tell.
 */
export function expectedMeeting(meeting: Meeting, run: TimedRun, { now, zone }: Clock): Meeting {
  const endedAt = meeting.startedAt === null ? null : now
  switch (run.verb) {
    case 'start':
      return { ...meeting, status: 'started', missed: false, startedAt: now, endedAt: null }
    case 'end':
      return { ...meeting, status: 'done', missed: false, endedAt }
    case 'drop':
      return { ...meeting, status: 'dropped', missed: false, endedAt }
    case 'move':
    case 'postpone':
      return { ...meeting, status: 'scheduled', at: run.at, atText: zone.weekdayMinute(new Date(run.at)), missed: false, startedAt: null, endedAt: null }
  }
}

/** The CLI's words for `run` on meeting `id`; a Move or Postpone's time as an ISO time. */
export function meetingWords(id: string, run: TimedRun): string[] {
  switch (run.verb) {
    case 'start':
    case 'end':
      return ['meeting', run.verb, id]
    case 'drop':
      return ['meeting', 'drop', id, '--note', run.why]
    case 'move':
    case 'postpone':
      return ['meeting', run.verb, id, '--at', new Date(run.at).toISOString()]
  }
}

/** What a run answered: done, with the lines after its first (STARTED, MOVED, …); else refused, with why. */
export function runOutcome(id: string, verb: MeetingRun['verb'], run: CliRun): MeetingAnswer {
  if (run.exitCode !== 0) return { id, verb, outcome: 'refused', lines: failureLines(run, `meeting ${verb} ${id}`) }
  return { id, verb, outcome: 'done', lines: linesOf(run.stdout).filter(line => !line.startsWith(FIRST_WORD[verb])) }
}

type MeetingList = Extract<MeetingsView, { kind: 'list' }>

/** A press's change not settled yet: the run on its meeting, the clock at the press (kept, so each redraw is the same), and whether teamrig did it. */
type HeldChange = { readonly id: string; readonly run: TimedRun; readonly clock: Clock; readonly isPassed: boolean }

/** `list` with `held`'s meeting as teamrig leaves it, by time as teamrig lists them. */
function changedList(list: MeetingList, { id, run, clock }: HeldChange): MeetingList {
  const meetings = list.meetings.map(meeting => (meeting.id === id ? expectedMeeting(meeting, run, clock) : meeting))
  return { ...list, meetings: meetings.sort((a, b) => a.at - b.at) }
}

/** Reads the meetings again while the view shows, writes them when they changed, and starts one on a press. */
export class LiveMeetings {
  private readonly cli: CliSource
  private readonly ports: MeetingsPorts
  private timers: Timer[] = []
  private isReading = false
  /** Set when a read is asked for while one runs: that one may have read the schedule before a start changed it. */
  private isAskedAgain = false
  private isRunning = false
  /** The view last written, as JSON: a read that finds the same list writes nothing. */
  private shown: string | null = null
  /** The last list read, with each change teamrig did since: what a refused press goes back to. */
  private last: MeetingList | null = null
  private held: HeldChange | null = null
  /** How many runs passed: a list read begun before the last one did may hold the old state, and is dropped. */
  private passes = 0
  /** The published file last taken, under the index's mark of it. */
  private file: { readonly mark: string; readonly rows: MeetingRows } | null = null
  /** When the last press's run ended: a file built before then may hold the state it changed. Null before any press. */
  private ranAt: number | null = null

  constructor(cli: CliSource, ports: MeetingsPorts) {
    this.cli = cli
    this.ports = ports
  }

  startTimers(every: (ms: number, fn: () => void) => Timer): void {
    this.stop()
    this.timers = [every(TICK_MS, () => void this.poll())]
  }

  stop(): void {
    for (const timer of this.timers) timer.cancel()
    this.timers = []
  }

  /** Reads the list again, when the view shows. */
  async poll(): Promise<void> {
    try {
      if (await this.ports.isShown()) await this.refresh()
    } catch {
      // The next poll asks again.
    }
  }

  /** Takes one move of the publisher's index: one that names the meetings reads them at once, when the view shows. */
  async moved({ documents }: Pick<IndexMoves, 'documents'>): Promise<void> {
    if (documents.includes('meetings')) await this.poll()
  }

  /** Reads the list again and writes it when it changed; asked while a read runs, it reads once more after it. */
  async refresh(): Promise<void> {
    if (this.isReading) {
      this.isAskedAgain = true
      return
    }
    this.isReading = true
    try {
      do {
        this.isAskedAgain = false
        const passes = this.passes
        const view = await this.read()
        if (passes === this.passes) await this.take(view)
        else this.isAskedAgain = true
      } while (this.isAskedAgain)
    } finally {
      this.isReading = false
    }
  }

  /** A press on a card: an ask opens its second line, Back closes it, a run closes it and runs (run). */
  async press(press: MeetingPress): Promise<void> {
    try {
      switch (press.kind) {
        case 'ask':
          await this.ports.ask({ id: press.id, ask: press.ask })
          return
        case 'back':
          await this.ports.ask(null)
          return
        case 'run':
          await this.ports.ask(null)
          await this.run(press.id, press.run)
          return
      }
    } catch {
      // A failed write leaves the card as drawn; the person presses again.
    }
  }

  /**
   * Runs `run` on meeting `id`: tells it is running, draws the meeting as it will be, runs the CLI, tells what it
   * answered (a refused one's meeting drawn back first), then reads the list again.
   * A press while a run runs does nothing: the first one's answer is still to come.
   */
  async run(id: string, run: MeetingRun): Promise<void> {
    if (this.isRunning) return
    this.isRunning = true
    try {
      await this.ports.tell({ id, verb: run.verb, outcome: 'running', lines: [] })
      const answer = await this.runCli(id, run)
      // A run that timed out may still have changed the meeting, so a refused one counts too.
      this.ranAt = (await this.ports.clock()).now
      await this.settle(answer)
      await this.ports.tell(answer)
      await this.refresh()
    } catch {
      // A failed tell leaves the last answer drawn; the next poll reads the list.
    } finally {
      this.isRunning = false
    }
  }

  private async runCli(id: string, run: MeetingRun): Promise<MeetingAnswer> {
    const cli = this.cli.current()
    if (cli.kind === 'missing') return { id, verb: run.verb, outcome: 'refused', lines: [cli.problem] }
    try {
      const clock = await this.ports.clock()
      const timed = timedRun(run, clock)
      this.held = { id, run: timed, clock, isPassed: false }
      await this.draw()
      return runOutcome(id, run.verb, await this.ports.run(cliArgv(cli.main, await this.args(meetingWords(id, timed))), RUN_TIMEOUT_MS))
    } catch (error) {
      return { id, verb: run.verb, outcome: 'refused', lines: [`teamrig meeting ${run.verb} ${id} did not finish: ${messageOf(error)}`] }
    }
  }

  /** Keeps a passed run's change until a list read after it shows it; takes a refused one back. */
  private async settle(answer: MeetingAnswer): Promise<void> {
    if (answer.outcome === 'done' && this.held !== null) {
      this.passes += 1
      if (this.last !== null) this.last = changedList(this.last, this.held)
      this.held = { ...this.held, isPassed: true }
    } else {
      this.held = null
    }
    await this.draw()
  }

  /** Draws a view just read: a list settles a passed change; a failed read is drawn only when no change is held. */
  private async take(view: MeetingsView): Promise<void> {
    if (view.kind === 'list') {
      this.last = view
      if (this.held?.isPassed === true) this.held = null
      await this.draw()
    } else if (this.held === null || this.last === null) {
      await this.write(view)
    }
  }

  /** Writes the last list read, with the change held drawn in it; nothing before the first list. */
  private async draw(): Promise<void> {
    if (this.last === null) return
    if (this.held === null) return this.write(this.last)
    const list = this.held.isPassed ? this.last : changedList(this.last, this.held)
    await this.write({ ...list, saving: this.held.id })
  }

  /** The list the published file holds, or the CLI prints now, or why it could not be read. */
  private async read(): Promise<MeetingsView> {
    const published = await this.readPublished()
    if (published !== null) return published
    const cli = this.cli.current()
    if (cli.kind === 'missing') return { kind: 'failed', reason: cli.problem }
    try {
      return listView(await this.ports.run(cliArgv(cli.main, await this.args(['meeting', 'list', '--all', '--json'])), LIST_TIMEOUT_MS))
    } catch (error) {
      return { kind: 'failed', reason: `teamrig meeting list did not finish: ${messageOf(error)}` }
    }
  }

  /** The published file's list as the live index marks it; null when there is none, it is too old, or it cannot be read. */
  private async readPublished(): Promise<MeetingList | null> {
    const { published } = this.ports
    if (published === null) return null
    const index = published.index()
    const mark = publishedMark(index, 'meetings')
    if (mark === null) return null
    if (this.ranAt !== null && (index?.builtAt.get('meetings') ?? 0) <= this.ranAt) return null
    if (this.file?.mark !== mark) {
      const read = await published.document('meetings')
      if (read.kind === 'unreadable') return null
      const body = meetingsOf(read.document, published.home)
      if (body.kind === 'unreadable') return null
      this.file = { mark, rows: body.value }
    }
    const { meetings, unreadable } = this.file.rows
    return { kind: 'list', meetings: withMissed(meetings, (await this.ports.clock()).now), unreadable }
  }

  /** `words` with the caller's `--session` when the tab knows one. */
  private async args(words: readonly string[]): Promise<string[]> {
    const caller = await this.ports.caller()
    return caller === null ? [...words] : [...words, '--session', caller]
  }

  /**
   * Writes `view` when it is not the one last written. It counts as written from the start, so a write asked meanwhile
   * is compared with it; one that failed counts as none, and the next read writes again.
   */
  private async write(view: MeetingsView): Promise<void> {
    const json = JSON.stringify(view)
    if (json === this.shown) return
    this.shown = json
    try {
      await this.ports.publish(view)
    } catch {
      this.shown = null
    }
  }
}
