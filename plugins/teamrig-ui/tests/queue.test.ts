// The Queue view's source (hooks/queue.ts): `teamrig queue --json` read with type guards, the steps it cannot read
// counted, a newer version or unreadable print a failed view; read every QUEUE_POLL_MS only while the view shows and
// written only when it changed, a poll never back to back with a read; the open card's step has its log's last lines read with it, the file read again only
// when it moved and never past MAX_READ_BYTES (T3365).
import { describe, expect, test } from 'claude-code/testing'
import type { QueueView } from '../types'
import { LiveQueue, QUEUE_POLL_MS, QUEUE_TIMEOUT_MS, TAIL_LINES, lastLines, parseFinished, parseRunning, parseStep, parseWaiting, queueRead, readQueue, type QueuePorts, type Stamp } from '../hooks/queue'
import { MAX_READ_BYTES } from '../hooks/source'
import { cliArgv, fixedCli, type CliRun, type TeamrigCli } from '../hooks/teamrig-cli'
import { NOW } from './fixtures'
import { BUILD, FAILED, FIRST, MERGE, MERGED, PASSED, PRINTED, PRINTED_BUILD, PRINTED_FIRST, PRINTED_MERGE, PRINTED_PASSED, SECOND } from './queue-fixtures'

const CLI: TeamrigCli = { kind: 'found', main: 'K/teamrig/dist/cli/main.js' }

function ok(stdout: string): CliRun {
  return { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false }
}

const PRINT = ok(JSON.stringify(PRINTED))
const READ = { kind: 'queue', at: NOW, running: [BUILD, MERGE], waiting: [FIRST, SECOND], finished: [MERGED, FAILED, PASSED], unreadable: 0 } as const
const LOG = Array.from({ length: 12 }, (_, i) => `line ${i + 1}`).join('\n')

type Recorded = { runs: { args: readonly string[]; timeoutMs: number }[]; views: QueueView[]; reads: string[] }

/** Ports recording each run, log read and publish; `answers` answer the runs in turn, the last one again after. */
function portsOf(answers: readonly (CliRun | Error)[], options: { shown?: boolean; selected?: string | null; stamps?: Readonly<Record<string, Stamp | null>> } = {}): QueuePorts & Recorded {
  const runs: Recorded['runs'] = []
  const views: QueueView[] = []
  const reads: string[] = []
  return {
    runs,
    views,
    reads,
    run: async (args, timeoutMs) => {
      runs.push({ args, timeoutMs })
      const answer = answers[Math.min(runs.length, answers.length) - 1] ?? PRINT
      if (answer instanceof Error) throw answer
      return answer
    },
    isShown: async () => options.shown ?? true,
    selected: async () => options.selected ?? null,
    // A stamp named null is a log not there: `in`, not `??`, so the null is kept.
    stamp: async path => (options.stamps !== undefined && path in options.stamps ? (options.stamps[path] ?? null) : { mtimeMs: 1, size: LOG.length }),
    read: async path => {
      reads.push(path)
      return LOG
    },
    now: async () => NOW,
    publish: async view => {
      views.push(view)
    },
  }
}

describe('parseStep and its kinds', () => {
  test('reads each kind, its times as epoch ms; one missing a field or of another type is null', () => {
    expect(parseRunning(PRINTED_BUILD)).toEqual(BUILD)
    expect(parseWaiting(PRINTED_FIRST)).toEqual(FIRST)
    expect(parseFinished(PRINTED_PASSED)).toEqual(PASSED)
    expect(parseRunning({ ...PRINTED_BUILD, startedAt: 'soon' })).toBe(null)
    expect(parseRunning({ ...PRINTED_BUILD, holdsShipSlot: 'yes' })).toBe(null)
    expect(parseWaiting({ ...PRINTED_FIRST, position: '1' })).toBe(null)
    expect(parseWaiting({ ...PRINTED_FIRST, waitingOn: { reason: 'line' } })).toBe(null)
    expect(parseFinished({ ...PRINTED_PASSED, outcome: 3 })).toBe(null)
    expect(parseStep({ ...PRINTED_BUILD, priority: 'high' })).toBe(null)
    expect(parseStep([PRINTED_BUILD])).toBe(null)
  })

  test("the fields v1 gained in tr-dev's answer read as their defaults when a print leaves them out", () => {
    const { run: _run, lane: _lane, aside: _aside, ...older } = PRINTED_MERGE
    const checks = PRINTED_MERGE.merge.checks.map(({ url: _url, ...check }) => check)
    const { verdict: _verdict, ...merge } = PRINTED_MERGE.merge
    const read = parseRunning({ ...older, merge: { ...merge, checks } })
    expect([read?.run, read?.lane, read?.aside, read?.merge?.verdict, read?.merge?.checks.map(check => check.url)]).toEqual([null, 'heavy', false, null, [null, null, null]])
  })

  test('a merge block the pane cannot read makes its step unreadable, not one without a merge', () => {
    expect(parseRunning({ ...PRINTED_MERGE, merge: { ...PRINTED_MERGE.merge, checks: [{ name: 'x' }] } })).toBe(null)
    expect(parseRunning({ ...PRINTED_MERGE, merge: 'pr 42' })).toBe(null)
  })
})

