// What the pane says of a register's files, read without mounting the plugin (shown-pane.ts).
import { expect, test } from 'claude-code/testing'
import { LABEL_CELLS } from '../hooks/card'
import { EVENT_VERSION, type HireRecord, type RetireRecord } from '../hooks/core/read/index'
import { barKeys, KEY_GROUPS } from '../hooks/keys-page'
import { TICK_MS } from '../hooks/live'
import { POLL_MS } from '../hooks/refresher'
import { cells } from '../hooks/width'
import { FIND_CLEAR_KEY } from '../ui/paint-head'
import { FakeGit, WORK_REPO } from './fake-git'
import { HOUR, MemoryFiles, NOW, S1, S2, createLine, iso, markLine, statusLine, updateLine, verifyingLine, waitingLine } from './fixtures'
import { CONFIG, EVENTS, INBOX, MARKS, POINTER, TEAMS, showPane, webFiles, type ShownPane } from './shown-pane'
import { PRICING_TASK, servedStats, statsTask } from './served-documents'
import { hire, retire } from './team-fixtures'

/** The columns a pane as wide as the docked one of pane.test.ts leaves its rows. */
const COLUMNS = 48
/** Wide enough that a problem or a requirement is one drawn line. */
const WIDE = { columns: 200 }

/** The register of webFiles with `lines` for its events. */
function filesOf(lines: readonly string[]): MemoryFiles {
  const files = webFiles()
  files.write(EVENTS, lines.join('\n'))
  return files
}

/** The whole drawing, its lines joined by line ends. */
const drawnBy = async (pane: ShownPane): Promise<string> => (await pane.lines()).join('\n')

/** The status bar's segments: each run of bar cells, with its style. */
const segmentsOf = async (pane: ShownPane) => (await pane.runs()).filter(run => /^[█▓░]+$/.test(run.text))

/** Whether the words `text` are drawn in one run, and that run bold; null when no run is those words. */
const isBold = async (pane: ShownPane, text: string) => (await pane.runs()).find(run => run.text === text)?.bold ?? null

test('the Teams button counts the cards waiting on the owner now, not those put off', async () => {
  const card = { question: 'Ship it?', options: ['A: now', 'B: later'], recommend: 'A', byDefault: 'B', gate: 'product' }
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - 2 * HOUR, title: 'Ship the tab?' }),
      waitingLine('T1', 'po', NOW - HOUR, [{ kind: 'decision', who: 'owner' }], null, card),
      createLine('T2', { owner: 'security', by: 'lead', at: NOW - 2 * HOUR, title: 'Rotate the key?' }),
      waitingLine('T2', 'security', NOW - HOUR, [{ kind: 'decision', who: 'owner' }], null, card),
      createLine('T3', { owner: 'po', by: 'lead', at: NOW - 2 * HOUR, title: 'Name the release?' }),
      waitingLine('T3', 'po', NOW - HOUR, [{ kind: 'decision', who: 'owner' }, { kind: 'time', at: '2026-10-20' }], null, card),
    ]),
  )

  expect(await pane.stop('team')).toMatch(/Teams \(2\)/)
})

test('the all view lists every owner, a waiting task saying why', async () => {
  const pane = await showPane(webFiles(), WIDE)

  expect(await drawnBy(pane)).not.toMatch(/Rotate the local URI/)
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/Rotate the local URI/)
  expect(await drawnBy(pane)).toMatch(/p1 · waiting since 14:00 UTC: needs owner paste/)
})

test('a press on a Tasks view heading folds its tasks away, ▸ marking it, and a second shows them; the fold holds across mine and all', async () => {
  const pane = await showPane(webFiles(), WIDE)

  await pane.press('next')
  expect(await drawnBy(pane)).not.toMatch(/Ship the task pane/)
  expect(await pane.lines()).toContain('▸ Up next (1)')
  // The all view keys its headings by owner: po's task shows there, and a press on security's heading folds its alone.
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)
  await pane.press('owner:security')
  expect(await drawnBy(pane)).not.toMatch(/Rotate the local URI/)
  expect(await pane.lines()).toContain('▸ security · 1 active · 1 waiting')
  await pane.press('mine')
  expect(await pane.lines()).toContain('▸ Up next (1)')
  await pane.press('next')
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)
  expect(await pane.lines()).toContain('Up next (1)')
})

test("with no zone in the team's config, the machine's is the team's: every time prints on its clock, as teamrig's would", async () => {
  const pane = await showPane(webFiles(), { ...WIDE, machineZone: 'Asia/Jerusalem' })

  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/p1 · waiting since 17:00 IDT: needs owner paste/)
})

test("the area's Tasks view leads with a bar of its tasks by status and their counts, what it asked of others waiting; the all and Changes views draw none", async () => {
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Ship the task pane' }),
      createLine('T2', { owner: 'po', by: 'po', at: NOW - HOUR, title: 'Check the roll' }),
      statusLine('T2', 'po', NOW, 'verifying', 'health check passes'),
      createLine('T3', { owner: 'po', by: 'po', at: NOW - 72 * HOUR, title: 'Closed before today' }),
      statusLine('T3', 'po', NOW - 48 * HOUR, 'done'),
      createLine('T4', { owner: 'po', by: 'po', at: NOW - HOUR, title: 'Closed today' }),
      statusLine('T4', 'po', NOW, 'done'),
      createLine('T5', { owner: 'security', by: 'po', at: NOW - HOUR, title: 'Rotate the local URI' }),
    ]),
  )

  // T5, asked of security, is waiting, as its section is; T3, done on an earlier day, is left out.
  const segments = await segmentsOf(pane)
  expect(segments.map(run => run.text)).toEqual(['█'.repeat(12), '▓'.repeat(12), '█'.repeat(12), '░'.repeat(12)])
  expect(segments.map(run => run.tone)).toEqual(['success', 'success', 'error', null])
  const words = (await pane.runs()).map(run => run.text)
  for (const count of ['1 done today', '1 verifying', '1 waiting', '1 not started']) expect(words).toContain(count)
  expect(await drawnBy(pane)).not.toMatch(/working/)
  // The bar ends the header, under the switch and above the tasks' window.
  const lines = await pane.lines()
  const bar = lines.findIndex(line => /^[█▓░]+$/.test(line))
  expect(lines.findIndex(line => line.includes('Teams'))).toBeLessThan(bar)
  expect(lines.findIndex(line => line.includes('Ship the task pane'))).toBeGreaterThan(bar)

  await pane.press('all')
  expect(await segmentsOf(pane)).toEqual([])
  await pane.press('mine')
  await pane.press('changes')
  expect(await segmentsOf(pane)).toEqual([])
})

test("a press on a status's count or segment filters the list to it, again clears it, on another switches; each count has its key", async () => {
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Ship the task pane' }),
      createLine('T2', { owner: 'po', by: 'po', at: NOW - HOUR, title: 'Check the roll' }),
      statusLine('T2', 'po', NOW, 'verifying', 'health check passes'),
    ]),
  )
  const listed = async () => {
    const drawn = await drawnBy(pane)
    return [drawn.includes('Ship the task pane'), drawn.includes('Check the roll')]
  }

  expect(await pane.hotkey('count:verifying')).toBe('v')
  expect(await pane.hotkey('count:not-started')).toBe('n')
  // Each count wears its section's glyph, a blank, then its words, the glyph in the color the rows wear it in (status-bar.ts).
  const runs = await pane.runs()
  const markOf = (count: string) => runs[runs.findIndex(run => run.text === count) - 2]
  expect(markOf('1 verifying')).toMatchObject({ tone: 'success' })
  expect(markOf('1 verifying')?.text).toBe('◑')
  expect(markOf('1 not started')).toMatchObject({ dim: true })
  expect(await pane.stop('bar:verifying')).toMatch(/^▓+$/)
  expect(await pane.hotkey('bar:verifying')).toBe(null)
  expect(await drawnBy(pane)).not.toMatch(/showing/)

  await pane.press('count:verifying')
  expect(await listed()).toEqual([false, true])
  expect(await pane.lines()).toContain('showing verifying only, click again for all')
  expect(await drawnBy(pane)).not.toMatch(/Verifying \(/)
  expect(await isBold(pane, '1 verifying')).toBe(true)

  await pane.press('bar:not-started')
  expect(await listed()).toEqual([true, false])
  expect(await pane.lines()).toContain('showing not started only, click again for all')

  await pane.press('count:not-started')
  expect(await listed()).toEqual([true, true])
  expect(await drawnBy(pane)).not.toMatch(/showing/)
  expect(await drawnBy(pane)).toMatch(/Verifying \(1\)/)
})

test('a filter whose status empties keeps its count at 0 and says nothing is left, until a press clears it', async () => {
  const lines = [
    createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Ship the task pane' }),
    statusLine('T1', 'po', NOW - HOUR / 2, 'waiting', 'waits on the owner'),
    createLine('T2', { owner: 'po', by: 'po', at: NOW - HOUR, title: 'Check the roll' }),
  ]
  const files = filesOf(lines)
  const pane = await showPane(files)
  await pane.press('count:waiting')
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)

  files.write(EVENTS, [...lines, statusLine('T1', 'po', NOW, 'in-progress')].join('\n'))
  await pane.poll(POLL_MS)
  expect(await isBold(pane, '0 waiting')).toBe(true)
  expect(await drawnBy(pane)).toMatch(/Nothing waiting\./)
  expect(await drawnBy(pane)).not.toMatch(/Ship the task pane|Check the roll/)

  await pane.press('count:waiting')
  expect(await drawnBy(pane)).not.toMatch(/waiting/)
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)
})

test('picks up a new register event on the next poll', async () => {
  const files = webFiles()
  const pane = await showPane(files)
  expect(await drawnBy(pane)).not.toMatch(/Done today/)

  files.write(
    EVENTS,
    [
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, priority: 2, title: 'Ship the task pane' }),
      statusLine('T1', 'po', NOW, 'done'),
    ].join('\n'),
  )
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/Done today \(1\)/)
  expect(await drawnBy(pane)).not.toMatch(/\bnew\b/)
})

