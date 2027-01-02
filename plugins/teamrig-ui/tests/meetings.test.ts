// The Meetings view's source (hooks/meetings.ts): `teamrig meeting list --all --json` read with type guards, the rows it
// cannot read counted; written only when it changed and read only while the view shows; a card's ask press opens its
// second line and Back closes it; a run press closes it and runs `meeting start|end|drop|move|postpone`, one at a time,
// tells what it answered and reads the list again; its meeting is drawn at the press, settled by a list read begun after
// the run passed and taken back when it did not (T7888); each run passes the caller's --session (T2778).
import { describe, expect, test } from 'claude-code/testing'
import type { Meeting, MeetingAnswer, MeetingAsked, MeetingsView } from '../types'
import { RUN_GRACE_MS, bounded } from '../hooks/bounded-run'
import { TimeZone } from '../hooks/core/read/index'
import { TICK_MS } from '../hooks/live'
import {
  LIST_TIMEOUT_MS,
  LiveMeetings,
  RUN_TIMEOUT_MS,
  expectedMeeting,
  listView,
  meetingWords,
  movedAt,
  parseMeeting,
  readMeetingList,
  runOutcome,
  timedRun,
  type MeetingsPorts,
} from '../hooks/meetings'
import type { PublishedIndex, PublishedRead } from '../hooks/published-documents'
import { parseDocument } from '../hooks/read-document'
import { cliArgv, fixedCli, type CliRun, type TeamrigCli } from '../hooks/teamrig-cli'
import { zoneNamed, type Clock } from '../hooks/zone'

const CLI: TeamrigCli = { kind: 'found', main: 'K/teamrig/dist/cli/main.js' }
const PRINTED = {
  id: 'M3',
  at: '2026-10-13T15:00:00.000Z',
  atText: 'Tue 10-13 17:00',
  minutes: 30,
  session: 'api',
  with: ['lead'],
  tasks: ['T12'],
  about: 'Pick the cache',
  brief: 'notes/api/brief.md',
  status: 'scheduled',
  missed: false,
}
/** PRINTED names no start or end, as an older teamrig prints it. */
const MEETING: Meeting = { ...PRINTED, at: Date.parse(PRINTED.at), status: 'scheduled', startedAt: null, endedAt: null }

function ok(stdout: string): CliRun {
  return { exitCode: 0, stdout, stderr: '', isStdoutTruncated: false }
}

const LISTED = ok(JSON.stringify({ meetings: [PRINTED] }))

/** 2026-10-13 14:00 UTC, the clock the runs read. */
const NOW = Date.UTC(2026, 9, 13, 14, 0)
const UTC_CLOCK: Clock = { now: NOW, zone: TimeZone.UTC }

type Recorded = { runs: { args: readonly string[]; timeoutMs: number }[]; views: MeetingsView[]; told: MeetingAnswer[]; asked: (MeetingAsked | null)[] }

/** Ports recording each run, publish, tell and ask; `answers` answer the runs in turn, the last one again after. */
function portsOf(answers: readonly (CliRun | Error)[], shown = true): MeetingsPorts & Recorded {
  const runs: Recorded['runs'] = []
  const views: MeetingsView[] = []
  const told: MeetingAnswer[] = []
  const asked: (MeetingAsked | null)[] = []
  return {
    runs,
    views,
    told,
    asked,
    published: null,
    clock: async () => UTC_CLOCK,
    ask: async line => {
      asked.push(line)
    },
    run: async (args, timeoutMs) => {
      runs.push({ args, timeoutMs })
      const answer = answers[Math.min(runs.length, answers.length) - 1] ?? LISTED
      if (answer instanceof Error) throw answer
      return answer
    },
    caller: async () => 'lead',
    isShown: async () => shown,
    publish: async view => {
      views.push(view)
    },
    tell: async answer => {
      told.push(answer)
    },
  }
}

