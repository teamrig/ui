// The register as the refresher drives it (hooks/register-subject.ts): the documents it draws from, that it is read
// whatever view shows and keeps the tick, that it tells the revisions its source holds, and that the stream is
// followed again once the source asks as another session or conversation than the follower does (T4760).
import { describe, expect, test } from 'claude-code/testing'
import type { DocumentMark } from '../hooks/change-feed'
import type { IndexMoves } from '../hooks/index-watch'
import type { PublishedIndex } from '../hooks/published-documents'
import type { ReadAsker } from '../hooks/read-port'
import type { RefreshAsk } from '../hooks/refresher'
import { FollowedAsker, indexMarks, NO_ASKER, REGISTER_DOCUMENTS, refollowIfMoved, registerSubject, registerWatch, type HeldDocuments } from '../hooks/register-subject'
import type { StreamMarks } from '../hooks/source'

/** A source holding `revisions` and asking as `asker`, both set by a test. */
class FakeDocuments implements HeldDocuments {
  revisions: Record<string, string> = { tasks: 't1', inbox: 'i1' }
  asker: ReadAsker | null = null

  heldRevision(document: string): string | null {
    return this.revisions[document] ?? null
  }
}

/** A read the refresher starts while no live stream serves every register document. */
const UNFOLLOWED: RefreshAsk = { marked: ['tasks'], isFollowed: false }

/** What each register read was handed of the stream: its marks, or undefined for none followed. */
type Rig = { documents: FakeDocuments; asker: FollowedAsker; refollows: () => number; reads: (StreamMarks | undefined)[] }

function rig(read: () => Promise<boolean> = () => Promise.resolve(true)): Rig & { subject: ReturnType<typeof registerSubject> } {
  const documents = new FakeDocuments()
  const asker = new FollowedAsker(documents)
  let refollows = 0
  const reads: (StreamMarks | undefined)[] = []
  const subject = registerSubject({
    refresh: stream => {
      reads.push(stream)
      return read()
    },
    documents,
    asker,
    refollow: () => {
      refollows += 1
      asker.take()
    },
  })
  return { documents, asker, refollows: () => refollows, reads, subject }
}

describe('registerSubject', () => {
  test('draws from the five register documents, keeps the tick and is read whatever view shows', async () => {
    const { subject } = rig()
    expect(subject.documents).toEqual(REGISTER_DOCUMENTS)
    expect(REGISTER_DOCUMENTS).toEqual(['tasks', 'sessions', 'config', 'inbox', 'plan'])
    expect(subject.fileDocuments).toEqual(['steps'])
    expect(subject.polls).toBe(true)
    expect(await subject.isShown()).toBe(true)
  })

  test('tells the revision its source holds of each document', () => {
    const { subject } = rig()
    expect([subject.held('tasks'), subject.held('inbox'), subject.held('plan')]).toEqual(['t1', 'i1', null])
  })

  test('hands the register read the marks only while the stream serves every register document (T5655)', async () => {
    const { reads, subject } = rig()
    await subject.refresh({ marked: ['plan'], isFollowed: true })
    await subject.refresh(UNFOLLOWED)
    expect(reads).toEqual([{ marked: ['plan'] }, undefined])
  })

  test('answers what the register read answered', async () => {
    expect(await rig(() => Promise.resolve(false)).subject.refresh(UNFOLLOWED)).toBe(false)
    expect(await rig().subject.refresh(UNFOLLOWED)).toBe(true)
  })

  test('a read after which the source asks as another session follows the stream again, once', async () => {
    const { documents, asker, refollows, subject } = rig()
    expect(asker.take()).toEqual(NO_ASKER)
    documents.asker = { session: 'api', conversation: 'c-1' }
    await subject.refresh(UNFOLLOWED)
    expect(refollows()).toBe(1)
    await subject.refresh(UNFOLLOWED)
    expect(refollows()).toBe(1)
  })

  test('a new conversation follows the stream again too', async () => {
    const { documents, asker, refollows, subject } = rig()
    documents.asker = { session: 'api', conversation: 'c-1' }
    asker.take()
    documents.asker = { session: 'api', conversation: 'c-2' }
    await subject.refresh(UNFOLLOWED)
    expect(refollows()).toBe(1)
  })

  test('before any follower started, a read follows nothing again', async () => {
    const { documents, refollows, subject } = rig()
    documents.asker = { session: 'api', conversation: 'c-1' }
    await subject.refresh(UNFOLLOWED)
    expect(refollows()).toBe(0)
  })
})

