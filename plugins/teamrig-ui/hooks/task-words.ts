// The words teamrig's register gives a task, as the pane reads and draws them (pane#192 slice 6): its statuses, which of
// them are active, how a priority prints and the number in an id. Each is the interface's own, never taken from the core
// copy; tests/task-words.test.ts holds them equal to the copy's while the copy ships. Pure.
import type { TaskStatus } from '../types'
import { isOneOf } from './document-fields'
import { STATS_ACTIVE_STATUSES } from './stats-terms'

/** Every status; typed by the contract's own union, so one the contract gains or drops fails the typecheck here. */
export const TASK_STATUSES: Readonly<Record<TaskStatus, true>> = { open: true, 'in-progress': true, verifying: true, waiting: true, done: true, dropped: true }

/** The statuses of a task that still needs its owner, typed so any status can be looked up in it. */
export const ACTIVE_STATUSES: readonly TaskStatus[] = STATS_ACTIVE_STATUSES

/** Whether a served status is one the pane knows; a plan need whose task no register holds is served with null. */
export function isTaskStatus(value: string | null | undefined): value is TaskStatus {
  return value !== undefined && value !== null && isOneOf(TASK_STATUSES, value)
}

/** The id of the blocker level, the one above p0. */
const BLOCKER_PRIORITY = -1

/** A priority as teamrig prints it: `blocker`, then `p0`, `p1` and so on, most urgent first. */
export function priorityText(priority: number): string {
  return priority === BLOCKER_PRIORITY ? 'blocker' : `p${priority}`
}

/** The number in a task id (`T12` → 12). */
export function taskNumber(id: string): number {
  return Number(id.slice(1))
}
