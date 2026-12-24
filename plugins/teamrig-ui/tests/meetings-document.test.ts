// The published `meetings` document read into the view's rows (hooks/meetings-document.ts, T7917): a row with a field the
// pane cannot read is counted, a served brief is resolved or marked cut, and `missed` is worked out from the clock.
import { describe, expect, test } from 'claude-code/testing'
import { briefOf, meetingsOf, withMissed } from '../hooks/meetings-document'
import { parseDocument, type ReadDocument } from '../hooks/read-document'

const HOME = { team: 'crew', dir: 'H:\\teams\\crew' }
const SERVED = { id: 'M1', at: '2026-10-13T15:00:00.000Z', atText: 'Tue 10-13 17:00', minutes: 30, session: 'api', with: [], tasks: ['T1'], about: 'Cache', brief: null, status: 'scheduled', missed: true }
const MEETING = { ...SERVED, at: Date.parse(SERVED.at), status: 'scheduled', missed: false } as const

function documentOf(meetings: unknown): ReadDocument {
  const read = parseDocument({ interface: '1.25', document: 'meetings', revision: 'r1', problems: [], meetings })
  if (read.kind !== 'document') throw new Error('no document')
  return read.document
}

describe('meetingsOf', () => {
  test('reads each row, counting one of a status or field it does not know; no list is unreadable', () => {
    const served = [SERVED, { ...SERVED, id: 'M2', status: 'paused' }, { ...SERVED, id: 'M3', at: 'soon' }]
    expect(meetingsOf(documentOf(served), HOME)).toEqual({ kind: 'read', value: { meetings: [MEETING], unreadable: 2 }, problems: [] })
    expect(meetingsOf(documentOf('none'), HOME).kind).toBe('unreadable')
  })
})

describe('briefOf', () => {
  test("a name from the team's folder is its path there, a relative path stays as typed, a bare name opens nothing", () => {
    expect(briefOf('crew/notes/M1.md', HOME)).toEqual({ brief: 'H:/teams/crew/notes/M1.md' })
    expect(briefOf('notes/M1.md', HOME)).toEqual({ brief: 'notes/M1.md' })
    expect(briefOf('M1.md', HOME)).toEqual({ brief: 'M1.md', isBriefCut: true })
    expect(briefOf(null, HOME)).toEqual({ brief: null })
  })
})

describe('withMissed', () => {
  test('marks a scheduled meeting once its slot is over, and no other status', () => {
    const end = MEETING.at + 30 * 60 * 1000
    expect(withMissed([MEETING], end - 1)[0]?.missed).toBe(false)
    expect(withMissed([MEETING], end)[0]?.missed).toBe(true)
    expect(withMissed([{ ...MEETING, status: 'started' }], end)[0]?.missed).toBe(false)
  })
})