test('lines teamrig skips are counted as teamrig counts them, and every task and field it reads is still drawn', async () => {
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, priority: 2, title: 'Ship the task pane', lineKeys: { trace: 'a1' }, taskKeys: { risk: 'high', budget: { tokens: 5 } } }),
      JSON.stringify({ v: EVENT_VERSION + 1, type: 'vote', id: 'T1', at: iso(NOW - HOUR / 2), by: 'etl', choice: 'ship' }),
      updateLine('T1', 'lead', NOW - HOUR / 2, { risk: 'low' }),
      updateLine('T1', 'lead', NOW - HOUR / 3, { title: 'Ship the task pane v2', risk: 'low' }),
      createLine('T2', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Second task' }),
      '{"type":"status","id":"T2"',
      statusLine('T9', 'po', NOW, 'done'),
    ]),
    WIDE,
  )

  const drawn = await drawnBy(pane)
  expect(await pane.lines()).toContain('WARN events.jsonl: 1 unreadable line(s), 1 line(s) from a newer teamrig, 1 event(s) naming no task')
  expect(drawn).toMatch(/Ship the task pane v2/)
  expect(drawn).toMatch(/Second task/)
  expect(drawn).toMatch(/^2 active/m)
})

test('missing register, marks and inbox files draw an empty register with no problem, and fill in as they appear', async () => {
  const files = webFiles()
  for (const path of [EVENTS, MARKS, INBOX]) files.remove(path)
  const pane = await showPane(files)
  expect(await drawnBy(pane)).toMatch(/^This tab is not tied to a session/m)
  expect(await drawnBy(pane)).toMatch(/\/teamrig-ui/)
  expect(await drawnBy(pane)).not.toMatch(/WARN/)

  files.write(MARKS, markLine('po', 1, S1, NOW, 'line one'))
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/Nothing active\./)
  expect(await pane.stop('inbox')).toMatch(/Inbox(?! \()/)

  files.write(EVENTS, createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Ship the task pane' }))
  files.write(INBOX, ['line one', 'line two'].join('\n'))
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)
  expect(await pane.stop('inbox')).toMatch(/Inbox \(1\)/)

  files.remove(EVENTS)
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/Nothing active\./)
  expect(await drawnBy(pane)).not.toMatch(/WARN/)
})

test('a title and note of CJK and emoji sequences wrap by display cells, no line past the frame', async () => {
  const title = '修复任务面板的宽字符 👨‍👩‍👧 显示 ❤️ 标题 🇮🇱 한국어 제목 👍🏽 done'
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title }),
      statusLine('T1', 'po', NOW - HOUR / 2, 'in-progress', '進捗メモ 👩🏽‍💻 ✍️ 完了まであと少し'),
    ]),
  )
  await pane.press('working:T1')

  const lines = await pane.lines()
  expect(lines.every(line => cells(line) <= COLUMNS)).toBe(true)
  // The title draws whole above the card, the note in the card, each wrapped.
  const first = lines.findIndex(line => line.startsWith('◐ T1  修复'))
  const card = lines.findIndex(line => /^ {4}│ /.test(line))
  expect(first).toBeGreaterThan(-1)
  expect(card).toBeGreaterThan(first + 1)
  // The painter cuts a row that did not wrap, ending it in an ellipsis: none is.
  expect(lines.slice(first).filter(line => line.endsWith('…'))).toEqual([])
  expect(lines.slice(first, card).join('\n')).toContain('👨‍👩‍👧')
  const cardLines = lines.slice(card).filter(line => /^ {4}│/.test(line))
  expect(cardLines.join('\n')).toContain('👩🏽‍💻')
  expect(cardLines.length).toBeGreaterThan(4)
})

/** The pane over an inbox of stamped lines, its first two read: one posted past the last 24 hours before NOW, one inside them. */
async function showInbox() {
  const files = webFiles()
  files.write(
    INBOX,
    [
      '- 2026-10-12 09:00 lead: read a day ago',
      '- 2026-10-13 10:00 docs: read today',
      '- 2026-10-13 12:00 qa: the checks pass',
      '- 2026-10-13 13:00 lead: ship the Inbox view',
    ].join('\n'),
  )
  files.write(MARKS, markLine('po', 2, S1, NOW, '- 2026-10-13 10:00 docs: read today'))
  return { files, pane: await showPane(files, WIDE) }
}

test("the Inbox view's Find field draws the lines its words name, by sender or words; Enter opens nothing, and a switch to the Tasks view closes the search", async () => {
  const { pane } = await showInbox()
  await pane.press('inbox')

  await pane.type('qa')
  expect(await pane.lines()).toContain('1 line matches')
  expect(await pane.lines()).toContain('● qa · 12:00 UTC')
  expect(await drawnBy(pane)).not.toContain('ship the Inbox view')
  expect(await drawnBy(pane)).not.toContain('Enter:')
  // Enter leaves the results as they are: a line has nothing to open.
  await pane.enter('qa')
  expect(await pane.lines()).toContain('1 line matches')

  await pane.type('ship')
  expect(await pane.lines()).toContain('1 line matches')
  expect(await pane.lines()).toContain('● lead · 13:00 UTC')

  await pane.press('tasks')
  expect(await drawnBy(pane)).not.toMatch(/match/)
  await pane.press('inbox')
  expect(await drawnBy(pane)).not.toMatch(/match/)
  expect(await pane.lines()).toContain('2 unread · 1 read in the last 24 hours')
})

test("the switch's Inbox button alone counts the unread lines and opens the view, the header no count of its own; reading it marks nothing read", async () => {
  const { pane } = await showInbox()
  expect((await pane.keys()).filter(key => key.startsWith('goto:inbox:'))).toEqual([])
  expect(await drawnBy(pane)).not.toMatch(/inbox 2 unread/)
  expect(await pane.stop('inbox')).toContain('Inbox (2)')

  await pane.press('inbox')
  expect(await pane.lines()).toContain('2 unread · 1 read in the last 24 hours')

  // Back on the tasks after a poll, the two lines are still unread: the pane writes no mark.
  await pane.press('tasks')
  await pane.poll(POLL_MS)
  expect(await pane.stop('inbox')).toContain('Inbox (2)')
})

/** A card row's first line under its task: the guide, the label padded to the value column, the value. */
const cardLine = (label: string, value: string) => `    │ ${label.padEnd(LABEL_CELLS)}${value}`
/** A card value's further line: the guide, then blank up to the value column. */
const cardUnder = (value: string) => cardLine('', value)

/** The owner acts' row, which ends an open card. */
const ACTS = '    │ [Note] [Next]'

/** The rows of the card open under the title line `title`: every drawn line from it on that holds the card's guide. */
async function cardUnderTitle(pane: ShownPane, title: string): Promise<string[]> {
  const lines = await pane.lines()
  const first = lines.indexOf(title) + 1
  if (first === 0) return []
  const rows = lines.slice(first)
  const end = rows.findIndex(line => !line.startsWith('    │ '))
  return end === -1 ? rows : rows.slice(0, end)
}

/** The row of mode buttons, and the row under it. */
async function modeRows(pane: ShownPane): Promise<string[]> {
  const lines = await pane.lines()
  const first = lines.findIndex(line => line.startsWith('[ mine ]'))
  return lines.slice(first, first + 2)
}

test('pressing a task opens its card in place of its meta line, the ask quoted from the inbox and the roadmap; pressing again closes it', async () => {
  const files = filesOf([
    createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Ship the task pane', ref: '~/team-notes/board/inbox/po.md:4; docs/ROADMAP.md:2', goals: ['G10.1g'] }),
  ])
  files.write(INBOX, ['line one', 'line two', 'line three', '- 2026-10-13 12:40 lead: ship the pane with details'].join('\n'))
  files.write('/docs/ROADMAP.md', ['## G10', '  - [ ] G10.1g **Fix the formula** with `analytics`'].join('\n'))
  const pane = await showPane(files, WIDE)
  const collapsed = /^○ T1  Ship the task pane\n {6}Improvements · score \S+ · p3 · new · asked by owner$/m
  expect(await drawnBy(pane)).toMatch(collapsed)
  expect(await drawnBy(pane)).not.toMatch(/ship the pane with details/)

  await pane.press('next:T1')
  expect(await drawnBy(pane)).not.toMatch(/new · asked by owner/)
  expect(await cardUnderTitle(pane, '○ T1  Ship the task pane')).toEqual([
    cardLine('Description', '2026-10-13 12:40 lead: ship the pane with details'),
    cardUnder('G10.1g Fix the formula with analytics'),
    cardLine('Status', 'not started since 13:00 UTC by lead'),
    cardLine('Owner', 'po'),
    cardLine('Lead', 'lead'),
    cardLine('Priority', '3'),
    cardLine('Class', 'Improvements'),
    cardLine('Score', '3.33'),
    cardLine('Planned', 'this week'),
    cardLine('Goal', 'G10.1g'),
    cardLine('Origin', 'Asked by owner, added by lead 13:00 UTC'),
    cardLine('Reference', 'inbox/po.md'),
    cardUnder('docs/ROADMAP.md'),
    ACTS,
  ])
  // Each reference file is a press, after the task's own and before the owner acts.
  const keys = await pane.keys()
  expect(keys.slice(keys.indexOf('next:T1')).map(key => key.split(':').slice(0, 2).join(':'))).toEqual(['next:T1', 'goto:file', 'goto:file', 'act:note', 'act:next'])

  await pane.press('next:T1')
  expect(await drawnBy(pane)).not.toMatch(/│ Status|ship the pane with details/)
  expect(await drawnBy(pane)).toMatch(collapsed)
})

