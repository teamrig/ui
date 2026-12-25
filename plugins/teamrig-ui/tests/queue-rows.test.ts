// The Queue view as rows (hooks/queue-rows.ts): a ruled header counting what runs and waits and when it was read,
// warnings for a step past its time limit and a check still running after its step ended, then the Running, Waiting
// and Finished sections, each step a mark, its what in bold and a dim meta line; a press on one opens its card (run,
// log, times, pull request, each check and its log's last lines); a long line folded behind `▸ n more`; notes for a queue it cannot show (T3365).
import { describe, expect, test } from 'claude-code/testing'
import type { QueueTail, QueueView } from '../types'
import { TimeZone } from '../hooks/core/read/index'
import { MORE_WAITING_KEY, NO_STEPS, WAITING_ROWS, durationWords, lastOpened, queueBlocks, queueKey, queueWarnings } from '../hooks/queue-rows'
import type { Block, Row } from '../hooks/rows'
import type { Clock } from '../hooks/zone'
import { NOW } from './fixtures'
import { BUILD, FAILED, FIRST, MERGE, MERGED, PASSED, SECOND } from './queue-fixtures'

const MINUTE = 60_000
const textOf = (row: Row): string => row.spans.map(span => span.text).join('')
/** Each block as its key and its rows' words. */
const words = (blocks: Block[]): [string, string[]][] => blocks.map(block => [block.key, block.rows.map(textOf)])
/** Tue 10-13 14:00 UTC, the team's clock in UTC. */
const CLOCK: Clock = { now: NOW, zone: TimeZone.UTC }
type Read = Extract<QueueView, { kind: 'queue' }>
const VIEW: Read = { kind: 'queue', at: NOW, running: [BUILD, MERGE], waiting: [FIRST, SECOND], finished: [MERGED, FAILED, PASSED], unreadable: 0, tail: null }
const EMPTY: Read = { ...VIEW, running: [], waiting: [], finished: [] }

function cardOf(blocks: Block[], id: string): string[] {
  const block = blocks.find(found => found.key === queueKey(id))
  if (block === undefined) throw new Error(`no block ${id}`)
  return (block.card ?? []).map(textOf)
}

describe('durationWords', () => {
  test('under a minute, minutes, then hours and minutes', () => {
    expect([durationWords(30_000), durationWords(12 * MINUTE), durationWords(60 * MINUTE), durationWords(125 * MINUTE)]).toEqual(['<1 min', '12 min', '1 h', '2 h 5 min'])
  })
})

describe('queueBlocks', () => {
  test('the header, its warnings, then each section with a row and a meta line per step', () => {
    expect(words(queueBlocks(VIEW, [], CLOCK))).toEqual([
      ['queue:header', ['2 running · 2 waiting · read 14:00:00 UTC']],
      ['queue:warn:q-merge', ['WARN T7 merge (ui) is past its time limit by 5 min.']],
      ['queue:warn:q-merged:test (macos-latest)', ['WARN T6 merge: check test (macos-latest) is still in progress after its step ended.']],
      ['queue:section:running', ['── Running (2)']],
      ['queue:q-build', ['◐ T12 api build', '  acme/api · T12 · p1 · build · 10 min of ~8 min · ship slot']],
      ['queue:q-merge', ['◑ T7 merge', '  ui · T7 · p0 · merge · 30 min · set aside: waiting on GitHub']],
      ['queue:section:waiting', ['── Waiting (2)']],
      ['queue:q-first', ['1. po tests', '  acme/po · test · waited 4 min · the ship slot (T12 api build)']],
      ['queue:q-second', ['2. T8 ui tests', '  acme/ui · T8 · p2 · test · waited 2 min · its turn in line']],
      ['queue:section:finished', ['── Finished (3)']],
      ['queue:q-merged', ['✓ T6 merge', '  ui · T6 · p1 · merge · merged · ended 13:45 UTC · 25 min · rebase-merged #41']],
      ['queue:q-failed', ['✗ T11 api lint', '  acme/api · T11 · p1 · lint · failed · ended 13:12 UTC · 2 min · 3 lint errors']],
      ['queue:q-passed', ['✓ T11 api tests', '  acme/api · T11 · p1 · test · passed · ended 12:15 UTC · 15 min']],
    ])
  })

  test('each step folds its own key; only the open ones carry a card', () => {
    const blocks = queueBlocks(VIEW, [queueKey('q-build')], CLOCK)
    const steps = blocks.filter(block => block.folds !== undefined)
    expect(steps.map(block => [block.folds, block.card !== undefined])).toEqual([
      ['queue:q-build', true],
      ['queue:q-merge', false],
      ['queue:q-first', false],
      ['queue:q-second', false],
      ['queue:q-merged', false],
      ['queue:q-failed', false],
      ['queue:q-passed', false],
    ])
  })

  test("a running build's card: run, log, start, rough finish, time limit and its log's last lines", () => {
    const tail: QueueTail = { id: 'q-build', lines: ['compiling', 'done 41 files'], problem: null }
    expect(cardOf(queueBlocks({ ...VIEW, tail }, [queueKey('q-build')], CLOCK), 'q-build')).toEqual([
      '    │ Run          20261013-135000-11111',
      '    │ Log          logs/q-build.log',
      '    │ Started      13:50 UTC',
      '    │ Rough finish ~13:58 UTC',
      '    │ Time limit   14:20 UTC',
      '    │ Last lines   compiling',
      '    │              done 41 files',
    ])
  })

  test("a merge's card: its pull request, the merge's verdict and each check, linked to its job when GitHub gave one", () => {
    const blocks = queueBlocks(VIEW, [queueKey('q-merge')], CLOCK)
    expect(cardOf(blocks, 'q-merge')).toEqual([
      '    │ Run          20261013-133000-22222',
      '    │ Log          logs/q-merge.log',
      '    │ Started      13:30 UTC',
      '    │ Time limit   13:55 UTC',
      '    │ Pull request #42 · o/r · waiting · checked 13:59 UTC',
      '    │ Checks       ✓ test (windows-latest)  success · 8 min',
      '    │              ◐ test (macos-latest)  in progress · 20 min',
      '    │              ○ test (ubuntu-latest)  queued',
      '    │ Last lines   Reading its log…',
    ])
    const card = blocks.find(block => block.key === queueKey('q-merge'))?.card ?? []
    const links = card.flatMap(row => row.spans.flatMap(span => (span.href === undefined ? [] : [span.href])))
    expect(links).toEqual(['https://github.com/o/r/pull/42', 'https://github.com/o/r/actions/runs/1/job/11', 'https://github.com/o/r/actions/runs/1/job/12'])
    const log = card.flatMap(row => row.spans.flatMap(span => (span.file === undefined ? [] : [span.file])))
    expect(log).toEqual([{ file: 'logs/q-merge.log', line: null }])
  })

  test("a finished step's card ends with its end and exit; a waiting one's with when it was queued; a tail not read says why", () => {
    const tail: QueueTail = { id: 'q-failed', lines: [], problem: 'its log is not there (yet)' }
    expect(cardOf(queueBlocks({ ...VIEW, tail }, [queueKey('q-failed')], CLOCK), 'q-failed')).toEqual([
      '    │ Run          20261013-120000-33333',
      '    │ Log          logs/q-passed.log',
      '    │ Started      13:10 UTC',
      '    │ Ended        13:12 UTC',
      '    │ Exit         1',
      '    │ Last lines   Not read: its log is not there (yet)',
    ])
    expect(cardOf(queueBlocks(VIEW, [queueKey('q-first')], CLOCK), 'q-first')).toEqual(['    │ Queued       13:56 UTC'])
  })

  test('an empty queue says so under its header; a read or a failure shows a note', () => {
    expect(words(queueBlocks(EMPTY, [], CLOCK))).toEqual([
      ['queue:header', ['0 running · 0 waiting · read 14:00:00 UTC']],
      ['queue:note', [NO_STEPS]],
    ])
    expect(words(queueBlocks({ kind: 'reading' }, [], CLOCK))).toEqual([['queue:note', ['Reading the queue…']]])
    const failed = queueBlocks({ kind: 'failed', reason: 'teamrig queue --json exited 1.' }, [], CLOCK)
    expect(words(failed)).toEqual([['queue:note', ['The queue could not be read: teamrig queue --json exited 1.']]])
  })
})