describe('parseMeeting', () => {
  test('reads a printed meeting, its time as epoch ms; one missing a field or of another type is null', () => {
    expect(parseMeeting(PRINTED)).toEqual(MEETING)
    expect(parseMeeting({ ...PRINTED, brief: null })).toEqual({ ...MEETING, brief: null })
    expect(parseMeeting({ ...PRINTED, at: 'soon' })).toBe(null)
    expect(parseMeeting({ ...PRINTED, status: 'moved' })).toBe(null)
    expect(parseMeeting({ ...PRINTED, with: 'lead' })).toBe(null)
    expect(parseMeeting({ ...PRINTED, missed: 'no' })).toBe(null)
    expect(parseMeeting([PRINTED])).toBe(null)
  })

  test('reads when it was started and ended, null as none; a value that is no time is null', () => {
    const times = { startedAt: '2026-10-13T15:02:00.000Z', endedAt: '2026-10-13T15:40:00.000Z' }
    expect(parseMeeting({ ...PRINTED, ...times })).toEqual({ ...MEETING, startedAt: Date.parse(times.startedAt), endedAt: Date.parse(times.endedAt) })
    expect(parseMeeting({ ...PRINTED, startedAt: null, endedAt: null })).toEqual(MEETING)
    expect(parseMeeting({ ...PRINTED, startedAt: 'soon' })).toBe(null)
    expect(parseMeeting({ ...PRINTED, endedAt: 5 })).toBe(null)
  })
})

describe('readMeetingList', () => {
  test('the meetings it reads and a count of the ones it cannot; output that is no list is null', () => {
    expect(readMeetingList(JSON.stringify({ meetings: [PRINTED, { id: 'M4' }] }))).toEqual({ meetings: [MEETING], unreadable: 1 })
    expect(readMeetingList('{"meetings": [')).toBe(null)
    expect(readMeetingList(JSON.stringify({ rows: [] }))).toBe(null)
  })
})

describe('listView', () => {
  test('a list; a refusal says what teamrig wrote, else its exit code; cut or unreadable output asks for an update', () => {
    expect(listView(LISTED)).toEqual({ kind: 'list', meetings: [MEETING], unreadable: 0 })
    expect(listView({ ...LISTED, exitCode: 2, stderr: 'REFUSED no team here\n' })).toEqual({ kind: 'failed', reason: 'REFUSED no team here' })
    expect(listView({ ...LISTED, exitCode: 1 })).toEqual({ kind: 'failed', reason: 'teamrig meeting list exited 1' })
    const unreadable: MeetingsView = { kind: 'failed', reason: 'teamrig printed no meeting list the pane can read: update teamrig' }
    expect(listView({ ...LISTED, isStdoutTruncated: true })).toEqual(unreadable)
    expect(listView(ok('MEETINGS 0 scheduled or started'))).toEqual(unreadable)
  })
})

describe('runOutcome', () => {
  test('done, with the lines after its first word; refused, with why', () => {
    const started = ok('STARTED M3 scheduled, Tue 17:00, 30 min, api | Pick the cache\nTOLD api\nWAKES api with the opening prompt\n')
    expect(runOutcome('M3', 'start', started)).toEqual({ id: 'M3', verb: 'start', outcome: 'done', lines: ['TOLD api', 'WAKES api with the opening prompt'] })
    const refused = { ...started, exitCode: 2, stderr: 'REFUSED M3 is started: meeting start takes a scheduled meeting' }
    expect(runOutcome('M3', 'start', refused)).toEqual({ id: 'M3', verb: 'start', outcome: 'refused', lines: ['REFUSED M3 is started: meeting start takes a scheduled meeting'] })
  })

  test("each verb drops its own first word only: an end keeps another verb's line", () => {
    expect(runOutcome('M3', 'move', ok('MOVED M3 to Wed 17:00\nTOLD api\n')).lines).toEqual(['TOLD api'])
    expect(runOutcome('M3', 'drop', ok('DROPPED M3\n')).lines).toEqual([])
    expect(runOutcome('M1', 'end', ok('ENDED M1\nSTARTED M2\n')).lines).toEqual(['STARTED M2'])
    expect(runOutcome('M1', 'postpone', ok('POSTPONED M1 to 15:00\n')).lines).toEqual([])
  })
})

