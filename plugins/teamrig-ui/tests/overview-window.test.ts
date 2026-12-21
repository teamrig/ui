// The Overview tab's window (hooks/overview-window.ts): since the last meeting by default, the whole served window
// with no meeting yet, the last 24 h and 7 d from now; the calls and holds in it keep the served order (T5682).
import { describe, expect, test } from 'claude-code/testing'
import type { CallRow, DecisionsRead, HoldRow } from '../types'
import { DEFAULT_WINDOW, callsIn, holdsIn, windowStart } from '../hooks/overview-window'

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 2, 8, 9)

function call(task: string, at: number): CallRow {
  return { task, title: null, at, by: 'lead', kind: 'lead', category: 'priority', changes: [], why: null, ownerSet: false, outcome: null }
}

function decisions(meetingEnded: number | null): DecisionsRead {
  return {
    since: NOW - 7 * 24 * HOUR,
    until: NOW,
    meetingEnded,
    calls: [call('T1', NOW - 6 * 24 * HOUR), call('T2', NOW - 30 * HOUR), call('T3', NOW - 5 * HOUR), call('T4', NOW - HOUR)],
    holds: [hold('s1', NOW - 30 * HOUR), hold('s2', NOW - 5 * HOUR)],
  }
}

function hold(session: string, at: number): HoldRow {
  return { session, group: false, kind: 'cut', at, by: 'lead', endsAt: NOW + HOUR, partPct: null, stopPct: null, why: null }
}

describe('windowStart', () => {
  test('opens at the last meeting, the served start with none, or 24 h or 7 d back', () => {
    expect(DEFAULT_WINDOW).toBe('meeting')
    expect(windowStart('meeting', decisions(NOW - 2 * HOUR), NOW)).toBe(NOW - 2 * HOUR)
    expect(windowStart('meeting', decisions(null), NOW)).toBe(NOW - 7 * 24 * HOUR)
    expect(windowStart('day', decisions(null), NOW)).toBe(NOW - 24 * HOUR)
    expect(windowStart('week', decisions(null), NOW)).toBe(NOW - 7 * 24 * HOUR)
  })
})

describe('callsIn', () => {
  test('keeps the calls written in the window, in the served order, one at its start too', () => {
    const tasks = (rows: readonly CallRow[]) => rows.map(row => row.task)
    expect(tasks(callsIn('meeting', decisions(NOW - 5 * HOUR), NOW))).toEqual(['T3', 'T4'])
    expect(tasks(callsIn('meeting', decisions(null), NOW))).toEqual(['T1', 'T2', 'T3', 'T4'])
    expect(tasks(callsIn('day', decisions(null), NOW))).toEqual(['T3', 'T4'])
    expect(tasks(callsIn('week', decisions(null), NOW))).toEqual(['T1', 'T2', 'T3', 'T4'])
  })
})

describe('holdsIn', () => {
  test('keeps the holds given in the window, in the served order, one at its start too', () => {
    const sessions = (rows: readonly HoldRow[]) => rows.map(row => row.session)
    expect(sessions(holdsIn('meeting', decisions(NOW - 5 * HOUR), NOW))).toEqual(['s2'])
    expect(sessions(holdsIn('day', decisions(null), NOW))).toEqual(['s2'])
    expect(sessions(holdsIn('week', decisions(null), NOW))).toEqual(['s1', 's2'])
  })
})
