// A `teamrig queue --json` print, version 1 (teamrig docs/queue-json.md), and the view it reads as (hooks/queue.ts): a
// build holding the ship slot, a merge set aside on GitHub past its time limit, two waiting steps printed out of
// order, and a passed, a failed and a merged step, the merged one's macOS check still running.
import type { QueueCheck, QueueFinished, QueueRunning, QueueWaiting } from '../types'
import { NOW } from './fixtures'

const MINUTE = 60_000
const iso = (ms: number): string => new Date(ms).toISOString()

/** A check as teamrig prints it: its times as ISO text. */
type PrintedCheck = { name: string; status: string; conclusion: string | null; startedAt: string | null; completedAt: string | null; url: string | null }

/** The checks of the merge that is running: Windows passed, macOS running, Linux queued. */
const RUNNING_CHECKS: PrintedCheck[] = [
  { name: 'test (windows-latest)', status: 'completed', conclusion: 'success', startedAt: iso(NOW - 20 * MINUTE), completedAt: iso(NOW - 12 * MINUTE), url: 'https://github.com/o/r/actions/runs/1/job/11' },
  { name: 'test (macos-latest)', status: 'in_progress', conclusion: null, startedAt: iso(NOW - 20 * MINUTE), completedAt: null, url: 'https://github.com/o/r/actions/runs/1/job/12' },
  { name: 'test (ubuntu-latest)', status: 'queued', conclusion: null, startedAt: null, completedAt: null, url: null },
]

/** The merged step's one check, still running after the step ended. */
const STUCK_CHECKS: PrintedCheck[] = [{ name: 'test (macos-latest)', status: 'in_progress', conclusion: null, startedAt: iso(NOW - 35 * MINUTE), completedAt: null, url: null }]

export const PRINTED_BUILD = {
  id: 'q-build',
  run: '20261013-135000-11111',
  session: 'api',
  team: 'acme',
  task: 'T12',
  priority: 1,
  kind: 'build',
  what: 'T12 api build',
  log: 'logs/q-build.log',
  merge: null,
  startedAt: iso(NOW - 10 * MINUTE),
  holdsShipSlot: true,
  lane: 'heavy',
  aside: false,
  limitAt: iso(NOW + 20 * MINUTE),
  estimateMs: 8 * MINUTE,
}

export const PRINTED_MERGE = {
  id: 'q-merge',
  run: '20261013-133000-22222',
  session: 'ui',
  team: null,
  task: 'T7',
  priority: 0,
  kind: 'merge',
  what: 'T7 merge',
  log: 'logs/q-merge.log',
  merge: { pr: 42, url: 'https://github.com/o/r/pull/42', repo: 'o/r', head: 'abc1234', checkedAt: iso(NOW - MINUTE), verdict: 'waiting', checks: RUNNING_CHECKS },
  startedAt: iso(NOW - 30 * MINUTE),
  holdsShipSlot: false,
  lane: 'heavy',
  aside: true,
  limitAt: iso(NOW - 5 * MINUTE),
  estimateMs: null,
}

export const PRINTED_FIRST = {
  id: 'q-first',
  run: null,
  session: 'po',
  team: 'acme',
  task: null,
  priority: null,
  kind: 'test',
  what: 'po tests',
  log: null,
  merge: null,
  position: 1,
  arrivedAt: iso(NOW - 4 * MINUTE),
  waitingOn: { reason: 'ship-slot', text: 'the ship slot (T12 api build)', since: iso(NOW - 4 * MINUTE) },
}

export const PRINTED_SECOND = {
  ...PRINTED_FIRST,
  id: 'q-second',
  session: 'ui',
  task: 'T8',
  priority: 2,
  what: 'T8 ui tests',
  position: 2,
  arrivedAt: iso(NOW - 2 * MINUTE),
  waitingOn: { reason: 'line', text: 'its turn in line', since: iso(NOW - 2 * MINUTE) },
}