describe('movedAt', () => {
  test('in an hour is an hour on, up to the whole minute after', () => {
    expect(movedAt({ kind: 'in-1h' }, UTC_CLOCK)).toBe(NOW + 60 * 60 * 1000)
    expect(movedAt({ kind: 'in-1h' }, { ...UTC_CLOCK, now: NOW + 1 })).toBe(NOW + 61 * 60 * 1000)
  })

  test("tomorrow is the team's next calendar day at the meeting's wall time, across a clock change and a day line", () => {
    // Israel leaves summer time on Sun 10-25: a 17:00 IDT meeting moved on Sat goes to Sun 17:00 IST, 15:00 UTC.
    const israel: Clock = { now: Date.UTC(2026, 9, 24, 12, 0), zone: zoneNamed('Asia/Jerusalem') }
    expect(movedAt({ kind: 'tomorrow', from: Date.UTC(2026, 9, 24, 14, 0) }, israel)).toBe(Date.UTC(2026, 9, 25, 15, 0))
    // 23:30 UTC on 10-13 is already 10-14 08:30 in Tokyo: tomorrow there is 10-15 08:30 JST.
    const tokyo: Clock = { now: Date.UTC(2026, 9, 13, 23, 30), zone: zoneNamed('Asia/Tokyo') }
    expect(movedAt({ kind: 'tomorrow', from: Date.UTC(2026, 9, 13, 23, 30) }, tokyo)).toBe(Date.UTC(2026, 9, 14, 23, 30))
    // A meeting set for another day keeps its wall time: tomorrow counts from now, not from the meeting.
    expect(movedAt({ kind: 'tomorrow', from: Date.UTC(2026, 9, 20, 9, 15) }, UTC_CLOCK)).toBe(Date.UTC(2026, 9, 14, 9, 15))
  })
})

describe('meetingWords', () => {
  test("each verb's words: start and end the id alone, drop its reason as the note, move and postpone their time as ISO", () => {
    expect(meetingWords('M3', { verb: 'start' })).toEqual(['meeting', 'start', 'M3'])
    expect(meetingWords('M1', { verb: 'end' })).toEqual(['meeting', 'end', 'M1'])
    expect(meetingWords('M3', { verb: 'drop', why: 'Covered elsewhere' })).toEqual(['meeting', 'drop', 'M3', '--note', 'Covered elsewhere'])
    expect(meetingWords('M3', timedRun({ verb: 'move', to: { kind: 'in-1h' } }, UTC_CLOCK))).toEqual(['meeting', 'move', 'M3', '--at', '2026-10-13T15:00:00.000Z'])
    const tomorrow = { kind: 'tomorrow', from: Date.UTC(2026, 9, 13, 13, 0) } as const
    expect(meetingWords('M1', timedRun({ verb: 'postpone', to: tomorrow }, UTC_CLOCK))).toEqual(['meeting', 'postpone', 'M1', '--at', '2026-10-14T13:00:00.000Z'])
  })
})

describe('expectedMeeting', () => {
  test('each verb leaves the meeting as teamrig will: its status, not missed; a move or postpone scheduled at the time sent', () => {
    const missed = { ...MEETING, missed: true }
    const startedAt = NOW - 20 * 60 * 1000
    const started: Meeting = { ...MEETING, status: 'started', startedAt }
    expect(expectedMeeting(missed, { verb: 'start' }, UTC_CLOCK)).toEqual({ ...MEETING, status: 'started', startedAt: NOW })
    expect(expectedMeeting(started, { verb: 'end' }, UTC_CLOCK)).toEqual({ ...MEETING, status: 'done', startedAt, endedAt: NOW })
    const at = Date.UTC(2026, 9, 14, 9, 30)
    const moved = { ...MEETING, at, atText: 'Wed 10-14 09:30 UTC' }
    expect(expectedMeeting(missed, { verb: 'move', at }, UTC_CLOCK)).toEqual(moved)
    expect(expectedMeeting(started, { verb: 'postpone', at }, UTC_CLOCK)).toEqual(moved)
  })

  test('a dropped meeting ends at the press when it was started; one never started, or whose start teamrig did not print, has no end', () => {
    const startedAt = NOW - 20 * 60 * 1000
    const drop = { verb: 'drop', why: 'Not needed' } as const
    expect(expectedMeeting(MEETING, drop, UTC_CLOCK)).toEqual({ ...MEETING, status: 'dropped' })
    expect(expectedMeeting({ ...MEETING, status: 'started', startedAt }, drop, UTC_CLOCK)).toEqual({ ...MEETING, status: 'dropped', startedAt, endedAt: NOW })
    expect(expectedMeeting({ ...MEETING, status: 'started' }, { verb: 'end' }, UTC_CLOCK)).toEqual({ ...MEETING, status: 'done' })
  })
})

