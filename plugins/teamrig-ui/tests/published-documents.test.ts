// What the pane reads of one publisher's documents (hooks/published-documents.ts, T5655): a live index of the served
// major and fresh within PUBLISHER_STALE_MS, its revisions and inbox marks; none from a missing, broken, stale, far
// ahead or other-major index; each document file read as the one `read --json` line, and why one cannot be.
import { describe, expect, test } from 'claude-code/testing'
import { PUBLISHER_STALE_MS, PublishedReader, parseIndex, parsePublished } from '../hooks/published-documents'
import { MemoryFiles } from './fixtures'

const NOW = Date.parse('2026-11-28T20:00:00.000Z')
const STATE = 'C:\\teams\\t\\state\\'
const FOLDER = 'C:/teams/t/state/documents'

function index(at: number, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    interface: '1.12',
    at: new Date(at).toISOString(),
    publisher: { pid: 7, version: '0.514.0' },
    documents: [
      { document: 'tasks', revision: 'r-tasks' },
      { document: 'plan', revision: 'r-plan' },
    ],
    inbox: [
      { session: 'po', revision: 'r-po' },
      { session: 'lead', revision: null },
    ],
    ...extra,
  }
}

const TASKS = { interface: '1.12', document: 'tasks', revision: 'r-tasks', problems: ['one row'], tasks: [] }

describe('parseIndex', () => {
  test('reads a live index: its time, interface minor, document revisions and inbox marks', () => {
    const read = parseIndex(index(NOW - 10_000), NOW)
    expect(read?.at).toBe(NOW - 10_000)
    expect(read?.minor).toBe(12)
    expect([...(read?.revisions ?? [])]).toEqual([
      ['tasks', 'r-tasks'],
      ['plan', 'r-plan'],
    ])
    expect([...(read?.inbox ?? [])]).toEqual([
      ['po', 'r-po'],
      ['lead', null],
    ])
  })

  test('names the publisher that wrote it; none when the index gives no pid', () => {
    expect(parseIndex(index(NOW), NOW)?.pid).toBe(7)
    expect(parseIndex(index(NOW, { publisher: { version: '0.514.0' } }), NOW)?.pid).toBeNull()
    expect(parseIndex(index(NOW, { publisher: 'x' }), NOW)?.pid).toBeNull()
  })

  test('an index past PUBLISHER_STALE_MS, either way, is no live one', () => {
    expect(parseIndex(index(NOW - PUBLISHER_STALE_MS + 1), NOW)).not.toBeNull()
    expect(parseIndex(index(NOW - PUBLISHER_STALE_MS), NOW)).toBeNull()
    expect(parseIndex(index(NOW + PUBLISHER_STALE_MS), NOW)).toBeNull()
  })

  test('another major, no time, or no record is none', () => {
    expect(parseIndex(index(NOW, { interface: '2.0' }), NOW)).toBeNull()
    expect(parseIndex(index(NOW, { interface: 'x' }), NOW)).toBeNull()
    expect(parseIndex(index(NOW, { at: 'soon' }), NOW)).toBeNull()
    expect(parseIndex(index(NOW, { at: 5 }), NOW)).toBeNull()
    expect(parseIndex([], NOW)).toBeNull()
  })

  test('entries that name nothing are passed over', () => {
    const read = parseIndex(index(NOW, { documents: [{ document: 'tasks' }, 'plan', { revision: 'r' }], inbox: [{ session: '' }, 3] }), NOW)
    expect(read?.revisions.size).toBe(0)
    expect(read?.inbox.size).toBe(0)
  })
})

describe('parseIndex build times', () => {
  test('keeps when each document and inbox file was built', () => {
    const at = new Date(NOW - 5_000).toISOString()
    const read = parseIndex(index(NOW, { documents: [{ document: 'tasks', revision: 'r', at }], inbox: [{ session: 'po', revision: 'r', at }] }), NOW)
    expect([...(read?.builtAt ?? [])]).toEqual([['tasks', NOW - 5_000]])
    expect([...(read?.inboxBuiltAt ?? [])]).toEqual([['po', NOW - 5_000]])
  })

  test('an entry with no time, a null one or none that reads has no build time and keeps its revision', () => {
    const read = parseIndex(index(NOW, { documents: [{ document: 'tasks', revision: 'r', at: 'soon' }], inbox: [{ session: 'po', revision: 'r', at: null }] }), NOW)
    expect(read?.builtAt.size).toBe(0)
    expect(read?.inboxBuiltAt.size).toBe(0)
    expect(read?.revisions.get('tasks')).toBe('r')
    expect(read?.inbox.get('po')).toBe('r')
  })
})