test("an open card shows its priority as a number, never the team config's name for it, with its week, goals, note and evidence", async () => {
  const files = filesOf([
    createLine('T7', { owner: 'web', by: 'lead', at: NOW - HOUR, priority: 2, title: 'Ship the team register', goals: ['G10.2', 'G15'] }),
    statusLine('T7', 'web', NOW - HOUR / 2, 'in-progress', 'details drawn', 'abc1234'),
  ])
  files.write(CONFIG, JSON.stringify({ register: { priorities: [{ id: 2, name: 'correctness' }] } }))
  const pane = await showPane(files, WIDE)
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/^◐ T7  Ship the team register\n {6}Improvements · score \S+ · p2 · in progress since 13:30 UTC$/m)
  expect(await drawnBy(pane)).not.toMatch(/correctness/)

  await pane.press('web:T7')
  expect(await cardUnderTitle(pane, '◐ T7  Ship the team register')).toEqual([
    cardLine('Status', 'in progress since 13:30 UTC by web'),
    cardLine('Note', 'details drawn'),
    cardLine('Owner', 'web'),
    cardLine('Priority', '2'),
    cardLine('Class', 'Improvements'),
    cardLine('Score', '23.33'),
    cardLine('Planned', 'this week'),
    cardLine('Goal', 'G10.2'),
    cardUnder('G15'),
    cardLine('Origin', 'Asked by owner, added by lead 13:00 UTC'),
    cardLine('Reference', 'docs/x.md'),
    cardLine('Evidence', 'abc1234'),
    // A task in progress is offered no Next.
    '    │ [Note]',
  ])
  expect(await drawnBy(pane)).not.toMatch(/correctness/)
})

test('an open waiting card says since when it waits, its note on a row of its own; close cards (c) closes every card', async () => {
  const pane = await showPane(webFiles(), WIDE)
  await pane.press('all')
  expect(await drawnBy(pane)).not.toMatch(/close cards/)
  expect(await drawnBy(pane)).toMatch(/waiting since 14:00 UTC: needs owner paste/)

  await pane.press('security:T2')
  await pane.press('po:T1')
  expect(await drawnBy(pane)).toMatch(/^ {4}│ Status {7}waiting since 14:00 UTC by security\n {4}│ Note {9}needs owner paste\n/m)
  expect(await drawnBy(pane)).not.toMatch(/waiting since 14:00 UTC: needs owner paste/)
  expect((await drawnBy(pane)).match(/│ Status/g)).toHaveLength(2)
  expect(await pane.hotkey('close-cards')).toBe('c')

  await pane.press('close-cards')
  expect(await drawnBy(pane)).not.toMatch(/│ (Status|From)/)
  expect(await drawnBy(pane)).toMatch(/waiting since 14:00 UTC: needs owner paste/)
  expect(await drawnBy(pane)).not.toMatch(/close cards/)
})

test('the mode row draws its groups (the modes, the Done page, close cards, keys) a dim · between two on a row, none at a wrap', async () => {
  const pane = await showPane(webFiles(), WIDE)
  await pane.press('all')
  expect(await modeRows(pane)).toEqual(['[ mine ] [ all ] · [ done › ] · k: keys', ''])
  const dots = (await pane.runs()).filter(run => run.text === '·')
  expect(dots.map(run => run.dim)).toEqual([true, true])

  await pane.press('security:T2')
  expect(await modeRows(pane)).toEqual(['[ mine ] [ all ] · [ done › ] · [ close cards ] · k: keys', ''])
  // `[ mine ] [ all ] · [ done › ] · [ close cards ]` takes 47 of the 48 columns: `· k: keys` would run past them, so keys
  // starts the next row, with no `·` before it.
  pane.resize(50)
  expect(await modeRows(pane)).toEqual(['[ mine ] [ all ] · [ done › ] · [ close cards ]', 'k: keys'])
})

test('an open card draws each address its ref, note, proof and evidence hold as one link, the issue a GitHub task came from first', async () => {
  const pane = await showPane(
    filesOf([
      createLine('T1', { owner: 'po', by: 'github', at: NOW - HOUR, source: 'github', ref: 'gh:acme/app#12', title: 'Fix the sign-in' }),
      verifyingLine('T1', 'po', NOW, 'run https://ci.example/run/9 passes', 'review https://example.com/pr/7, then https://example.com/pr/7.', 'https://ci.example/run/9'),
    ]),
    WIDE,
  )
  const links = async () => (await pane.runs()).filter(run => run.href !== null).map(run => [run.href, run.text])
  expect(await links()).toEqual([])

  await pane.press('verifying:T1')
  // Each link's text is its address, whole in a pane this wide.
  expect(await links()).toEqual([
    ['https://github.com/acme/app/issues/12', 'https://github.com/acme/app/issues/12'],
    ['https://example.com/pr/7', 'https://example.com/pr/7'],
    ['https://ci.example/run/9', 'https://ci.example/run/9'],
  ])
  // A note's and a proof's words stay plain text, the addresses they hold among them; the proof in green.
  expect(await drawnBy(pane)).toMatch(/│ Note {9}review https:\/\/example\.com\/pr\/7, then/)
  expect((await pane.runs()).find(run => run.text === 'run https://ci.example/run/9 passes')).toMatchObject({ tone: 'success' })
})

/** T52 in po's list, planned after T50, itself after T58: a chain of ids to follow. */
const CHAIN = [
  createLine('T52', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Draw the pages', taskKeys: { after: ['T50'] } }),
  createLine('T50', { owner: 'etl', by: 'lead', at: NOW - HOUR, title: 'Load the feed', taskKeys: { after: ['T58'] } }),
  createLine('T58', { owner: 'etl', by: 'lead', at: NOW - 72 * HOUR, title: 'Read the source' }),
]
/** The switch's buttons, in the order drawn. */
const SWITCH_KEYS = ['overview', 'tasks', 'changes', 'log', 'inbox', 'team', 'meetings', 'stats', 'replies', 'queue']
/** The stops of the switch, the Find field and the mode buttons, `cards` being the close cards button's when one is open. */
const headKeys = (...cards: string[]) => [
  ...SWITCH_KEYS,
  ...['find-key', 'find', 'mine', 'all', 'done-page'],
  ...cards,
  'keys',
]
/** The head's rows over a page at the docked width, down to the mode buttons. */
const PAGE_TOP = [
  '[web] po',
  '[ Overview ] [ Tasks ] [ Changes ]',
  '[ Conversations ] [ Inbox (2) ] [ Teams ]',
  '[ Meetings ] [ Stats ] [ Replies ] [ Queue ]',
  's: Find id, title, owner, note…',
  'Keys are elsewhere',
  '[ mine ] [ all ] · [ done › ] · k: keys',
  '',
]

/** The keys of the presses that go to `to`: a task's id, or `file` for a reference file. */
const goesTo = async (pane: ShownPane, to: string) => (await pane.keys()).filter(key => key.startsWith(`goto:${to}:`))

/** The key of the one press that goes to `to`. */
async function goto(pane: ShownPane, to: string): Promise<string> {
  const [key, ...more] = await goesTo(pane, to)
  if (key === undefined || more.length > 0) throw new Error(`not one press on ${to}`)
  return key
}

/** The drawing without the blank rows under its last words. */
const drawnRows = async (pane: ShownPane) => (await drawnBy(pane)).trimEnd().split('\n')

/** The pane over CHAIN with the cards and pages `ids` opened, each from the one before. */
async function showChain(...ids: string[]) {
  const files = filesOf(CHAIN)
  const pane = await showPane(files)
  await pane.press('next:T52')
  for (const id of ids) await pane.press(await goto(pane, id))
  return { files, pane }
}

test("a task id in an open card opens that task's page: its title and card alone, under back, forward and a trail", async () => {
  const { pane } = await showChain('T50')
  // No status bar and no close cards on a page: the bar counts the list, and the page holds no card to close. Its card
  // names T58, planned first, T52, of another owner, which needs it, and the file it references.
  expect(await pane.keys()).toEqual([
    ...headKeys(),
    'back',
    'crumb:0',
    await goto(pane, 'T58'),
    await goto(pane, 'T52'),
    await goto(pane, 'file'),
    'act:note:T50',
    'act:next:T50',
  ])
  expect(await pane.hotkey('back')).toBe('b')

  await pane.press(await goto(pane, 'T58'))
  expect(await drawnRows(pane)).toEqual([
    ...PAGE_TOP,
    '[ ‹ back ]  forward ›',
    'Tasks › T50 › T58',
    '─'.repeat(COLUMNS),
    '',
    '○ T58  Read the source',
    'Status       not started since Sat 10-10 by lead',
    'Owner        etl',
    'Lead         lead',
    'Priority     3',
    'Class        Improvements',
    'Score        5',
    'Planned      this week',
    'Goal         G10.2',
    'Origin       Asked by owner, added by lead Sat',
    '             10-10',
    'Reference    docs/x.md',
    '[Note] [Next]',
  ])
})

test('back, forward and the trail step through the places; the list keeps the head while a page lies ahead, and Tasks clears it', async () => {
  const { pane } = await showChain('T50', 'T58')
  await pane.press('back')
  expect(await pane.lines()).toContain('○ T50  Load the feed')
  expect(await pane.hotkey('forward')).toBe('f')
  expect(await pane.lines()).toContain('Tasks › T50 › T58')

  await pane.press('forward')
  expect(await pane.lines()).toContain('○ T58  Read the source')
  await pane.press('crumb:1')
  expect(await pane.lines()).toContain('○ T50  Load the feed')

  // The Tasks crumb: the list, its bar and T52's card as they were, back dim and forward a press away.
  await pane.press('crumb:0')
  expect(await pane.keys()).toEqual([
    ...headKeys('close-cards'),
    'forward',
    'crumb:1',
    'crumb:2',
    'bar:not-started',
    'count:not-started',
    'next',
    'next:T52',
    await goto(pane, 'T50'),
    await goto(pane, 'file'),
    'act:note:T52',
    'act:next:T52',
  ])
  expect((await pane.runs()).find(run => run.text === '‹ back')).toMatchObject({ dim: true })
  expect(await pane.lines()).toContain('Tasks › T50 › T58')

  await pane.press('forward')
  expect(await pane.lines()).toContain('○ T50  Load the feed')
  await pane.press('tasks')
  expect(await drawnBy(pane)).not.toMatch(/‹ back|Tasks ›/)
  expect(await pane.keys()).toContain('next:T52')
})

test('mine and all show the list alone; a page whose task closed over 8 days ago says so', async () => {
  const { files, pane } = await showChain('T50')
  await pane.press('all')
  expect(await drawnBy(pane)).not.toMatch(/‹ back/)
  expect(await drawnBy(pane)).toMatch(/^○ T50  Load the feed/m)
  await pane.press('mine')
  expect(await drawnBy(pane)).not.toMatch(/‹ back/)

  await pane.press(await goto(pane, 'T50'))
  await pane.press(await goto(pane, 'T58'))
  files.write(EVENTS, [...CHAIN, statusLine('T58', 'etl', NOW - 9 * 24 * HOUR, 'done')].join('\n'))
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/^T58 left the pane's tasks: it closed over 8\s+days\s+ago\.$/m)
  expect((await pane.runs()).find(run => run.text.startsWith('T58 left'))).toMatchObject({ dim: true })
  await pane.press('back')
  // T50's page names T58 no more as a press: the snapshot no longer holds it. T52, which needs T50, still is one.
  expect((await pane.keys()).filter(key => key.startsWith('goto:'))).toEqual([await goto(pane, 'T52'), await goto(pane, 'file')])
})

test('a reference file in an open card opens as a page: its name, where it was read and its text, under back and the trail; back returns to the card', async () => {
  const files = filesOf(CHAIN)
  files.write('/work/docs/x.md', ['# Pages', '', 'Draw each task as a page,', '\tits card alone.'].join('\n'))
  const pane = await showPane(files)
  await pane.press('next:T52')
  await pane.press(await goto(pane, 'file'))
  expect(await drawnRows(pane)).toEqual([
    ...PAGE_TOP,
    '[ ‹ back ]  forward ›',
    'Tasks › x.md',
    '─'.repeat(COLUMNS),
    '',
    'docs/x.md',
    '/work/docs/x.md',
    '',
    '# Pages',
    '',
    'Draw each task as a page,',
    '  its card alone.',
  ])

  // Back on the list, the head stays while forward returns to the file.
  await pane.press('back')
  expect(await pane.keys()).toContain('forward')
  expect(await goesTo(pane, 'file')).toHaveLength(1)
})

test("a reference file's line: its page lands on the paragraph that holds it; a file not found lists where it was looked for", async () => {
  const files = filesOf([createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, title: 'Read the long brief', ref: 'docs/long.md:300; docs/gone.md' })])
  files.write('/work/docs/long.md', Array.from({ length: 400 }, (_, i) => `brief line ${i + 1}`).join('\n'))
  const pane = await showPane(files)
  await pane.press('next:T1')
  const [toLong = '', toGone = ''] = await goesTo(pane, 'file')

  await pane.press(toLong)
  // 400 lines with no blank line split every 50: line 300 sits in the block from line 251, far below the body's
  // top, and the step moves the body's window to start at that block.
  const shown = (await pane.lines()).map(line => /^brief line \d+/.exec(line)?.[0]).filter(line => line !== undefined)
  expect(shown[0]).toBe('brief line 251')
  expect(shown).toContain('brief line 260')

  await pane.press('back')
  await pane.press(toGone)
  expect(await pane.lines()).toContain('Not found. Looked for it at:')
  expect(await pane.lines()).toContain('/work/docs/gone.md')
})