describe('LiveMeetings', () => {
  test("reads the list with the caller's --session and writes it only when it changed", async () => {
    const ports = portsOf([LISTED])
    const live = new LiveMeetings(fixedCli(CLI), ports)
    await live.refresh()
    await live.refresh()
    expect(ports.runs).toEqual([
      { args: cliArgv(CLI.main, ['meeting', 'list', '--all', '--json', '--session', 'lead']), timeoutMs: LIST_TIMEOUT_MS },
      { args: cliArgv(CLI.main, ['meeting', 'list', '--all', '--json', '--session', 'lead']), timeoutMs: LIST_TIMEOUT_MS },
    ])
    expect(ports.views).toEqual([{ kind: 'list', meetings: [MEETING], unreadable: 0 }])
  })

  test('with no caller known, no --session: the CLI asks its own variable', async () => {
    const ports = { ...portsOf([LISTED]), caller: async () => null }
    await new LiveMeetings(fixedCli(CLI), ports).refresh()
    expect(ports.runs[0]?.args).toEqual(cliArgv(CLI.main, ['meeting', 'list', '--all', '--json']))
  })

  test('no CLI, or a run that does not finish, shows why', async () => {
    const missing = portsOf([])
    await new LiveMeetings(fixedCli({ kind: 'missing', problem: 'no plugin list' }), missing).refresh()
    expect([missing.runs, missing.views]).toEqual([[], [{ kind: 'failed', reason: 'no plugin list' }]])
    const stuck = portsOf([new Error('timed out')])
    await new LiveMeetings(fixedCli(CLI), stuck).refresh()
    expect(stuck.views).toEqual([{ kind: 'failed', reason: 'teamrig meeting list did not finish: timed out' }])
  })

  test('polls every TICK_MS, reading only while the view shows', async () => {
    const hidden = portsOf([LISTED], false)
    const live = new LiveMeetings(fixedCli(CLI), hidden)
    const every: number[] = []
    live.startTimers(ms => {
      every.push(ms)
      return { cancel: () => undefined }
    })
    await live.poll()
    expect([every, hidden.runs]).toEqual([[TICK_MS], []])
    const shown = portsOf([LISTED])
    await new LiveMeetings(fixedCli(CLI), shown).poll()
    expect(shown.views.length).toBe(1)
  })

  test('a run press closes the second line, tells it is running, runs its verb, tells what it answered, then reads the list again', async () => {
    const started = ok('STARTED M3\nTOLD api\n')
    const ports = portsOf([started, LISTED])
    await new LiveMeetings(fixedCli(CLI), ports).press({ kind: 'run', id: 'M3', run: { verb: 'start' } })
    expect(ports.asked).toEqual([null])
    expect(ports.runs).toEqual([
      { args: cliArgv(CLI.main, ['meeting', 'start', 'M3', '--session', 'lead']), timeoutMs: RUN_TIMEOUT_MS },
      { args: cliArgv(CLI.main, ['meeting', 'list', '--all', '--json', '--session', 'lead']), timeoutMs: LIST_TIMEOUT_MS },
    ])
    expect(ports.told).toEqual([
      { id: 'M3', verb: 'start', outcome: 'running', lines: [] },
      { id: 'M3', verb: 'start', outcome: 'done', lines: ['TOLD api'] },
    ])
  })

  test('a move press runs meeting move at the time the clock port gives; a drop passes its reason', async () => {
    const ports = portsOf([ok('MOVED M3\n'), LISTED, ok('DROPPED M3\n'), LISTED])
    const live = new LiveMeetings(fixedCli(CLI), ports)
    await live.press({ kind: 'run', id: 'M3', run: { verb: 'move', to: { kind: 'in-1h' } } })
    await live.press({ kind: 'run', id: 'M3', run: { verb: 'drop', why: 'Not needed' } })
    expect(ports.runs.filter(run => !run.args.includes('list')).map(run => run.args)).toEqual([
      cliArgv(CLI.main, ['meeting', 'move', 'M3', '--at', '2026-10-13T15:00:00.000Z', '--session', 'lead']),
      cliArgv(CLI.main, ['meeting', 'drop', 'M3', '--note', 'Not needed', '--session', 'lead']),
    ])
    expect(ports.told.map(answer => [answer.verb, answer.outcome])).toEqual([
      ['move', 'running'],
      ['move', 'done'],
      ['drop', 'running'],
      ['drop', 'done'],
    ])
  })

  test('an ask press opens its second line and Back closes it, running nothing', async () => {
    const ports = portsOf([LISTED])
    const live = new LiveMeetings(fixedCli(CLI), ports)
    await live.press({ kind: 'ask', id: 'M1', ask: 'end' })
    await live.press({ kind: 'back', id: 'M1' })
    expect([ports.asked, ports.runs, ports.told]).toEqual([[{ id: 'M1', ask: 'end' }, null], [], []])
  })

  test('with no CLI a run press is told as refused with why', async () => {
    const ports = portsOf([])
    await new LiveMeetings(fixedCli({ kind: 'missing', problem: 'no plugin list' }), ports).press({ kind: 'run', id: 'M1', run: { verb: 'end' } })
    expect(ports.told[1]).toEqual({ id: 'M1', verb: 'end', outcome: 'refused', lines: ['no plugin list'] })
  })

  test('a press while a run runs does nothing; a run that does not finish is told as refused', async () => {
    // Only the start waits, on a gate made before it runs (the start reaches its run a few awaits after the press);
    // the list read after it answers at once.
    let open = (): void => undefined
    const gate = new Promise<void>(resolve => {
      open = resolve
    })
    const ports = portsOf([ok('STARTED M3\n')])
    const slow: MeetingsPorts = {
      ...ports,
      run: async (args, timeoutMs) => {
        if (args.includes('start')) await gate
        return ports.run(args, timeoutMs)
      },
    }
    const live = new LiveMeetings(fixedCli(CLI), slow)
    const first = live.run('M3', { verb: 'start' })
    await live.run('M3', { verb: 'drop', why: 'Not needed' })
    open()
    await first
    expect(ports.told.filter(answer => answer.outcome === 'running')).toEqual([{ id: 'M3', verb: 'start', outcome: 'running', lines: [] }])

    const stuck = portsOf([new Error('timed out')])
    await new LiveMeetings(fixedCli(CLI), stuck).run('M4', { verb: 'start' })
    expect(stuck.told[1]).toEqual({ id: 'M4', verb: 'start', outcome: 'refused', lines: ['teamrig meeting start M4 did not finish: timed out'] })
  })

  test('a run the engine never settles fails once the bound passes and frees the read for the next one (T2807)', async () => {
    // The bound's timer, fired by hand once the read reached its run (the caller is asked first); the first run never
    // settles, the ones after answer at once.
    let fire = (): void => undefined
    let arm = (): void => undefined
    const isArmed = new Promise<void>(resolve => {
      arm = resolve
    })
    const every = (_ms: number, fn: () => void): { cancel: () => void } => {
      fire = fn
      arm()
      return { cancel: () => undefined }
    }
    const ports = portsOf([LISTED])
    let isFirst = true
    const hung: MeetingsPorts = {
      ...ports,
      run: (args, timeoutMs) => {
        const answer = isFirst ? new Promise<CliRun>(() => undefined) : ports.run(args, timeoutMs)
        isFirst = false
        return bounded(answer, timeoutMs, every)
      },
    }
    const live = new LiveMeetings(fixedCli(CLI), hung)
    const first = live.refresh()
    await isArmed
    fire()
    await first
    const limitS = (LIST_TIMEOUT_MS + RUN_GRACE_MS) / 1000
    expect(ports.views).toEqual([{ kind: 'failed', reason: `teamrig meeting list did not finish: no answer in ${limitS} s` }])
    await live.refresh()
    expect(ports.views[1]).toEqual({ kind: 'list', meetings: [MEETING], unreadable: 0 })
  })
})

