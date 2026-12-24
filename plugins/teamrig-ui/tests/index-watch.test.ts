// The one look at the publisher's index (hooks/index-watch.ts, T7801): a stat a tick and a read only when the file
// moved, which documents and inboxes each move names, no second look beside a slow one, and what a gone, stale or
// unreadable index is told as. The disk and the clock are fakes.
import { describe, expect, test } from 'claude-code/testing'
import { IndexWatch, LOOK_MS, type IndexMoves } from '../hooks/index-watch'
import { PUBLISHER_STALE_MS, PublishedReader } from '../hooks/published-documents'
import type { FileStamp } from '../hooks/source'
import { MemoryFiles } from './fixtures'

const START = Date.parse('2026-12-24T20:00:00.000Z')
const INDEX = 'C:/teams/t/state/documents/index.json'

type Entry = { readonly revision: string | null; readonly at?: number }

function entriesOf(key: 'document' | 'session', entries: Readonly<Record<string, Entry>>): Record<string, unknown>[] {
  return Object.entries(entries).map(([name, { revision, at }]) => ({ [key]: name, revision, at: at === undefined ? null : new Date(at).toISOString() }))
}

async function settle(): Promise<void> {
  for (let n = 0; n < 20; n++) await Promise.resolve()
}

class Desk {
  readonly files = new MemoryFiles()
  readonly told: IndexMoves[] = []
  readonly watch: IndexWatch
  now = START
  /** When set, the next stamp waits for it. */
  slow: Promise<void> | null = null
  failStamp = false
  private fire: (() => void) | null = null

  constructor() {
    const reader = new PublishedReader(this.files, 'C:\\teams\\t\\state')
    this.watch = new IndexWatch({
      stamp: () => this.stamp(),
      look: now => reader.look(now),
      now: async () => this.now,
      every: (ms, fn) => {
        expect(ms).toBe(LOOK_MS)
        this.fire = fn
        return { cancel: () => (this.fire = null) }
      },
    })
    this.watch.listen(moves => this.told.push(moves))
  }

  private async stamp(): Promise<FileStamp | null> {
    if (this.failStamp) throw new Error('EPERM')
    const stamp = await this.files.stamp(INDEX)
    const slow = this.slow
    this.slow = null
    if (slow !== null) await slow
    return stamp
  }

  write(documents: Readonly<Record<string, Entry>>, inbox: Readonly<Record<string, Entry>> = {}): void {
    const value = { interface: '1.25', at: new Date(this.now).toISOString(), documents: entriesOf('document', documents), inbox: entriesOf('session', inbox) }
    this.files.write(INDEX, JSON.stringify(value))
  }

  async start(): Promise<void> {
    this.watch.start()
    await settle()
  }

  async tick(ms = LOOK_MS): Promise<void> {
    this.now += ms
    this.fire?.()
    await settle()
  }

  names(): (readonly [readonly string[], readonly string[]])[] {
    return this.told.map(({ documents, inboxes }) => [documents, inboxes])
  }
}

