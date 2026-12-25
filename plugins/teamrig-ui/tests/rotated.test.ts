// The pane on a rotated register: it folds the snapshot, the segments it does not cover and the tail,
// exactly as teamrig's working-set read does, and reads a segment only when the snapshot cannot be used.
import { describe, expect, test } from 'claude-code/testing'
import type { JsonRecord } from '../hooks/core/core/guards'
import { toJsonlLine } from '../hooks/core/core/jsonl'
import {
  LAYOUT_VERSION,
  layoutPaths,
  MissingSegmentError,
  readEvents,
  readRegister,
  readWorkingSet,
  type LayoutFiles,
  type SnapshotHeader,
} from '../hooks/core/read/index'
import { snapshotHeaderRecord } from '../hooks/core/register/layout'
import { markerRecord } from '../hooks/core/register/marker'
import { taskLineRecord } from '../hooks/core/register/task-line'
import type { TeamFiles } from '../hooks/places'
import { MAX_READ_BYTES, readSegment, SegmentTooBigError, TaskRegisterSource, type RegisterPaths } from '../hooks/source'
import { HOUR, MemoryFiles, NOW, S1, TEAM_SETTINGS, createLine, iso, statusLine } from './fixtures'

const DAY = 24 * HOUR
const PATHS: RegisterPaths = { events: 'R/tasks/events.jsonl', marks: 'R/tasks/inbox-marks.jsonl', inboxDir: 'R/inbox' }
const LAYOUT = layoutPaths(PATHS.events)
const SEGMENT = LAYOUT.segment(1)

const lines = (...texts: string[]) => texts.map(text => `${text}\n`).join('')

/** T1 finished a month ago (a compaction retires it), T2 open, T3 done within the day. */
const T1_CREATE = createLine('T1', { owner: 'po', by: 'po', at: NOW - 40 * DAY })
const T1_DONE = statusLine('T1', 'po', NOW - 30 * DAY, 'done', 'shipped', 'abc1234', 'none')
const T2_CREATE = createLine('T2', { owner: 'po', by: 'po', at: NOW - 20 * DAY })
const T3_CREATE = createLine('T3', { owner: 'po', by: 'po', at: NOW - 2 * DAY })
const T3_DONE = statusLine('T3', 'po', NOW - HOUR, 'done', 'shipped', 'abc1234', 'none')
const T2_STARTED = statusLine('T2', 'po', NOW - HOUR, 'in-progress')

function header(changes: Partial<SnapshotHeader> = {}): SnapshotHeader {
  return {
    covered: 1,
    events: 1,
    // The event window opens before T2's create, so T2 is kept as that raw event and no folded task line.
    tasks: 0,
    windowFrom: iso(NOW - 21 * DAY),
    nextId: 'T3',
    orphans: 0,
    unreadable: 0,
    newer: 0,
    newestVersion: 2,
    retired: 1,
    retiredLastWeek: '2026-10-13',
    at: iso(NOW - 10 * DAY),
    ...changes,
  }
}

/**
 * The files a rotation leaves: segment 1 holds the first three lines, the snapshot keeps T2 (T1 is
 * retired), and the tail starts with the marker naming segment 1, then T3's lines.
 */
function rotated(snapshot: string | null = toJsonlLine(snapshotHeaderRecord(header())) + lines(T2_CREATE)): MemoryFiles {
  const files = new MemoryFiles()
  files.write(SEGMENT, lines(T1_CREATE, T1_DONE, T2_CREATE))
  if (snapshot !== null) files.write(LAYOUT.snapshot, snapshot)
  files.write(PATHS.events, toJsonlLine(markerRecord(1, iso(NOW - 10 * DAY))) + lines(T3_CREATE, T3_DONE))
  return files
}

/** A snapshot torn in its header line. */
const DAMAGED = '{"v":3,"type":"snapshot"\n'

/** teamrig's own working-set read of the files: given a copy, so the pane's read counts stay its own. */
function teamrigRead(files: MemoryFiles) {
  const layoutFiles: LayoutFiles = {
    read: async path => ((await files.stamp(path)) === null ? undefined : files.read(path)),
  }
  return readWorkingSet(layoutFiles, LAYOUT)
}

const poll = (source: TaskRegisterSource) => source.poll({ claudeSession: S1, pinned: 'po', now: NOW })

/** The rejection's message, or 'resolved'. */
const failureOf = (answer: Promise<unknown>) =>
  answer.then(
    () => 'resolved',
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  )

