// The Overview tab as rows (hooks/overview-rows.ts, T5682): the window line with each window, the picked one in
// brackets, the others presses; the cards waiting on the owner; the owner's decisions; then the leaders' calls, those
// on what the owner set first, then by category, approvals folded to one row a press opens; each call over what it
// changed, why (missing in the warning colour) and the task now; the leaders' budget holds after the listed calls;
// and the notes for a view it cannot show.
import { describe, expect, test } from 'claude-code/testing'
import type { CallRow, DecisionsRead, HoldRow, OverviewView, OverviewWindow, Snapshot } from '../types'
import { TimeZone } from '../hooks/core/read/index'
import { APPROVALS_KEY, callBlock, changeWords, holdBlock, holdWords, leadOrder, overviewBlocks, windowWords, type OverviewPicks } from '../hooks/overview-rows'
import type { Block, Row } from '../hooks/rows'
import type { Clock } from '../hooks/zone'
import { HOUR, NOW } from './fixtures'

const DAY = 24 * HOUR
const textOf = (row: Row): string => row.spans.map(span => span.text).join('')
/** Each block as its key and its rows' words. */
const words = (blocks: Block[]): [string, string[]][] => blocks.map(block => [block.key, block.rows.map(textOf)])
/** Tue 10-13 14:00 UTC, the team's clock in UTC. */
const CLOCK: Clock = { now: NOW, zone: TimeZone.UTC }
const NO_CARDS: Pick<Snapshot, 'ownerCards'> = { ownerCards: {} }
/** The window picked, no fold opened. */
const pick = (window: OverviewWindow): OverviewPicks => ({ window, toggled: [] })

function call(task: string, extra: Partial<CallRow> = {}): CallRow {
  return {
    task,
    title: `About ${task}`,
    at: NOW - HOUR,
    by: 'teamrig',
    kind: 'lead',
    category: 'priority',
    changes: [{ field: 'priority', from: 'p2', to: 'p1' }],
    why: 'blocks the release',
    ownerSet: false,
    outcome: 'open',
    ...extra,
  }
}

function decisions(calls: readonly CallRow[], extra: Partial<DecisionsRead> = {}): DecisionsRead {
  return { since: NOW - 7 * DAY, until: NOW, meetingEnded: NOW - 4 * HOUR, calls, holds: [], ...extra }
}

/** A leader's cut on `session` an hour ago, ending at 18:00. */
function hold(session: string, extra: Partial<HoldRow> = {}): HoldRow {
  return { session, group: false, kind: 'cut', at: NOW - HOUR, by: 'teamrig', endsAt: NOW + 4 * HOUR, partPct: null, stopPct: null, why: 'over its pace', ...extra }
}

function read(calls: readonly CallRow[], extra: Partial<Extract<OverviewView, { kind: 'overview' }>> = {}): Extract<OverviewView, { kind: 'overview' }> {
  return { kind: 'overview', decisions: decisions(calls), problems: [], isLastRead: false, ...extra }
}

