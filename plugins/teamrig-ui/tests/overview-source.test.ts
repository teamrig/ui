// The Overview tab's source (hooks/overview-source.ts): one `teamrig read decisions` run per read, unnarrowed, as the
// pane's session; the revision held handed back, except when the session moved; written only when it changed, read
// only while the tab shows; a press during a read reads again after it; a failed run or an unreadable document drawn
// as last read with why, before any read a failed view (T5682).
import { describe, expect, test } from 'claude-code/testing'
import type { CallRow, OverviewView } from '../types'
import { POLL_MS } from '../hooks/live'
import { LiveOverview } from '../hooks/overview-source'
import type { JsonRecord } from '../hooks/read-document'
import { fixedCli, type CliRun, type TeamrigCli } from '../hooks/teamrig-cli'
import { printed, refused } from './served-documents'

const CLI: TeamrigCli = { kind: 'found', main: 'K/teamrig/dist/cli/main.js' }
const CONVERSATION = 'c-1'
const SINCE = '2026-03-01T09:00:00.000Z'
const UNTIL = '2026-03-08T09:00:00.000Z'
const AT = '2026-03-07T12:00:00.000Z'

/** A call as interface 1.20 serves it, a lead's priority change on `task`. */
function call(task: string): JsonRecord {
  return {
    task,
    title: { text: `About ${task}`, source: 'team' },
    at: AT,
    by: 'lead',
    kind: 'lead',
    category: 'priority',
    changes: [{ field: 'priority', from: 'p2', to: 'p1' }],
    why: null,
    ownerSet: false,
    outcome: 'open',
  }
}

function decisionsDocument(revision: string, calls: readonly JsonRecord[] = [call('T1')], problems: readonly string[] = []): JsonRecord {
  return { interface: '1.21', document: 'decisions', revision, problems, since: SINCE, until: UNTIL, meetingEnded: null, calls, holds: [] }
}

/** The row the view draws of `call(task)`. */
function row(task: string): CallRow {
  return {
    task,
    title: `About ${task}`,
    at: Date.parse(AT),
    by: 'lead',
    kind: 'lead',
    category: 'priority',
    changes: [{ field: 'priority', from: 'p2', to: 'p1' }],
    why: null,
    ownerSet: false,
    outcome: 'open',
  }
}

/** The view drawn of the calls of `tasks`. */
function overview(tasks: readonly string[], problems: readonly string[] = [], isLastRead = false): OverviewView {
  return { kind: 'overview', decisions: { since: Date.parse(SINCE), until: Date.parse(UNTIL), meetingEnded: null, calls: tasks.map(row), holds: [] }, problems, isLastRead }
}

/** The flag's word in a run's argv; null when it was not asked. */
function flag(words: readonly string[], name: string): string | null {
  const at = words.indexOf(name)
  return at < 0 ? null : (words[at + 1] ?? null)
}

/**
 * A LiveOverview over a fake teamrig whose answers the test queues (the last one repeats), with whether the tab shows
 * and the session drawn set by the test, each run's words after `read`, and each write it made. A closed gate holds
 * `session` until it opens.
 */
function fakeOverview(cli: TeamrigCli = CLI) {
  const answers: (CliRun | Error)[] = [printed(decisionsDocument('r1'))]
  const runs: (readonly string[])[] = []
  const tab = { shown: true }
  const drawn: { session: string | null } = { session: 'lead' }
  const gate: { held: Promise<void> | null } = { held: null }
  const views: OverviewView[] = []
  const writes = { fail: false }
  const live = new LiveOverview(fixedCli(cli), {
    run: async argv => {
      runs.push(argv.slice(argv.indexOf('read') + 1))
      const answer = answers.length > 1 ? answers.shift() : answers[0]
      if (answer === undefined) throw new Error('no answer queued')
      if (answer instanceof Error) throw answer
      return answer
    },
    conversation: async () => CONVERSATION,
    session: async () => {
      const value = drawn.session
      if (gate.held !== null) await gate.held
      return value
    },
    isShown: async () => tab.shown,
    publish: async view => {
      if (writes.fail) throw new Error('write refused')
      views.push(view)
    },
  })
  return { live, answers, runs, tab, drawn, gate, views, writes }
}