/** A promise settled by hand. */
function gateOf<T>(): { promise: Promise<T>; open: (value: T) => void } {
  let open = (_value: T): void => undefined
  const promise = new Promise<T>(resolve => {
    open = resolve
  })
  return { promise, open }
}

/** A list of M3 as teamrig prints it with `changes`. */
const listOf = (changes: Partial<typeof PRINTED> = {}): CliRun => ok(JSON.stringify({ meetings: [{ ...PRINTED, ...changes }] }))
/** Enough turns of the microtask queue for a press or a read to reach its next run. */
const settled = async (): Promise<void> => {
  for (let i = 0; i < 50; i += 1) await Promise.resolve()
}

/** Ports whose runs each wait on a gate, in the order asked: a spec answers them one by one. */
function gatedPorts(): { ports: MeetingsPorts & Recorded; answer: (index: number, run: CliRun | Error) => Promise<void> } {
  const ports = portsOf([])
  const gates: ReturnType<typeof gateOf<CliRun | Error>>[] = []
  const gated = {
    ...ports,
    run: async (args: readonly string[], timeoutMs: number): Promise<CliRun> => {
      ports.runs.push({ args, timeoutMs })
      const gate = gateOf<CliRun | Error>()
      gates.push(gate)
      const answer = await gate.promise
      if (answer instanceof Error) throw answer
      return answer
    },
  }
  const answer = async (index: number, run: CliRun | Error): Promise<void> => {
    const gate = gates[index]
    if (gate === undefined) throw new Error(`run ${index} was not asked`)
    gate.open(run)
    await settled()
  }
  return { ports: gated, answer }
}

