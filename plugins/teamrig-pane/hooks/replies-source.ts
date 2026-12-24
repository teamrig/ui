// The Replies tab's source (T5800): teamrig's `replies` document (replies-document.ts), the replies the team owes on
// its trackers, read in one run of `teamrig read` (read-port.ts). `--owner` keeps the replies one session answers, as
// `teamrig replies` lists them; with none teamrig serves the team's, as `teamrig replies --all` does. The tab's scope
// picks: its own session's, or the team's, which is also what a pane drawing no session reads. teamrig serves no
// `replies` before interface 1.19 and refuses a run naming it: that refusal is the failure the tab shows. The revision
// held is handed back, so teamrig answers `unchanged` from its files' stamps, except when the scope or session moved.
// While the team's publisher keeps `replies` written (published-documents.ts), the tab takes its file in place of a
// run (T7917): the file holds the whole team's, so one session's are the rows it answers, the filter `--owner` makes.
// A move of the index reads at once (moved), and a poll that finds the file already taken reads nothing. With no live
// index, or a file that cannot be read, the run above answers.
// Like the Stats tab (stats-source.ts) it writes the view only when it changed, reads every POLL_MS (live.ts) and only
// while the tab shows; a press reads at once (refresh), and one made during a read runs another after it. A run that
// fails, or a document that cannot be read, draws the rows last read with why; before any read the view fails.
import type { RepliesScope, RepliesView, ReplyRow } from '../types'
import type { BodyRead } from './document-fields'
import { Held } from './held-document'
import type { IndexMoves } from './index-watch'
import { POLL_MS, type Timer } from './live'
import { publishedMark, type PublishedFiles } from './published-documents'
import type { ReadDocument } from './read-document'
import { readDocuments, type ReadNarrowing, type ReadPorts } from './read-port'
import { repliesOf } from './replies-document'
import type { CliSource } from './teamrig-cli'

export type RepliesPorts = ReadPorts & {
  /** The host's id of the conversation the pane runs in. */
  conversation: () => Promise<string>
  /** The session the pane draws; null when it draws none. */
  session: () => Promise<string | null>
  /** True while the pane shows the Replies tab, open (not minimized). */
  isShown: () => Promise<boolean>
  /** The scope the tab picked. */
  scope: () => Promise<RepliesScope>
  publish: (view: RepliesView) => Promise<void>
  /** What the team's publisher wrote; null where the pane reads only through runs. */
  published: PublishedFiles | null
}

/** What a read asks for: the scope as read, which is the team's when no session is drawn, and the session it names. */
export type RepliesAsk = { readonly scope: RepliesScope; readonly session: string | null }

/** The scope `picked` reads as: one session's needs a session to name. */
export function askOf(picked: RepliesScope, session: string | null): RepliesAsk {
  return picked === 'own' && session !== null ? { scope: 'own', session } : { scope: 'team', session }
}

/**
 * The scope the tab reads: the one a press on its scope row picked, else the role's default, the team's for the team's
 * lead, who answers for the team, and one session's own for every other session.
 */
export function scopeOf(picked: RepliesScope | null, session: string | null, lead: string | null): RepliesScope {
  if (picked !== null) return picked
  return session !== null && session === lead ? 'team' : 'own'
}

/** The flags that read `ask`: `--owner` for one session's replies, none for the team's. */
export function narrowingOf(ask: RepliesAsk): ReadNarrowing {
  return ask.scope === 'own' && ask.session !== null ? { owner: ask.session } : {}
}

/** The rows of `document` that `ask` draws: a run narrowed them already, the published file holds the whole team's. */
function askedRows(document: ReadDocument, ask: RepliesAsk): BodyRead<readonly ReplyRow[]> {
  const read = repliesOf(document)
  if (read.kind === 'unreadable' || ask.scope === 'team') return read
  return { ...read, value: read.value.filter(row => row.answerer === ask.session) }
}

/** The document held for one ask: a move of scope or session reads anew, holding no revision. */
type Asked = {
  readonly key: string
  readonly document: Held<readonly ReplyRow[]>
  /** The index's mark of the published file `document` holds; null when a run answered it. */
  mark: string | null
}

