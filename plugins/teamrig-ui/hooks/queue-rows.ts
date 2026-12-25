// The Queue view as blocks of rows (rows.ts, T3365): the host's queue as `teamrig queue --json` printed it (queue.ts).
// A header counts what runs and waits and says when it was read; warnings follow it: a step past its time limit, and a
// merge check still running after its step ended. Then three sections: Running (each step's session, task, priority,
// run time against its rough length, the ship slot it holds, set aside while a merge waits on GitHub), Waiting (the
// line in order: its place, how long it waited and why; a long line shows its first WAITING_ROWS steps, then
// `▸ n more`, which opens the rest in place) and Finished (newest first: passed, failed, merged, … and its
// reason line). A press on a step's row opens or closes its card (`folds`): its run id, log file, start, rough finish
// and time limit; for a merge its pull request, the merge step's verdict and each GitHub check; and the last lines of
// its log, read while its card is the last one opened. Times show on the team's clock. Plain-text marks. Pure.
import type { QueueCheck, QueueFinished, QueueMerge, QueueRunning, QueueStepBase, QueueTail, QueueView, QueueWaiting } from '../types'
import { GUIDE, joined, labelled, type Lines } from './card'
import { fileLabel } from './details'
import { FOLDED_MARK, heading, single, type Block, type Row, type Span } from './rows'
import type { Clock } from './zone'

const VIEW = 'queue'
const MINUTE_MS = 60 * 1000
/** How many steps of the line show before its `▸ n more`: a busy host's line runs to over a hundred. */
export const WAITING_ROWS = 20
/** The line's `▸ n more` key: a press shows the steps past WAITING_ROWS. */
export const MORE_WAITING_KEY = `${VIEW}:more-waiting`
/** What an empty queue shows. */
export const NO_STEPS = 'Nothing runs, waits or ended lately on this host: `teamrig queue` runs a build or test through it.'
/** What a finished step's row leads with, by its outcome: each one cell of plain text. */
export const OUTCOME_MARK: Readonly<Record<string, Span>> = {
  passed: { text: '✓', color: 'success' },
  merged: { text: '✓', color: 'success' },
  failed: { text: '✗', color: 'error' },
  'timed-out': { text: '✗', color: 'error' },
  killed: { text: '✗', color: 'error' },
  refused: { text: '!', color: 'warning' },
  withdrawn: { text: '–', dim: true },
}
/** A finished step whose outcome teamrig names in a word this pane does not know. */
const OTHER_MARK: Span = { text: '·', dim: true }
const RUNNING_MARK: Span = { text: '◐', color: 'warning' }
const ASIDE_MARK: Span = { text: '◑', color: 'claude' }
/** A check's mark by its conclusion once completed; running and queued ones by their status. */
const CHECK_MARK: Readonly<Record<string, Span>> = {
  success: { text: '✓', color: 'success' },
  skipped: { text: '–', dim: true },
  neutral: { text: '–', dim: true },
  failure: { text: '✗', color: 'error' },
  timed_out: { text: '✗', color: 'error' },
  cancelled: { text: '✗', color: 'warning' },
}

/** The key a step's block and its card are opened under: its id's. */
export function queueKey(id: string): string {
  return `${VIEW}:${id}`
}

/** The id of the step whose card was opened last, whose log is read; null with no card open. */
export function lastOpened(open: readonly string[]): string | null {
  const key = open.filter(opened => opened !== MORE_WAITING_KEY).at(-1)
  return key === undefined ? null : key.slice(queueKey('').length)
}