describe('IndexWatch', () => {
  test('tells the whole index at the start, then only what moved', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 }, plan: { revision: 'a', at: 1 } }, { po: { revision: 'a', at: 1 } })
    await desk.start()
    desk.write({ tasks: { revision: 'b', at: 2 }, plan: { revision: 'a', at: 1 } }, { po: { revision: 'a', at: 1 } })
    await desk.tick()
    desk.write({ tasks: { revision: 'b', at: 2 }, plan: { revision: 'a', at: 1 } }, { po: { revision: 'b', at: 3 } })
    await desk.tick()
    expect(desk.names()).toEqual([
      [['tasks', 'plan'], ['po']],
      [['tasks'], []],
      [[], ['po']],
    ])
    expect(desk.watch.current()?.revisions.get('tasks')).toBe('b')
  })

  test('a build that moved no revision is a move, told as built again; a new revision or a first index is not (T6145)', async () => {
    const desk = new Desk()
    desk.write({ plan: { revision: 'a', at: 1 }, tasks: { revision: 'a', at: 1 } })
    await desk.start()
    desk.write({ plan: { revision: 'a', at: 2 }, tasks: { revision: 'b', at: 2 } })
    await desk.tick()
    expect(desk.names()).toEqual([
      [['plan', 'tasks'], []],
      [['plan', 'tasks'], []],
    ])
    expect(desk.told.map(moves => moves.rebuilt)).toEqual([[], ['plan']])
  })

  test('an unmoved file is stamped and never read again; a heartbeat alone tells nothing', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    for (let n = 0; n < 5; n++) await desk.tick()
    expect(desk.files.reads.length).toBe(1)
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.tick()
    expect(desk.files.reads.length).toBe(2)
    expect(desk.told.length).toBe(1)
  })

  test('a document or inbox that comes or goes is a move, one with a null revision too', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    desk.write({ meetings: { revision: 'a', at: 1 } }, { po: { revision: null } })
    await desk.tick()
    expect(desk.names()[1]).toEqual([['tasks', 'meetings'], ['po']])
  })

  test('no second look starts beside a slow one', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    let release = (): void => undefined
    desk.slow = new Promise(resolve => (release = resolve))
    await desk.start()
    await desk.tick()
    await desk.tick()
    expect(desk.files.stamped.length).toBe(1)
    release()
    await settle()
    expect(desk.told.length).toBe(1)
    await desk.tick()
    expect(desk.files.stamped.length).toBe(2)
  })

  test('an index removed is told as none at once, naming what it held', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } }, { po: { revision: 'a', at: 1 } })
    await desk.start()
    desk.files.remove(INDEX)
    await desk.tick()
    await desk.tick()
    expect(desk.told.length).toBe(2)
    expect(desk.told[1]).toEqual({ index: null, documents: ['tasks'], rebuilt: [], inboxes: ['po'] })
    expect(desk.watch.current()).toBeNull()
  })

  test('an index no publisher keeps alive is told as none once stale, and as live when one writes again', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    await desk.tick(PUBLISHER_STALE_MS - 1)
    expect(desk.told.length).toBe(1)
    await desk.tick(1)
    expect(desk.told[1]?.index).toBeNull()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.tick()
    expect(desk.told[2]?.documents).toEqual(['tasks'])
  })

  test('an index caught half written keeps the last good one and is read again on the next tick', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    desk.write({ tasks: { revision: 'b', at: 2 } })
    desk.files.failNextRead = 'EBUSY'
    await desk.tick()
    expect(desk.watch.current()?.revisions.get('tasks')).toBe('a')
    await desk.tick()
    expect(desk.watch.current()?.revisions.get('tasks')).toBe('b')
    expect(desk.told.length).toBe(2)
  })

  test('a stamp that fails keeps the last good index only until it is stale', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    desk.failStamp = true
    await desk.tick()
    expect(desk.told.length).toBe(1)
    await desk.tick(PUBLISHER_STALE_MS)
    expect(desk.told[1]?.index).toBeNull()
  })

  test('stopped, it looks no more, and a look under way tells nothing', async () => {
    const desk = new Desk()
    desk.write({ tasks: { revision: 'a', at: 1 } })
    let release = (): void => undefined
    desk.slow = new Promise(resolve => (release = resolve))
    await desk.start()
    desk.watch.stop()
    release()
    await desk.tick()
    expect(desk.told).toEqual([])
    expect(desk.files.stamped.length).toBe(1)
  })

  test('a listener that left is told nothing', async () => {
    const desk = new Desk()
    const told: IndexMoves[] = []
    const leave = desk.watch.listen(moves => told.push(moves))
    desk.write({ tasks: { revision: 'a', at: 1 } })
    await desk.start()
    leave()
    desk.write({ tasks: { revision: 'b', at: 2 } })
    await desk.tick()
    expect(told.length).toBe(1)
    expect(desk.told.length).toBe(2)
  })
})