describe('parsePublished', () => {
  test('reads the document the file is named for', () => {
    const read = parsePublished(JSON.stringify(TASKS), 'tasks')
    expect(read.kind === 'document' ? [read.document.name, read.document.revision, read.document.problems] : read).toEqual(['tasks', 'r-tasks', ['one row']])
  })

  test('another document, no JSON, another major or an unchanged answer is unreadable', () => {
    expect(parsePublished(JSON.stringify(TASKS), 'plan')).toEqual({ kind: 'unreadable', reason: "teamrig's published plan holds another document" })
    expect(parsePublished('{', 'tasks')).toEqual({ kind: 'unreadable', reason: "teamrig's published tasks is no JSON" })
    expect(parsePublished(JSON.stringify({ ...TASKS, document: 'meetings' }), 'tasks').kind).toBe('unreadable')
    const other = parsePublished(JSON.stringify({ ...TASKS, interface: '2.0' }), 'tasks')
    expect(other.kind === 'unreadable' ? other.reason : '').toContain('update teamrig-ui')
    expect(parsePublished(JSON.stringify({ ...TASKS, unchanged: true }), 'tasks')).toEqual({ kind: 'unreadable', reason: "teamrig's published tasks holds no document" })
  })
})

describe('PublishedReader', () => {
  test('looks at the index under the state folder', async () => {
    const files = new MemoryFiles()
    files.write(`${FOLDER}/index.json`, JSON.stringify(index(NOW)))
    const reader = new PublishedReader(files, STATE)
    expect((await reader.look(NOW))?.revisions.get('plan')).toBe('r-plan')
    expect(files.reads).toEqual([`${FOLDER}/index.json`])
  })

  test('no index, a broken one or a read that fails is no publisher', async () => {
    const files = new MemoryFiles()
    const reader = new PublishedReader(files, STATE)
    expect(await reader.look(NOW)).toBeNull()
    files.write(`${FOLDER}/index.json`, 'not json')
    expect(await reader.look(NOW)).toBeNull()
    files.write(`${FOLDER}/index.json`, JSON.stringify(index(NOW)))
    files.failNextRead = 'EBUSY'
    expect(await reader.look(NOW)).toBeNull()
  })

  test("reads a session's inbox file, never another session's under its name (T7801)", async () => {
    const files = new MemoryFiles()
    const inbox = { interface: '1.25', document: 'inbox', revision: 'r', problems: [], session: { id: 'po' } }
    files.write(`${FOLDER}/inbox/po.json`, JSON.stringify(inbox))
    files.write(`${FOLDER}/inbox/lead.json`, JSON.stringify(inbox))
    const reader = new PublishedReader(files, STATE)
    expect((await reader.inbox('po')).kind).toBe('document')
    expect(await reader.inbox('lead')).toEqual({ kind: 'unreadable', reason: "teamrig's published inbox of lead holds another session's" })
    expect((await reader.inbox('api')).kind).toBe('unreadable')
  })

  test('stamps the index file, null with none', async () => {
    const files = new MemoryFiles()
    const reader = new PublishedReader(files, STATE)
    expect(await reader.stamp()).toBeNull()
    files.write(`${FOLDER}/index.json`, '{}')
    expect((await reader.stamp())?.size).toBe(2)
  })

  test('reads a document file, and says why one cannot be read', async () => {
    const files = new MemoryFiles()
    files.write(`${FOLDER}/tasks.json`, `${JSON.stringify(TASKS)}\n`)
    const reader = new PublishedReader(files, STATE)
    expect((await reader.document('tasks')).kind).toBe('document')
    expect(await reader.document('plan')).toEqual({ kind: 'unreadable', reason: `cannot read teamrig's published plan: ENOENT: ${FOLDER}/plan.json` })
  })
})
