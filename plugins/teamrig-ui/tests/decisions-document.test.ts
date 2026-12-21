// The Overview view's calls from teamrig's `decisions` document (hooks/decisions-document.ts): a served call reads
// into the row the view draws, its title from the marked text, a gone task's title and outcome as null; the window
// and the last meeting's end read as ms; the served order is kept; a call with a field the pane cannot read, or a
// category or outcome it does not know, is left out and told in one line; a document with no call list or no window
// it can read is unreadable (T5682). The leaders' budget holds (interface 1.21) read the same way, none when not
// served, a list that is none told in one line.
import { describe, expect, test } from 'claude-code/testing'
import { decisionsOf } from '../hooks/decisions-document'
import { parseDocument, type JsonRecord, type ReadDocument } from '../hooks/read-document'
import { CONTROL_SHOWN } from '../hooks/shown-text'

const SINCE = '2026-03-01T09:00:00.000Z'
const UNTIL = '2026-03-08T09:00:00.000Z'
const ENDED = '2026-03-07T10:00:00.000Z'
const AT = '2026-03-07T12:00:00.000Z'

/** A call as interface 1.20 serves it (teamrig src/interface/decisions.ts ServedCall), every field named. */
function call(over: JsonRecord = {}): JsonRecord {
  return {
    task: 'T12',
    title: { text: 'Ship the pane', source: 'team' },
    at: AT,
    by: 'teamrig',
    kind: 'lead',
    category: 'priority',
    changes: [{ field: 'priority', from: 'p2', to: 'p1' }],
    why: 'the owner asked for it this week',
    ownerSet: true,
    outcome: 'in-progress',
    ...over,
  }
}

/** A hold as interface 1.21 serves it (teamrig src/interface/decisions.ts ServedHold): a cut, every field named. */
function hold(over: JsonRecord = {}): JsonRecord {
  return { session: 'tr-ui', group: false, kind: 'cut', at: AT, by: 'teamrig', endsAt: '2026-03-08T02:00:00.000Z', partPct: null, stopPct: null, why: 'over its pace', ...over }
}

/** A `decisions` document holding `over` in place of the fields it names. */
function documentOf(over: JsonRecord = {}): ReadDocument {
  const read = parseDocument({
    interface: '1.21',
    document: 'decisions',
    revision: 'r1',
    problems: [],
    since: SINCE,
    until: UNTIL,
    meetingEnded: ENDED,
    calls: [call()],
    holds: [],
    ...over,
  })
  if (read.kind !== 'document') throw new Error(`no document: ${read.kind}`)
  return read.document
}