describe('a long line', () => {
  const LINE = Array.from({ length: WAITING_ROWS + 5 }, (_, index) => ({ ...FIRST, id: `w${index + 1}`, position: index + 1 }))
  const keysOf = (open: readonly string[]): string[] => queueBlocks({ ...EMPTY, waiting: LINE }, open, CLOCK).map(block => block.key)
  const FIRST_KEYS = LINE.slice(0, WAITING_ROWS).map(step => queueKey(step.id))
  const HEAD = ['queue:header', 'queue:section:waiting']

  test('shows its first steps, then how many more wait; the section still counts them all', () => {
    const blocks = queueBlocks({ ...EMPTY, waiting: LINE }, [], CLOCK)
    expect(blocks.map(block => block.key)).toEqual([...HEAD, ...FIRST_KEYS, MORE_WAITING_KEY])
    expect(blocks[1]?.rows.map(textOf)).toEqual([`── Waiting (${WAITING_ROWS + 5})`])
    expect(blocks.at(-1)?.rows.map(textOf)).toEqual(['▸ 5 more'])
    expect(blocks.at(-1)?.folds).toBe(MORE_WAITING_KEY)
  })

  test('a press on that row shows every step', () => {
    expect(keysOf([MORE_WAITING_KEY])).toEqual([...HEAD, ...LINE.map(step => queueKey(step.id))])
  })

  test('a step past the fold whose card is open stays shown, and is not counted as more', () => {
    const blocks = queueBlocks({ ...EMPTY, waiting: LINE }, [queueKey('w23')], CLOCK)
    expect(blocks.map(block => block.key)).toEqual([...HEAD, ...FIRST_KEYS, queueKey('w23'), MORE_WAITING_KEY])
    expect(blocks.at(-1)?.rows.map(textOf)).toEqual(['▸ 4 more'])
  })

  test('one that fits has no such row', () => {
    expect(queueBlocks({ ...EMPTY, waiting: LINE.slice(0, WAITING_ROWS) }, [], CLOCK).at(-1)?.key).toBe(queueKey(`w${WAITING_ROWS}`))
  })
})

describe('lastOpened', () => {
  test("the id of the card opened last, never the line's own fold", () => {
    expect(lastOpened([])).toBe(null)
    expect(lastOpened([MORE_WAITING_KEY])).toBe(null)
    expect(lastOpened([queueKey('q-build'), queueKey('q-merge'), MORE_WAITING_KEY])).toBe('q-merge')
  })
})

describe('queueWarnings', () => {
  test('none for a queue in time; the steps it could not read ask to update the pane', () => {
    expect(queueWarnings({ ...VIEW, running: [BUILD], finished: [PASSED] }, NOW)).toEqual([])
    expect(queueWarnings({ ...EMPTY, unreadable: 2 }, NOW).map(block => block.rows.map(textOf))).toEqual([['WARN 2 steps teamrig printed are in a newer format: update the pane.']])
    expect(queueWarnings({ ...EMPTY, unreadable: 1 }, NOW).map(block => block.rows.map(textOf))).toEqual([['WARN 1 step teamrig printed is in a newer format: update the pane.']])
  })
})
