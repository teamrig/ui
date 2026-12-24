// The card a session's row opens on the Teams tab (team-rows.ts, T780): what teamrig serves of the session, one
// labelled row per fact (card.ts labelled), each only when it has a value. Id: its id, where its name differs, as its
// row draws only the name (T1795). Role: its roles, each in its role's colour
// (ROLE_COLORS; a leader that is not the lead is a sub-lead; one the pane has no words for by its key, T6941), then
// the service roles it holds by their names and the GitHub watcher (SERVICE_ROLE_COLOR, T4063), and how many sessions it leads, or the area it owns. Led by: its leaders, nearest first. Launch: the model and effort teamrig starts it on,
// in teamrig's own words. Hired or Rehired: the day, who hired it and the day its hire is reviewed; Scope and Reason: its job
// and why. A team beside or below the pane's own is served without those words, so its cards have no Launch, Scope
// or Reason row. Now: its tasks in progress, each id a press that opens the task's page, and Tasks: how many are
// active, how many of those wait on their proof and how many it finished in the days the pane holds (done.ts), both
// when the pane reads its team's register. Decisions: its cards waiting on the owner now, and Later: those the owner put off, each with when it comes
// back, soonest first (owner-cards.ts), each id a press that opens the task's page, when the pane reads its team's
// register and it has any (T1297). Inbox: its unread lines, a press that opens its inbox at the first of them, when
// it ever marked it read. A retired session's card is its retire instead: the day and who retired it, why, and the
// session its tasks went to (Heir). Each line starts with the guide its row hands it. Days print on the team's clock (meta.ts dayWords).
// Pure.
import type { TimeZone } from './core/read/index'
import { joined, labelled, textLines, type Lines } from './card'
import { HELD_DAYS } from './done'
import { dayWords, storedDayWords } from './meta'
import type { Row, Span } from './rows'
import type { Role, SessionFacts } from './team'
import type { Tone } from './tone'

/** A fact a session's card shows on its labelled row, named as its row's key ends. */
export type TeamCardField = 'id' | 'role' | 'led-by' | 'launch' | 'hire' | 'scope' | 'reason' | 'now' | 'tasks' | 'decisions' | 'later' | 'inbox' | 'retired' | 'heir'

/** A role the tab names: one a team config gives (`roles`), or a sub-lead, a session its `leads` lists others under. */
export type TabRole = Role | 'subLead'

/** How the tab names each role. */
const ROLE_WORDS: Readonly<Record<TabRole, string>> = { lead: 'lead', subLead: 'sub-lead', deliveryOwner: 'delivery owner', securityReviewer: 'security reviewer' }

/** Each role's colour on the tab, a different one each, so the eye finds a role without reading it (T1245). */
export const ROLE_COLORS: Readonly<Record<TabRole, Tone>> = { lead: 'accent', subLead: 'warning', deliveryOwner: 'success', securityReviewer: 'error' }

/** A card names no task by its words: its tasks are the Now row's, each a span of its own. */
const NO_IDS = (): boolean => false

/**
 * The colour of every role a team names itself (`serviceRoles`, such as `github`), of the GitHub watcher and of a
 * config role the pane has no words for: one colour for them all, none of ROLE_COLORS', since there can be any number.
 */
export const SERVICE_ROLE_COLOR: Tone = 'suggestion'

/** How the tab names the session that hears its team's GitHub news no task owner takes. */
const GITHUB_WATCHER_WORDS = 'GitHub watcher'

/** Whether the tab has words and a colour of its own for `role`: only ROLE_WORDS' own keys, never an object's built-ins. */
function isTabRole(role: string): role is TabRole {
  return Object.hasOwn(ROLE_WORDS, role)
}

/**
 * A session's roles: sub-lead first for one that leads sessions and is not the lead, then those its team config gives,
 * in the order teamrig serves them. A key a later teamrig adds under `roles` is kept, so the tab still names it.
 */
function tabRoles(session: SessionFacts): string[] {
  const subLead: TabRole[] = session.leads > 0 && !session.roles.includes('lead') ? ['subLead'] : []
  return [...subLead, ...session.roles]
}

/** A role in the tab's words and its colour; one the pane has no words for by its key, in the shared colour. */
function roleSpan(role: string): Span {
  return isTabRole(role) ? { text: ROLE_WORDS[role], color: ROLE_COLORS[role] } : { text: role, color: SERVICE_ROLE_COLOR }
}

/**
 * A session's roles in the tab's words, each in its role's colour: those of tabRoles, then the service roles it holds
 * by their own names, then the GitHub watcher; none for an area owner, which has no role.
 */
export function roleSpans(session: SessionFacts): Span[] {
  const named: Span[] = tabRoles(session).map(roleSpan)
  const service: Span[] = session.serviceRoles.map(role => ({ text: role, color: SERVICE_ROLE_COLOR }))
  const watcher: Span[] = session.githubWatcher ? [{ text: GITHUB_WATCHER_WORDS, color: SERVICE_ROLE_COLOR }] : []
  return [...named, ...service, ...watcher]
}