/** A view of M3 alone, with `changes`; `saving` while its press is held. */
const viewOf = (changes: Partial<Meeting> = {}, isSaving = false) => ({
  kind: 'list',
  meetings: [{ ...MEETING, ...changes }],
  unreadable: 0,
  ...(isSaving ? { saving: 'M3' } : {}),
})

describe('LiveMeetings draws a press at once (T7888)', () => {
  /** A LiveMeetings that read the list once (run 0), so the next run is number 1. */
  async function readOnce(status = 'scheduled') {
    const { ports, answer } = gatedPorts()
    const live = new LiveMeetings(fixedCli(CLI), ports)
    void live.refresh()
    await settled()
    await answer(0, listOf({ status }))
    return { ports, answer, live }
  }

  test('each verb is drawn before its run ends, marked saving', async () => {
    const at = NOW + 60 * 60 * 1000
    const moved: Partial<Meeting> = { status: 'scheduled', at, atText: 'Tue 10-13 15:00 UTC' }
    const cases = [
      ['scheduled', { verb: 'start' }, { status: 'started', startedAt: NOW }],
      ['scheduled', { verb: 'drop', why: 'Not needed' }, { status: 'dropped' }],
      ['scheduled', { verb: 'move', to: { kind: 'in-1h' } }, moved],
      ['started', { verb: 'end' }, { status: 'done' }],
      ['started', { verb: 'postpone', to: { kind: 'in-1h' } }, moved],
    ] as const
    for (const [status, run, drawn] of cases) {
      const { ports, live } = await readOnce(status)
      void live.press({ kind: 'run', id: 'M3', run })
      await settled()
      expect(ports.views.at(-1)).toEqual(viewOf(drawn, true))
      expect(ports.told.map(answer => answer.outcome)).toEqual(['running'])
    }
  })

  test('the time drawn is the time sent, though the clock moves on during the run', async () => {
    const { ports, live } = await readOnce()
    let now = NOW
    ports.clock = async () => ({ now: (now += 5 * 60 * 1000), zone: TimeZone.UTC })
    void live.run('M3', { verb: 'move', to: { kind: 'in-1h' } })
    await settled()
    const view = ports.views.at(-1)
    const drawn = view?.kind === 'list' ? view.meetings[0]?.at : undefined
    const args = ports.runs[1]?.args ?? []
    expect(args[args.indexOf('--at') + 1]).toBe(new Date(drawn ?? 0).toISOString())
  })

  test('a moved meeting is drawn in its new place by time', async () => {
    const { ports, answer } = gatedPorts()
    const live = new LiveMeetings(fixedCli(CLI), ports)
    void live.refresh()
    await settled()
    const early = { ...PRINTED, id: 'M2', at: '2026-10-13T14:30:00.000Z' }
    await answer(0, ok(JSON.stringify({ meetings: [early, PRINTED] })))
    void live.run('M2', { verb: 'move', to: { kind: 'tomorrow', from: Date.parse(early.at) } })
    await settled()
    const view = ports.views.at(-1)
    expect(view?.kind === 'list' ? view.meetings.map(meeting => meeting.id) : []).toEqual(['M3', 'M2'])
  })

  test('a refusal and a timeout each draw the last list back before the reason is told', async () => {
    for (const failure of [{ ...ok(''), exitCode: 2, stderr: 'REFUSED M3 is on' }, new Error('timed out')]) {
      const { ports, answer, live } = await readOnce('started')
      let drawnAtRefusal: MeetingsView | undefined
      const tell = ports.tell
      ports.tell = async told => {
        if (told.outcome === 'refused') drawnAtRefusal = ports.views.at(-1)
        await tell(told)
      }
      void live.run('M3', { verb: 'end' })
      await settled()
      await answer(1, failure)
      expect(drawnAtRefusal).toEqual(viewOf({ status: 'started' }))
      expect(ports.told.at(-1)?.outcome).toBe('refused')
      // A run that timed out may still have worked: the list is read again.
      await answer(2, listOf({ status: 'done' }))
      expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }))
    }
  })

  test('a poll during the run does not draw the old state, and the list read after it settles the change', async () => {
    const { ports, answer, live } = await readOnce('started')
    void live.run('M3', { verb: 'end' })
    await settled()
    void live.poll()
    await settled()
    await answer(2, listOf({ status: 'started' }))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }, true))
    await answer(1, ok('ENDED M3\n'))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }, true))
    await answer(3, listOf({ status: 'done', tasks: [] }))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done', tasks: [] }))
  })

  test('a list read begun before the run ended settles nothing: it is read again', async () => {
    const { ports, answer, live } = await readOnce('started')
    void live.run('M3', { verb: 'end' })
    await settled()
    void live.poll()
    await settled()
    await answer(1, ok('ENDED M3\n'))
    await answer(2, listOf({ status: 'started' }))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }, true))
    await answer(3, listOf({ status: 'done' }))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }))
  })

  test('a list read that fails after the run passed keeps the change until the next good one', async () => {
    const { ports, answer, live } = await readOnce('started')
    void live.run('M3', { verb: 'end' })
    await settled()
    await answer(1, ok('ENDED M3\n'))
    await answer(2, new Error('timed out'))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }, true))
    void live.poll()
    await settled()
    await answer(3, listOf({ status: 'done' }))
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done' }))
  })
})