test('minimized, the mark after the switch is a group of its own: a dim · before it on a shared row, none where it wraps', async () => {
  const pane = await showPane(webFiles(), { ...WIDE, paneSize: 'minimized' })
  const mark = 'minimized, press a view'
  const views = ['Overview', 'Tasks', 'Changes', 'Conversations', 'Inbox (2)', 'Teams', 'Meetings', 'Stats', 'Replies', 'Queue']
  const buttons = (...labels: string[]) => labels.map(label => `[ ${label} ]`).join(' ')

  expect((await drawnRows(pane)).at(-1)).toBe(`${buttons(...views)} · ${mark}`)
  const runs = await pane.runs()
  expect(runs.find(run => run.text.trim() === '·')).toMatchObject({ dim: true })
  expect(runs.find(run => run.text === mark)).toMatchObject({ dim: true })
  // In 48 columns the mark fits beside no wrapped row: `[ Meetings ] [ Stats ] [ Replies ] [ Queue ]` takes 44 cells of them.
  pane.resize(50)
  expect((await drawnRows(pane)).slice(-4)).toEqual([buttons(...views.slice(0, 3)), buttons(...views.slice(3, 6)), buttons(...views.slice(6)), mark])
  // In 21 columns `· minimized, press a view` fits beside no button: the mark starts a row, with no `·` before it.
  pane.resize(23)
  expect(await drawnBy(pane)).not.toMatch(/·/)
  const narrow = await drawnRows(pane)
  expect(narrow.slice(0, -1).join('\n')).toBe(
    ['[ Overview ]', '[ Tasks ] [ Changes ]', '[ Conversations ]', '[ Inbox (2) ]', '[ Teams ]', '[ Meetings ]', '[ Stats ] [ Replies ]', '[ Queue ]'].join('\n'),
  )
  expect(narrow.at(-1)).toMatch(/^minimized, press a/)
})

test('typing in the Find field draws the matches; Enter opens the one match and leaves more to the ring, back returns, clear or an empty field closes the search', async () => {
  const pane = await showPane(filesOf(CHAIN))
  expect(await pane.field()).toMatchObject({ key: 'find', text: '', submitLabel: 'open' })
  expect(await pane.hotkey('find-key')).toBe('s')
  expect(await pane.keys()).not.toContain(FIND_CLEAR_KEY)
  expect(await pane.keys()).toContain('next:T52')

  await pane.type('etl the')
  // Typing starts no round: the same key, the same empty text, so an engine keeps every key typed in it.
  expect(await pane.field()).toMatchObject({ key: 'find', text: '', submitLabel: 'to the results' })
  expect(await pane.keys()).toContain(FIND_CLEAR_KEY)
  // The count, then the active matches in plan order, each a press with a dim line of whose it is.
  expect((await drawnRows(pane)).slice(4)).toEqual([
    's: Find id, title, owner, note… [ clear ]',
    'Keys are elsewhere',
    '[ mine ] [ all ] · [ done › ] · k: keys',
    '',
    '2 tasks match',
    '',
    '○ T58  Read the source',
    "       etl's",
    '',
    '○ T50  Load the feed',
    "       etl's",
  ])
  // The words that matched underlined: `the` in the title, `etl` in the dim line of whose it is.
  const matched = (await pane.runs()).filter(run => run.underline)
  expect(matched.map(run => [run.text, run.dim])).toEqual([
    ['the', false],
    ['etl', true],
    ['the', false],
    ['etl', true],
  ])

  // Two matches: Enter opens no page.
  await pane.enter('etl the')
  expect(await pane.keys()).not.toContain('back')
  expect(await pane.field()).toMatchObject({ key: 'find', text: '' })
  // A press on a result: its page, under a fresh field, empty, as typing there opens a search past the page.
  await pane.press('search:T50')
  expect(await pane.lines()).toContain('○ T50  Load the feed')
  expect(await pane.keys()).toContain('back')
  expect(await pane.field()).toMatchObject({ key: 'find:1', text: '' })

  // Back on the search, a fresh field holding its words.
  await pane.press('back')
  expect(await pane.field()).toMatchObject({ key: 'find:2', text: 'etl the' })
  expect(await pane.lines()).toContain('Tasks › Search "etl the" › T50')
  await pane.press('search:T58')
  expect(await pane.lines()).toContain('○ T58  Read the source')
  await pane.press('back')
  expect(await pane.field()).toMatchObject({ key: 'find:4', text: 'etl the' })

  await pane.press(FIND_CLEAR_KEY)
  expect(await pane.field()).toMatchObject({ key: 'find:5', text: '' })
  expect(await pane.keys()).not.toContain(FIND_CLEAR_KEY)
  expect(await pane.keys()).toContain('next:T52')

  await pane.type('nothing-here')
  expect(await drawnBy(pane)).toMatch(/^Nothing matches./m)
  await pane.type('')
  expect(await pane.field()).toMatchObject({ key: 'find:5', text: '' })
  expect(await pane.keys()).toContain('next:T52')

  // mine or all from a search shows the list alone, under a fresh, empty field.
  await pane.type('etl')
  await pane.press('all')
  expect(await pane.field()).toMatchObject({ key: 'find:6', text: '' })
  expect(await pane.keys()).not.toContain(FIND_CLEAR_KEY)

  // Enter on words one task matches opens its page.
  await pane.enter('feed')
  expect(await pane.lines()).toContain('○ T50  Load the feed')
  expect(await pane.keys()).toContain('back')
})

/** CHAIN with a task of po's done today and one dropped last week. */
const FINISHED = [
  ...CHAIN,
  createLine('T7', { owner: 'po', by: 'po', at: NOW - 120 * HOUR, title: 'Fix the loader' }),
  statusLine('T7', 'po', NOW - 2 * HOUR, 'done', 'fed the loader'),
  createLine('T9', { owner: 'po', by: 'po', at: NOW - 120 * HOUR, title: 'Feed the pages' }),
  statusLine('T9', 'po', NOW - 96 * HOUR, 'dropped', 'folded into the feed'),
]