describe('overviewBlocks', () => {
  test('draws the window line, the cards waiting, the owner decisions and the leaders calls, each call over what, why and now', () => {
    const own = call('T1', { by: 'owner', kind: 'owner', category: 'decision', changes: [], why: 'go ahead', outcome: 'in-progress' })
    expect(words(overviewBlocks(read([own, call('T2')]), pick('meeting'), NO_CARDS, CLOCK))).toEqual([
      ['overview:window', ['since the last meeting, 10:00 UTC  [since meeting]  24 h  7 d']],
      ['overview:waiting', ['Waiting on you · 0']],
      ['overview:own', ['Your decisions · 1']],
      ['overview:call:T1:' + String(NOW - HOUR) + ':owner', ['  ✓ owner  13:00 UTC  T1  About T1', '    decision · now in progress', '    why: "go ahead"']],
      ['overview:lead', ["Leads' calls · 1  priority 1"]],
      ['overview:call:T2:' + String(NOW - HOUR) + ':teamrig', ['  ⇅ teamrig  13:00 UTC  T2  About T2', '    priority p2 → p1 · now open', '    why: "blocks the release"']],
    ])
  })

  test('lists only the calls in the window picked', () => {
    const calls = [call('T1', { at: NOW - 3 * DAY }), call('T2', { at: NOW - 10 * HOUR }), call('T3', { at: NOW - 2 * HOUR })]
    const tasksIn = (window: 'meeting' | 'day' | 'week'): string[] =>
      overviewBlocks(read(calls), pick(window), NO_CARDS, CLOCK).flatMap(block => (block.key.startsWith('overview:call:') ? [block.key.split(':')[2] ?? ''] : []))
    expect(tasksIn('meeting')).toEqual(['T3'])
    expect(tasksIn('day')).toEqual(['T2', 'T3'])
    expect(tasksIn('week')).toEqual(['T1', 'T2', 'T3'])
  })

  test('brackets the window picked in the accent colour, and draws each other as a press that picks it', () => {
    const [line] = overviewBlocks(read([]), pick('day'), NO_CARDS, CLOCK)
    const spans = line?.rows[0]?.spans ?? []
    expect(spans.find(span => span.text === '[24 h]')).toEqual({ text: '[24 h]', color: 'accent', bold: true })
    expect(spans.find(span => span.text === 'since meeting')).toEqual({ text: 'since meeting', overview: { kind: 'window', window: 'meeting' } })
    expect(spans.find(span => span.text === '7 d')).toEqual({ text: '7 d', overview: { kind: 'window', window: 'week' } })
  })

  test('lists the cards waiting on the owner with their session, each id a press to its task', () => {
    const snap: Pick<Snapshot, 'ownerCards'> = {
      ownerCards: { api: { due: [{ id: 'T7', title: 'Pick a plan' }], later: [{ id: 'T8', title: 'Later one', until: 'Mon 10-19' }] }, ui: { due: [{ id: 'T9', title: 'Name it' }], later: [] } },
    }
    const waiting = overviewBlocks(read([]), pick('meeting'), snap, CLOCK)[1]
    expect(waiting?.rows.map(textOf)).toEqual(['Waiting on you · 2', '  ? T7  Pick a plan · api', '  ? T9  Name it · ui'])
    expect(waiting?.rows[1]?.spans.find(span => span.text === 'T7')?.task).toBe('T7')
  })

  test('draws a WARN line for each problem and for decisions shown as last read, under the window line', () => {
    const blocks = overviewBlocks(read([], { problems: ['a call could not be read'], isLastRead: true }), pick('meeting'), NO_CARDS, CLOCK)
    expect(words(blocks).slice(1, 3)).toEqual([
      ['overview:problem:0', ['WARN a call could not be read']],
      ['overview:last-read', ['WARN the decisions show as last read.']],
    ])
  })

  test('says why it shows no calls while reading, with no team, or when the read failed', () => {
    expect(words(overviewBlocks({ kind: 'reading' }, pick('meeting'), NO_CARDS, CLOCK))).toEqual([['overview:note', ['Reading the decisions…']]])
    expect(words(overviewBlocks({ kind: 'no-team' }, pick('meeting'), NO_CARDS, CLOCK))).toEqual([
      ['overview:note', ["No team found: the Overview tab lists the owner's decisions and the leaders' calls of the session's team."]],
    ])
    const [failed] = overviewBlocks({ kind: 'failed', reason: 'teamrig is not on the PATH.' }, pick('meeting'), NO_CARDS, CLOCK)
    expect(failed?.rows[0]?.spans).toEqual([{ text: 'The decisions could not be read: teamrig is not on the PATH.', color: 'warning' }])
  })

  const approvalCalls = [call('T1', { category: 'approval', changes: [] }), call('T2', { category: 'approval', changes: [] }), call('T3', { ownerSet: true }), call('T4', { category: 'budget' })]
  const callTasks = (blocks: Block[]): string[] => blocks.filter(block => block.key.startsWith('overview:call:')).map(block => block.key.split(':')[2] ?? '')

  test("counts the leaders' approvals in the heading's breakdown, folded to one closed row a press opens", () => {
    const blocks = overviewBlocks(read(approvalCalls), pick('meeting'), NO_CARDS, CLOCK)
    const lead = blocks.find(block => block.key === 'overview:lead')
    expect(lead?.rows.map(textOf)).toEqual(["Leads' calls · 4  on what you set 1 · budget 1 · approvals 2"])
    expect(callTasks(blocks)).toEqual(['T3', 'T4'])
    const fold = blocks[blocks.length - 1]
    expect(fold?.folds).toBe(APPROVALS_KEY)
    expect(fold?.rows.map(textOf)).toEqual(['  ▸ approvals 2'])
  })

  test('lists the approvals under their row once a press opened it, served order kept', () => {
    const blocks = overviewBlocks(read(approvalCalls), { window: 'meeting', toggled: [APPROVALS_KEY] }, NO_CARDS, CLOCK)
    expect(callTasks(blocks)).toEqual(['T3', 'T4', 'T1', 'T2'])
    expect(blocks.find(block => block.key === APPROVALS_KEY)?.rows.map(textOf)).toEqual(['  ▾ approvals 2'])
  })

  test("lists the holds in the window after the listed calls, before the approvals' row, counted in the heading", () => {
    const holds = [hold('tr-old', { at: NOW - 2 * DAY }), hold('tr-ui')]
    const blocks = overviewBlocks(read(approvalCalls, { decisions: decisions(approvalCalls, { holds }) }), pick('meeting'), NO_CARDS, CLOCK)
    expect(blocks.find(block => block.key === 'overview:lead')?.rows.map(textOf)).toEqual(["Leads' calls · 5  on what you set 1 · budget 1 · holds 1 · approvals 2"])
    expect(blocks.slice(-3).map(block => block.key)).toEqual([
      'overview:call:T4:' + String(NOW - HOUR) + ':teamrig',
      'overview:hold:tr-ui:' + String(NOW - HOUR) + ':teamrig',
      APPROVALS_KEY,
    ])
  })

  test('draws no approvals row with no approval in the window', () => {
    const blocks = overviewBlocks(read([call('T3')]), { window: 'meeting', toggled: [APPROVALS_KEY] }, NO_CARDS, CLOCK)
    expect(blocks.some(block => block.key === APPROVALS_KEY)).toBe(false)
  })
})