describe('LiveOverview', () => {
  test("reads the team's decisions in one run, as the pane's session and conversation, and draws them in teamrig's order", async () => {
    const { live, answers, runs, views } = fakeOverview()
    answers.splice(0, answers.length, printed(decisionsDocument('r1', [call('T2'), call('T1')])))
    await live.refresh()
    expect(runs).toEqual([['decisions', '--json', '--session', 'lead', '--conversation', CONVERSATION]])
    expect(views).toEqual([overview(['T2', 'T1'])])
  })

  test('hands the revision held back, and an unchanged answer writes nothing; a move of session reads anew', async () => {
    const { live, answers, runs, drawn, views } = fakeOverview()
    await live.refresh()
    answers.splice(0, answers.length, printed({ interface: '1.20', document: 'decisions', revision: 'r1', unchanged: true, problems: [] }))
    await live.refresh()
    expect(flag(runs[1] ?? [], '--unless')).toBe('decisions=r1')
    expect(views.length).toBe(1)

    answers.splice(0, answers.length, printed(decisionsDocument('r2')))
    drawn.session = null
    await live.refresh()
    expect([flag(runs[2] ?? [], '--unless'), flag(runs[2] ?? [], '--session')]).toEqual([null, null])
  })

  test("draws teamrig's problems and the calls the pane left out beside the rows", async () => {
    const { live, answers, views } = fakeOverview()
    answers.splice(0, answers.length, printed(decisionsDocument('r1', [{ ...call('T9'), category: 'staffing' }], ['register: one line unread'])))
    await live.refresh()
    expect(views).toEqual([overview([], ['register: one line unread', 'teamrig served 1 call the pane cannot read, T9 (category "staffing"): update teamrig-ui'])])
  })

  test('a failed run before any read fails the view; after one it draws the calls last read, with why', async () => {
    const { live, answers, views } = fakeOverview()
    answers.splice(0, answers.length, refused('unknown document decisions'))
    await live.refresh()
    expect(views).toEqual([{ kind: 'failed', reason: 'REFUSED unknown document decisions' }])

    answers.splice(0, answers.length, printed(decisionsDocument('r1')), refused('busy'))
    await live.refresh()
    await live.refresh()
    expect(views.at(-1)).toEqual(overview(['T1'], ['REFUSED busy'], true))
  })

  test('an unreadable document keeps the calls last read with why; a missing CLI fails the view', async () => {
    const { live, answers, views } = fakeOverview()
    await live.refresh()
    answers.splice(0, answers.length, printed({ ...decisionsDocument('r2'), calls: 'none' }))
    await live.refresh()
    expect(views.at(-1)).toEqual(overview(['T1'], ["teamrig's decisions document holds no call list: update teamrig"], true))

    const missing = fakeOverview({ kind: 'missing', problem: 'teamrig is not installed' })
    await missing.live.refresh()
    expect(missing.views).toEqual([{ kind: 'failed', reason: 'teamrig is not installed' }])
    expect(missing.runs).toEqual([])
  })

  test('a poll reads only while the tab shows; a write that failed is made by the next refresh', async () => {
    const { live, runs, tab, views, writes } = fakeOverview()
    tab.shown = false
    await live.poll()
    expect([views.length, runs.length]).toEqual([0, 0])

    tab.shown = true
    writes.fail = true
    await live.poll()
    expect(views.length).toBe(0)

    writes.fail = false
    await live.refresh()
    expect(views.length).toBe(1)
  })

  test('a refresh asked while one reads runs again after it, so a press during a poll is not lost', async () => {
    const { live, answers, gate, views } = fakeOverview()
    answers.splice(0, answers.length, printed(decisionsDocument('r1')), printed(decisionsDocument('r2', [call('T1'), call('T2')])))
    let open = () => {}
    gate.held = new Promise<void>(resolve => {
      open = resolve
    })
    const first = live.refresh()
    gate.held = null
    await live.refresh()
    expect(views).toEqual([])

    open()
    await first
    expect(views).toEqual([overview(['T1']), overview(['T1', 'T2'])])
  })

  test('its timer polls every POLL_MS until stopped', async () => {
    const { live, views } = fakeOverview()
    const timers: { ms: number; fn: () => void; cancelled: boolean }[] = []
    live.startTimers((ms, fn) => {
      const timer = { ms, fn, cancelled: false }
      timers.push(timer)
      return { cancel: () => (timer.cancelled = true) }
    })
    expect(timers.map(timer => timer.ms)).toEqual([POLL_MS])
    timers[0]?.fn()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(views.length).toBe(1)
    live.stop()
    expect(timers[0]?.cancelled).toBe(true)
  })
})