describe('decisionsOf', () => {
  test('reads the window and each call into the row the view draws', () => {
    expect(decisionsOf(documentOf())).toEqual({
      kind: 'read',
      value: {
        since: Date.UTC(2026, 2, 1, 9),
        until: Date.UTC(2026, 2, 8, 9),
        meetingEnded: Date.UTC(2026, 2, 7, 10),
        calls: [
          {
            task: 'T12',
            title: 'Ship the pane',
            at: Date.UTC(2026, 2, 7, 12),
            by: 'teamrig',
            kind: 'lead',
            category: 'priority',
            changes: [{ field: 'priority', from: 'p2', to: 'p1' }],
            why: 'the owner asked for it this week',
            ownerSet: true,
            outcome: 'in-progress',
          },
        ],
        holds: [],
      },
      problems: [],
    })
  })

  test("reads each leader's budget hold into its row, a cut's part and stop as null", () => {
    const read = decisionsOf(documentOf({ holds: [hold(), hold({ session: 'tr-ui-model', group: true, kind: 'lift', partPct: 40, stopPct: 90, why: null })] }))
    expect(read.kind === 'read' ? read.value.holds : null).toEqual([
      { session: 'tr-ui', group: false, kind: 'cut', at: Date.UTC(2026, 2, 7, 12), by: 'teamrig', endsAt: Date.UTC(2026, 2, 8, 2), partPct: null, stopPct: null, why: 'over its pace' },
      { session: 'tr-ui-model', group: true, kind: 'lift', at: Date.UTC(2026, 2, 7, 12), by: 'teamrig', endsAt: Date.UTC(2026, 2, 8, 2), partPct: 40, stopPct: 90, why: null },
    ])
  })

  test('reads no holds from a teamrig before interface 1.21, which serves none', () => {
    const read = decisionsOf(documentOf({ interface: '1.20', holds: undefined }))
    expect(read.kind === 'read' ? [read.value.holds, read.problems] : null).toEqual([[], []])
  })

  test('tells holds that are no list in one line, the calls still read', () => {
    const read = decisionsOf(documentOf({ holds: 'none' }))
    expect(read.kind === 'read' ? [read.value.calls.length, read.value.holds, read.problems] : null).toEqual([
      1,
      [],
      ["teamrig's decisions document serves holds that are no list: update teamrig"],
    ])
  })

  test('leaves out a hold it cannot read, or of a kind it does not know, and tells them in one line', () => {
    const read = decisionsOf(documentOf({ holds: [hold({ session: 'a', endsAt: 'later' }), hold({ session: 'b', kind: 'pause' }), hold()] }))
    expect(read.kind === 'read' ? read.value.holds.map(row => row.session) : null).toEqual(['tr-ui'])
    expect(read.kind === 'read' ? read.problems : null).toEqual(['teamrig served 2 holds the pane cannot read, a (endsAt), b (kind "pause"): update teamrig-ui'])
  })

  test('reads no meeting yet as a null end', () => {
    const read = decisionsOf(documentOf({ meetingEnded: null }))
    expect(read.kind === 'read' ? read.value.meetingEnded : 'none').toBeNull()
  })

  test("reads an owner's order with no changes, no note, and a task the register no longer holds", () => {
    const read = decisionsOf(documentOf({ calls: [call({ kind: 'owner', category: 'order', changes: [], why: null, ownerSet: false, title: null, outcome: null })] }))
    const [row] = read.kind === 'read' ? read.value.calls : []
    expect([row?.kind, row?.category, row?.changes, row?.why, row?.title, row?.outcome]).toEqual(['owner', 'order', [], null, null, null])
  })

  test('reads a change from or to nothing as null', () => {
    const read = decisionsOf(documentOf({ calls: [call({ category: 'dates', changes: [{ field: 'due', from: null, to: '2026-03-09' }] })] }))
    expect(read.kind === 'read' ? read.value.calls[0]?.changes : null).toEqual([{ field: 'due', from: null, to: '2026-03-09' }])
  })

  test('keeps the served order, oldest first', () => {
    const calls = [call({ task: 'T1', at: '2026-03-02T09:00:00.000Z' }), call({ task: 'T2', at: '2026-03-03T09:00:00.000Z' })]
    const read = decisionsOf(documentOf({ calls }))
    expect(read.kind === 'read' ? read.value.calls.map(row => row.task) : null).toEqual(['T1', 'T2'])
  })

  test('draws the words cleaned of control characters', () => {
    const read = decisionsOf(documentOf({ calls: [call({ title: { text: 'a\u0007b', source: 'outside' }, why: 'c\u001bd' })] }))
    const [row] = read.kind === 'read' ? read.value.calls : []
    expect([row?.title, row?.why]).toEqual([`a${CONTROL_SHOWN}b`, `c${CONTROL_SHOWN}d`])
  })

  test('leaves out a call it cannot read, or of a category or outcome it does not know, and tells them in one line', () => {
    const calls = [call({ task: 'T1', at: 'soon' }), call({ task: 'T2', category: 'staffing' }), call({ task: 'T3', outcome: 'parked' }), call()]
    const read = decisionsOf(documentOf({ calls }))
    expect(read.kind === 'read' ? read.value.calls.map(row => row.task) : null).toEqual(['T12'])
    expect(read.kind === 'read' ? read.problems : null).toEqual([
      'teamrig served 3 calls the pane cannot read, T1 (at), T2 (category "staffing"), T3 (outcome "parked"): update teamrig-ui',
    ])
  })

  test('names a call with no task by what it is', () => {
    const read = decisionsOf(documentOf({ calls: [call({ task: null }), 7, call({ changes: [{ field: 'priority', from: 1 }] })] }))
    expect(read.kind === 'read' ? read.problems : null).toEqual([
      'teamrig served 3 calls the pane cannot read, a call (task), an entry that is no call, T12 (changes[0].from): update teamrig-ui',
    ])
  })

  test('reads no calls as no rows', () => {
    const read = decisionsOf(documentOf({ calls: [] }))
    expect(read.kind === 'read' ? [read.value.calls, read.problems] : null).toEqual([[], []])
  })

  test('a document with no call list is unreadable', () => {
    expect(decisionsOf(documentOf({ calls: 'none' })).kind).toBe('unreadable')
  })

  test('a document with no window it can read is unreadable, naming the field', () => {
    expect(decisionsOf(documentOf({ since: 'a week ago' }))).toEqual({
      kind: 'unreadable',
      reason: "teamrig's decisions document holds no window the pane can read (since): update teamrig",
    })
  })
})