describe('a rotated register', () => {
  test("folds the snapshot then the tail as teamrig's working-set read does, reading the snapshot first and no segment", async () => {
    const files = rotated()
    const snap = await poll(new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null))
    const register = await teamrigRead(rotated())
    expect([...register.state.tasks.keys()]).toEqual(['T2', 'T3'])
    expect(snap?.tasks.map(task => [task.id, task.status])).toEqual([
      ['T2', 'open'],
      ['T3', 'done'],
    ])
    expect(snap?.problem).toBe(null)
    expect(files.reads).toEqual([LAYOUT.snapshot, PATHS.events])
  })

  test('an append to the tail re-reads the tail alone', async () => {
    const files = rotated()
    const source = new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null)
    await poll(source)
    const before = files.reads.length
    files.write(PATHS.events, toJsonlLine(markerRecord(1, iso(NOW - 10 * DAY))) + lines(T3_CREATE, T3_DONE, T2_STARTED))
    const snap = await poll(source)
    expect(snap?.tasks.find(task => task.id === 'T2')?.status).toBe('in-progress')
    expect(files.reads.slice(before)).toEqual([PATHS.events])
  })

  test('a snapshot it cannot use is named apart as teamrig names it (T5787), and the segments are folded instead, each read once', async () => {
    const files = rotated(DAMAGED)
    const source = new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null)
    const snap = await poll(source)
    const register = await teamrigRead(rotated(DAMAGED))
    expect(snap?.tasks.map(task => task.id)).toEqual(['T2', 'T3'])
    expect([register.read.unreadable, register.state.tasks.size]).toEqual([0, 3])
    expect(snap?.problem).toBe(`snapshot.jsonl: not used (damaged or from an older teamrig), so the whole history was read`)
    files.write(PATHS.events, toJsonlLine(markerRecord(1, iso(NOW - 10 * DAY))) + lines(T3_CREATE, T3_DONE, T2_STARTED))
    expect((await poll(source))?.tasks.find(task => task.id === 'T2')?.status).toBe('in-progress')
    expect(files.reads.filter(path => path === SEGMENT).length).toBe(1)
  })

  test('a snapshot from a newer teamrig is named apart, never a newer line of the log, and the history read instead', async () => {
    const files = rotated(`${JSON.stringify({ v: 9, type: 'snapshot' })}\n`)
    const snap = await poll(new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null))
    expect(snap?.tasks.map(task => task.id)).toEqual(['T2', 'T3'])
    expect(snap?.problem).toBe(`snapshot.jsonl: not used (from a newer teamrig; update teamrig), so the whole history was read`)
  })

  test('a register a writer laid out at layout 4 folds as one at layout 3: the snapshot and the tail, no problem and no segment read (T1034)', async () => {
    // Layout 4 holds layout 3's records under a higher version, so a teamrig that reads 3 at most leaves the files
    // alone (teamrig T971); the pane reads both.
    const atLayout4 = (record: JsonRecord): JsonRecord => ({ ...record, v: 4 })
    const files = new MemoryFiles()
    files.write(SEGMENT, lines(T1_CREATE, T1_DONE, T2_CREATE))
    files.write(LAYOUT.snapshot, toJsonlLine(atLayout4(snapshotHeaderRecord(header()))) + lines(T2_CREATE))
    files.write(PATHS.events, toJsonlLine(atLayout4(markerRecord(1, iso(NOW - 10 * DAY)))) + lines(T3_CREATE, T3_DONE))
    const snap = await poll(new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null))
    expect(snap?.tasks.map(task => [task.id, task.status])).toEqual([
      ['T2', 'open'],
      ['T3', 'done'],
    ])
    expect(snap?.problem).toBe(null)
    expect(files.reads).toEqual([LAYOUT.snapshot, PATHS.events])
  })

  test('a missing segment is named and fails the poll; the next poll retries though no file moved', async () => {
    const files = new MemoryFiles()
    const tail = toJsonlLine(markerRecord(1, iso(NOW - 10 * DAY))) + lines(T3_CREATE)
    files.write(PATHS.events, tail)
    const source = new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null)
    expect(await failureOf(poll(source))).toBe(`${SEGMENT} is missing: the register's archive is incomplete, so its tasks cannot be read`)
    files.write(SEGMENT, lines(T1_CREATE, T2_CREATE))
    expect((await poll(source))?.tasks.map(task => task.id)).toEqual(['T1', 'T2', 'T3'])
    expect(await poll(source)).toBe(null)
  })

  test('a segment over the 4 MiB one read allows is named with its size and never read, and the poll goes on (pane#289)', async () => {
    const files = rotated(null)
    files.write(SEGMENT, ' '.repeat(MAX_READ_BYTES + 2 ** 19))
    const snap = await poll(new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null))
    expect(snap?.problem).toBe(
      'events-000001.jsonl is 4.50 MiB, over the 4 MiB a pane can read at once, so the history was not read: work marks are not drawn',
    )
    expect(files.reads.includes(SEGMENT)).toBe(false)
  })

  test('an unusable snapshot whose history holds a segment over 4 MiB fails no poll: named once, not stat-ed again until a file moves (pane#289)', async () => {
    const files = rotated(DAMAGED)
    files.write(SEGMENT, ' '.repeat(MAX_READ_BYTES + 2 ** 19))
    const source = new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null)
    const snap = await poll(source)
    expect(snap?.problem).toBe(
      'snapshot.jsonl: not used (damaged or from an older teamrig), and events-000001.jsonl is 4.50 MiB, over the 4 MiB a pane can read at once, so the history was not read: work marks are not drawn',
    )
    expect(files.stamped.filter(path => path === SEGMENT).length).toBe(1)

    expect(await poll(source)).toBe(null)
    expect(files.stamped.filter(path => path === SEGMENT).length).toBe(1)
    expect(files.reads.includes(SEGMENT)).toBe(false)

    // A usable snapshot needs the segment no more: the register folds again and the problem goes.
    files.write(LAYOUT.snapshot, toJsonlLine(snapshotHeaderRecord(header())) + lines(T2_CREATE))
    const healed = await poll(source)
    expect(healed?.tasks.map(task => task.id)).toEqual(['T2', 'T3'])
    expect(healed?.problem).toBe(null)
  })

  test('a register never rotated is its tail alone, with no snapshot or segment read', async () => {
    const files = new MemoryFiles()
    files.write(PATHS.events, lines(T1_CREATE, T1_DONE, T2_CREATE))
    const snap = await poll(new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, null))
    expect(snap?.tasks.map(task => task.id)).toEqual(['T2'])
    expect(files.reads).toEqual([PATHS.events])
  })
})