/** A session's roles in the tab's words, as its row draws them and the Teams search finds them; none for an area owner. */
export function roleWords(session: SessionFacts): string[] {
  return roleSpans(session).map(span => span.text)
}

/** Its Role row's parts: its roles in their colours, then how many sessions it leads when it leads any. */
function roleParts(session: SessionFacts): Span[] {
  const parts = roleSpans(session)
  if (session.leads > 0) parts.push({ text: `leads ${session.leads} ${session.leads === 1 ? 'session' : 'sessions'}` })
  return parts
}

/** Its tasks in progress, an id a press each; a dim note for none; nothing when its team's register is not read. */
function nowLines(now: SessionFacts['now']): Lines {
  if (now === null) return []
  if (now.length === 0) return [[{ text: 'nothing in progress', dim: true }]]
  return now.map(task => [{ text: task.id, task: task.id }, { text: ` ${task.title}` }])
}

/**
 * How many of its tasks are active, then how many of those wait on their proof when any do, then how many it finished
 * in the last HELD_DAYS; a dim note for none of them; nothing when its team's register is not read.
 */
function taskLines(tasks: SessionFacts['tasks']): Lines {
  if (tasks === null) return []
  if (tasks.active === 0 && tasks.done === 0) return [[{ text: `none active or done in ${HELD_DAYS} days`, dim: true }]]
  const parts: Span[] = [{ text: `${tasks.active} active` }]
  if (tasks.verifying > 0) parts.push({ text: `${tasks.verifying} verifying` })
  parts.push({ text: `${tasks.done} done in ${HELD_DAYS} days` })
  return [joined(parts)]
}

/** Its cards waiting on the owner now, an id a press each; nothing for none or when its team's register is not read. */
function decisionLines(decisions: SessionFacts['decisions']): Lines {
  return (decisions?.due ?? []).map(card => [{ text: card.id, task: card.id }, { text: ` ${card.title}` }])
}

/** The cards the owner put off, soonest back first, an id a press each and when it comes back; nothing for none. */
function laterLines(decisions: SessionFacts['decisions']): Lines {
  return (decisions?.later ?? []).map(card => [{ text: card.id, task: card.id }, { text: ` ${card.title}` }, { text: ` until ${card.until}`, dim: true }])
}

/** Its unread inbox lines as a press that opens its inbox at the first of them; nothing when the count is unknown. */
function inboxLines(session: SessionFacts): Lines {
  const unread = session.unread
  if (unread === null) return []
  return [[{ text: `${unread} unread`, color: unread > 0 ? 'warning' : 'subtle', inbox: { area: session.id, unread } }]]
}

/** A session's card rows, keyed `team-card:<team>/<id>:<row>`, each line behind `guide`. */
export function sessionCard(session: SessionFacts, guide: Span, zone: TimeZone): Row[] {
  const field = (row: TeamCardField, label: string, lines: Lines) => labelled(`team-card:${session.team}/${session.id}:${row}`, label, lines, NO_IDS, guide)
  const id = field('id', 'Id', session.name === session.id ? [] : [[{ text: session.id }]])
  const retire = session.retire
  if (retire !== null) {
    return [
      ...id,
      ...field('retired', 'Retired', [[{ text: `${dayWords(retire.at, zone)} by ${retire.by}` }]]),
      ...field('reason', 'Reason', textLines(retire.reason)),
      ...field('heir', 'Heir', textLines(retire.heir)),
    ]
  }
  const roles = roleParts(session)
  const hire = session.hire
  return [
    ...id,
    ...field('role', 'Role', [roles.length === 0 ? [{ text: 'area owner' }] : joined(roles)]),
    ...field('led-by', 'Led by', session.ledBy.length === 0 ? [] : [[{ text: session.ledBy.join(', then ') }]]),
    ...field('launch', 'Launch', textLines(session.launch?.text ?? null)),
    ...(hire === null
      ? []
      : [
          ...field('hire', session.rehiredFrom === null ? 'Hired' : 'Rehired', [
            joined([{ text: `${dayWords(hire.at, zone)} by ${hire.by}` }, { text: `review ${storedDayWords(hire.reviewBy) ?? hire.reviewBy}` }]),
          ]),
          ...field('scope', 'Scope', textLines(hire.scope)),
          ...field('reason', 'Reason', textLines(hire.reason)),
        ]),
    ...field('now', 'Now', nowLines(session.now)),
    ...field('tasks', 'Tasks', taskLines(session.tasks)),
    ...field('decisions', 'Decisions', decisionLines(session.decisions)),
    ...field('later', 'Later', laterLines(session.decisions)),
    ...field('inbox', 'Inbox', inboxLines(session)),
  ]
}