test('done (h) opens the Done page at the week of now; prev (p) and next (l) step weeks; a row opens its page; back returns', async () => {
  const pane = await showPane(filesOf(FINISHED))
  expect(await pane.stop('done-page')).toBe('[ done › ]')
  expect(await pane.hotkey('done-page')).toBe('h')

  await pane.press('done-page')
  expect(await pane.hotkey('prev')).toBe('p')
  // The newest week has no next: dim words, no press.
  expect(await pane.keys()).not.toContain('next')
  expect((await pane.runs()).find(run => run.text === 'next ›')).toMatchObject({ dim: true })
  const today = [
    'Done · po · 1 done · 0 dropped',
    '',
    '▾ Today so far · Tue 10-13 · 1 done',
    '  Owner asked (1)',
    '    ✓ T7  Fix the loader               12:00 UTC',
  ]
  expect(await drawnRows(pane)).toEqual([
    ...PAGE_TOP,
    '[ ‹ back ]  forward ›',
    'Tasks › Done 10-13',
    '─'.repeat(COLUMNS),
    '',
    '[ ‹ prev ]  week of Tue 10-13  next ›',
    '',
    ...today,
  ])

  // The week before: the tasks' week tag is Tuesday's, so the weeks are; T9 dropped on Friday, in a group that starts closed.
  await pane.press('prev')
  expect(await drawnBy(pane)).toMatch(/week of Tue 10-06/)
  expect(await pane.lines()).toContain('▾ Fri 10-09 · 0 done')
  expect(await pane.keys()).not.toContain('done-page:T9')

  // A press opens the group, and a row opens its task's page; back returns to the week it was opened from, still open.
  await pane.press('done-group:2026-10-09:dropped')
  await pane.press('done-page:T9')
  expect(await pane.lines()).toContain('✗ T9  Feed the pages')
  await pane.press('back')
  expect(await drawnBy(pane)).toMatch(/week of Tue 10-06/)
  expect(await pane.keys()).toContain('done-page:T9')

  // The oldest week: no prev, and where the pane stops holding finished tasks.
  await pane.press('prev')
  expect(await pane.keys()).not.toContain('prev')
  expect((await pane.runs()).find(run => run.text === '‹ prev')).toMatchObject({ dim: true })
  expect(await pane.stop('next')).toBe('[ next › ]')
  expect(await pane.hotkey('next')).toBe('l')
  expect(await drawnBy(pane)).toMatch(/week of Tue 09-29/)
  expect(await drawnBy(pane)).toMatch(/^The pane holds tasks finished since Mon/m)

  await pane.press('next')
  await pane.press('next')
  expect(await drawnBy(pane)).toMatch(/week of Tue 10-13/)
  // A step changes the week in place: back returns to the list, which keeps the head while the places ahead stay, the
  // Done page and T9's (forward returns to them).
  await pane.press('back')
  expect(await pane.lines()).toContain('Tasks › Done 10-13 › T9')
  expect(await drawnBy(pane)).not.toMatch(/week of/)
  expect(await pane.keys()).toContain('next:T52')
})

test('keys (k) opens the Keys page, every key the pane answers in a grid at the body width under Tasks › Keys; back returns', async () => {
  const pane = await showPane(filesOf(CHAIN))
  expect(await pane.hotkey('keys')).toBe('k')

  await pane.press('keys')
  const pair = (left: string, right: string) => `${left.padEnd(18)}${right}`
  expect(await drawnRows(pane)).toEqual([
    ...PAGE_TOP,
    '[ ‹ back ]  forward ›',
    'Tasks › Keys',
    '─'.repeat(COLUMNS),
    '',
    pair('z  Overview', 't  Tasks'),
    pair('d  Changes', 'g  Conversations'),
    pair('u  Inbox', 'e  Teams'),
    pair('j  Meetings', 'r  Stats'),
    `${'x  Replies'.padEnd(18)}9  Queue`,
    '',
    pair('s  Find', 'm  mine'),
    pair('a  all', 'h  done'),
    pair('c  close cards', 'k  keys'),
    '',
    pair('b  back', 'f  forward'),
    pair('p  week before', 'l  week after'),
    '',
    'o v w i n  only that status; again shows all',
  ])

  // Pressed again it stays; back returns to the list, the Keys page a step ahead.
  await pane.press('keys')
  await pane.press('back')
  expect(await pane.keys()).toContain('next:T52')
  expect(await pane.lines()).toContain('Tasks › Keys')
})

test("the Keys page names every key a button of the pane answers, and each key it names but the status bar's is drawn", async () => {
  const pane = await showPane(filesOf(FINISHED))
  const seen = new Set<string>()
  const look = async () => {
    for (const key of await pane.keys()) {
      const hotkey = await pane.hotkey(key)
      if (hotkey !== null) seen.add(hotkey)
    }
  }
  await look()
  // A card open (close cards), the Done page (back, prev), the week before (next), the list again (forward), then
  // each other view.
  for (const key of ['next:T52', 'done-page', 'prev', 'back', 'changes', 'log', 'inbox', 'team', 'meetings', 'stats', 'replies', 'queue']) {
    await pane.press(key)
    await look()
  }
  const named = KEY_GROUPS.flatMap(group => group.entries.map(entry => entry.key))
  expect([...seen].filter(key => !named.includes(key) && !barKeys().split(' ').includes(key))).toEqual([])
  expect(named.filter(key => !seen.has(key))).toEqual([])
})

/** A session of team acme, its team tree's folders beside it. */
const IN_ACME = { ...WIDE, team: 'acme', teams: ['acme', 'tools', 'other'] }
const API_INBOX = `${TEAMS}/acme/state/inbox/api.md`

/** A hire log record as teamrig writes it to hires.jsonl: its format, and its time as an ISO string. */
const hiringLine = (record: HireRecord | RetireRecord): string => JSON.stringify({ v: 2, ...record, at: iso(record.at) })

/**
 * The files of team acme: lead over web, web a sub-lead over api and ui; ui hired, qa hired and retired. Its child
 * team tools, and another root team, other, another project's.
 */
function acmeFiles(): MemoryFiles {
  const files = new MemoryFiles()
  const acme = { team: { id: 'acme' }, sessions: ['lead', 'web', 'api', 'ui'], roles: { lead: 'lead' }, leads: { web: ['api', 'ui'] } }
  files.write(`${TEAMS}/acme/config.json`, JSON.stringify(acme))
  files.write(`${TEAMS}/acme/state/events.jsonl`, createLine('T7', { owner: 'api', by: 'lead', at: NOW - HOUR, title: 'Add the route' }))
  files.write(
    `${TEAMS}/acme/state/hires.jsonl`,
    [hiringLine(hire('ui', NOW - 96 * HOUR)), hiringLine(hire('qa', NOW - 90 * HOUR)), hiringLine(retire('qa', NOW - 60 * HOUR))].join('\n'),
  )
  files.write(`${TEAMS}/tools/config.json`, JSON.stringify({ team: { id: 'tools', parent: 'acme' }, sessions: ['boss'], roles: { lead: 'boss' } }))
  files.write(`${TEAMS}/other/config.json`, JSON.stringify({ team: { id: 'other' }, sessions: ['lead'], roles: { lead: 'lead' } }))
  return files
}

/** acmeFiles with three lines in api's inbox, the first of them read. */
function acmeInboxFiles(): MemoryFiles {
  const files = acmeFiles()
  files.write(`${TEAMS}/acme/state/inbox-marks.jsonl`, markLine('api', 1, S2, NOW, 'line one'))
  files.write(API_INBOX, ['line one', '', 'line two', 'line three'].join('\n'))
  return files
}

/** Whether a drawn line, trimmed, matches `pattern`. */
const drawsLine = async (pane: ShownPane, pattern: RegExp) => (await pane.lines()).some(line => pattern.test(line.trim()))

/** Presses the first stop drawn whose key starts with `start`. */
async function pressFrom(pane: ShownPane, start: string): Promise<void> {
  const key = (await pane.keys()).find(found => found.startsWith(start))
  if (key === undefined) throw new Error(`no press on ${start}`)
  await pane.press(key)
}

test("the Teams tab lists the tree of teams the session's team is in; a press on a row closes or opens what lies under it", async () => {
  const pane = await showPane(acmeFiles(), IN_ACME)

  await pane.press('team')
  expect(await drawsLine(pane, /^▾ acme · 4 active · 1 retired \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /● acme-api \[Wake\] \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /● acme-ui \[Wake\] \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /▸ retired \(1\)$/)).toBe(true)
  expect(await drawsLine(pane, /○ acme-qa/)).toBe(false)
  expect(await drawsLine(pane, /▾ tools · 1 active · 0 retired \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /\bother\b/)).toBe(false)
  expect(await drawnBy(pane)).not.toMatch(/Add the route/)

  // web leads, so its row holds two presses: its mark closes what it leads and a second opens it again, its name opens its
  // card. The retired group's row opens the retired sessions; api's name opens api's card, as every session's does.
  await pressFrom(pane, 'team:session:acme/web:')
  expect(await drawsLine(pane, /● acme-api \[Wake\] \[Stats\]$/)).toBe(false)
  expect(await drawsLine(pane, /▸ ● acme-web \(2\) · sub-lead \[Wake\] \[Stats\]$/)).toBe(true)
  await pressFrom(pane, 'team:session:acme/web:')
  expect(await drawsLine(pane, /● acme-api \[Wake\] \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /│ Role {9}sub-lead · leads 2 sessions$/)).toBe(false)
  await pressFrom(pane, 'team:card:session:acme/web:')
  expect(await drawsLine(pane, /│ Role {9}sub-lead · leads 2 sessions$/)).toBe(true)
  await pane.press('retired:acme')
  expect(await drawsLine(pane, /○ acme-qa \[Stats\]$/)).toBe(true)
  await pressFrom(pane, 'team:card:session:acme/api:')
  expect(await drawsLine(pane, /│ Led by {7}web, then lead$/)).toBe(true)
  expect(await drawsLine(pane, /│ Now {10}nothing in progress$/)).toBe(true)
  expect(await drawsLine(pane, /│ Tasks {8}1 active · 0 done in 8 days$/)).toBe(true)
})