describe('readQueue', () => {
  test('the steps, the waiting ones in their place order, and a count of the ones it cannot read', () => {
    expect(readQueue(JSON.stringify(PRINTED))).toEqual(READ)
    const odd = { ...PRINTED, running: [PRINTED_BUILD, { id: 'q-odd' }], finished: [{ ...PRINTED_PASSED, endedAt: null }] }
    expect(readQueue(JSON.stringify(odd))).toEqual({ ...READ, running: [BUILD], finished: [], unreadable: 2 })
  })

  test('a newer version asks to update the pane; a print it cannot read asks to update teamrig', () => {
    expect(readQueue(JSON.stringify({ ...PRINTED, version: 2 }))).toEqual({ problem: 'teamrig prints queue version 2, newer than this pane reads (1): update the pane' })
    const teamrig = { problem: 'teamrig printed no queue the pane can read: update teamrig' }
    expect(readQueue('{"version": 1, "running": [')).toEqual(teamrig)
    expect(readQueue('[]')).toEqual(teamrig)
    expect(readQueue(JSON.stringify({ ...PRINTED, version: undefined }))).toEqual(teamrig)
    expect(readQueue(JSON.stringify({ ...PRINTED, waiting: null }))).toEqual(teamrig)
    expect(readQueue(JSON.stringify({ ...PRINTED, at: 'now' }))).toEqual(teamrig)
  })
})

describe('queueRead', () => {
  test('a refusal says what teamrig wrote, else its exit code; a cut print says so', () => {
    expect(queueRead(PRINT)).toEqual(READ)
    expect(queueRead({ ...PRINT, exitCode: 2, stderr: 'REFUSED unknown command queue --json\n' })).toEqual({ problem: 'REFUSED unknown command queue --json' })
    expect(queueRead({ ...PRINT, exitCode: 1 })).toEqual({ problem: 'teamrig queue --json exited 1' })
    expect(queueRead({ ...PRINT, isStdoutTruncated: true })).toEqual({ problem: 'teamrig printed more queue than the pane reads at once' })
  })
})

describe('lastLines', () => {
  test('the last lines that hold anything, trailing spaces and line ends dropped', () => {
    expect(lastLines('a\r\n\nb  \nc\n\n', 2)).toEqual(['b', 'c'])
    expect(lastLines('', 3)).toEqual([])
  })
})

