// The dock's carrier of teamrig's event stream (T4760): a ChangeFeed over the engine's `$.process.spawn`, running
// `teamrig events --json` and reading its stdout's pieces as frames (change-feed.ts). One follower serves a whole team
// (T5655): it runs `events --json --publish`, which also writes the team's documents for every tab to read as files,
// and a tab that finds another's publisher live (its index fresh), or whose publisher teamrig ends for another one
// (stderr `ENDED another events --publish ...`), ends `handed-over` and starts nothing. A publisher killed leaves its
// index behind, fresh for over a minute, so a tab passes over the index of the publisher it ran itself, and over one that
// missed its beat (T7917). A teamrig older than
// `--publish` refuses it before any hello: that CLI is remembered and followed with the plain words, for the documents
// followed as the pane's asker, until another CLI is found. The engine ties the child to the loop reading it: leaving
// the loop, `return()` on the stream or the module unloading kills it, so `stop` returns the stream and a reloaded pane
// leaves no follower behind. teamrig's follower also ends itself once its starter is gone. A plain stream that never
// said hello and exited non-zero is a teamrig that cannot follow here (one older than `events`, or a refusal): that is
// `unavailable`, told with what it wrote to stderr, so the refresher polls instead of restarting it; one that said
// hello and then ended is `ended`, and is followed again. Runs the teamrig CLI only; no model calls.
import { askerWords, type ReadAsker } from './read-port'
import { shownText } from './shown-text'
import { cliArgv, linesOf, type TeamrigCli } from './teamrig-cli'
import { frameReader, type ChangeFeed, type FeedEnd, type FeedHandle, type FeedListener } from './change-feed'
import { messageOf } from './errors'
import type { PublishedIndex } from './published-documents'
import type { SpawnEnd, SpawnStream } from './spawn-stream'

export type SpawnFeedPorts = {
  /** Starts `argv` with no shell, as `$.process.spawn`; the first pull rejects when it cannot start. */
  readonly spawn: (request: { readonly argv: readonly string[] }) => SpawnStream
  /** Where the teamrig CLI is; asked at each follow, so a CLI installed later is found. */
  readonly cli: () => Promise<TeamrigCli>
  /** Who the pane asks as: a plain follower watches the documents a read as the same asker builds. */
  readonly asker: () => ReadAsker
  readonly now: () => Promise<number>
  /** The live index of the team's publisher at `now` (PublishedReader.look), null for none; a rejection is taken as none. */
  readonly publisher: (now: number) => Promise<PublisherMark | null>
}

/** Which publisher wrote an index, and when. */
export type PublisherMark = Pick<PublishedIndex, 'at' | 'pid'>

/**
 * How old an index may be before a tab tries to publish itself: it is rewritten each 30 s, so past this it missed a beat.
 * The publisher's lock decides: with a late one still alive, the try is refused.
 */
export const MISSED_BEAT_MS = 40_000

/** Enough of stderr to say why a follower could not start; a refusal is one line. */
export const STDERR_KEPT_CHARS = 2_000

/** What `return()` hands the stream: the loop is left, and the engine kills the child. */
const STOPPED: SpawnEnd = { code: null, signal: null }

/** What teamrig writes to stderr as it ends a publisher because another one serves its team, or took it over. */
export const HANDED_OVER = /^ENDED another events --publish /m

/**
 * The documents a follower as `asker` can serve: the inbox is one session's, and teamrig refuses the whole stream that
 * asks for it naming none, so with no session it is left out (the refresher's tick reads it as no stream served it).
 */
export function followable(documents: readonly string[], asker: ReadAsker): readonly string[] {
  return asker.session === null ? documents.filter(document => document !== 'inbox') : documents
}

/** The CLI's words following `documents` as `asker`, with no publisher. */
export function eventsWords(documents: readonly string[], asker: ReadAsker): string[] {
  return ['events', '--json', '--documents', documents.join(','), ...askerWords(asker)]
}

/**
 * The CLI's words publishing the team's documents: no session and no conversation, so the one publisher serves every
 * tab of the team whoever it asks as, and a tab's change of session never restarts it.
 */
export function publishWords(): string[] {
  return ['events', '--json', '--publish']
}

/** Why a follower that never said hello ended: its stderr, else its exit. */
function startProblem(stderr: string, end: SpawnEnd): string {
  const said = linesOf(stderr).join(' ')
  if (said !== '') return shownText(`teamrig events: ${said}`)
  return end.code === null ? `teamrig events ended by ${end.signal ?? 'a signal'}` : `teamrig events exited ${end.code}`
}

/** How one child ended: stopped by `stop`, exited, or broke (its stream rejected) before or after a first piece. */
type ChildEnd =
  | { readonly kind: 'stopped' }
  | { readonly kind: 'exited'; readonly end: SpawnEnd; readonly hasSaidHello: boolean; readonly stderr: string }
  | { readonly kind: 'broke'; readonly hasPulled: boolean; readonly reason: string }

/** Tells whether another publisher serves the team, by the index and by how this tab's own publishers ended. */
class PublisherWatch {
  private readonly ports: SpawnFeedPorts
  /** The pid of the publisher this tab last ran, as its index names it; null when unknown. */
  private own: Promise<number | null> = Promise.resolve(null)
  /** When the index last passed over was written; null when there was none. */
  private passedOver: number | null = null
  /** The passed-over index whose publisher then proved alive: it counts until it moves or goes stale. */
  private refusedAt: number | null = null