test("a session's card counts its unread inbox lines, and a press on the count opens that inbox at the first of them", async () => {
  const pane = await showPane(acmeInboxFiles(), IN_ACME)

  await pane.press('team')
  await pressFrom(pane, 'team:card:session:acme/api:')
  expect(await drawsLine(pane, /│ Inbox {8}2 unread$/)).toBe(true)
  await pressFrom(pane, 'goto:inbox:session:acme/api:')
  expect(await pane.lines()).toContain('inbox/api.md')
  expect(await pane.lines()).toContain(`${API_INBOX} · line 3`)
  // Landing on its first unread line, drawn bold.
  expect(await isBold(pane, 'line two')).toBe(true)
})

test("the Teams tab's Find field draws the sessions it names under their leaders; Enter on one opens its card, and back from a page the card opens shows the tasks list", async () => {
  const pane = await showPane(acmeInboxFiles(), IN_ACME)

  await pane.press('team')
  expect(await pane.field()).toMatchObject({ key: 'find', placeholder: 'id, name, role, scope…', text: '' })
  await pane.type('api')
  // The count, then api under its team and the leaders over it; the sessions and teams it leads nowhere near are not drawn.
  expect(await drawsLine(pane, /^1 session matches$/)).toBe(true)
  expect(await drawsLine(pane, /● acme-api \[Wake\] \[Stats\]$/)).toBe(true)
  expect(await drawsLine(pane, /● acme-web\b/)).toBe(true)
  expect(await drawsLine(pane, /● acme-ui\b/)).toBe(false)
  expect(await drawsLine(pane, /\btools\b/)).toBe(false)
  expect(await pane.field()).toMatchObject({ key: 'find', submitLabel: 'open' })

  // Enter on the one match opens its card, and Enter again leaves it open.
  await pane.enter('api')
  expect(await drawsLine(pane, /│ Led by {7}web, then lead$/)).toBe(true)
  await pane.enter('api')
  expect(await drawsLine(pane, /│ Led by {7}web, then lead$/)).toBe(true)

  // The card's inbox count opens that inbox in the Tasks view; back shows the tasks list, never the Teams tab's search
  // drawn as one of tasks.
  await pressFrom(pane, 'goto:inbox:')
  expect(await pane.lines()).toContain('inbox/api.md')
  await pane.press('back')
  expect(await drawsLine(pane, /match/)).toBe(false)
  expect(await pane.lines()).not.toContain('inbox/api.md')
  expect(await pane.keys()).toContain('mine')
})

test("the Teams tab and the Tasks view share one search: a switch between them closes it, so neither draws the other's", async () => {
  const pane = await showPane(acmeFiles(), IN_ACME)

  await pane.press('team')
  await pane.type('api')
  expect(await drawsLine(pane, /^1 session matches$/)).toBe(true)
  await pane.press('tasks')
  expect(await drawsLine(pane, /match/)).toBe(false)
  // The closed search draws the field in a new round, empty, so an engine drops what was typed in it.
  expect(await pane.field()).toMatchObject({ key: 'find:1', text: '' })

  await pane.type('route')
  expect(await drawsLine(pane, /^1 task matches$/)).toBe(true)
  await pane.press('team')
  expect(await drawsLine(pane, /match/)).toBe(false)
  expect(await drawsLine(pane, /^▾ tools · 1 active · 0 retired \[Stats\]$/)).toBe(true)
})

/** Tall enough to hold every Stats section. */
const TALL = 140

/** Whether the switch marks the view its button `label` names as the one shown. */
const shows = async (pane: ShownPane, label: string) => await isBold(pane, `[ ${label} ]`)

test("a press on a Health count lists its tasks under back and the trail `Stats › Active (1)`; back shows the numbers, a held task's row opens its page", async () => {
  // Team web's register holds T1, open, which teamrig's stats name.
  const files = filesOf([createLine('T1', { owner: 'web', by: 'lead', at: NOW - HOUR, title: 'Ship the pricing page' })])
  files.write(CONFIG, '{}')
  const pane = await showPane(files, { ...WIDE, rows: TALL, stats: servedStats([PRICING_TASK]) })
  await pane.press('stats')
  expect(await pane.keys()).not.toContain('back')

  await pressFrom(pane, 'stats:list:active:')
  expect(await pane.stop('back')).toBe('[ ‹ back ]')
  expect(await pane.hotkey('back')).toBe('b')
  expect(await drawsLine(pane, /^Stats › Active \(1\)$/)).toBe(true)
  expect(await drawsLine(pane, /^The active tasks in web, p1 first, then by due date\.$/)).toBe(true)
  expect(await drawsLine(pane, /^○ T1 {2}Ship the pricing page$/)).toBe(true)
  expect(await drawsLine(pane, /^Health$/)).toBe(false)
  expect((await pane.keys()).filter(key => key.startsWith('stats:list:active:'))).toEqual([])

  await pane.press('back')
  expect(await pane.keys()).not.toContain('back')
  expect(await drawsLine(pane, /^Health$/)).toBe(true)

  await pressFrom(pane, 'stats:list:active:')
  await pane.press('stats:list:web/T1')
  expect(await shows(pane, 'Tasks')).toBe(true)
  expect(await drawnBy(pane)).toMatch(/Ship the pricing page/)
})

/** The pane of a session of team acme on the Teams tab, over `files`. */
async function showTeams(files: MemoryFiles = acmeFiles()): Promise<ShownPane> {
  const pane = await showPane(files, { ...IN_ACME, rows: TALL })
  await pane.press('team')
  return pane
}

test("[Stats] on a team's row opens the Stats tab on that team, on a session's on that session, under back and the trail `Teams › Stats`; back shows the Teams tab", async () => {
  const pane = await showTeams()
  expect(await pane.keys()).not.toContain('back')

  await pressFrom(pane, 'stats:open:team:acme:')
  expect(await shows(pane, 'Stats')).toBe(true)
  expect(await drawsLine(pane, /^Scope {2}\[acme\]/)).toBe(true)
  expect(await pane.stop('back')).toBe('[ ‹ back ]')
  expect(await pane.hotkey('back')).toBe('b')
  expect(await drawsLine(pane, /^Teams › Stats$/)).toBe(true)

  await pane.press('back')
  expect(await shows(pane, 'Teams')).toBe(true)
  expect(await pane.keys()).not.toContain('back')

  await pressFrom(pane, 'stats:open:session:acme/api:')
  expect(await drawsLine(pane, /^Scope .*\[api ×\]$/)).toBe(true)
})

test('back from a Stats tab a Teams row opened brings that row into a dock too short to hold the tree', async () => {
  const files = acmeFiles()
  const sessions = Array.from({ length: 60 }, (_, i) => `s${i + 1}`)
  files.write(`${TEAMS}/acme/config.json`, JSON.stringify({ team: { id: 'acme' }, sessions: ['lead', ...sessions], roles: { lead: 'lead' } }))
  const pane = await showTeams(files)
  await pressFrom(pane, 'stats:open:session:acme/s50:')
  pane.resize(WIDE.columns, 40)

  await pane.press('back')
  expect(await drawsLine(pane, /● acme-s50\b/)).toBe(true)
  expect(await drawsLine(pane, /● acme-s1\b/)).toBe(false)
})

test("the Stats switch button drops a Teams row's back, the tab staying on the row's scope", async () => {
  const pane = await showTeams()
  await pressFrom(pane, 'stats:open:team:acme:')

  await pane.press('stats')
  expect(await pane.keys()).not.toContain('back')
  expect(await drawnBy(pane)).not.toMatch(/Teams › Stats/)
  expect(await drawsLine(pane, /^Scope {2}\[acme\]/)).toBe(true)
})

test("a Health count's list opened under a Teams row's back keeps its own back first; a second back leaves for the Teams tab", async () => {
  const pane = await showTeams()
  await pressFrom(pane, 'stats:open:team:acme:')

  await pressFrom(pane, 'stats:list:active:')
  expect(await drawsLine(pane, /^Stats › Active/)).toBe(true)

  await pane.press('back')
  expect(await shows(pane, 'Stats')).toBe(true)
  expect(await drawsLine(pane, /^Teams › Stats$/)).toBe(true)

  await pane.press('back')
  expect(await shows(pane, 'Teams')).toBe(true)
})

test("[Stats] on a Teams row shows the tab's numbers, never a Health count's list left open there", async () => {
  const pane = await showTeams()
  await pane.press('stats')
  await pressFrom(pane, 'stats:list:active:')
  await pane.press('team')

  await pressFrom(pane, 'stats:open:team:acme:')
  expect(await drawsLine(pane, /^Teams › Stats$/)).toBe(true)
  expect(await drawsLine(pane, /^Health$/)).toBe(true)
})

