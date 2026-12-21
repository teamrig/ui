// The Overview tab as blocks of rows (rows.ts, T5682): what the owner decided and what the leaders called, read from
// teamrig's `decisions` document (overview-source.ts) and cut to the window picked (overview-window.ts). On top the
// window line: which window shows and from when, then each window, the picked one in brackets, a press on another
// picking it. Then the cards waiting on the owner now (the snapshot's, as the Teams button counts them), the owner's
// own decisions, and the leaders' calls: first those on what the owner set (`!`), then priority, dates, budget and
// scope, each with its glyph, served order kept inside each; the leaders' approvals, many and routine, folded to one
// row a press opens to the list. Every call says who, when, the task, what changed from → to, why (`why: none given` in the warning colour when the call gave none, so a
// missing why is seen) and what the task is now. The leaders' budget holds on sessions (`teamrig budget cut`, `cut
// --stop`, `lift`) follow the listed calls, before the approvals' row, marked `$` like a budget call: who gave it,
// when, the session (or a sub-lead's group), what it does until when, and why. Pure.
import type { CallCategory, CallChange, CallRow, HoldRow, OverviewView, OverviewWindow, Snapshot, TaskStatus } from '../types'
import { FOLDED_MARK, OPEN_MARK, SEPARATOR, single, type Block, type Row, type Span } from './rows'
import { weekPct } from './team-rows'
import type { Tone } from './tone'
import { callsIn, holdsIn, WINDOWS, windowStart } from './overview-window'
import { momentWords, type Clock } from './zone'

/** The Overview tab's view name, which leads each of its block keys. */
export const VIEW = 'overview'
/** Leads each line under a call's head, and each line a row wraps onto. */
const INDENT: Span = { text: '    ' }
/** Between the parts of a call's head. */
const GAP = '  '
/** The leaders' approvals row's key, which its press opens or closes (presses.ts fold). */
export const APPROVALS_KEY = `${VIEW}:approvals`

/** Each window as the window line's choice names it. */
export const WINDOW_LABELS: Readonly<Record<OverviewWindow, string>> = { meeting: 'since meeting', day: '24 h', week: '7 d' }

/** A leader's call's glyph and tone by its category; `!` marks one on what the owner set, whatever its category. */
const CATEGORY_LOOK: Readonly<Record<CallCategory, { readonly glyph: string; readonly tone: Tone }>> = {
  order: { glyph: '✓', tone: 'success' },
  decision: { glyph: '✓', tone: 'success' },
  approval: { glyph: '✓', tone: 'success' },
  priority: { glyph: '⇅', tone: 'accent' },
  dates: { glyph: '⏱', tone: 'suggestion' },
  budget: { glyph: '$', tone: 'warning' },
  scope: { glyph: '⤳', tone: 'subtle' },
}
const OWNER_SET_LOOK = { glyph: '!', tone: 'error' } as const

/** The order of the leaders' call groups after the `!` ones; approvals fold to a count and are not listed. */
const LEAD_ORDER: readonly CallCategory[] = ['priority', 'dates', 'budget', 'scope', 'order', 'decision']

/** How a task's status now reads after a call's `→`. */
const OUTCOME_WORDS: Readonly<Record<TaskStatus, string>> = {
  open: 'open',
  'in-progress': 'in progress',
  verifying: 'verifying',
  waiting: 'waiting',
  done: 'done',
  dropped: 'dropped',
}

/** The rows of a read: the `overview` view. */
type Read = Extract<OverviewView, { kind: 'overview' }>

function note(text: string): Block {
  return single(`${VIEW}:note`, [{ text, dim: true }])
}

function warning(key: string, text: string): Block {
  return single(key, [{ text: `WARN ${text}`, color: 'warning' }], INDENT)
}

function heading(key: string, text: string, count: number): Row {
  return { key, spans: [{ text, bold: true }, SEPARATOR, { text: String(count), dim: true }] }
}

/** Which window shows and from when: `since the last meeting, Tue 12-08 10:00 IST`, or with no meeting yet the window served. */
export function windowWords(window: OverviewWindow, view: Read, clock: Clock): string {
  switch (window) {
    case 'meeting':
      return view.decisions.meetingEnded === null
        ? `since ${momentWords(view.decisions.since, clock)}, no meeting yet`
        : `since the last meeting, ${momentWords(view.decisions.meetingEnded, clock)}`
    case 'day':
      return `the last 24 h, since ${momentWords(windowStart('day', view.decisions, clock.now), clock)}`
    case 'week':
      return `the last 7 days, since ${momentWords(windowStart('week', view.decisions, clock.now), clock)}`
  }
}