/** `<1 min`, `12 min`, `2 h 5 min`. */
export function durationWords(ms: number): string {
  if (ms < MINUTE_MS) return '<1 min'
  const minutes = Math.floor(ms / MINUTE_MS)
  if (minutes < 60) return `${minutes} min`
  const rest = minutes % 60
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`
}

function note(text: string, color?: Span['color']): Block {
  return single(`${VIEW}:note`, [color === undefined ? { text, dim: true } : { text, color }])
}

function warn(key: string, text: string): Block {
  return single(`${VIEW}:warn:${key}`, [{ text: `WARN ${text}`, color: 'warning' }], { text: '     ' })
}

/** The words every step's meta line starts with: session, task, priority and kind. */
function whoParts(step: QueueStepBase): Span[] {
  return [
    { text: step.team === null ? step.session : `${step.team}/${step.session}` },
    ...(step.task === null ? [] : [{ text: step.task }]),
    ...(step.priority === null ? [] : [{ text: `p${step.priority}` }]),
    { text: step.kind, dim: true },
  ]
}

/** `◐ T3251 build`: a step's head row, its words after its mark. */
function headRow(key: string, mark: Span, step: QueueStepBase): Row {
  return { key, spans: [mark, { text: ' ' }, { text: step.what, bold: true }], hang: { text: '  ' } }
}

/** The dim line under a step's head row. */
function metaRow(key: string, parts: readonly Span[]): Row {
  return { key: `${key}:meta`, spans: [{ text: '  ' }, ...joined(parts.map(part => (part.color === undefined ? { ...part, dim: true } : part)))], hang: { text: '  ' } }
}

/** `12 min of ~8 min`, in warning past its rough length. */
function runTimeSpan(step: QueueRunning, now: number): Span {
  const ran = Math.max(0, now - step.startedAt)
  if (step.estimateMs === null) return { text: durationWords(ran) }
  const words = `${durationWords(ran)} of ~${durationWords(step.estimateMs)}`
  return ran > step.estimateMs ? { text: words, color: 'warning' } : { text: words }
}

function runningParts(step: QueueRunning, now: number): Span[] {
  return [
    ...whoParts(step),
    runTimeSpan(step, now),
    ...(step.holdsShipSlot ? [{ text: 'ship slot', color: 'claude' } satisfies Span] : []),
    ...(step.aside ? [{ text: 'set aside: waiting on GitHub' }] : []),
    ...(step.lane === 'heavy' ? [] : [{ text: `${step.lane} lane` }]),
  ]
}

function waitingParts(step: QueueWaiting, now: number): Span[] {
  const why = step.waitingOn === null ? [] : [{ text: step.waitingOn.text.length > 0 ? step.waitingOn.text : step.waitingOn.reason }]
  return [...whoParts(step), { text: `waited ${durationWords(Math.max(0, now - step.arrivedAt))}` }, ...why]
}

function finishedParts(step: QueueFinished, clock: Clock): Span[] {
  const mark = OUTCOME_MARK[step.outcome]
  const outcome: Span = mark?.color === undefined ? { text: step.outcome } : { text: step.outcome, color: mark.color }
  const ran = step.startedAt === null ? [] : [{ text: durationWords(Math.max(0, step.endedAt - step.startedAt)) }]
  return [
    ...whoParts(step),
    outcome,
    { text: `ended ${clock.zone.clock(new Date(step.endedAt))}` },
    ...ran,
    ...(step.reason === null ? [] : [{ text: step.reason }]),
  ]
}

/** A check's mark: its conclusion's once completed, else running or queued. */
function checkMark(check: QueueCheck): Span {
  if (check.status !== 'completed') return check.status === 'in_progress' ? RUNNING_MARK : { text: '○', dim: true }
  return CHECK_MARK[check.conclusion ?? ''] ?? OTHER_MARK
}

/** `✓ test (windows-latest)  success · 4 min`: a check's line, its name a link to its job when it has one. */
function checkLine(check: QueueCheck, now: number): Span[] {
  const name: Span = check.url === null ? { text: check.name } : { text: check.name, href: check.url }
  const state = check.status === 'completed' ? (check.conclusion ?? 'completed') : check.status.replace('_', ' ')
  const end = check.completedAt ?? now
  const took = check.startedAt === null ? [] : [{ text: durationWords(Math.max(0, end - check.startedAt)), dim: true }]
  return [checkMark(check), { text: ' ' }, name, { text: '  ' }, ...joined([{ text: state, dim: true }, ...took])]
}

/** The PR line: `#123 owner/repo · passed · checked 18:40`, the number a link to it. */
function prLine(merge: QueueMerge, clock: Clock): Span[] {
  const pr: Span = merge.pr === null ? { text: 'no pull request yet', dim: true } : merge.url === null ? { text: `#${merge.pr}` } : { text: `#${merge.pr}`, href: merge.url }
  const verdict = merge.verdict === null ? [] : [{ text: merge.verdict, ...(merge.verdict === 'failed' ? { color: 'error' as const } : merge.verdict === 'passed' ? { color: 'success' as const } : { dim: true }) }]
  const checked = merge.checkedAt === null ? [] : [{ text: `checked ${clock.zone.clock(new Date(merge.checkedAt))}`, dim: true }]
  return joined([pr, { text: merge.repo, dim: true }, ...verdict, ...checked])
}

/** Its log's last lines, as the open card's tail holds them; reading, or why they could not be read. */
function tailLines(step: QueueStepBase, tail: QueueTail | null): Lines {
  if (tail === null || tail.id !== step.id) return [[{ text: 'Reading its log…', dim: true }]]
  if (tail.problem !== null) return [[{ text: `Not read: ${tail.problem}`, dim: true }]]
  if (tail.lines.length === 0) return [[{ text: 'empty so far', dim: true }]]
  return tail.lines.map(line => [{ text: line, dim: true }])
}

/** What a card shows of when a step ran: its start, rough finish and time limit, as the step stands. */
function timeLines(step: QueueRunning | QueueWaiting | QueueFinished, clock: Clock): { label: string; lines: Lines }[] {
  const at = (ms: number) => clock.zone.clock(new Date(ms))
  if ('holdsShipSlot' in step) {
    const finish = step.estimateMs === null ? [] : [{ label: 'Rough finish', lines: [[{ text: `~${at(step.startedAt + step.estimateMs)}` }]] }]
    const limit = step.limitAt === null ? [] : [{ label: 'Time limit', lines: [[{ text: at(step.limitAt) }]] }]
    return [{ label: 'Started', lines: [[{ text: at(step.startedAt) }]] }, ...finish, ...limit]
  }
  if ('position' in step) return [{ label: 'Queued', lines: [[{ text: at(step.arrivedAt) }]] }]
  const started = step.startedAt === null ? [] : [{ label: 'Started', lines: [[{ text: at(step.startedAt) }]] }]
  const exit = step.exitCode === null ? [] : [{ label: 'Exit', lines: [[{ text: String(step.exitCode) }]] }]
  return [...started, { label: 'Ended', lines: [[{ text: at(step.endedAt) }]] }, ...exit]
}

/** A step's card: run id, log, times, the merge's pull request and checks, and its log's last lines. */
function cardOf(key: string, step: QueueRunning | QueueWaiting | QueueFinished, tail: QueueTail | null, clock: Clock): Row[] {
  const field = (row: string, label: string, lines: Lines) => labelled(`${key}:card:${row}`, label, lines, () => false, GUIDE)
  const log: Lines = step.log === null ? [] : [[{ text: fileLabel(step.log), file: { file: step.log, line: null } }]]
  const merge = step.merge
  return [
    ...field('run', 'Run', step.run === null ? [] : [[{ text: step.run }]]),
    ...field('log', 'Log', log),
    ...timeLines(step, clock).flatMap(({ label, lines }) => field(label.toLowerCase().replace(' ', '-'), label, lines)),
    ...(merge === null ? [] : field('pr', 'Pull request', [prLine(merge, clock)])),
    ...(merge === null ? [] : field('checks', 'Checks', merge.checks.map(check => checkLine(check, clock.now)))),
    ...(step.log === null ? [] : field('tail', 'Last lines', tailLines(step, tail))),
  ]
}

/** One step's block: its head and meta rows and, open, its card. */
function stepBlock(step: QueueRunning | QueueWaiting | QueueFinished, mark: Span, parts: readonly Span[], open: ReadonlySet<string>, tail: QueueTail | null, clock: Clock): Block {
  const key = queueKey(step.id)
  const rows = [headRow(key, mark, step), metaRow(key, parts)]
  return open.has(key) ? { key, rows, folds: key, card: cardOf(key, step, tail, clock) } : { key, rows, folds: key }
}

/** The warnings over the sections: a step past its time limit, and a check still running after its step ended. */
export function queueWarnings(view: Extract<QueueView, { kind: 'queue' }>, now: number): Block[] {
  const late = view.running
    .filter(step => step.limitAt !== null && step.limitAt < now)
    .map(step => warn(step.id, `${step.what} (${step.session}) is past its time limit by ${durationWords(now - (step.limitAt ?? now))}.`))
  const stuck = view.finished.flatMap(step =>
    (step.merge?.checks ?? [])
      .filter(check => check.status !== 'completed')
      .map(check => warn(`${step.id}:${check.name}`, `${step.what}: check ${check.name} is still ${check.status.replace('_', ' ')} after its step ended.`)),
  )
  const unreadable =
    view.unreadable === 0 ? [] : [warn('unreadable', `${view.unreadable === 1 ? '1 step teamrig printed is' : `${view.unreadable} steps teamrig printed are`} in a newer format: update the pane.`)]
  return [...late, ...stuck, ...unreadable]
}

/** The header: how many steps run and wait, and when teamrig printed them, ruled. */
function headerBlock(view: Extract<QueueView, { kind: 'queue' }>, clock: Clock): Block {
  const key = `${VIEW}:header`
  const counts: Span[] = [
    { text: `${view.running.length} running`, ...(view.running.length > 0 ? { color: 'warning' as const } : { dim: true }) },
    { text: `${view.waiting.length} waiting`, dim: true },
    // The time alone, past its day (`2026-10-13 `): the queue is read every few seconds, today.
    { text: `read ${clock.zone.second(new Date(view.at)).slice('YYYY-MM-DD '.length)}`, dim: true },
  ]
  return { key, rows: [{ key, spans: joined(counts), rule: true }] }
}

function section(name: string, count: number): Block {
  return heading(`${VIEW}:section:${name.toLowerCase()}`, [{ text: name, bold: true }, { text: ` (${count})`, dim: true }])
}

/** The line's blocks: its first WAITING_ROWS steps and any whose card is open, then `▸ n more` until pressed. */
function waitingBlocks(steps: readonly QueueWaiting[], open: ReadonlySet<string>, tail: QueueTail | null, clock: Clock): Block[] {
  const shown = open.has(MORE_WAITING_KEY) ? steps : steps.filter((step, index) => index < WAITING_ROWS || open.has(queueKey(step.id)))
  const blocks = shown.map(step => stepBlock(step, { text: `${step.position}.`, dim: true }, waitingParts(step, clock.now), open, tail, clock))
  const rest = steps.length - shown.length
  if (rest === 0) return blocks
  const more: Block = { key: MORE_WAITING_KEY, folds: MORE_WAITING_KEY, rows: [{ key: MORE_WAITING_KEY, spans: [FOLDED_MARK, { text: `${rest} more`, dim: true }] }] }
  return [...blocks, more]
}

/**
 * The Queue view: the header, its warnings and the Running, Waiting and Finished sections (each only with steps),
 * the steps whose key (queueKey) `open` holds with their cards open; or why none show.
 */
export function queueBlocks(view: QueueView, open: readonly string[], clock: Clock): Block[] {
  switch (view.kind) {
    case 'reading':
      return [note('Reading the queue…')]
    case 'failed':
      return [note(`The queue could not be read: ${view.reason.replace(/\.$/, '')}.`, 'warning')]
    case 'queue': {
      const opened = new Set(open)
      const head = [headerBlock(view, clock), ...queueWarnings(view, clock.now)]
      if (view.running.length + view.waiting.length + view.finished.length === 0) return [...head, note(NO_STEPS)]
      const running = view.running.map(step => stepBlock(step, step.aside ? ASIDE_MARK : RUNNING_MARK, runningParts(step, clock.now), opened, view.tail, clock))
      const waiting = waitingBlocks(view.waiting, opened, view.tail, clock)
      const finished = view.finished.map(step => stepBlock(step, OUTCOME_MARK[step.outcome] ?? OTHER_MARK, finishedParts(step, clock), opened, view.tail, clock))
      return [
        ...head,
        ...(running.length === 0 ? [] : [section('Running', running.length), ...running]),
        ...(waiting.length === 0 ? [] : [section('Waiting', view.waiting.length), ...waiting]),
        ...(finished.length === 0 ? [] : [section('Finished', finished.length), ...finished]),
      ]
    }
  }
}