describe('work marks older than the event window (T4081)', () => {
  const SEGMENT_2 = LAYOUT.segment(2)
  const SEGMENT_3 = LAYOUT.segment(3)
  /** The web team, its turn log kept `keepHours`. */
  const team = (keepHours: number): TeamFiles => ({
    team: 'web',
    dir: 'K/teams/web',
    teamsDir: 'K/teams',
    config: 'K/teams/web/config.json',
    renames: 'K/teams/web/state/renames.jsonl',
    turnLog: { dir: 'K/teams/web/state/turn-log', keepHours },
    personHome: 'H',
  })
  const T4_CREATE = createLine('T4', { owner: 'po', by: 'po', at: NOW - 12 * DAY })
  const OLDEST = statusLine('T4', 'po', NOW - 9 * DAY, 'waiting')
  const WORKED = statusLine('T4', 'po', NOW - 60 * HOUR, 'in-progress')
  const IN_WINDOW = statusLine('T4', 'po', NOW - 47 * HOUR, 'waiting')
  const TAIL = toJsonlLine(markerRecord(3, iso(NOW - HOUR)))
  const OLDER_MARK = { session: 'po', task: 'T4', at: NOW - 60 * HOUR }
  const WINDOW_MARK = { session: 'po', task: 'T4', at: NOW - 47 * HOUR }

  /** Three segments covered by a layout 5 snapshot whose window opens 2 days ago; segment 3 runs on into the window. */
  function windowed(): MemoryFiles {
    const files = new MemoryFiles()
    files.write(SEGMENT, lines(T4_CREATE))
    files.write(SEGMENT_2, lines(OLDEST))
    files.write(SEGMENT_3, lines(WORKED, IN_WINDOW))
    const task = readRegister(lines(T4_CREATE, OLDEST, WORKED)).state.tasks.get('T4')
    if (task === undefined) throw new Error('T4 did not fold')
    const head = header({ covered: 3, tasks: 1, windowFrom: iso(NOW - 2 * DAY), nextId: 'T5', at: iso(NOW - HOUR) })
    files.write(LAYOUT.snapshot, toJsonlLine(snapshotHeaderRecord(head)) + toJsonlLine(taskLineRecord(LAYOUT_VERSION, task)) + lines(IN_WINDOW))
    files.write(PATHS.events, TAIL)
    return files
  }
  const sourceOf = (files: MemoryFiles, keepHours: number) => new TaskRegisterSource(files, PATHS, TEAM_SETTINGS, team(keepHours))
  const segmentReads = (files: MemoryFiles) => files.reads.filter(path => [SEGMENT, SEGMENT_2, SEGMENT_3].includes(path))

  test('a turn log kept past the window marks from the segments, read back only as far as the kept hours and once a compaction', async () => {
    const files = windowed()
    const source = sourceOf(files, 168)
    const snap = await poll(source)
    expect(snap?.problem).toBe(null)
    expect(snap?.work).toEqual([OLDER_MARK, WINDOW_MARK])
    expect(segmentReads(files)).toEqual([SEGMENT_3, SEGMENT_2])

    files.write(PATHS.events, TAIL + lines(statusLine('T4', 'po', NOW - HOUR, 'in-progress')))
    expect((await poll(source))?.work).toEqual([OLDER_MARK, WINDOW_MARK, { session: 'po', task: 'T4', at: NOW - HOUR }])
    expect(segmentReads(files).length).toBe(2)
  })

  test('an older mark leaves once the kept hours pass it, with no segment read again', async () => {
    const files = windowed()
    const source = sourceOf(files, 72)
    expect((await poll(source))?.work).toEqual([OLDER_MARK, WINDOW_MARK])
    const reads = segmentReads(files).length
    files.write(PATHS.events, TAIL + lines(T3_CREATE))
    const later = await source.poll({ claudeSession: S1, pinned: 'po', now: NOW + 13 * HOUR })
    expect(later?.work).toEqual([WINDOW_MARK])
    expect(segmentReads(files).length).toBe(reads)
  })

  test('a turn log kept within the window reads no segment', async () => {
    const files = windowed()
    expect((await poll(sourceOf(files, 48)))?.work).toEqual([WINDOW_MARK])
    expect(segmentReads(files)).toEqual([])
  })

  test("a missing segment is named, keeps the other marks and the poll, and is read at the register's next change", async () => {
    const files = windowed()
    files.remove(SEGMENT_3)
    const source = sourceOf(files, 168)
    const snap = await poll(source)
    expect(snap?.work).toEqual([WINDOW_MARK])
    expect(snap?.problem).toBe(`work marks before ${iso(NOW - 2 * DAY)} are not all drawn: events-000003.jsonl is missing`)

    files.write(SEGMENT_3, lines(WORKED, IN_WINDOW))
    files.write(PATHS.events, TAIL + lines(T3_CREATE))
    const healed = await poll(source)
    expect(healed?.work).toEqual([OLDER_MARK, WINDOW_MARK])
    expect(healed?.problem).toBe(null)
  })

  test('a segment too big to read is named with its size, the marks of the newer ones kept', async () => {
    const files = windowed()
    files.write(SEGMENT_2, ' '.repeat(MAX_READ_BYTES + 2 ** 19))
    const snap = await poll(sourceOf(files, 168))
    expect(snap?.work).toEqual([OLDER_MARK, WINDOW_MARK])
    expect(snap?.problem).toBe(
      `work marks before ${iso(NOW - 2 * DAY)} are not all drawn: events-000002.jsonl is 4.50 MiB, over the 4 MiB a pane can read at once`,
    )
  })
})

describe('readSegment', () => {
  test("reads a segment's events as teamrig parses them; a missing one throws MissingSegmentError, one over 4 MiB is named and never read", async () => {
    const files = rotated()
    expect((await readSegment(files, LAYOUT, 1)).events).toEqual(readEvents(lines(T1_CREATE, T1_DONE, T2_CREATE)).events)

    const missing = await readSegment(files, LAYOUT, 2).then(
      () => null,
      (error: unknown) => error,
    )
    expect(missing instanceof MissingSegmentError).toBe(true)

    files.write(SEGMENT, ' '.repeat(MAX_READ_BYTES + 2 ** 19))
    files.reads.length = 0
    const tooBig = await readSegment(files, LAYOUT, 1).then(
      () => null,
      (error: unknown) => error,
    )
    // No rotation advice: a segment is already rotated, and never rewritten.
    expect(tooBig instanceof SegmentTooBigError ? tooBig.message : null).toBe('events-000001.jsonl is 4.50 MiB, over the 4 MiB a pane can read at once')
    expect(files.reads).toEqual([])
  })
})
