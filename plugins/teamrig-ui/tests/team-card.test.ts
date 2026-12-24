// A session's card on the Teams tab (hooks/team-card.ts): its id, roles in their colours, leaders, launch, hire, tasks in progress and counted, and unread
// inbox lines, or its retire, a labelled row a fact, each only when it has a value, its task ids and inbox count
// presses of their own.
import { describe, expect, test } from 'claude-code/testing'
import { TimeZone } from '../hooks/core/read/index'
import { LABEL_CELLS } from '../hooks/card'
import { SEPARATOR, type Row, type Span } from '../hooks/rows'
import { sessionKey, teamRows, type SessionFacts } from '../hooks/team'
import { ROLE_COLORS, roleSpans, roleWords, SERVICE_ROLE_COLOR, sessionCard } from '../hooks/team-card'
import { HOUR, JERUSALEM, NOW } from './fixtures'
import { ACME, TOOLS, treeOf } from './team-fixtures'

const UTC = TimeZone.UTC
const GUIDE: Span = { text: '    │ ', dim: true }

/** The facts the tree holds for `team`'s session `id`, the retired group open so a retired one is there too. */
function sessionOf(team: string, id: string): SessionFacts {
  const row = teamRows(treeOf([ACME, TOOLS], 'acme'), new Set(['retired:acme'])).find(({ node }) => node.key === sessionKey(team, id))
  if (row?.node.kind !== 'session') throw new Error(`no session ${team}/${id}`)
  return row.node.session
}

/** Each row's words. */
const words = (rows: readonly Row[]): string[] => rows.map(row => row.spans.map(span => span.text).join(''))
/** A card line as drawn: the guide, the label in its column, the value. */
const line = (label: string, value: string) => `${GUIDE.text}${label.padEnd(LABEL_CELLS)}${value}`

/** The spans of the card's row `key` after its guide and label. */
function valueOf(rows: readonly Row[], key: string): Span[] {
  const row = rows.find(found => found.key === key)
  if (row === undefined) throw new Error(`no row ${key}`)
  return row.spans.slice(2)
}