  constructor(ports: SpawnFeedPorts) {
    this.ports = ports
  }

  /** True while another tab's publisher serves the team, so this tab starts none. */
  async isServed(): Promise<boolean> {
    this.passedOver = null
    try {
      const now = await this.ports.now()
      const index = await this.ports.publisher(now)
      if (index === null) return false
      if (index.at === this.refusedAt) return true
      const isOwn = index.pid !== null && index.pid === (await this.own)
      if (!isOwn && now - index.at < MISSED_BEAT_MS) return true
      this.passedOver = index.at
      return false
    } catch {
      return false
    }
  }

  /** This tab's publisher said hello, which it does once it wrote its index: that index names its pid. */
  saidHello(): void {
    this.own = this.pidNow()
  }

  /** This tab's try was refused because another publisher holds the team: one try for each index it wrote. */
  wasRefused(): void {
    this.refusedAt = this.passedOver
  }

  private async pidNow(): Promise<number | null> {
    try {
      return (await this.ports.publisher(await this.ports.now()))?.pid ?? null
    } catch {
      return null
    }
  }
}

export function spawnFeed(ports: SpawnFeedPorts): ChangeFeed {
  /** The CLI that refused `--publish`: followed with the plain words until another one is found. */
  let refusedPublishBy: string | null = null
  const watch = new PublisherWatch(ports)
  return {
    follow: (documents: readonly string[], listener: FeedListener): FeedHandle => {
      let isStopped = false
      let stream: SpawnStream | null = null
      const end = (how: FeedEnd): void => {
        if (!isStopped) listener.onEnd(how)
        isStopped = true
      }
      /** Runs one child to its end, handing its frames to the listener. */
      const runChild = async (argv: readonly string[], onHello?: () => void): Promise<ChildEnd> => {
        let hasSaidHello = false
        let hasPulled = false
        let stderr = ''
        const read = frameReader({
          onFrame: frame => {
            if (frame.event === 'hello') {
              hasSaidHello = true
              onHello?.()
            }
            if (!isStopped) listener.onFrame(frame)
          },
          onProblem: reason => {
            if (!isStopped) listener.onProblem(reason)
          },
        })
        try {
          // Inside the try: a spawn that throws at once is a follower that could not start, ended as one, never an
          // unhandled rejection of this loop (T5189).
          const child = ports.spawn({ argv })
          stream = child
          for (;;) {
            const step = await child.next()
            hasPulled = true
            if (isStopped) return { kind: 'stopped' }
            if (step.done === true) return { kind: 'exited', end: step.value, hasSaidHello, stderr }
            const { stream: pipe, text } = step.value
            if (pipe === 'stderr') {
              if (stderr.length < STDERR_KEPT_CHARS) stderr = (stderr + text).slice(0, STDERR_KEPT_CHARS)
              continue
            }
            read(text)
          }
        } catch (error) {
          if (isStopped) return { kind: 'stopped' }
          return { kind: 'broke', hasPulled, reason: messageOf(error) }
        }
      }
      const broke = (child: { readonly hasPulled: boolean; readonly reason: string }): void => {
        if (!child.hasPulled) listener.onProblem(shownText(`teamrig events could not start: ${child.reason}`))
        end(child.hasPulled ? 'ended' : 'unavailable')
      }
      /** The publisher; false when this CLI refused it before any hello, so the plain words follow at once. */
      const publish = async (main: string): Promise<boolean> => {
        if (await watch.isServed()) {
          end('handed-over')
          return true
        }
        if (isStopped) return true
        const child = await runChild(cliArgv(main, publishWords()), () => watch.saidHello())
        if (child.kind === 'stopped') return true
        if (child.kind === 'broke') {
          broke(child)
          return true
        }
        if (!child.hasSaidHello && child.end.code !== 0) {
          refusedPublishBy = main
          return false
        }
        const isHandedOver = HANDED_OVER.test(child.stderr)
        if (isHandedOver && !child.hasSaidHello) watch.wasRefused()
        end(isHandedOver ? 'handed-over' : 'ended')
        return true
      }
      void (async () => {
        let cli: TeamrigCli
        try {
          cli = await ports.cli()
        } catch (error) {
          listener.onProblem(shownText(`cannot find the teamrig CLI: ${messageOf(error)}`))
          return end('unavailable')
        }
        if (isStopped) return
        if (cli.kind === 'missing') return end('unavailable')
        if (refusedPublishBy !== cli.main && (await publish(cli.main))) return
        if (isStopped) return
        const asker = ports.asker()
        const followed = followable(documents, asker)
        if (followed.length === 0) return end('unavailable')
        const child = await runChild(cliArgv(cli.main, eventsWords(followed, asker)))
        if (child.kind === 'stopped') return
        if (child.kind === 'broke') return broke(child)
        if (!child.hasSaidHello && child.end.code !== 0) {
          listener.onProblem(startProblem(child.stderr, child.end))
          return end('unavailable')
        }
        end('ended')
      })()
      return {
        stop: () => {
          if (isStopped) return
          isStopped = true
          stream?.return(STOPPED).catch(() => undefined)
        },
      }
    },
  }
}