/** Reads the replies owed again while the Replies tab shows, and writes them when they changed. */
export class LiveReplies {
  private readonly cli: CliSource
  private readonly ports: RepliesPorts
  private asked: Asked | null = null
  private timers: Timer[] = []
  private isRefreshing = false
  /** True when a refresh was asked while one ran: the running one reads again, so the press is not lost. */
  private isAsked = false
  /** The view last written, as JSON: a read that finds the same rows writes nothing. */
  private shown: string | null = null

  constructor(cli: CliSource, ports: RepliesPorts) {
    this.cli = cli
    this.ports = ports
  }

  startTimers(every: (ms: number, fn: () => void) => Timer): void {
    this.stop()
    this.timers = [every(POLL_MS, () => void this.poll())]
  }

  stop(): void {
    for (const timer of this.timers) timer.cancel()
    this.timers = []
  }

  /** Reads the replies again, when the tab shows. */
  async poll(): Promise<void> {
    try {
      if (await this.ports.isShown()) await this.refresh()
    } catch {
      // The next poll asks again.
    }
  }

  /** Takes one move of the publisher's index: one that names the replies reads them at once, when the tab shows. */
  async moved({ documents }: Pick<IndexMoves, 'documents'>): Promise<void> {
    if (documents.includes('replies')) await this.poll()
  }

  /** Reads the replies again and writes them when they changed; asked during a read, it reads again after that one. */
  async refresh(): Promise<void> {
    if (this.isRefreshing) {
      this.isAsked = true
      return
    }
    this.isRefreshing = true
    try {
      do {
        this.isAsked = false
        await this.write()
      } while (this.isAsked)
    } finally {
      this.isRefreshing = false
    }
  }

  private async write(): Promise<void> {
    try {
      const view = await this.read(askOf(await this.ports.scope(), await this.ports.session()))
      const json = JSON.stringify(view)
      if (json !== this.shown) {
        await this.ports.publish(view)
        this.shown = json
      }
    } catch {
      // A failed write is written by the next refresh, which finds the view still unwritten.
    }
  }

  /** The asked replies as the published file or teamrig serves them now, or as last read with why a newer read failed. */
  private async read(ask: RepliesAsk): Promise<RepliesView> {
    const asked = this.heldFor(ask)
    const held = asked.document
    if ((await this.hasTakenFile(asked)) && held.value !== null) {
      return { kind: 'replies', scope: ask.scope, session: ask.session, rows: held.value, problems: held.lines, isLastRead: false }
    }
    const result = await readDocuments(
      this.cli.current(),
      this.ports,
      [{ name: 'replies', held: held.revision }],
      { session: ask.session, conversation: await this.ports.conversation() },
      narrowingOf(ask),
    )
    if (result.kind === 'read') {
      const document = result.documents.get('replies')
      if (document !== undefined) {
        held.take(document)
        asked.mark = null
      }
    }
    const failed = result.kind === 'failed' ? [result.reason] : result.problems
    const problems = [...failed, ...held.lines]
    const rows = held.value
    if (rows === null) return { kind: 'failed', reason: problems.join('; ') || 'teamrig served no replies document' }
    const isLastRead = result.kind === 'failed' || held.trouble !== null || !result.documents.has('replies')
    return { kind: 'replies', scope: ask.scope, session: ask.session, rows, problems, isLastRead }
  }

  /** Has `asked` hold the published file as the live index marks it; false when there is none, or it cannot be read. */
  private async hasTakenFile(asked: Asked): Promise<boolean> {
    const { published } = this.ports
    if (published === null) return false
    const mark = publishedMark(published.index(), 'replies')
    if (mark === null) return false
    if (mark === asked.mark) return true
    const read = await published.document('replies')
    if (read.kind === 'unreadable') return false
    asked.document.take(read.document)
    if (asked.document.trouble !== null) return false
    asked.mark = mark
    return true
  }

  /** The document held for `ask`, a new one when the scope or session asked moved. */
  private heldFor(ask: RepliesAsk): Asked {
    const key = JSON.stringify(ask)
    if (this.asked?.key === key) return this.asked
    const made: Asked = { key, document: new Held(document => askedRows(document, ask)), mark: null }
    this.asked = made
    return made
  }
}
