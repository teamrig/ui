// The task words the pane keeps as its own (hooks/task-words.ts), each beside the core copy's: a drift guard while the
// core copy ships with the pane, so a status or a level teamrig adds fails here before the pane draws it wrong.
import { describe, expect, test } from 'claude-code/testing'
import { taskNumber as coreTaskNumber } from '../hooks/core/register/fold'
import {
  ACTIVE_STATUSES as CORE_ACTIVE_STATUSES,
  BLOCKER_PRIORITY_ID,
  isTaskStatus as isCoreTaskStatus,
  priorityText as corePriorityText,
  TASK_STATUSES as CORE_TASK_STATUSES,
} from '../hooks/core/register/model'
import { ACTIVE_STATUSES, isTaskStatus, priorityText, TASK_STATUSES, taskNumber } from '../hooks/task-words'

describe("the pane's task words", () => {
  test("the statuses and the active ones equal the core copy's, in its order", () => {
    expect(Object.keys(TASK_STATUSES)).toEqual([...CORE_TASK_STATUSES])
    expect([...ACTIVE_STATUSES]).toEqual([...CORE_ACTIVE_STATUSES])
  })

  test('knows each status, and no other word, an object key or a missing one', () => {
    for (const status of CORE_TASK_STATUSES) expect(isTaskStatus(status)).toBe(true)
    for (const other of ['blocked', 'Open', '', 'toString', undefined, null]) {
      expect(isTaskStatus(other)).toBe(false)
      expect(isCoreTaskStatus(other)).toBe(false)
    }
  })

  test('prints the blocker level by name and every other by number, as teamrig does', () => {
    expect([BLOCKER_PRIORITY_ID, 0, 1, 3].map(priorityText)).toEqual(['blocker', 'p0', 'p1', 'p3'])
    expect([BLOCKER_PRIORITY_ID, 0, 1, 3].map(corePriorityText)).toEqual(['blocker', 'p0', 'p1', 'p3'])
  })

  test('reads the number in an id', () => {
    expect([taskNumber('T1'), taskNumber('T1204')]).toEqual([1, 1204])
    expect(coreTaskNumber('T1204')).toBe(1204)
  })
})
