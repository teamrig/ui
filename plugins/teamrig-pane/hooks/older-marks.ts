// The work marks older than the snapshot's event window (teamrig's layout 5). A team that keeps its turn log longer than
// that window shows conversations whose events are only in the archive segments the snapshot covers. This walks those
// segments back as far as the kept hours reach, once per compaction, and keeps the marks alone, never the events.
import type { WorkMark } from '../types'
import { MissingSegmentError, type EventLogRead, type RegisterSnapshot } from './core/read/index'
import { messageOf } from './errors'
import { ownersAtStart, workMarks } from './work'

type RegisterEvents = EventLogRead['events']

/** A snapshot's event window, and the last archive segment folded into that snapshot. */
export type CoveredWindow = { readonly covered: number; readonly window: NonNullable<RegisterSnapshot['window']> }

/** Archive segment `n`'s events; throws when it is missing, too big or locked. */
export type SegmentReader = (n: number) => Promise<EventLogRead>

const NO_MARKS: readonly WorkMark[] = []

function reasonOf(error: unknown): string {
  return error instanceof MissingSegmentError ? `${error.path.slice(error.path.lastIndexOf('/') + 1)} is missing` : messageOf(error)
}

export class OlderMarks {
  private readonly readSegment: SegmentReader
  private marks = NO_MARKS
  /** The compaction `marks` were read whole for; null when none was, so the next call reads again. */
  private readFor: string | null = null
  private failure: string | null = null

  constructor(readSegment: SegmentReader) {
    this.readSegment = readSegment
  }

  /** Why some marks are missing: a segment that could not be read; null when none is. */
  get problem(): string | null {
    return this.failure
  }

  /**
   * The marks at `since` (ms) or after and before the window, oldest first; none when the window reaches back to `since`
   * or there is no window (the events folded are then the whole history). `since` only ever moves on between calls. A
   * segment that cannot be read never throws: its marks and any older are left out, `problem` says why, and the next
   * call tries again.
   */
  async since(since: number, at: CoveredWindow | null): Promise<readonly WorkMark[]> {
    if (at === null || since >= Date.parse(at.window.from)) {
      this.marks = NO_MARKS
      this.readFor = null
      this.failure = null
      return NO_MARKS
    }
    const key = `${at.covered} ${at.window.from}`
    if (this.readFor !== key) {
      const { events, failure } = await this.eventsBefore(at, since)
      this.marks = workMarks(events, since, ownersAtStart(events, at.window.tasks))
      this.failure = failure
      this.readFor = failure === null ? key : null
    }
    return this.marks.filter(mark => mark.at >= since)
  }

  /** The events before the window, back to the segment that holds the first one before `since`, in the order written. */
  private async eventsBefore({ covered, window }: CoveredWindow, since: number): Promise<{ events: RegisterEvents; failure: string | null }> {
    const segments: RegisterEvents[] = []
    let failure: string | null = null
    for (let n = covered; n >= 1; n--) {
      try {
        const { events } = await this.readSegment(n)
        segments.unshift(events)
        const first = events[0]
        if (first !== undefined && Date.parse(first.at) < since) break
      } catch (error) {
        failure = `work marks before ${window.from} are not all drawn: ${reasonOf(error)}`
        break
      }
    }
    const events = segments.flat()
    // The window opens at the first event written at or after its start, as teamrig's compaction cuts it.
    const start = Date.parse(window.from)
    const cut = events.findIndex(event => Date.parse(event.at) >= start)
    return { events: cut === -1 ? events : events.slice(0, cut), failure }
  }
}