test('the six sections after Flow draw folded, each header alone answering; a press opens one, and a name in People scopes the tab to that session', async () => {
  // teamrig's stats of team web count T1, opened with no goal and done by api.
  const done = statsTask('T1', { title: { text: 'Ship the pricing page', source: 'team' }, status: 'done' })
  const files = filesOf([])
  files.write(CONFIG, '{}')
  const pane = await showPane(files, {
    ...WIDE,
    rows: TALL,
    stats: servedStats([done], {
      all: { active: 0, leadTime: { count: 1, median: 0, p85: 0 }, cycleTime: { count: 0, median: null, p85: null }, overdue: { count: 0, p1: 0 }, due: { total: 0, onTime: 0 } },
      neverStarted: 1,
      people: [{ team: 'web', session: 'api', done: 1 }],
    }),
  })
  await pane.press('stats')
  for (const head of [
    /^▸ New work · 1 in 7 d · 1 with no goal$/,
    /^▸ Speed · lead time median 0\.0 d · 1 never started$/,
    /^▸ Delays · 0 overdue$/,
    /^▸ Waits · 0 waiting · owner decisions 0$/,
    /^▸ Bugs · 0 active · opened 0, fixed 0 in 7 d$/,
    /^▸ People · done in 7 d · 1 session$/,
  ]) {
    expect(await drawsLine(pane, head)).toBe(true)
  }
  expect((await pane.keys()).filter(key => key.startsWith('stats:session:web/api:'))).toEqual([])

  await pane.press('stats:people')
  expect(await drawsLine(pane, /^▾ People · done in 7 d · 1 session$/)).toBe(true)
  await pressFrom(pane, 'stats:session:web/api:')
  expect(await drawsLine(pane, /^Scope {2}web {2}\[api ×\]$/)).toBe(true)
})

const TURN_LOG = `${TEAMS}/web/state/turn-log`
const LEAD_HOUR = `${TURN_LOG}/lead/2026-10-13T13.jsonl`
const API_HOUR = `${TURN_LOG}/api/2026-10-13T13.jsonl`

/** A turn log line as teamrig writes it, `minutes` before NOW. */
function turnLine(minutes: number, kind: 'prompt' | 'reply' | 'clear', text: string): string {
  return JSON.stringify({ v: 1, at: iso(NOW - minutes * 60_000), kind, text, claude: 'c-1' })
}

/** What api's log holds: a prompt, its reply, a clear. */
const API_LINES = [turnLine(40, 'prompt', 'Ship the log view'), turnLine(39, 'reply', 'Shipped it'), turnLine(38, 'clear', 'context cleared (/clear)')]

/**
 * A tab tied to no session of team web, whose config keeps the turn log 2 h, with turn logs for lead, then api, in the
 * hour before NOW and `events` for its register.
 */
async function showLogs(options: { readonly events?: readonly string[]; readonly columns?: number } = {}) {
  const files = new MemoryFiles()
  files.write(CONFIG, JSON.stringify({ turnLog: { keepHours: 2 } }))
  files.write(EVENTS, (options.events ?? [createLine('T7', { owner: 'web', by: 'lead', at: NOW - HOUR, title: 'Ship the team register' })]).join('\n'))
  files.write(LEAD_HOUR, [turnLine(50, 'prompt', 'Plan the week'), turnLine(49, 'reply', 'Planned')].join('\n'))
  files.write(API_HOUR, API_LINES.join('\n'))
  return { files, pane: await showPane(files, { columns: options.columns ?? 50 }) }
}

/** The keys of the stops that start with `prefix`, top to bottom. */
const keysUnder = async (pane: ShownPane, prefix: string) => (await pane.keys()).filter(key => key.startsWith(prefix))

test('the Log view lists each conversation of its kept hours, the newest last line first, each titled by how it opened', async () => {
  const { files, pane } = await showLogs()
  await pane.press('log')
  expect(await drawnBy(pane)).not.toMatch(/Ship the team register/)
  expect(await keysUnder(pane, 'log:conv:')).toEqual(['log:conv:api:c-1', 'log:conv:lead:c-1'])
  expect(await pane.lines()).toContain('Ship the log view')
  expect(await pane.lines()).toContain('Plan the week')

  // A new prompt moves its session up on the next poll; Tasks leaves the Log view, and as the session has no area,
  // all shows its team's tasks again.
  files.write(LEAD_HOUR, [turnLine(50, 'prompt', 'Plan the week'), turnLine(1, 'prompt', 'Review the plan')].join('\n'))
  await pane.poll(POLL_MS)
  expect(await keysUnder(pane, 'log:conv:')).toEqual(['log:conv:lead:c-1', 'log:conv:api:c-1'])
  expect(await pane.lines()).toContain('lead · 13:10 UTC–13:59 UTC · 2 lines')
  await pane.press('tasks')
  expect(await pane.lines()).not.toContain('lead · 13:10 UTC–13:59 UTC · 2 lines')
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/Ship the team register/)
})

test('a press on a conversation opens its page: its title, its lines oldest first, under back, kept current; back returns to the list', async () => {
  const { files, pane } = await showLogs(WIDE)
  await pane.press('log')
  await pane.press('log:conv:api:c-1')
  expect(await pane.keys()).toEqual([...SWITCH_KEYS, 'back'])
  expect(await drawnBy(pane)).not.toMatch(/^lead · /m)
  // Under back, the trail says where the page is, as a task's page does.
  expect(await pane.lines()).toContain('Conversations › Ship the log view')
  expect(await pane.lines()).toContain('api · last 2 h · 3 lines, the newest last')
  const lines = async () => (await pane.lines()).filter(line => /^(owner|Claude) · |^── |^Ship|^Next/.test(line))
  expect(await lines()).toEqual([
    'Ship the log view',
    'owner · 13:20 UTC',
    'Ship the log view',
    'Claude · 13:21 UTC',
    'Shipped it',
    '── 13:22 UTC · context cleared (/clear) ──',
  ])

  files.write(API_HOUR, [...API_LINES, turnLine(2, 'prompt', 'Next step')].join('\n'))
  await pane.poll(POLL_MS)
  expect((await lines()).at(-1)).toBe('Next step')

  await pane.press('back')
  // The list draws the Find field again (s: Find before it), the page none.
  expect(await pane.keys()).toEqual([...SWITCH_KEYS, 'find-key', 'find:1', 'log:conv:api:c-1', 'log:conv:lead:c-1'])

  // Log from a page shows the list too.
  await pane.press('log:conv:api:c-1')
  expect(await drawnBy(pane)).not.toMatch(/^lead · /m)
  await pane.press('log')
  expect(await drawnBy(pane)).toMatch(/^lead · /m)
})

test("the Log view's Find field draws the conversations it names; Enter on one opens its page, and back shows the search again", async () => {
  const { pane } = await showLogs(WIDE)
  await pane.press('log')
  expect(await pane.field()).toMatchObject({ key: 'find', placeholder: 'task, title, session…', text: '' })
  await pane.type('api')
  // The count, then the one conversation it names; the list's rows are not drawn.
  expect(await pane.lines()).toContain('1 conversation matches')
  expect(await pane.lines()).toContain('Ship the log view')
  expect(await pane.lines()).not.toContain('Plan the week')
  expect(await keysUnder(pane, 'log')).toEqual(['log', 'log-search:api:c-1'])
  expect(await pane.field()).toMatchObject({ submitLabel: 'open' })

  // Enter on the one match opens its page, which draws no field.
  await pane.enter('api')
  expect(await pane.lines()).toContain('api · last 2 h · 3 lines, the newest last')
  expect(await pane.keys()).toContain('back')
  expect(await pane.field()).toBe(null)
  // Back shows the search again, in a fresh field holding its words.
  await pane.press('back')
  expect(await pane.lines()).toContain('1 conversation matches')
  expect(await pane.field()).toMatchObject({ key: 'find:1', text: 'api' })

  // Words both conversations hold: Enter leaves the results to the ring and opens no page.
  await pane.type('the')
  expect(await pane.lines()).toContain('2 conversations match')
  expect(await keysUnder(pane, 'log-search:')).toEqual(['log-search:api:c-1', 'log-search:lead:c-1'])
  expect(await pane.field()).toMatchObject({ key: 'find:1', submitLabel: 'to the results' })
  await pane.enter('the')
  expect(await pane.keys()).not.toContain('back')
  // A press on a result opens its page.
  await pane.press('log-search:lead:c-1')
  expect(await pane.lines()).toContain('lead · last 2 h · 2 lines, the newest last')

  // Another view and back to Log: the list, the search gone.
  await pane.press('tasks')
  await pane.press('log')
  expect(await drawnBy(pane)).not.toMatch(/match/)
  expect(await pane.lines()).toContain('Plan the week')
})

test("the Log view titles a conversation by the task its session worked while it ran, from the register's events", async () => {
  const { pane } = await showLogs({
    events: [
      createLine('T8', { owner: 'lead', by: 'lead', at: NOW - HOUR, title: 'Plan the week ahead' }),
      statusLine('T8', 'lead', NOW - 45 * 60_000, 'in-progress'),
    ],
  })
  await pane.press('log')
  expect(await pane.lines()).toContain('T8 Plan the week ahead')
  expect(await pane.lines()).not.toContain('Plan the week')
  expect(await pane.lines()).toContain('Ship the log view')
})

/** The files of webFiles, the session's folder /work a repo's root. */
function repoFiles(): MemoryFiles {
  const files = webFiles()
  files.write('/work/.git', 'gitdir')
  return files
}

test("the Changes view lists each repo's changed files with their lines, counted on the switch", async () => {
  const pane = await showPane(repoFiles(), { git: new FakeGit(WORK_REPO) })
  expect(await pane.stop('changes')).toBe('[ Changes 3 ]')
  await pane.press('changes')
  const lines = await pane.lines()
  expect(await drawnBy(pane)).toMatch(/^work · branch pane-v2 · 3 files/m)
  expect(lines).toContain('changed  hooks/a.ts +4 -1')
  // Too long for the dock's 50 columns, the rename's row goes on under its path.
  const renamed = lines.indexOf('renamed  hooks/new.ts +2 -2 ← hooks/old.ts')
  expect(renamed).toBeGreaterThan(-1)
  expect(lines[renamed + 1]).toBe('         (staged)')
  expect(lines).toContain('new      tests/ +9 (not in git yet)')
  // Only the first repo with a diff to open says a press opens one.
  expect(lines).toContain('click a file for its diff')
  expect(await drawnBy(pane)).not.toMatch(/Ship the task pane/)

  await pane.press('tasks')
  expect(await drawnBy(pane)).toMatch(/Ship the task pane/)
})

