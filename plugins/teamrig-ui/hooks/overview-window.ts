// The window the Overview tab lists calls and budget holds in (T5682), cut from what the decisions document serves:
// teamrig serves them since the owner's last meeting ended or a week back, the earlier, so every window here lies inside it. The
// default is since the last meeting (the owner's pick: nothing seen in the meeting is shown twice); with no meeting yet
// it is the whole window served. The last 24 h and 7 d are one press away. Pure.
import type { CallRow, DecisionsRead, HoldRow, OverviewWindow } from '../types'

const DAY_MS = 24 * 60 * 60 * 1000

/** The tab's window before any press. */
export const DEFAULT_WINDOW: OverviewWindow = 'meeting'

/** The windows in the order the tab's window row draws them. */
export const WINDOWS: readonly OverviewWindow[] = ['meeting', 'day', 'week']

/** When `window` opens, in ms, for `decisions` read at `now`. */
export function windowStart(window: OverviewWindow, decisions: DecisionsRead, now: number): number {
  switch (window) {
    case 'meeting':
      return decisions.meetingEnded ?? decisions.since
    case 'day':
      return now - DAY_MS
    case 'week':
      return now - 7 * DAY_MS
  }
}

/** The calls written in `window`, in the served order. */
export function callsIn(window: OverviewWindow, decisions: DecisionsRead, now: number): readonly CallRow[] {
  const start = windowStart(window, decisions, now)
  return decisions.calls.filter(call => call.at >= start)
}

/** The leaders' budget holds given in `window`, in the served order. */
export function holdsIn(window: OverviewWindow, decisions: DecisionsRead, now: number): readonly HoldRow[] {
  const start = windowStart(window, decisions, now)
  return decisions.holds.filter(hold => hold.at >= start)
}