describe('LiveQueue', () => {
  test('reads `queue --json` and writes the view only when it changed', async () => {
    const ports = portsOf([PRINT])
    const live = new LiveQueue(fixedCli(CLI), ports)
    await live.refresh()
    await live.refresh()
    expect(ports.runs).toEqual([
      { args: cliArgv(CLI.main, ['queue', '--json']), timeoutMs: QUEUE_TIMEOUT_MS },
      { args: cliArgv(CLI.main, ['queue', '--json']), timeoutMs: QUEUE_TIMEOUT_MS },
    ])
    expect(ports.views).toEqual([{ ...READ, tail: null }])
  })

  test('no CLI, a run that does not finish, or a print it cannot read shows why', async () => {
    const missing = portsOf([])
    await new LiveQueue(fixedCli({ kind: 'missing', problem: 'no plugin list' }), missing).refresh()
    expect([missing.runs, missing.views]).toEqual([[], [{ kind: 'failed', reason: 'no plugin list' }]])
    const stuck = portsOf([new Error('timed out')])
    await new LiveQueue(fixedCli(CLI), stuck).refresh()
    expect(stuck.views).toEqual([{ kind: 'failed', reason: 'teamrig queue --json did not finish: timed out' }])
    const older = portsOf([{ ...PRINT, exitCode: 2, stderr: 'REFUSED queue takes no --json' }])
    await new LiveQueue(fixedCli(CLI), older).refresh()
    expect(older.views).toEqual([{ kind: 'failed', reason: 'REFUSED queue takes no --json' }])
  })

  test('polls every QUEUE_POLL_MS, reading only while the view shows', async () => {
    const hidden = portsOf([PRINT], { shown: false })
    const live = new LiveQueue(fixedCli(CLI), hidden)
    const every: number[] = []
    live.startTimers(ms => {
      every.push(ms)
      return { cancel: () => undefined }
    })
    await live.poll()
    expect([every, hidden.runs]).toEqual([[QUEUE_POLL_MS], []])
    const shown = portsOf([PRINT])
    await new LiveQueue(fixedCli(CLI), shown).poll()
    expect(shown.runs.length).toBe(1)
  })

  test('a poll due while a read runs is skipped: no second read follows it', async () => {
    let release: () => void = () => undefined
    const held = new Promise<void>(resolve => {
      release = resolve
    })
    const base = portsOf([PRINT])
    const ports: QueuePorts & Recorded = {
      ...base,
      run: async (args, timeoutMs) => {
        const answer = await base.run(args, timeoutMs)
        await held
        return answer
      },
    }
    const live = new LiveQueue(fixedCli(CLI), ports)
    const first = live.refresh()
    await live.poll()
    release()
    await first
    expect(base.runs.length).toBe(1)
  })

  test('after a slow read the polls rest for as long as it took; a press reads at once', async () => {
    let now = NOW
    const base = portsOf([PRINT])
    const ports: QueuePorts & Recorded = {
      ...base,
      now: async () => now,
      run: async (args, timeoutMs) => {
        now += 10_000
        return base.run(args, timeoutMs)
      },
    }
    const live = new LiveQueue(fixedCli(CLI), ports)
    await live.poll()
    now += 9_999
    await live.poll()
    expect(base.runs.length).toBe(1)
    now += 1
    await live.poll()
    expect(base.runs.length).toBe(2)
    await live.refresh()
    expect(base.runs.length).toBe(3)
  })

  test("the open card's step has its log's last TAIL_LINES lines; a log that did not move is not read again", async () => {
    const ports = portsOf([PRINT], { selected: 'q-build' })
    const live = new LiveQueue(fixedCli(CLI), ports)
    await live.refresh()
    await live.refresh()
    const tail = { id: 'q-build', lines: LOG.split('\n').slice(-TAIL_LINES), problem: null }
    expect([ports.views, ports.reads]).toEqual([[{ ...READ, tail }], ['logs/q-build.log']])
  })

  test('a log that moved is read again', async () => {
    let stamp: Stamp = { mtimeMs: 1, size: 10 }
    const base = portsOf([PRINT], { selected: 'q-build' })
    const ports: QueuePorts & Recorded = { ...base, stamp: async () => stamp }
    const live = new LiveQueue(fixedCli(CLI), ports)
    await live.refresh()
    stamp = { mtimeMs: 2, size: 20 }
    await live.refresh()
    expect(base.reads).toEqual(['logs/q-build.log', 'logs/q-build.log'])
  })

  test("a step with no log, a log not there yet or one too big to read says why in its tail; a step gone has none", async () => {
    const tailOf = async (selected: string, stamps: Readonly<Record<string, Stamp | null>> = {}) => {
      const ports = portsOf([PRINT], { selected, stamps })
      await new LiveQueue(fixedCli(CLI), ports).refresh()
      const view = ports.views[0]
      return [view?.kind === 'queue' ? view.tail : 'no view', ports.reads.length]
    }
    expect(await tailOf('q-first')).toEqual([{ id: 'q-first', lines: [], problem: 'it has no log' }, 0])
    expect(await tailOf('q-build', { 'logs/q-build.log': null })).toEqual([{ id: 'q-build', lines: [], problem: 'its log is not there (yet)' }, 0])
    const big = { mtimeMs: 1, size: MAX_READ_BYTES + 1 }
    expect(await tailOf('q-build', { 'logs/q-build.log': big })).toEqual([{ id: 'q-build', lines: [], problem: 'its log is 4.0 MiB, over the 4 MiB a pane reads at once' }, 0])
    expect(await tailOf('q-gone')).toEqual([null, 0])
  })

  test('a refresh asked while a read runs reads once more after it', async () => {
    let release: () => void = () => undefined
    const held = new Promise<void>(resolve => {
      release = resolve
    })
    const base = portsOf([PRINT])
    const ports: QueuePorts & Recorded = {
      ...base,
      run: async (args, timeoutMs) => {
        const answer = await base.run(args, timeoutMs)
        if (base.runs.length === 1) await held
        return answer
      },
    }
    const live = new LiveQueue(fixedCli(CLI), ports)
    const first = live.refresh()
    await live.refresh()
    release()
    await first
    expect(base.runs.length).toBe(2)
  })
})
