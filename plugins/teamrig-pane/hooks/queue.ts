// The Queue view's source (T3365): the host's builds, tests and merges, read through `teamrig queue --json` (its schema
// is teamrig's docs/queue-json.md, version 1) and never from the host lock's own files, whose format is teamrig's. It
// reads every QUEUE_POLL_MS and only while the view shows, at once when the person switches to the view or opens a
// step's card, and writes the view only when it changed. A poll never follows a read back to back: one due while a read
// runs is skipped, and after a read the polls rest for at least as long as it took, so a busy host, where one start of
// the CLI can outlast the poll's gap, is not kept busy by the view that watches it. Each step is read with type guards: one the pane cannot read
// (a newer teamrig's) is counted, never a failed view; a version it does not know is one. The step whose card was
// opened last has its log's last lines read with it, the file read again only when its size or time moved and never
// past MAX_READ_BYTES. Runs the CLI and reads files only; no model calls.
import type { QueueCheck, QueueFinished, QueueMerge, QueueRunning, QueueStepBase, QueueTail, QueueView, QueueWait, QueueWaiting } from '../types'
import { messageOf } from './errors'
import type { Timer } from './live'
import { MAX_READ_BYTES } from './source'
import { cliArgv, failureLines, linesOf, type CliRun, type CliSource } from './teamrig-cli'

/** The schema version this pane reads; a higher one is a newer teamrig's. */
export const QUEUE_VERSION = 1
/** How often the view reads the queue while it shows: light, as each read starts the CLI. */
export const QUEUE_POLL_MS = 5_000
/** The print reads local files only: far under this, unless the machine is swamped. */
export const QUEUE_TIMEOUT_MS = 30_000
/** How many of its log's last lines a step's card shows. */
export const TAIL_LINES = 8

/** A log file's size and time, as the poll last read it; null for one not there. */
export type Stamp = { readonly mtimeMs: number; readonly size: number }

export type QueuePorts = {
  /** Runs `argv`, the teamrig CLI and its words (teamrig-cli.ts cliArgv); rejects when it cannot start or outlasts `timeoutMs`. */
  run: (argv: readonly string[], timeoutMs: number) => Promise<CliRun>
  /** True while the pane shows the Queue view, open (not minimized). */
  isShown: () => Promise<boolean>
  /** The id of the step whose card was opened last; null when no card is open. */
  selected: () => Promise<string | null>
  /** A log file's stamp; null when it is not there. */
  stamp: (path: string) => Promise<Stamp | null>
  read: (path: string) => Promise<string>
  /** The clock, in epoch ms: how long a read took is how long the polls rest after it. */
  now: () => Promise<number>
  publish: (view: QueueView) => Promise<void>
}

type JsonRecord = Readonly<Record<string, unknown>>

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function textOrNull(value: unknown): string | null | undefined {
  return value === null || typeof value === 'string' ? value : undefined
}

function numberOrNull(value: unknown): number | null | undefined {
  return value === null || (typeof value === 'number' && Number.isFinite(value)) ? value : undefined
}

/** An ISO time as milliseconds; undefined for anything else. */
function timeOf(value: unknown): number | undefined {
  if (typeof value !== 'string') return undefined
  const ms = Date.parse(value)
  return Number.isNaN(ms) ? undefined : ms
}

/** An ISO time or null; undefined for anything else. */
function timeOrNull(value: unknown): number | null | undefined {
  return value === null ? null : timeOf(value)
}

function parseCheck(value: unknown): QueueCheck | null {
  if (!isRecord(value)) return null
  const { name, status } = value
  const conclusion = textOrNull(value['conclusion'])
  const startedAt = timeOrNull(value['startedAt'])
  const completedAt = timeOrNull(value['completedAt'])
  // `url` came with tr-dev's answer to the v1 proposal: one printed without it reads as none.
  const url = value['url'] === undefined ? null : textOrNull(value['url'])
  if (typeof name !== 'string' || typeof status !== 'string') return null
  if (conclusion === undefined || startedAt === undefined || completedAt === undefined || url === undefined) return null
  return { name, status, conclusion, startedAt, completedAt, url }
}

/** A step's merge block; null for none, undefined for one the pane cannot read. */
function parseMerge(value: unknown): QueueMerge | null | undefined {
  if (value === null || value === undefined) return null
  if (!isRecord(value)) return undefined
  const { repo, checks } = value
  const pr = numberOrNull(value['pr'])
  const url = textOrNull(value['url'])
  const head = textOrNull(value['head'])
  const checkedAt = timeOrNull(value['checkedAt'])
  const verdict = value['verdict'] === undefined ? null : textOrNull(value['verdict'])
  if (typeof repo !== 'string' || !Array.isArray(checks)) return undefined
  if (pr === undefined || url === undefined || head === undefined || checkedAt === undefined || verdict === undefined) return undefined
  const read = checks.map(parseCheck)
  if (read.some(check => check === null)) return undefined
  return { pr, url, repo, head, checkedAt, verdict, checks: read.filter(check => check !== null) }
}