/** The window line: the window's words, then each window, the picked one in brackets, each other a press that picks it. */
function windowBlock(window: OverviewWindow, view: Read, clock: Clock): Block {
  const choices = WINDOWS.flatMap((each): Span[] => [
    { text: GAP },
    each === window
      ? { text: `[${WINDOW_LABELS[each]}]`, color: 'accent', bold: true }
      : { text: WINDOW_LABELS[each], overview: { kind: 'window', window: each } },
  ])
  return single(`${VIEW}:window`, [{ text: windowWords(window, view, clock), dim: true }, ...choices], INDENT)
}

/** The cards waiting on the owner now, each session's in its order: `? T12  title  · session`, the id a press to its page. */
function waitingBlock(snap: Pick<Snapshot, 'ownerCards'>): Block {
  const cards = Object.entries(snap.ownerCards).flatMap(([session, held]) => held.due.map(card => ({ session, card })))
  const rows = cards.map(({ session, card }): Row => ({
    key: `${VIEW}:waiting:${card.id}`,
    spans: [{ text: '  ? ', color: 'warning' }, { text: card.id, bold: true, task: card.id }, { text: `${GAP}${card.title}` }, SEPARATOR, { text: session, dim: true }],
    hang: INDENT,
  }))
  return { key: `${VIEW}:waiting`, rows: [heading(`${VIEW}:waiting`, 'Waiting on you', cards.length), ...rows] }
}

/** One change as `due 12-03 → 12-10`; a side with no value is `none`. */
export function changeWords(change: CallChange): string {
  return `${change.field} ${change.from ?? 'none'} → ${change.to ?? 'none'}`
}

/** What a call did: its changes, or for an order or decision with none its category's word. */
function whatWords(call: CallRow): string {
  return call.changes.length === 0 ? call.category : call.changes.map(changeWords).join(', ')
}

/** The why line: the note quoted, or `why: none given` in the warning colour. */
function whySpan(why: string | null): Span {
  return why === null ? { text: 'why: none given', color: 'warning' } : { text: `why: "${why}"`, dim: true }
}

/** What a hold does: `budget cut until 18:00 UTC`; a lift also its part of its parent's daily budget and the week's use it stops at. */
export function holdWords(hold: HoldRow, clock: Clock): string {
  const lift = hold.partPct === null || hold.stopPct === null ? '' : ` to ${weekPct(hold.partPct)} of its parent's daily budget, stopping at ${weekPct(hold.stopPct)} of the week,`
  return `budget ${hold.kind}${lift} until ${momentWords(hold.endsAt, clock)}`
}

/** A leader's budget hold: `$`, who gave it, when, and the session or the sub-lead's group, over what it does and why. */
export function holdBlock(hold: HoldRow, clock: Clock): Block {
  const key = `${VIEW}:hold:${hold.session}:${hold.at}:${hold.by}`
  const look = CATEGORY_LOOK.budget
  const head: Row = {
    key,
    spans: [
      { text: `  ${look.glyph} `, color: look.tone },
      { text: hold.by },
      { text: `${GAP}${momentWords(hold.at, clock)}${GAP}`, dim: true },
      { text: hold.group ? `${hold.session}'s group` : hold.session, bold: true },
    ],
    hang: INDENT,
  }
  const what: Row = { key: `${key}:what`, spans: [INDENT, { text: holdWords(hold, clock) }], hang: INDENT }
  const why: Row = { key: `${key}:why`, spans: [INDENT, whySpan(hold.why)], hang: INDENT }
  return { key, rows: [head, what, why] }
}

/** A call: its glyph, who, when, the task (a press to its page) and its title, over what it changed, why, and the task now. */
export function callBlock(call: CallRow, clock: Clock): Block {
  const key = `${VIEW}:call:${call.task}:${call.at}:${call.by}`
  const look = call.kind === 'lead' && call.ownerSet ? OWNER_SET_LOOK : CATEGORY_LOOK[call.category]
  const title: Span = call.title === null ? { text: `${GAP}no longer in the register`, dim: true } : { text: `${GAP}${call.title}` }
  const head: Row = {
    key,
    spans: [
      { text: `  ${look.glyph} `, color: look.tone },
      { text: call.by },
      { text: `${GAP}${momentWords(call.at, clock)}${GAP}`, dim: true },
      { text: call.task, bold: true, task: call.task },
      title,
    ],
    hang: INDENT,
  }
  const outcome: Span[] = call.outcome === null ? [] : [SEPARATOR, { text: `now ${OUTCOME_WORDS[call.outcome]}`, dim: true }]
  const what: Row = { key: `${key}:what`, spans: [INDENT, { text: whatWords(call) }, ...outcome], hang: INDENT }
  const why: Row = { key: `${key}:why`, spans: [INDENT, whySpan(call.why)], hang: INDENT }
  return { key, rows: [head, what, why] }
}