export const PRINTED_PASSED = {
  id: 'q-passed',
  run: '20261013-120000-33333',
  session: 'api',
  team: 'acme',
  task: 'T11',
  priority: 1,
  kind: 'test',
  what: 'T11 api tests',
  log: 'logs/q-passed.log',
  merge: null,
  startedAt: iso(NOW - 2 * 60 * MINUTE),
  endedAt: iso(NOW - 105 * MINUTE),
  outcome: 'passed',
  exitCode: 0,
  reason: null,
}

export const PRINTED_FAILED = {
  ...PRINTED_PASSED,
  id: 'q-failed',
  what: 'T11 api lint',
  kind: 'lint',
  startedAt: iso(NOW - 50 * MINUTE),
  endedAt: iso(NOW - 48 * MINUTE),
  outcome: 'failed',
  exitCode: 1,
  reason: '3 lint errors',
}

export const PRINTED_MERGED = {
  ...PRINTED_PASSED,
  id: 'q-merged',
  session: 'ui',
  team: null,
  task: 'T6',
  kind: 'merge',
  what: 'T6 merge',
  startedAt: iso(NOW - 40 * MINUTE),
  endedAt: iso(NOW - 15 * MINUTE),
  outcome: 'merged',
  reason: 'rebase-merged #41',
  merge: {
    pr: 41,
    url: 'https://github.com/o/r/pull/41',
    repo: 'o/r',
    head: 'def5678',
    checkedAt: iso(NOW - 16 * MINUTE),
    verdict: 'passed',
    checks: STUCK_CHECKS,
  },
}

/** The whole print, the waiting steps out of their order. */
export const PRINTED = {
  version: 1,
  at: iso(NOW),
  running: [PRINTED_BUILD, PRINTED_MERGE],
  waiting: [PRINTED_SECOND, PRINTED_FIRST],
  finished: [PRINTED_MERGED, PRINTED_FAILED, PRINTED_PASSED],
}

/** A printed check as the pane reads it: its times as epoch ms. */
function checkOf(check: PrintedCheck): QueueCheck {
  return { ...check, startedAt: check.startedAt === null ? null : Date.parse(check.startedAt), completedAt: check.completedAt === null ? null : Date.parse(check.completedAt) }
}

export const BUILD: QueueRunning = { ...PRINTED_BUILD, startedAt: NOW - 10 * MINUTE, limitAt: NOW + 20 * MINUTE }
export const MERGE: QueueRunning = {
  ...PRINTED_MERGE,
  merge: { ...PRINTED_MERGE.merge, checkedAt: NOW - MINUTE, checks: RUNNING_CHECKS.map(checkOf) },
  startedAt: NOW - 30 * MINUTE,
  limitAt: NOW - 5 * MINUTE,
}
export const FIRST: QueueWaiting = { ...PRINTED_FIRST, arrivedAt: NOW - 4 * MINUTE, waitingOn: { ...PRINTED_FIRST.waitingOn, since: NOW - 4 * MINUTE } }
export const SECOND: QueueWaiting = { ...PRINTED_SECOND, arrivedAt: NOW - 2 * MINUTE, waitingOn: { ...PRINTED_SECOND.waitingOn, since: NOW - 2 * MINUTE } }
export const PASSED: QueueFinished = { ...PRINTED_PASSED, startedAt: NOW - 2 * 60 * MINUTE, endedAt: NOW - 105 * MINUTE }
export const FAILED: QueueFinished = { ...PRINTED_FAILED, startedAt: NOW - 50 * MINUTE, endedAt: NOW - 48 * MINUTE }
export const MERGED: QueueFinished = {
  ...PRINTED_MERGED,
  startedAt: NOW - 40 * MINUTE,
  endedAt: NOW - 15 * MINUTE,
  merge: { ...PRINTED_MERGED.merge, checkedAt: NOW - 16 * MINUTE, checks: PRINTED_MERGED.merge.checks.map(checkOf) },
}