describe('leadOrder', () => {
  test('puts the calls on what the owner set first, then priority, dates, budget, scope, order and decision, served order kept in each', () => {
    const calls = [
      call('T1', { category: 'scope' }),
      call('T2', { category: 'decision' }),
      call('T3', { category: 'priority' }),
      call('T4', { category: 'budget', ownerSet: true }),
      call('T5', { category: 'dates' }),
      call('T6', { category: 'priority' }),
      call('T7', { category: 'order' }),
      call('T8', { category: 'approval' }),
      call('T9', { kind: 'owner', category: 'priority' }),
      call('T10', { category: 'budget' }),
    ]
    const { listed, approvals } = leadOrder(calls)
    expect(listed.map(each => each.task)).toEqual(['T4', 'T3', 'T6', 'T5', 'T10', 'T1', 'T7', 'T2'])
    expect(approvals.map(each => each.task)).toEqual(['T8'])
  })
})

describe('callBlock', () => {
  test("marks a leader's call on what the owner set with `!` in the error colour, whatever its category", () => {
    const head = callBlock(call('T1', { category: 'dates', ownerSet: true }), CLOCK).rows[0]
    expect(head?.spans[0]).toEqual({ text: '  ! ', color: 'error' })
  })

  test("draws each category's glyph in its tone", () => {
    const glyphOf = (category: CallRow['category']) => callBlock(call('T1', { category }), CLOCK).rows[0]?.spans[0]
    expect(glyphOf('priority')).toEqual({ text: '  ⇅ ', color: 'accent' })
    expect(glyphOf('dates')).toEqual({ text: '  ⏱ ', color: 'suggestion' })
    expect(glyphOf('budget')).toEqual({ text: '  $ ', color: 'warning' })
    expect(glyphOf('scope')).toEqual({ text: '  ⤳ ', color: 'subtle' })
    expect(glyphOf('order')).toEqual({ text: '  ✓ ', color: 'success' })
  })

  test('says `why: none given` in the warning colour for a call with no note', () => {
    const why = callBlock(call('T1', { why: null }), CLOCK).rows[2]
    expect(why?.spans[1]).toEqual({ text: 'why: none given', color: 'warning' })
  })

  test('says a task the register no longer holds is gone, and leaves out its outcome', () => {
    const rows = callBlock(call('T1', { title: null, outcome: null }), CLOCK).rows.map(textOf)
    expect(rows.slice(0, 2)).toEqual(['  ⇅ teamrig  13:00 UTC  T1  no longer in the register', '    priority p2 → p1'])
  })

  test('makes the task id a press to its page, and dates a call on another day with its weekday', () => {
    const head = callBlock(call('T1', { at: NOW - DAY }), CLOCK).rows[0]
    expect(head?.spans.find(span => span.text === 'T1')?.task).toBe('T1')
    expect(textOf(head ?? { key: '', spans: [] })).toBe('  ⇅ teamrig  Mon 10-12 14:00 UTC  T1  About T1')
  })

  test('joins several changes with commas', () => {
    const changes = [{ field: 'due', from: '2026-10-14', to: '2026-10-20' }, { field: 'after', from: null, to: 'T3' }]
    expect(textOf(callBlock(call('T1', { category: 'dates', changes }), CLOCK).rows[1] ?? { key: '', spans: [] })).toBe('    due 2026-10-14 → 2026-10-20, after none → T3 · now open')
  })
})