/** The fields every step has; null for a step missing one or holding one of another type. */
export function parseStep(value: unknown): QueueStepBase | null {
  if (!isRecord(value)) return null
  const { id, session, kind, what } = value
  const run = value['run'] === undefined ? null : textOrNull(value['run'])
  const team = textOrNull(value['team'])
  const task = textOrNull(value['task'])
  const priority = numberOrNull(value['priority'])
  const log = textOrNull(value['log'])
  const merge = parseMerge(value['merge'])
  if (typeof id !== 'string' || typeof session !== 'string' || typeof kind !== 'string' || typeof what !== 'string') return null
  if (run === undefined || team === undefined || task === undefined || priority === undefined || log === undefined || merge === undefined) return null
  return { id, run, session, team, task, priority, kind, what, log, merge }
}

export function parseRunning(value: unknown): QueueRunning | null {
  const step = parseStep(value)
  if (step === null || !isRecord(value)) return null
  const startedAt = timeOf(value['startedAt'])
  const { holdsShipSlot } = value
  const lane = value['lane'] === undefined ? 'heavy' : value['lane']
  const aside = value['aside'] === undefined ? false : value['aside']
  const limitAt = timeOrNull(value['limitAt'])
  const estimateMs = numberOrNull(value['estimateMs'])
  if (startedAt === undefined || typeof holdsShipSlot !== 'boolean' || typeof lane !== 'string' || typeof aside !== 'boolean') return null
  if (limitAt === undefined || estimateMs === undefined) return null
  return { ...step, startedAt, holdsShipSlot, lane, aside, limitAt, estimateMs }
}

function parseWait(value: unknown): QueueWait | null | undefined {
  if (value === null) return null
  if (!isRecord(value)) return undefined
  const { reason, text } = value
  const since = timeOf(value['since'])
  if (typeof reason !== 'string' || typeof text !== 'string' || since === undefined) return undefined
  return { reason, text, since }
}

export function parseWaiting(value: unknown): QueueWaiting | null {
  const step = parseStep(value)
  if (step === null || !isRecord(value)) return null
  const { position } = value
  const arrivedAt = timeOf(value['arrivedAt'])
  const waitingOn = parseWait(value['waitingOn'])
  if (typeof position !== 'number' || arrivedAt === undefined || waitingOn === undefined) return null
  return { ...step, position, arrivedAt, waitingOn }
}

export function parseFinished(value: unknown): QueueFinished | null {
  const step = parseStep(value)
  if (step === null || !isRecord(value)) return null
  const startedAt = timeOrNull(value['startedAt'])
  const endedAt = timeOf(value['endedAt'])
  const { outcome } = value
  const exitCode = numberOrNull(value['exitCode'])
  const reason = textOrNull(value['reason'])
  if (startedAt === undefined || endedAt === undefined || typeof outcome !== 'string' || exitCode === undefined || reason === undefined) return null
  return { ...step, startedAt, endedAt, outcome, exitCode, reason }
}

/** What one read of the queue gives, before the open card's tail is added. */
export type QueueRead = Omit<Extract<QueueView, { kind: 'queue' }>, 'tail'>

/** `rows` read by `parse`, and how many it could not read; undefined when `rows` is no list. */
function readRows<T>(rows: unknown, parse: (value: unknown) => T | null): { read: T[]; unreadable: number } | undefined {
  if (!Array.isArray(rows)) return undefined
  const read = rows.map(parse).filter(row => row !== null)
  return { read, unreadable: rows.length - read.length }
}

/** The queue `teamrig queue --json` printed; or why the pane cannot show it. */
export function readQueue(stdout: string): QueueRead | { problem: string } {
  let printed: unknown
  try {
    printed = JSON.parse(stdout)
  } catch {
    return { problem: 'teamrig printed no queue the pane can read: update teamrig' }
  }
  if (!isRecord(printed)) return { problem: 'teamrig printed no queue the pane can read: update teamrig' }
  const { version } = printed
  if (typeof version === 'number' && version > QUEUE_VERSION) return { problem: `teamrig prints queue version ${version}, newer than this pane reads (${QUEUE_VERSION}): update the pane` }
  const at = timeOf(printed['at'])
  const running = readRows(printed['running'], parseRunning)
  const waiting = readRows(printed['waiting'], parseWaiting)
  const finished = readRows(printed['finished'], parseFinished)
  if (version !== QUEUE_VERSION || at === undefined || running === undefined || waiting === undefined || finished === undefined) {
    return { problem: 'teamrig printed no queue the pane can read: update teamrig' }
  }
  return {
    kind: 'queue',
    at,
    running: running.read,
    waiting: [...waiting.read].sort((a, b) => a.position - b.position),
    finished: finished.read,
    unreadable: running.unreadable + waiting.unreadable + finished.unreadable,
  }
}

/** What a run of the CLI gives the view: its queue, or why there is none to show. */
export function queueRead(run: CliRun): QueueRead | { problem: string } {
  if (run.exitCode !== 0) return { problem: failureLines(run, 'queue --json').join(' ') }
  if (run.isStdoutTruncated) return { problem: 'teamrig printed more queue than the pane reads at once' }
  return readQueue(run.stdout)
}

