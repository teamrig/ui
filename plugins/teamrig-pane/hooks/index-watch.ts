// The one look at the publisher's index for every view (T7801): each view polled on a timer of its own, most of them
// by starting the CLI, so a change took up to a minute to show. Every LOOK_MS this stats the index file, about 3 ms
// of CPU a look through the engine (12-25), and reads it only when its time or size moved; it then tells its listeners which
// documents and inboxes have a new revision or a new build (a build the clock made moves the time alone). One look runs
// at a time: a look slower than LOOK_MS, on a swamped host, makes the ticks meanwhile pass. An index gone (its publisher
// ended) or past PUBLISHER_STALE_MS is told as none at once, so views go back to their own reads. One that is there but
// cannot be read (caught mid-write, locked) is looked at again on the next tick, and the last good one stands until it
// is stale. Reads one file only; runs nothing.
import type { Every } from './bounded-run'
import type { Timer } from './live'
import { PUBLISHER_STALE_MS, type PublishedIndex } from './published-documents'
import type { FileStamp } from './source'

/** How often the index is looked at: with the publisher's own second, a change is drawn within two. */
export const LOOK_MS = 500

export type IndexWatchPorts = {
  /** The index file's stamp; null when none is there. A rejection is a look that failed. */
  readonly stamp: () => Promise<FileStamp | null>
  /** The live index at `now`; null when it cannot be read or is stale. */
  readonly look: (now: number) => Promise<PublishedIndex | null>
  readonly now: () => Promise<number>
  readonly every: Every
}

/** What moved from one index to the next. */
export type IndexMoves = {
  /** The live index now; null once there is none, when both lists name what the last one held. */
  readonly index: PublishedIndex | null
  /** The documents whose revision or build time moved, or that came or went. */
  readonly documents: readonly string[]
  /** Those of `documents` built again at the revision they had, as the clock alone moves a document past its `validUntil` (T6145). */
  readonly rebuilt: readonly string[]
  /** The sessions whose inbox moved in the same way. */
  readonly inboxes: readonly string[]
}

export type IndexListener = (moves: IndexMoves) => void

type Entries<Revision> = { readonly revisions: ReadonlyMap<string, Revision>; readonly builtAt: ReadonlyMap<string, number> }

/** The names whose revision or build time differs between two indexes, or that only one of them has. */
function movedNames<Revision>(before: Entries<Revision> | null, after: Entries<Revision> | null): string[] {
  const names = new Set([...(before?.revisions.keys() ?? []), ...(after?.revisions.keys() ?? [])])
  return [...names].filter(
    name =>
      before?.revisions.has(name) !== after?.revisions.has(name) ||
      before?.revisions.get(name) !== after?.revisions.get(name) ||
      before?.builtAt.get(name) !== after?.builtAt.get(name),
  )
}

/** Those of `names` that both indexes have at one revision: only their build time moved. */
function rebuiltNames(names: readonly string[], before: PublishedIndex | null, after: PublishedIndex | null): string[] {
  return names.filter(name => {
    const revision = after?.revisions.get(name)
    return revision !== undefined && before?.revisions.get(name) === revision
  })
}

function inboxEntries(index: PublishedIndex | null): Entries<string | null> | null {
  return index === null ? null : { revisions: index.inbox, builtAt: index.inboxBuiltAt }
}

function isStale(index: PublishedIndex, now: number): boolean {
  return Math.abs(now - index.at) >= PUBLISHER_STALE_MS
}

export class IndexWatch {
  private readonly ports: IndexWatchPorts
  private readonly listeners = new Set<IndexListener>()
  private timer: Timer | null = null
  private isLooking = false
  /** The stamp of the index held; null when the next look must read it. */
  private stamp: FileStamp | null = null
  private index: PublishedIndex | null = null

  constructor(ports: IndexWatchPorts) {
    this.ports = ports
  }

  /** The live index as last read; null when there is none. */
  current(): PublishedIndex | null {
    return this.index
  }

  /** Tells `listener` each move from here on; the answer ends that. What is held now is `current`. */
  listen(listener: IndexListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Looks at once, then every LOOK_MS. */
  start(): void {
    this.stop()
    this.timer = this.ports.every(LOOK_MS, () => void this.look())
    void this.look()
  }

  /** Ends the looks; one under way tells nothing. */
  stop(): void {
    this.timer?.cancel()
    this.timer = null
  }

  /** One look, unless one runs; it never rejects. */
  private async look(): Promise<void> {
    if (this.isLooking) return
    this.isLooking = true
    const timer = this.timer
    try {
      const now = await this.ports.now()
      const next = await this.read(now)
      if (this.timer === timer) this.take(next.index, next.stamp)
    } catch {
      // The next tick looks again.
    } finally {
      this.isLooking = false
    }
  }

  /** The index to hold at `now`, with its stamp; a null stamp has the next look read the file again. */
  private async read(now: number): Promise<{ readonly index: PublishedIndex | null; readonly stamp: FileStamp | null }> {
    const held = this.index !== null && !isStale(this.index, now) ? this.index : null
    let stamp: FileStamp | null
    try {
      stamp = await this.ports.stamp()
    } catch {
      return { index: held, stamp: null }
    }
    if (stamp === null) return { index: null, stamp: null }
    if (held !== null && stamp.mtimeMs === this.stamp?.mtimeMs && stamp.size === this.stamp.size) return { index: held, stamp }
    const read = await this.ports.look(now)
    return read === null ? { index: held, stamp: null } : { index: read, stamp }
  }

  private take(index: PublishedIndex | null, stamp: FileStamp | null): void {
    const before = this.index
    this.index = index
    this.stamp = stamp
    if (before === index) return
    const documents = movedNames(before, index)
    const rebuilt = rebuiltNames(documents, before, index)
    const inboxes = movedNames(inboxEntries(before), inboxEntries(index))
    const isLiveMoved = (before === null) !== (index === null)
    if (!isLiveMoved && documents.length === 0 && inboxes.length === 0) return
    for (const listener of [...this.listeners]) listener({ index, documents, rebuilt, inboxes })
  }
}
