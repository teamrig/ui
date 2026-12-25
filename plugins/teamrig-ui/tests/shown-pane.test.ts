// What the pane says of a register's files, read without mounting the plugin (shown-pane.ts).
import { expect, test } from 'claude-code/testing'
import { EVENT_VERSION } from '../hooks/core/read/index'
import { POLL_MS } from '../hooks/refresher'
import { cells } from '../hooks/width'
import { HOUR, NOW, S1, createLine, iso, markLine, statusLine, updateLine, waitingLine, type MemoryFiles } from './fixtures'
import { EVENTS, INBOX, MARKS, showPane, webFiles, type ShownPane } from './shown-pane'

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