describe('holdBlock', () => {
  test('draws who gave it, when and the session, over what it does until when and why, `$` in the warning tone', () => {
    const block = holdBlock(hold('tr-ui'), CLOCK)
    expect(block.rows.map(textOf)).toEqual(['  $ teamrig  13:00 UTC  tr-ui', '    budget cut until 18:00 UTC', '    why: "over its pace"'])
    expect(block.rows[0]?.spans[0]).toEqual({ text: '  $ ', color: 'warning' })
  })

  test("names a group lift by its sub-lead's group, and says `why: none given` in the warning colour with no reason", () => {
    const block = holdBlock(hold('tr-ui-model', { group: true, kind: 'lift', partPct: 40, stopPct: 92.5, why: null }), CLOCK)
    expect(block.rows.map(textOf)).toEqual([
      "  $ teamrig  13:00 UTC  tr-ui-model's group",
      "    budget lift to 40% of its parent's daily budget, stopping at 93% of the week, until 18:00 UTC",
      '    why: none given',
    ])
    expect(block.rows[2]?.spans[1]).toEqual({ text: 'why: none given', color: 'warning' })
  })
})

describe('holdWords', () => {
  test('says a stop, and dates an end on another day with its weekday', () => {
    expect(holdWords(hold('tr-ui', { kind: 'stop', endsAt: NOW + DAY }), CLOCK)).toBe('budget stop until Wed 10-14 14:00 UTC')
  })
})

describe('changeWords', () => {
  test('draws a side with no value as none', () => {
    expect(changeWords({ field: 'budget', from: '5', to: null })).toBe('budget 5 → none')
  })
})

describe('windowWords', () => {
  test('says from when each window shows, and with no meeting yet the whole window served', () => {
    const view = read([])
    expect(windowWords('meeting', view, CLOCK)).toBe('since the last meeting, 10:00 UTC')
    expect(windowWords('meeting', { ...view, decisions: decisions([], { meetingEnded: null }) }, CLOCK)).toBe('since Tue 10-06 14:00 UTC, no meeting yet')
    expect(windowWords('day', view, CLOCK)).toBe('the last 24 h, since Mon 10-12 14:00 UTC')
    expect(windowWords('week', view, CLOCK)).toBe('the last 7 days, since Tue 10-06 14:00 UTC')
  })
})