/** The leaders' calls in the order the tab lists them: on what the owner set first, then by LEAD_ORDER; approvals apart. */
export function leadOrder(calls: readonly CallRow[]): { readonly listed: readonly CallRow[]; readonly approvals: readonly CallRow[] } {
  const lead = calls.filter(call => call.kind === 'lead')
  const ownerSet = lead.filter(call => call.ownerSet)
  const rest = lead.filter(call => !call.ownerSet)
  const grouped = LEAD_ORDER.flatMap(category => rest.filter(call => call.category === category))
  return { listed: [...ownerSet, ...grouped], approvals: rest.filter(call => call.category === 'approval') }
}

/**
 * The leaders' approvals as one row, `▸ approvals 6`, a press that opens it to the approvals, served order kept, and
 * closes it again; closed until a press opens it (`toggled`), none drawn with no approval in the window.
 */
function approvalBlocks(approvals: readonly CallRow[], toggled: readonly string[], clock: Clock): Block[] {
  if (approvals.length === 0) return []
  const open = toggled.includes(APPROVALS_KEY)
  const row: Row = { key: APPROVALS_KEY, spans: [{ text: '  ' }, open ? OPEN_MARK : FOLDED_MARK, { text: `approvals ${approvals.length}`, dim: true }] }
  const fold: Block = { key: APPROVALS_KEY, folds: APPROVALS_KEY, rows: [row] }
  return open ? [fold, ...approvals.map(call => callBlock(call, clock))] : [fold]
}

/** The breakdown after the Leads' calls heading: `on what you set 2 · priority 3 · holds 1 · approvals 6`, the groups held. */
function breakdownSpans(listed: readonly CallRow[], holds: number, approvals: number): Span[] {
  const ownerSet = listed.filter(call => call.ownerSet).length
  const counts: [string, number][] = [
    ['on what you set', ownerSet],
    ...LEAD_ORDER.map((category): [string, number] => [category, listed.filter(call => !call.ownerSet && call.category === category).length]),
    ['holds', holds],
    ['approvals', approvals],
  ]
  return counts.filter(([, count]) => count > 0).flatMap(([words, count], i): Span[] => [i === 0 ? { text: GAP } : SEPARATOR, { text: `${words} ${count}`, dim: true }])
}

/** What the person picked on the Overview tab: the window its calls are cut to, and the folds they opened. */
export type OverviewPicks = { readonly window: OverviewWindow; readonly toggled: readonly string[] }

/** The Overview tab: its window line, its problems, the cards waiting on the owner, the owner's decisions and the leaders' calls; or why it has none. */
export function overviewBlocks(view: OverviewView, picks: OverviewPicks, snap: Pick<Snapshot, 'ownerCards'>, clock: Clock): Block[] {
  const { window, toggled } = picks
  switch (view.kind) {
    case 'reading':
      return [note('Reading the decisions…')]
    case 'no-team':
      return [note("No team found: the Overview tab lists the owner's decisions and the leaders' calls of the session's team.")]
    case 'failed':
      return [single(`${VIEW}:note`, [{ text: `The decisions could not be read: ${view.reason.replace(/\.$/, '')}.`, color: 'warning' }])]
    case 'overview': {
      const problems = view.problems.map((problem, i) => warning(`${VIEW}:problem:${i}`, problem))
      const lastRead = view.isLastRead ? [warning(`${VIEW}:last-read`, 'the decisions show as last read.')] : []
      const calls = callsIn(window, view.decisions, clock.now)
      const own = calls.filter(call => call.kind === 'owner')
      const { listed, approvals } = leadOrder(calls)
      const holds = holdsIn(window, view.decisions, clock.now)
      const ownBlock: Block = { key: `${VIEW}:own`, rows: [heading(`${VIEW}:own`, 'Your decisions', own.length)] }
      const leadHead = heading(`${VIEW}:lead`, "Leads' calls", listed.length + holds.length + approvals.length)
      const leadBlock: Block = { key: `${VIEW}:lead`, rows: [{ ...leadHead, spans: [...leadHead.spans, ...breakdownSpans(listed, holds.length, approvals.length)] }] }
      return [
        windowBlock(window, view, clock),
        ...problems,
        ...lastRead,
        waitingBlock(snap),
        ownBlock,
        ...own.map(call => callBlock(call, clock)),
        leadBlock,
        ...listed.map(call => callBlock(call, clock)),
        ...holds.map(hold => holdBlock(hold, clock)),
        ...approvalBlocks(approvals, toggled, clock),
      ]
    }
  }
}
