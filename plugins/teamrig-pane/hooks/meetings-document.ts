// The Meetings view's list from the `meetings` document the team's publisher writes (published-documents.ts, T7917):
// the rows `teamrig meeting list --all --json` prints, read field by field, those with a field the pane cannot read
// counted. Two fields are not taken as served. `missed` moves with the clock while no file changes, so it is worked out
// at each draw (withMissed). A brief is served by a name, not always a path: one inside the team's folder as
// `<team>/<path below it>`, resolved here, one elsewhere on the disk by its last part alone, which opens nothing. A brief
// typed as a bare file name reads the same as that last part, so it opens nothing either. Pure.
import type { Meeting, MeetingStatus } from '../types'
import { BY_ID, isList, listOf, type BodyRead, type Fields } from './document-fields'
import type { ReadDocument } from './read-document'
import { slashed } from './source'

const STATUSES: Readonly<Record<MeetingStatus, true>> = { scheduled: true, started: true, done: true, dropped: true }
const MINUTE_MS = 60 * 1000

/** The team whose document it is: the name its files are served under, and its folder. */
export type TeamHome = { readonly team: string; readonly dir: string }

/** The meetings a document or a list run holds, and how many of its rows the pane could not read. */
export type MeetingRows = { readonly meetings: readonly Meeting[]; readonly unreadable: number }

/** A served brief as the card draws it: the path it opens, or, marked cut, a name that opens nothing. */
export function briefOf(served: string | null, home: TeamHome): Pick<Meeting, 'brief' | 'isBriefCut'> {
  if (served === null) return { brief: null }
  const [first, ...below] = slashed(served).split('/')
  if (below.length === 0) return { brief: served, isBriefCut: true }
  return { brief: first === home.team ? [slashed(home.dir), ...below].join('/') : served }
}

function meetingOf(row: Fields, home: TeamHome): Meeting {
  return {
    id: row.text('id'),
    at: row.moment('at'),
    atText: row.text('atText'),
    minutes: row.number('minutes'),
    session: row.text('session'),
    with: row.texts('with'),
    tasks: row.texts('tasks'),
    about: row.text('about'),
    ...briefOf(row.textOrNull('brief'), home),
    status: row.oneOf('status', STATUSES, 'scheduled'),
    missed: false,
    startedAt: row.momentOrNull('startedAt'),
    endedAt: row.momentOrNull('endedAt'),
  }
}

/** The meetings `document` serves, in its order, none marked missed yet; unreadable with no meeting list. */
export function meetingsOf(document: ReadDocument, home: TeamHome): BodyRead<MeetingRows> {
  const served = document.fields['meetings']
  if (!isList(served)) return { kind: 'unreadable', reason: "teamrig's meetings document holds no meeting list: update teamrig" }
  const { values, left } = listOf(served, 'meeting', (row: Fields) => meetingOf(row, home), BY_ID)
  return { kind: 'read', value: { meetings: values, unreadable: left.length }, problems: [] }
}

/** `meetings` with those missed at `now` marked: scheduled, their slot over with no start. */
export function withMissed(meetings: readonly Meeting[], now: number): Meeting[] {
  return meetings.map(meeting => ({ ...meeting, missed: meeting.status === 'scheduled' && meeting.at + meeting.minutes * MINUTE_MS <= now }))
}
