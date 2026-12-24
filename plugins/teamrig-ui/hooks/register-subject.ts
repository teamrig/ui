// The register as the refresher drives it (T4760): the tasks list, inbox, teams' leads and owner cards are drawn
// from the `tasks`, `sessions`, `config`, `inbox` and `plan` documents, so a frame marking one of them reads the
// register again (live.ts) through the document source (document-source.ts), which hands back what it holds. The
// register also folds the team's files beneath the documents (work marks, spend), which no frame marks, so it keeps
// the refresher's tick (`polls`); while the stream serves every document, each read hands the source the marks it
// was started for, and the source reads the documents only for those (T5655). The stream follows as whoever the source last asked as; once the source asks as
// another session or conversation (a pin, the area found, a /clear), the stream is followed again so the inbox it
// marks is the one drawn. What the publisher's index says moved (index-watch.ts) reaches the refresher as marks too, the
// inbox's only for the session the source asks as (T7801). Runs nothing itself.
import type { Every } from './bounded-run'
import type { DocumentMark } from './change-feed'
import { IndexWatch, type IndexMoves } from './index-watch'
import type { PublishedReader } from './published-documents'
import type { ReadAsker } from './read-port'
import type { Subject } from './refresher'
import type { StreamMarks } from './source'

/** The documents the register draws from, by the names `teamrig events` takes. */
export const REGISTER_DOCUMENTS: readonly string[] = ['tasks', 'sessions', 'config', 'inbox', 'plan']

/** The document the register draws from the publisher's file alone: a teamrig older than it refuses a stream that names it. */
export const REGISTER_FILE_DOCUMENTS: readonly string[] = ['steps']

/** Who a follower asks as before the source has asked anything: no session, no conversation. */
export const NO_ASKER: ReadAsker = { session: null, conversation: '' }

/** What the register's reader tells of what it holds (document-source.ts). */
export type HeldDocuments = {
  heldRevision(document: string): string | null
  readonly asker: ReadAsker | null
}

function isSameAsker(a: ReadAsker, b: ReadAsker): boolean {
  return a.session === b.session && a.conversation === b.conversation
}

/** Who the stream was followed as, against who the source asks as now. */
export class FollowedAsker {
  private readonly documents: HeldDocuments
  /** Who the newest follower asks as; null before one started. */
  private followed: ReadAsker | null = null

  constructor(documents: HeldDocuments) {
    this.documents = documents
  }

  /** Who a follower starting now asks as, kept as the one followed. */
  take(): ReadAsker {
    const asker = this.documents.asker ?? NO_ASKER
    this.followed = asker
    return asker
  }

  /** True when a follower started and the source has asked as another since. */
  hasMoved(): boolean {
    const followed = this.followed
    return followed !== null && !isSameAsker(followed, this.documents.asker ?? NO_ASKER)
  }
}

export type RegisterSubjectPorts = {
  /**
   * Reads the register again and draws it; answers whether the read worked (live.ts). `stream` is what a live stream
   * serving every register document marked, absent while none does.
   */
  readonly refresh: (stream?: StreamMarks) => Promise<boolean>
  readonly documents: HeldDocuments
  readonly asker: FollowedAsker
  /** Follows the stream again at once, as the refresher's `refollow`. */
  readonly refollow: () => void
}

/** Follows the stream again when the source asks as another than the follower does; for a read outside the refresher too (a pin). */
export function refollowIfMoved(ports: Pick<RegisterSubjectPorts, 'asker' | 'refollow'>): void {
  if (ports.asker.hasMoved()) ports.refollow()
}

export function registerSubject(ports: RegisterSubjectPorts): Subject {
  return {
    documents: REGISTER_DOCUMENTS,
    fileDocuments: REGISTER_FILE_DOCUMENTS,
    polls: true,
    // The register feeds the band and the status line as well as the views, so it is read whatever view shows.
    isShown: () => Promise.resolve(true),
    held: document => ports.documents.heldRevision(document),
    refresh: async ask => {
      const hasRead = await ports.refresh(ask.isFollowed ? { marked: ask.marked } : undefined)
      refollowIfMoved(ports)
      return hasRead
    },
  }
}

/**
 * What `moves` marks for a register asking as `session`: each document at its revision in the index, one built again at
 * the revision it had with none, as a mark at the revision held reads nothing (T6145), and the inbox at that session's own. An index that is gone marks nothing, as the refresher's tick then reads.
 */
export function indexMarks(moves: IndexMoves, session: string | null): readonly DocumentMark[] {
  const { index } = moves
  if (index === null) return []
  const documents = moves.documents.map(document => ({
    document,
    revision: moves.rebuilt.includes(document) ? null : (index.revisions.get(document) ?? null),
  }))
  if (session === null || !moves.inboxes.includes(session)) return documents
  return [...documents, { document: 'inbox', revision: index.inbox.get(session) ?? null }]
}

export type RegisterWatchPorts = {
  readonly reader: Pick<PublishedReader, 'stamp' | 'look'>
  readonly now: () => Promise<number>
  readonly every: Every
  readonly documents: HeldDocuments
  /** Takes the marks of one move, as the refresher's `moved`. */
  readonly moved: (marks: readonly DocumentMark[]) => void
}

/** The watch over the team's index that marks what the register draws; its owner starts and stops it. */
export function registerWatch(ports: RegisterWatchPorts): IndexWatch {
  const { reader, now, every, documents, moved } = ports
  const watch = new IndexWatch({ stamp: () => reader.stamp(), look: at => reader.look(at), now, every })
  watch.listen(moves => {
    const marks = indexMarks(moves, documents.asker?.session ?? null)
    if (marks.length > 0) moved(marks)
  })
  return watch
}