describe('refollowIfMoved', () => {
  test('follows again only when the source asks as another than the follower', () => {
    const documents = new FakeDocuments()
    const asker = new FollowedAsker(documents)
    let refollows = 0
    const check = (): void => refollowIfMoved({ asker, refollow: () => void (refollows += 1) })
    documents.asker = { session: 'lead', conversation: 'c-1' }
    expect(asker.take()).toEqual({ session: 'lead', conversation: 'c-1' })
    check()
    expect(refollows).toBe(0)
    documents.asker = { session: 'api', conversation: 'c-1' }
    check()
    expect(refollows).toBe(1)
  })
})

const INDEX: PublishedIndex = {
  pid: 7,
  at: 1_000,
  minor: 0,
  revisions: new Map([['tasks', 't2'], ['steps', 's2']]),
  builtAt: new Map(),
  inbox: new Map([['api', 'i2'], ['lead', null]]),
  inboxBuiltAt: new Map(),
}

function movesOf(change: Partial<IndexMoves>): IndexMoves {
  return { index: INDEX, documents: [], rebuilt: [], inboxes: [], ...change }
}

describe('indexMarks (T7917)', () => {
  test('marks each moved document at its revision in the index, null for one that went', () => {
    expect(indexMarks(movesOf({ documents: ['tasks', 'plan'] }), null)).toEqual([
      { document: 'tasks', revision: 't2' },
      { document: 'plan', revision: null },
    ])
  })

  test('marks a document built again at the revision it had with none, so one that holds it reads (T6145)', () => {
    expect(indexMarks(movesOf({ documents: ['tasks', 'steps'], rebuilt: ['steps'] }), null)).toEqual([
      { document: 'tasks', revision: 't2' },
      { document: 'steps', revision: null },
    ])
  })

  test("marks the inbox only when the asking session's own moved", () => {
    const moves = movesOf({ inboxes: ['api', 'lead'] })
    expect(indexMarks(moves, 'api')).toEqual([{ document: 'inbox', revision: 'i2' }])
    expect(indexMarks(moves, 'lead')).toEqual([{ document: 'inbox', revision: null }])
    expect(indexMarks(moves, 'web')).toEqual([])
    expect(indexMarks(moves, null)).toEqual([])
  })

  test('an index that is gone marks nothing', () => {
    expect(indexMarks(movesOf({ index: null, documents: ['tasks'], inboxes: ['api'] }), 'api')).toEqual([])
  })
})

describe('registerWatch (T7917)', () => {
  test('tells the marks of a move for the session the source asks as then, and nothing for a move of others alone', async () => {
    const documents = new FakeDocuments()
    documents.asker = { session: 'api', conversation: 'c-1' }
    const told: (readonly DocumentMark[])[] = []
    let index = INDEX
    let mtimeMs = 1
    let look = (): void => undefined
    const settle = async (): Promise<void> => {
      for (let turn = 0; turn < 20; turn += 1) await Promise.resolve()
    }
    const watch = registerWatch({
      reader: { stamp: () => Promise.resolve({ mtimeMs, size: 1 }), look: () => Promise.resolve(index) },
      now: () => Promise.resolve(1_000),
      every: (_ms, fn) => {
        look = fn
        return { cancel: () => undefined }
      },
      documents,
      moved: marks => void told.push(marks),
    })
    watch.start()
    await settle()
    expect(told).toEqual([[{ document: 'tasks', revision: 't2' }, { document: 'steps', revision: 's2' }, { document: 'inbox', revision: 'i2' }]])
    index = { ...INDEX, inbox: new Map([['api', 'i2'], ['lead', 'l1']]) }
    mtimeMs = 2
    look()
    await settle()
    expect(told).toHaveLength(1)
    documents.asker = { session: 'lead', conversation: 'c-1' }
    index = { ...INDEX, inbox: new Map([['api', 'i2'], ['lead', 'l2']]) }
    mtimeMs = 3
    look()
    await settle()
    expect(told[1]).toEqual([{ document: 'inbox', revision: 'l2' }])
    watch.stop()
  })
})
