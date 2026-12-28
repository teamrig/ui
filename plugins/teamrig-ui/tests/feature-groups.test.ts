// A feature's parts under it in each list, its count, and a task's open subtasks (T5208).
import { describe, expect, test } from 'claude-code/testing'
import { LEVEL_PRESETS } from '../hooks/core/register/level-names'
import { readRegister } from '../hooks/core/read/index'
import { nestUnderFeatures } from '../hooks/feature-groups'
import { rowOf } from '../hooks/log'
import { MAX_SUBTASKS, paneBlocks, type Block, type Row } from '../hooks/rows'
import { sameView } from '../hooks/view'
import type { Snapshot, TaskDetail, TaskRow, TaskStatus } from '../types'
import { createLine, HOUR, NO_TEAM, NOW, SNAPSHOT_SETTINGS } from './fixtures'

/** A task of po as the pane holds it, with `over` in place of the fields it names. */
function task(id: string, over: Partial<TaskRow> = {}): TaskRow {
  const [read] = readRegister(createLine(id, { owner: 'po', by: 'po', at: NOW - HOUR })).state.tasks.values()
  if (read === undefined) throw new Error(`no ${id} in the fold`)
  return { ...rowOf(read), ...over }
}

const feature = (id: string, after: readonly string[], over: Partial<TaskRow> = {}) => task(id, { level: 'feature', after, ...over })

function snapOf(tasks: readonly TaskRow[], over: Partial<Snapshot> = {}): Snapshot {
  return { tasks: [...tasks], area: 'po', areaSource: 'inbox-read', unreadInbox: null, inbox: [], problem: null, ...NO_TEAM, ...SNAPSHOT_SETTINGS, now: NOW, ...over }
}

const UNREAD: TaskDetail = { ref: null, quotes: [], goals: [] }
const textOf = (row: Row) => row.spans.map(span => span.text).join('')
const nested = (tasks: readonly TaskRow[]) => nestUnderFeatures(tasks).map(({ task: { id }, depth }) => `${depth}:${id}`)
/** The first line of each task's block, as drawn. */
const titles = (blocks: readonly Block[]) => blocks.flatMap(block => (block.toggle === undefined ? [] : block.rows.slice(0, 1).map(textOf)))

function blockOf(blocks: readonly Block[], id: string): Block {
  const block = blocks.find(each => each.toggle === id)
  if (block === undefined) throw new Error(`no block of ${id}`)
  return block
}

/** The words of a task's meta line. */
const metaOf = (blocks: readonly Block[], id: string) => blockOf(blocks, id).rows.slice(1, 2).map(textOf).join('')

describe('nestUnderFeatures', () => {
  test('a list with no feature keeps its order, every task at the edge', async () => {
    expect(nested([task('T3'), task('T1', { after: ['T3'] })])).toEqual(['0:T3', '0:T1'])
  })

  test("a feature's parts come under it in the list's order, a feature among them with its own", async () => {
    const list = [task('T4'), task('T9'), feature('T1', ['T2', 'T4', 'T8']), task('T3'), feature('T2', ['T3'])]
    expect(nested(list)).toEqual(['0:T9', '0:T1', '1:T4', '1:T2', '2:T3'])
  })

  test('a part of two features sits under the first, and features in a loop are not lost', async () => {
    expect(nested([feature('T1', ['T3']), feature('T2', ['T3']), task('T3')])).toEqual(['0:T1', '1:T3', '0:T2'])
    expect(nested([feature('T1', ['T2']), feature('T2', ['T1']), feature('T3', ['T3'])])).toEqual(['0:T3', '0:T1', '1:T2'])
  })
})

describe('features in the lists', () => {
  const PARTS = [feature('T1', ['T2', 'T3', 'T4']), task('T2'), task('T3', { status: 'in-progress' }), task('T4', { status: 'done' })]

  test("a section draws the feature's parts it holds two cells in, and the feature counts its finished parts", async () => {
    const blocks = paneBlocks(snapOf(PARTS), 'mine')
    expect(titles(blocks)).toEqual(['◐ T3  task T3', '○ T1  task T1', '  ○ T2  task T2', '✓ T4  task T4'])
    expect(metaOf(blocks, 'T1')).toContain('Feature · 1 of 3 finished')
    expect(metaOf(blocks, 'T1')).not.toContain('after ')
  })

  test('a part in another section names its feature, one drawn under it does not', async () => {
    const blocks = paneBlocks(snapOf(PARTS), 'mine')
    expect(metaOf(blocks, 'T3')).toContain('Feature T1')
    expect(metaOf(blocks, 'T2')).not.toContain('Feature')
    expect(blockOf(blocks, 'T2').rows.map(row => row.hang?.text.length)).toEqual([8, 8])
  })

  test("the status filter and every owner's list nest them too", async () => {
    expect(titles(paneBlocks(snapOf(PARTS), 'mine', {}, 'not-started'))).toEqual(['○ T1  task T1', '  ○ T2  task T2'])
    expect(titles(paneBlocks(snapOf(PARTS), 'all'))).toEqual(['○ T1  task T1', '  ○ T2  task T2', '  ◐ T3  task T3'])
  })

  test('the level names are the ones the person set, and a change of them draws again', async () => {
    const [own, jira] = [snapOf(PARTS), snapOf(PARTS, { levelNames: LEVEL_PRESETS.jira })]
    expect(metaOf(paneBlocks(jira, 'mine'), 'T1')).toContain('Epic · 1 of 3 finished')
    expect(sameView(own, jira)).toBe(false)
    expect(sameView(own, snapOf(PARTS))).toBe(true)
  })
})

describe('open subtasks', () => {
  const steps = (count: number) => Array.from({ length: count }, (_, i) => ({ n: i + 2, title: `step ${i + 2}` }))
  const linesOf = (count: number, status: TaskStatus = 'open') => blockOf(paneBlocks(snapOf([task('T1', { status, openSubtasks: steps(count) })]), 'mine'), 'T1').rows.slice(2).map(textOf)

  test('each follows the meta line on a line of its own, by its number', async () => {
    expect(linesOf(0)).toEqual([])
    expect(linesOf(2, 'in-progress')).toEqual(['      ○ T1.2  step 2', '      ○ T1.3  step 3'])
  })

  test('past the cap a line counts the rest', async () => {
    expect(linesOf(MAX_SUBTASKS)).toHaveLength(MAX_SUBTASKS)
    expect(linesOf(MAX_SUBTASKS + 1).at(-1)).toBe('      +1 Subtask')
    expect(linesOf(MAX_SUBTASKS + 3).at(-1)).toBe('      +3 Subtasks')
  })

  test('they stay under the title while its card is open', async () => {
    const block = blockOf(paneBlocks(snapOf([task('T1', { openSubtasks: steps(1) })]), 'mine', { T1: UNREAD }), 'T1')
    expect(block.rows.map(textOf)).toEqual(['○ T1  task T1', '      ○ T1.2  step 2'])
  })
})