/** The publisher's index naming the meetings at `revision`, their file built at `builtAt`. */
function indexAt(revision: string, builtAt: number): PublishedIndex {
  return { at: builtAt, minor: 0, pid: 1, revisions: new Map([['meetings', revision]]), builtAt: new Map([['meetings', builtAt]]), inbox: new Map(), inboxBuiltAt: new Map() }
}

/** Ports over published files the test sets, with how often the meetings' file was read; `answers` answer the runs. */
function publishedPorts(answers: readonly (CliRun | Error)[] = [LISTED]) {
  const desk: { index: PublishedIndex | null; file: unknown; reads: number; now: number; shown: boolean } = { index: null, file: null, reads: 0, now: NOW, shown: true }
  const ports = {
    ...portsOf(answers),
    clock: async (): Promise<Clock> => ({ now: desk.now, zone: TimeZone.UTC }),
    isShown: async () => desk.shown,
    published: {
      home: { team: 'crew', dir: 'H:\\teams\\crew' },
      index: () => desk.index,
      document: async (name: string): Promise<PublishedRead> => {
        expect(name).toBe('meetings')
        desk.reads += 1
        const read = parseDocument(desk.file)
        return read.kind === 'document' ? read : { kind: 'unreadable', reason: 'no file' }
      },
    },
  }
  return { desk, ports, live: new LiveMeetings(fixedCli(CLI), ports) }
}