test("the Changes view's Find field draws the files it names; Enter on one opens its diff, and another view closes the search", async () => {
  const patch = ['diff --git a/hooks/a.ts b/hooks/a.ts', '--- a/hooks/a.ts', '+++ b/hooks/a.ts', '@@ -1,2 +1,2 @@', ' const x = 1', '-const y = 2', '+const y = 3', ''].join('\n')
  const pane = await showPane(repoFiles(), { ...WIDE, git: new FakeGit({ ...WORK_REPO, patches: { 'hooks/a.ts': patch } }) })
  await pane.press('changes')
  expect(await pane.field()).toMatchObject({ key: 'find', placeholder: 'path, repo, branch…', text: '' })
  await pane.type('hooks')
  // The count, then the two files it names over their repo and branch; the list's repo header is not drawn.
  expect(await pane.lines()).toContain('2 files match')
  expect(await pane.lines()).toContain('renamed  hooks/new.ts +2 -2 ← hooks/old.ts (staged)')
  expect(await pane.lines()).toContain('         work · branch pane-v2')
  expect(await drawnBy(pane)).not.toMatch(/3 files/)
  expect(await keysUnder(pane, 'changes-search:')).toEqual(['changes-search:/work:hooks/a.ts', 'changes-search:/work:hooks/new.ts'])
  expect(await pane.field()).toMatchObject({ submitLabel: 'to the results' })
  // Enter on more matches opens no diff.
  await pane.enter('hooks')
  expect(await drawnBy(pane)).not.toMatch(/-const y = 2/)

  // Enter on the one match opens its diff under it, and Enter again leaves it open.
  await pane.type('a.ts')
  expect(await pane.lines()).toContain('1 file matches')
  expect(await pane.field()).toMatchObject({ submitLabel: 'open' })
  await pane.enter('a.ts')
  expect(await pane.lines()).toContain('   -const y = 2')
  await pane.enter('a.ts')
  expect(await pane.lines()).toContain('   -const y = 2')
  // A press on the result closes it.
  await pane.press('changes-search:/work:hooks/a.ts')
  expect(await drawnBy(pane)).not.toMatch(/-const y = 2/)

  // An untracked folder is found, with no diff to open.
  await pane.type('tests')
  expect(await pane.lines()).toContain('new      tests/ +9 (not in git yet)')
  expect(await keysUnder(pane, 'changes-search:')).toEqual([])

  // Another view and back to Changes: the list, the search gone.
  await pane.press('tasks')
  await pane.press('changes')
  expect(await drawnBy(pane)).not.toMatch(/match/)
  expect(await drawnBy(pane)).toMatch(/^work · branch pane-v2 · 3 files/m)
})

test('a press on a file written outside git opens its diff against its copy from before the first write, and a second press closes it', async () => {
  const files = webFiles()
  files.write('/notes/plan.md', 'old')
  const pane = await showPane(files)
  await pane.press('changes')
  await pane.write('/notes/plan.md', 'new')
  await pane.poll(POLL_MS)
  expect(await drawnBy(pane)).toMatch(/written outside git \(1\)/)
  // The file's row is a press in the outside files' card: keyed by the card (`outside-open`) and the row.
  const file = 'diff:outside-open:outside:/notes/plan.md'
  await pane.press(file)
  expect(await pane.lines()).toContain('   -old')
  expect(await pane.lines()).toContain('   +new')

  await pane.press(file)
  expect(await drawnBy(pane)).not.toMatch(/[-+](old|new)/)
})

test('a worktree removed while the session works leaves the Changes view, with no warning and no git run in it', async () => {
  const files = repoFiles()
  const git = new FakeGit(WORK_REPO)
  const pane = await showPane(files, { git })
  await pane.press('changes')
  expect(await drawnBy(pane)).toMatch(/^work · branch pane-v2 · 3 files/m)

  files.remove('/work/.git')
  const before = git.runs.length
  await pane.poll(TICK_MS)
  expect(git.runs.length).toBe(before)
  expect(await drawnBy(pane)).toMatch(/No git repo yet/)
  expect(await drawnBy(pane)).not.toMatch(/WARN|no branch/)
})

/** Team `web` named by its project's pointer file alone, its sessions lead and api, one task of api's; no inbox read ties the tab. */
function pointedFiles(): MemoryFiles {
  const files = filesOf([createLine('T7', { owner: 'api', by: 'lead', at: NOW - HOUR, title: 'Ship the api' })])
  files.write(POINTER, JSON.stringify({ team: 'web' }))
  // The sessions are listed from the lead down, so the config names its lead, as every team's does.
  files.write(CONFIG, JSON.stringify({ sessions: ['lead', 'api'], roles: { lead: 'lead' } }))
  files.remove(MARKS)
  return files
}

test('with no folder named, it reads the register teamrig keeps for the team its pointer file names', async () => {
  const pane = await showPane(pointedFiles(), { isPointed: true })
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/Ship the api/)
})

test("a tab tied to no session lists its team's sessions; a press on one ties the tab to it, as /teamrig-ui <session> does", async () => {
  const pane = await showPane(pointedFiles(), { ...WIDE, isPointed: true })
  const lines = await pane.lines()
  expect(lines).toContain('This tab is not tied to a session of team web yet. Press the one this tab is:')
  expect(lines).toContain('lead   api')
  expect(lines).toContain('(or /teamrig-ui <session>)')
  const pins = async () => (await keysUnder(pane, 'pin:')).map(key => key.split(':')[1])
  expect(await pins()).toEqual(['lead', 'api'])
  // The Inbox view, which needs a session too, lists them the same.
  await pane.press('inbox')
  expect(await pins()).toEqual(['lead', 'api'])
  await pane.press('tasks')

  const [api] = await keysUnder(pane, 'pin:api:')
  if (api === undefined) throw new Error('no press on api')
  await pane.press(api)
  expect(await drawnBy(pane)).toMatch(/^api \(pinned\) · 1 active/m)
  expect(await drawnBy(pane)).toMatch(/Ship the api/)
  expect(await pins()).toEqual([])
})

test('a title line leads the docked tasks, Changes and Log views: the session as its tab title names it, [web] api', async () => {
  const pane = await showPane(pointedFiles(), { isPointed: true })
  const [api] = await keysUnder(pane, 'pin:api:')
  if (api === undefined) throw new Error('no press on api')
  await pane.press(api)
  for (const view of ['changes', 'log', 'tasks']) {
    await pane.press(view)
    expect((await pane.lines())[0]).toBe('[web] api (pinned)')
  }
})

test('a filter holds across the all and Changes views', async () => {
  const pane = await showPane(webFiles())
  await pane.press('count:not-started')
  expect(await drawnBy(pane)).toMatch(/^showing not started only/m)
  await pane.press('all')
  expect(await drawnBy(pane)).toMatch(/Rotate the local URI/)
  await pane.press('mine')
  await pane.press('changes')
  await pane.press('tasks')
  expect(await drawnBy(pane)).toMatch(/^showing not started only/m)
})

test('resized to a narrow dock, it wraps every word of an open card inside the frame', async () => {
  const title = 'Ship the task pane with a title long enough to wrap'
  const note = 'a status note that also needs to wrap'
  const files = filesOf([
    createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, priority: 1, due: '2026-10-14', title }),
    statusLine('T1', 'po', NOW - HOUR / 2, 'waiting', note, 'evidence long enough to wrap too'),
  ])
  const pane = await showPane(files)
  await pane.press('waiting:T1')
  for (const columns of [30, 20, 12]) {
    // Rows enough for the whole card: the painter cuts what runs past the frame, so a word missing is one drawn outside it.
    pane.resize(columns, 200)
    const lines = await pane.lines()
    expect(lines.filter(line => cells(line) > columns - 2)).toEqual([])
    const words = lines.join('').replace(/[\s│┃]/g, '')
    for (const text of [title, note]) expect(words).toContain(text.replaceAll(' ', ''))
  }
})

test('the switch leads the tasks and Changes views at every width, wrapping rather than clipping a row', async () => {
  const views = ['overview', 'tasks', 'changes', 'log', 'inbox', 'team', 'meetings', 'stats', 'replies', 'queue']
  const pane = await showPane(webFiles())
  for (const [view, after] of [['tasks', ['mine', 'all']], ['changes', []]] as const) {
    await pane.press(view)
    for (const columns of [50, 20, 12]) {
      pane.resize(columns)
      // Then the tasks view's mode buttons, past the Find row between them; the Changes view has no modes.
      const keys = (await pane.keys()).filter(key => key !== 'find-key' && !key.startsWith('find'))
      expect(keys.slice(0, views.length + after.length)).toEqual([...views, ...after])
      if (view === 'changes') expect(keys).toEqual(views)
      // The title line, then the switch: `[ Overview ] [ Tasks ] [ Changes ]` takes 34 cells, one row in a 50-column dock
      // (48 inside its padding), three buttons on the row under it and four on the last; at 20 and 12 columns a row a button.
      const rows = (await pane.lines()).slice(1).filter(line => line.startsWith('[ '))
      const counts = rows.slice(0, columns === 50 ? 3 : views.length).map(row => row.split('[ ').length - 1)
      expect(counts).toEqual(columns === 50 ? [3, 3, 4] : views.map(() => 1))
    }
    pane.resize(50)
  }
})

test('from the minimized strip, Changes opens the pane in full on the Changes view', async () => {
  const pane = await showPane(webFiles(), { paneSize: 'minimized' })
  await pane.press('changes')
  expect(await drawnBy(pane)).toMatch(/No git repo yet/)
  // The switch, then the Find row under it.
  expect(await pane.keys()).toEqual(['overview', 'tasks', 'changes', 'log', 'inbox', 'team', 'meetings', 'stats', 'replies', 'queue', 'find-key', 'find'])
})
