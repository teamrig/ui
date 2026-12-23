// The Overview view's calls from teamrig's `decisions` document (T5682, interface 1.20): the owner's orders, decisions,
// approvals and edits, and the leaders' approvals and changes to tasks they do not own, each read field by field into
// the row the view draws (types/index.d.ts CallRow); from interface 1.21 also the leaders' budget holds on sessions
// (HoldRow), none from a teamrig before it. teamrig serves them oldest first, in the window from the owner's
// last meeting's end or a week back, the earlier; the rows keep that order, and the view narrows the window itself
// (since the meeting, the last day) from `meetingEnded`, since what it keeps moves with the clock. A task's title is
// served as marked text; a row keeps the words. A call with a field the pane cannot read, a category or outcome a later
// minor added among them, is left out and told in one line rather than drawn wrong. Pure.
import type { CallCategory, CallChange, CallKind, CallRow, DecisionsRead, HoldKind, HoldRow } from '../types'
import { Fields, isList, leftOutLine, listOf, type BodyRead } from './document-fields'
import type { ReadDocument } from './read-document'
import { TASK_STATUSES } from './task-words'

const KINDS: Readonly<Record<CallKind, true>> = { owner: true, lead: true }

const CATEGORIES: Readonly<Record<CallCategory, true>> = {
  order: true,
  decision: true,
  approval: true,
  priority: true,
  dates: true,
  scope: true,
  budget: true,
}

function changeOf(change: Fields): CallChange {
  return { field: change.text('field'), from: change.textOrNull('from'), to: change.textOrNull('to') }
}

/** The row of one served call; its fields noted on `call` when they cannot be read. */
function rowOf(call: Fields): CallRow {
  return {
    task: call.text('task'),
    title: call.partOrNull('title')?.text('text') ?? null,
    at: call.moment('at'),
    by: call.text('by'),
    kind: call.oneOf('kind', KINDS, 'lead'),
    category: call.oneOf('category', CATEGORIES, 'order'),
    changes: call.parts('changes').map(changeOf),
    why: call.textOrNull('why'),
    ownerSet: call.flag('ownerSet'),
    outcome: call.oneOfOrNull('outcome', TASK_STATUSES),
  }
}

/** The window and calls `document` serves, in its order, with the calls left out told in one line; unreadable with no call list or window. */
export function decisionsOf(document: ReadDocument): BodyRead<DecisionsRead> {
  const served = document.fields['calls']
  if (!isList(served)) return { kind: 'unreadable', reason: "teamrig's decisions document holds no call list: update teamrig" }
  const window = new Fields(document.fields)
  const since = window.moment('since')
  const until = window.moment('until')
  const meetingEnded = window.momentOrNull('meetingEnded')
  const [bad] = window.bad
  if (bad !== undefined) return { kind: 'unreadable', reason: `teamrig's decisions document holds no window the pane can read (${bad}): update teamrig` }
  const { values, left } = listOf(served, 'call', rowOf, { key: 'task', name: row => row.task })
  const holds = holdsOf(document.fields['holds'])
  return {
    kind: 'read',
    value: { since, until, meetingEnded, calls: values, holds: holds.values },
    problems: [...(left.length === 0 ? [] : [leftOutLine('call', left)]), ...holds.problems],
  }
}

const HOLD_KINDS: Readonly<Record<HoldKind, true>> = { cut: true, stop: true, lift: true }

/** The row of one served hold; its fields noted on `hold` when they cannot be read. */
function holdOf(hold: Fields): HoldRow {
  return {
    session: hold.text('session'),
    group: hold.flag('group'),
    kind: hold.oneOf('kind', HOLD_KINDS, 'cut'),
    at: hold.moment('at'),
    by: hold.text('by'),
    endsAt: hold.moment('endsAt'),
    partPct: hold.numberOrNull('partPct'),
    stopPct: hold.numberOrNull('stopPct'),
    why: hold.textOrNull('why'),
  }
}

/**
 * The holds `served` lists (interface 1.21), in its order: none when left out, as a teamrig before 1.21 serves it; a
 * hold the pane cannot read is left out and told in one line, and a field that is no list in one line too, the calls
 * still drawn.
 */
function holdsOf(served: unknown): { readonly values: readonly HoldRow[]; readonly problems: readonly string[] } {
  if (served === undefined || served === null) return { values: [], problems: [] }
  if (!isList(served)) return { values: [], problems: ["teamrig's decisions document serves holds that are no list: update teamrig"] }
  const { values, left } = listOf(served, 'hold', holdOf, { key: 'session', name: row => row.session })
  return { values, problems: left.length === 0 ? [] : [leftOutLine('hold', left)] }
}