/** The document a publisher writes of M3 with `changes`. */
const fileOf = (changes: Readonly<Record<string, unknown>> = {}) => ({
  interface: '1.25',
  document: 'meetings',
  revision: 'r',
  problems: [],
  meetings: [{ ...PRINTED, startedAt: null, endedAt: null, ...changes }],
})

describe('LiveMeetings over the published file (T7917)', () => {
  test('draws the file with no run, reading it again only when its revision or build time moved', async () => {
    const { desk, ports, live } = publishedPorts()
    desk.index = indexAt('r1', 1)
    desk.file = fileOf()
    await live.refresh()
    await live.refresh()
    expect([desk.reads, ports.views]).toEqual([1, [viewOf()]])
    desk.index = indexAt('r1', 2)
    desk.file = fileOf({ about: 'Built again' })
    await live.refresh()
    desk.index = indexAt('r2', 2)
    desk.file = fileOf({ about: 'Moved' })
    await live.refresh()
    expect(ports.views.slice(1)).toEqual([viewOf({ about: 'Built again' }), viewOf({ about: 'Moved' })])
    expect([desk.reads, ports.runs]).toEqual([3, []])
  })

  test("a move of the index naming the meetings reads at once while the view shows; another document's reads nothing", async () => {
    const { desk, ports, live } = publishedPorts()
    desk.index = indexAt('r1', 1)
    desk.file = fileOf()
    await live.moved({ documents: ['tasks'] })
    desk.shown = false
    await live.moved({ documents: ['meetings'] })
    expect(desk.reads).toBe(0)
    desk.shown = true
    await live.moved({ documents: ['tasks', 'meetings'] })
    expect(ports.views).toEqual([viewOf()])
  })

  test('a meeting turns missed as its slot ends, though the file did not move and says it is not', async () => {
    const { desk, ports, live } = publishedPorts()
    desk.index = indexAt('r1', 1)
    desk.file = fileOf()
    desk.now = MEETING.at + 30 * 60 * 1000 - 1
    await live.refresh()
    desk.now += 1
    await live.refresh()
    expect(ports.views).toEqual([viewOf(), viewOf({ missed: true })])
    expect(desk.reads).toBe(1)
  })

  test('with no live index, or a file that cannot be read, the list run answers, and the file is tried again', async () => {
    const { desk, ports, live } = publishedPorts([listOf({ about: 'run' })])
    await live.refresh()
    desk.index = indexAt('r1', 1)
    await live.refresh()
    desk.file = { ...fileOf(), meetings: 'none' }
    await live.refresh()
    expect([ports.runs.length, desk.reads]).toEqual([3, 2])
    desk.file = fileOf({ about: 'file' })
    await live.refresh()
    expect(ports.views).toEqual([viewOf({ about: 'run' }), viewOf({ about: 'file' })])
    expect(ports.runs.length).toBe(3)
  })

  test('after a press a file built before its run ended is passed over, and one built later is drawn', async () => {
    const { desk, ports, live } = publishedPorts([ok('ENDED M3\n'), listOf({ status: 'done' })])
    desk.index = indexAt('r1', NOW - 1)
    desk.file = fileOf({ status: 'started' })
    await live.refresh()
    await live.run('M3', { verb: 'end' })
    await live.moved({ documents: ['meetings'] })
    expect(ports.views).toEqual([viewOf({ status: 'started' }), viewOf({ status: 'done' }, true), viewOf({ status: 'done' })])
    const runs = ports.runs.length
    desk.index = indexAt('r2', NOW + 1)
    desk.file = fileOf({ status: 'done', about: 'file' })
    await live.moved({ documents: ['meetings'] })
    expect(ports.views.at(-1)).toEqual(viewOf({ status: 'done', about: 'file' }))
    expect(ports.runs.length).toBe(runs)
  })
})
