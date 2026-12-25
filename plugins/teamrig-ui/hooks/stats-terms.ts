// The words teamrig's `stats` document counts in, as the pane draws them (pane#192 slice 4): its ranges, the active
// statuses each day's end counts, who asked for new work, the kinds of wait, the Health levels and the Bottlenecks
// measures. Each is the interface's own list, never the core copy's; the Stats types (types/index.d.ts) spell the same
// words out as unions, held to these lists below. A word a later interface minor adds is read by stats-document.ts as
// the nearest the pane draws, never trusted blind. Pure.
import type { ActiveStatus, AreaMeasure, HealthLevel, StatsRange, WaitKind, WorkSource } from '../types'
import type { Same } from './same'

/** The ranges the Stats tab offers: the last 7, 30, 90, 180 or 365 calendar days, today included, or every day. */
export const STATS_RANGES = ['7d', '30d', '90d', '180d', '1y', 'all'] as const

/** The active statuses each day's end counts, in the order a day's `active` names them. */
export const STATS_ACTIVE_STATUSES = ['open', 'in-progress', 'verifying', 'waiting'] as const

/** Who asked for new work: its owner (self-made), the human owner, the team's lead, a GitHub issue, another session. */
export const WORK_SOURCES = ['self', 'owner', 'lead', 'github', 'session'] as const

/** What a waiting task waits on: a decision, an approval, another task or a time. */
export const WAIT_KINDS = ['decision', 'approval', 'task', 'time'] as const

/** A Health tile's or an area cell's level: all clear, a warning, the worst. */
export const HEALTH_LEVELS = ['good', 'warn', 'bad'] as const

/** The Bottlenecks section's measures, in its column order. */
export const AREA_MEASURES = ['bugs', 'p1', 'p1Late', 'low', 'waits'] as const

// The plugin contract cannot import, so it spells each list's words out: one of these fails a typecheck the day a list
// and its union part. `claude plugin test` does not typecheck, so tests/stats-terms.test.ts reads them at run time.
export const RANGE_CONTRACT_MATCHES: Same<StatsRange, (typeof STATS_RANGES)[number]> = true
export const ACTIVE_STATUS_CONTRACT_MATCHES: Same<ActiveStatus, (typeof STATS_ACTIVE_STATUSES)[number]> = true
export const WORK_SOURCE_CONTRACT_MATCHES: Same<WorkSource, (typeof WORK_SOURCES)[number]> = true
export const WAIT_KIND_CONTRACT_MATCHES: Same<WaitKind, (typeof WAIT_KINDS)[number]> = true
export const HEALTH_LEVEL_CONTRACT_MATCHES: Same<HealthLevel, (typeof HEALTH_LEVELS)[number]> = true
export const AREA_MEASURE_CONTRACT_MATCHES: Same<AreaMeasure, (typeof AREA_MEASURES)[number]> = true

/** Each Bottlenecks measure's column label. */
export const AREA_MEASURE_LABELS: Readonly<Record<(typeof AREA_MEASURES)[number], string>> = { bugs: 'bugs', p1: 'p1', p1Late: 'p1 late', low: 'low', waits: 'waits' }

/** The days past which teamrig's areas fold counts a wait in an area's `waits` cell: the cell's list says so. */
export const LONG_WAIT_DAYS = 3