/** A log's last `count` lines that hold anything, its line ends and trailing spaces dropped. */
export function lastLines(text: string, count: number): string[] {
  return linesOf(text)
    .map(line => line.trimEnd())
    .filter(line => line.length > 0)
    .slice(-count)
}

/** Every step of a read, wherever it stands. */
function stepsOf(read: QueueRead): QueueStepBase[] {
  return [...read.running, ...read.waiting, ...read.finished]
}

/** Reads the queue while the view shows, with the open card's log tail, and writes the view when it changed. */
export class LiveQueue {
  private readonly cli: CliSource
  private readonly ports: QueuePorts
  private timers: Timer[] = []
  private isReading = false
  /** Set when a read is asked for while one runs: a card opened during it wants its tail. */
  private isAskedAgain = false
  /** When the polls may read again: after the last read, as long as it took. */
  private restsUntil = 0
  /** The view last written, as JSON: a read that finds the same queue writes nothing. */
  private shown: string | null = null
  /** The log last read for a tail, by path and stamp: a log that did not move is not read again. */
  private tailRead: { readonly path: string; readonly stamp: Stamp; readonly lines: readonly string[] } | null = null

  constructor(cli: CliSource, ports: QueuePorts) {
    this.cli = cli
    this.ports = ports
  }

  startTimers(every: (ms: number, fn: () => void) => Timer): void {
    this.stop()
    this.timers = [every(QUEUE_POLL_MS, () => void this.poll())]
  }

  stop(): void {
    for (const timer of this.timers) timer.cancel()
    this.timers = []
  }

  /** Reads the queue again, when the view shows, no read runs and the polls have rested after the last one. */
  async poll(): Promise<void> {
    try {
      if (!(await this.ports.isShown())) return
      const now = await this.ports.now()
      if (this.isReading || now < this.restsUntil) return
      await this.refresh()
    } catch {
      // The next poll asks again.
    }
  }

  /** Reads the queue again and writes it when it changed; asked while a read runs, it reads once more after it. */
  async refresh(): Promise<void> {
    if (this.isReading) {
      this.isAskedAgain = true
      return
    }
    this.isReading = true
    try {
      do {
        this.isAskedAgain = false
        await this.write(await this.timedRead())
      } while (this.isAskedAgain)
    } catch {
      // A failed write is written by the next read, which finds the view still unwritten.
    } finally {
      this.isReading = false
    }
  }

  /** One read, after which the polls rest for as long as it took. */
  private async timedRead(): Promise<QueueView> {
    const startedAt = await this.ports.now()
    const view = await this.read()
    const endedAt = await this.ports.now()
    this.restsUntil = endedAt + (endedAt - startedAt)
    return view
  }

  /** The queue the CLI prints now with the open card's tail, or why it could not be read. */
  private async read(): Promise<QueueView> {
    const cli = this.cli.current()
    if (cli.kind === 'missing') return { kind: 'failed', reason: cli.problem }
    let read: QueueRead | { problem: string }
    try {
      read = queueRead(await this.ports.run(cliArgv(cli.main, ['queue', '--json']), QUEUE_TIMEOUT_MS))
    } catch (error) {
      return { kind: 'failed', reason: `teamrig queue --json did not finish: ${messageOf(error)}` }
    }
    if ('problem' in read) return { kind: 'failed', reason: read.problem }
    return { ...read, tail: await this.tail(read) }
  }

  /** The open card's step's log tail: none with no card open or a step the read no longer holds. */
  private async tail(read: QueueRead): Promise<QueueTail | null> {
    const id = await this.ports.selected()
    if (id === null) return null
    const step = stepsOf(read).find(candidate => candidate.id === id)
    if (step === undefined) return null
    if (step.log === null) return { id, lines: [], problem: 'it has no log' }
    try {
      return { id, lines: await this.logLines(step.log), problem: null }
    } catch (error) {
      return { id, lines: [], problem: messageOf(error) }
    }
  }

  /** The last TAIL_LINES lines of the log at `path`, read again only when it moved. */
  private async logLines(path: string): Promise<readonly string[]> {
    const stamp = await this.ports.stamp(path)
    if (stamp === null) throw new Error('its log is not there (yet)')
    const last = this.tailRead
    if (last !== null && last.path === path && last.stamp.mtimeMs === stamp.mtimeMs && last.stamp.size === stamp.size) return last.lines
    if (stamp.size > MAX_READ_BYTES) throw new Error(`its log is ${(stamp.size / 2 ** 20).toFixed(1)} MiB, over the 4 MiB a pane reads at once`)
    const lines = lastLines(await this.ports.read(path), TAIL_LINES)
    this.tailRead = { path, stamp, lines }
    return lines
  }

  private async write(view: QueueView): Promise<void> {
    const json = JSON.stringify(view)
    if (json === this.shown) return
    await this.ports.publish(view)
    this.shown = json
  }
}