describe('sessionCard', () => {
  test("an area owner's card: its role, its leaders nearest first, its launch, its task in progress, its tasks counted, its cards on the owner and its unread lines", () => {
    const card = sessionCard(sessionOf('acme', 'api'), GUIDE, UTC)
    expect(words(card)).toEqual([
      line('Id', 'api'),
      line('Role', 'area owner'),
      line('Led by', 'web, then lead'),
      line('Launch', 'the default model and effort'),
      line('Now', 'T1 Add the route'),
      line('Tasks', '3 active · 1 verifying · 1 done in 8 days'),
      line('Decisions', 'T4 Pick the database'),
      line('Inbox', '2 unread'),
    ])
    expect(card.map(row => row.key)).toEqual(['id', 'role', 'led-by', 'launch', 'now', 'tasks', 'decisions', 'inbox'].map(field => `team-card:acme/api:${field}`))
    expect(card[0]?.hang).toEqual({ text: `${GUIDE.text}${' '.repeat(LABEL_CELLS)}`, dim: true })
  })

  test('the cards the owner put off show under Later with when each comes back; each card id opens its task’s page', () => {
    const web = sessionCard(sessionOf('acme', 'web'), GUIDE, UTC)
    expect(words(web).filter(text => text.includes('T5'))).toEqual([line('Later', 'T5 Name the release until Mon 11-02')])
    expect(web.some(row => row.key === 'team-card:acme/web:decisions')).toBe(false)
    expect(valueOf(web, 'team-card:acme/web:later')).toEqual([{ text: 'T5', task: 'T5' }, { text: ' Name the release' }, { text: ' until Mon 11-02', dim: true }])
    expect(valueOf(sessionCard(sessionOf('acme', 'api'), GUIDE, UTC), 'team-card:acme/api:decisions')).toEqual([{ text: 'T4', task: 'T4' }, { text: ' Pick the database' }])
    // A retired session's card is its retire: a card left on the owner from before shows nowhere.
    expect(words(sessionCard(sessionOf('acme', 'qa'), GUIDE, UTC)).some(text => text.includes('T6'))).toBe(false)
  })

  test("its task id opens the task's page, its count the session's inbox at the first unread line", () => {
    const card = sessionCard(sessionOf('acme', 'api'), GUIDE, UTC)
    expect(valueOf(card, 'team-card:acme/api:now')).toEqual([{ text: 'T1', task: 'T1' }, { text: ' Add the route' }])
    expect(valueOf(card, 'team-card:acme/api:inbox')).toEqual([{ text: '2 unread', color: 'warning', inbox: { area: 'api', unread: 2 } }])
    const lead = sessionCard(sessionOf('acme', 'lead'), GUIDE, UTC)
    expect(valueOf(lead, 'team-card:acme/lead:inbox')).toEqual([{ text: '0 unread', color: 'subtle', inbox: { area: 'lead', unread: 0 } }])
  })

  test("the lead's card: its roles and the sessions it leads, no leaders, the lead's launch defaults, nothing in progress", () => {
    expect(words(sessionCard(sessionOf('acme', 'lead'), GUIDE, UTC))).toEqual([
      line('Id', 'lead'),
      line('Role', 'lead · leads 2 sessions'),
      line('Launch', 'model opus at xhigh effort'),
      line('Now', 'nothing in progress'),
      line('Tasks', 'none active or done in 8 days'),
      line('Inbox', '0 unread'),
    ])
  })

  test('its Tasks row: how many are active, how many of those wait on their proof when any do, and how many it finished in the days the pane holds; a dim note for none', () => {
    const web = sessionOf('acme', 'web')
    expect(valueOf(sessionCard(web, GUIDE, UTC), 'team-card:acme/web:tasks')).toEqual([{ text: '1 active' }, SEPARATOR, { text: '0 done in 8 days' }])
    const api = sessionOf('acme', 'api')
    expect(valueOf(sessionCard(api, GUIDE, UTC), 'team-card:acme/api:tasks')).toEqual([
      { text: '3 active' },
      SEPARATOR,
      { text: '1 verifying' },
      SEPARATOR,
      { text: '1 done in 8 days' },
    ])
    const finished = { ...web, tasks: { active: 0, verifying: 0, done: 2 } }
    expect(words(sessionCard(finished, GUIDE, UTC))).toContain(line('Tasks', '0 active · 2 done in 8 days'))
    expect(valueOf(sessionCard(sessionOf('acme', 'lead'), GUIDE, UTC), 'team-card:acme/lead:tasks')).toEqual([{ text: 'none active or done in 8 days', dim: true }])
  })

  test("a hired session's card: its hire's day, who hired it and its review day, its job and why; rehired once retired", () => {
    expect(words(sessionCard(sessionOf('acme', 'ui'), GUIDE, UTC))).toEqual([
      line('Id', 'ui'),
      line('Role', 'area owner'),
      line('Led by', 'web, then lead'),
      line('Launch', 'model claude-opus-5-5 at xhigh effort'),
      line('Hired', 'Fri 10-09 by lead · review Sun 10-25'),
      line('Scope', "ui's job"),
      line('Reason', 'more hands'),
      line('Now', 'nothing in progress'),
      line('Tasks', 'none active or done in 8 days'),
    ])
    expect(words(sessionCard(sessionOf('acme', 'ops'), GUIDE, UTC)).slice(0, 5)).toEqual([
      line('Id', 'ops'),
      line('Role', 'security reviewer'),
      line('Led by', 'lead'),
      line('Launch', 'the default model and effort'),
      line('Rehired', 'Sun 10-11 by lead · review Sun 10-25'),
    ])
  })

  test("a leader's Role row says how many sessions it leads, one in the singular, after its roles; one not the lead is a sub-lead", () => {
    expect(words(sessionCard(sessionOf('tools', 'boss'), GUIDE, UTC))[1]).toBe(line('Role', 'lead · leads 1 session'))
    expect(words(sessionCard(sessionOf('acme', 'web'), GUIDE, UTC))[1]).toBe(line('Role', 'sub-lead · leads 2 sessions'))
    expect(roleWords(sessionOf('acme', 'web'))).toEqual(['sub-lead'])
    expect(roleWords(sessionOf('acme', 'api'))).toEqual([])
  })

  test("each role a team config gives reads in teamrig's words, the delivery owner too; a sub-lead's word comes first", () => {
    const ops = sessionOf('acme', 'ops')
    expect(roleWords({ ...ops, roles: ['lead', 'deliveryOwner', 'securityReviewer'] })).toEqual(['lead', 'delivery owner', 'security reviewer'])
    expect(roleWords({ ...ops, leads: 1 })).toEqual(['sub-lead', 'security reviewer'])
  })

  test('the service roles a session holds read by their own names, then the GitHub watcher, after the roles its config gives, on its card and search words', () => {
    const ops = sessionOf('acme', 'ops')
    const github = { ...ops, roles: [], serviceRoles: ['github', 'release'], githubWatcher: true }
    expect(roleSpans(github)).toEqual([
      { text: 'github', color: SERVICE_ROLE_COLOR },
      { text: 'release', color: SERVICE_ROLE_COLOR },
      { text: 'GitHub watcher', color: SERVICE_ROLE_COLOR },
    ])
    expect(roleWords({ ...ops, leads: 1, serviceRoles: ['github'] })).toEqual(['sub-lead', 'security reviewer', 'github'])
    expect(roleWords({ ...ops, roles: ['lead'], githubWatcher: true })).toEqual(['lead', 'GitHub watcher'])
    expect(words(sessionCard(github, GUIDE, UTC))[1]).toBe(line('Role', 'github · release · GitHub watcher'))
    expect(Object.values(ROLE_COLORS)).not.toContain(SERVICE_ROLE_COLOR)
  })

  test('a role its team config gives that the pane has no words for reads by its key, in the shared colour, on its card and search words (T6941)', () => {
    const ops = sessionOf('acme', 'ops')
    const auditor = { ...ops, roles: ['securityReviewer', 'releaseManager', 'constructor'], serviceRoles: ['github'] }
    expect(roleSpans(auditor)).toEqual([
      { text: 'security reviewer', color: 'error' },
      { text: 'releaseManager', color: SERVICE_ROLE_COLOR },
      { text: 'constructor', color: SERVICE_ROLE_COLOR },
      { text: 'github', color: SERVICE_ROLE_COLOR },
    ])
    expect(words(sessionCard(auditor, GUIDE, UTC))[1]).toBe(line('Role', 'security reviewer · releaseManager · constructor · github'))
    expect(roleWords({ ...auditor, leads: 1 })).toEqual(['sub-lead', 'security reviewer', 'releaseManager', 'constructor', 'github'])
  })

  test('each role in a colour of its own, on the Role row too; how many it leads and an area owner in plain text', () => {
    const ops = sessionOf('acme', 'ops')
    expect(roleSpans({ ...ops, leads: 1, roles: ['deliveryOwner', 'securityReviewer'] })).toEqual([
      { text: 'sub-lead', color: 'warning' },
      { text: 'delivery owner', color: 'success' },
      { text: 'security reviewer', color: 'error' },
    ])
    const colors = Object.values(ROLE_COLORS)
    expect(new Set(colors).size).toBe(colors.length)
    expect(valueOf(sessionCard(sessionOf('acme', 'lead'), GUIDE, UTC), 'team-card:acme/lead:role')).toEqual([{ text: 'lead', color: 'accent' }, SEPARATOR, { text: 'leads 2 sessions' }])
    expect(valueOf(sessionCard(sessionOf('acme', 'api'), GUIDE, UTC), 'team-card:acme/api:role')).toEqual([{ text: 'area owner' }])
  })

  test("a retired session's card is its retire as served: the day and who retired it, why and its heir, each only when teamrig serves it", () => {
    const qa = sessionOf('acme', 'qa')
    expect(words(sessionCard(qa, GUIDE, UTC))).toEqual([line('Id', 'qa'), line('Retired', 'Sun 10-11 by lead'), line('Reason', 'its job is done'), line('Heir', 'web')])

    const alone = { ...qa, retire: { at: NOW - 60 * HOUR, by: 'lead', reason: 'its job is done', heir: null } }
    expect(words(sessionCard(alone, GUIDE, UTC))).toEqual([line('Id', 'qa'), line('Retired', 'Sun 10-11 by lead'), line('Reason', 'its job is done')])
    // A team beside or below the pane's own is served no reason.
    const wordless = { ...qa, retire: { at: NOW - 60 * HOUR, by: 'lead', reason: null, heir: 'web' } }
    expect(words(sessionCard(wordless, GUIDE, UTC))).toEqual([line('Id', 'qa'), line('Retired', 'Sun 10-11 by lead'), line('Heir', 'web')])
  })

  test('its id leads its card where its name differs, as its row draws only the name; a name that is the id draws no Id row', () => {
    const api = sessionOf('acme', 'api')
    expect(words(sessionCard(api, GUIDE, UTC))[0]).toBe(line('Id', 'api'))
    expect(sessionCard({ ...api, name: 'api' }, GUIDE, UTC).map(row => row.key)[0]).toBe('team-card:acme/api:role')
    const qa = sessionOf('acme', 'qa')
    expect(words(sessionCard(qa, GUIDE, UTC))[0]).toBe(line('Id', 'qa'))
    expect(sessionCard({ ...qa, name: 'qa' }, GUIDE, UTC).map(row => row.key)[0]).toBe('team-card:acme/qa:retired')
  })

  test("a peer team's session shows no tasks or unread lines, as the pane does not read its register, and no launch, scope or reason, which teamrig serves only of the pane's own team and those above it", () => {
    const dev = sessionOf('tools', 'dev')
    expect(words(sessionCard(dev, GUIDE, UTC))).toEqual([line('Id', 'dev'), line('Role', 'area owner'), line('Led by', 'boss')])
    const hired = { ...dev, hire: { at: NOW - 96 * HOUR, by: 'boss', scope: null, reason: null, reviewBy: '2026-10-25', approvedBy: null, burst: null } }
    expect(words(sessionCard(hired, GUIDE, UTC))).toEqual([line('Id', 'dev'), line('Role', 'area owner'), line('Led by', 'boss'), line('Hired', 'Fri 10-09 by boss · review Sun 10-25')])
  })

  test("days print on the team's clock", () => {
    const late = { ...sessionOf('acme', 'qa'), retire: { at: Date.UTC(2026, 9, 11, 22, 30), by: 'lead', reason: 'its job is done', heir: null } }
    expect(words(sessionCard(late, GUIDE, UTC))[1]).toBe(line('Retired', 'Sun 10-11 by lead'))
    expect(words(sessionCard(late, GUIDE, JERUSALEM))[1]).toBe(line('Retired', 'Mon 10-12 by lead'))
  })
})
