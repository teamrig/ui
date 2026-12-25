// The Keys page: each key the pane answers once, the groups as one grid at the body's width.
import { describe, expect, test } from 'claude-code/testing'
import { barKeys, KEY_GROUPS, KEYS_HOTKEY, KEYS_LABEL, keysBlocks } from '../hooks/keys-page'
import { KEYS_WORDS } from '../hooks/command'
import type { Block } from '../hooks/rows'

/** Each block's rows as the words they draw. */
function wordsOf(blocks: readonly Block[]): string[][] {
  return blocks.map(block => block.rows.map(row => row.spans.map(span => span.text).join('')))
}

describe('keys page', () => {
  test('lists every key once, each one a hotkey can be (a digit or a lowercase letter), its own key among them', () => {
    const keys = [...KEY_GROUPS.flatMap(group => group.entries.map(entry => entry.key)), ...barKeys().split(' ')]
    expect(new Set(keys).size).toBe(keys.length)
    expect(keys.filter(key => !/^[0-9a-z]$/.test(key))).toEqual([])
    expect(KEY_GROUPS.flatMap(group => group.entries).filter(entry => entry.key === KEYS_HOTKEY)).toEqual([{ key: KEYS_HOTKEY, what: KEYS_LABEL }])
    expect(barKeys()).toBe('o v w i n')
  })

  test('at 52 columns each group is three columns of the widest entry (16 cells) with 2 between, then the bar and the dock’s own keys', () => {
    expect(wordsOf(keysBlocks(52, KEYS_WORDS.page))).toEqual([
      [`${'z  Overview'.padEnd(18)}${'t  Tasks'.padEnd(18)}d  Changes`, `${'g  Conversations'.padEnd(18)}${'u  Inbox'.padEnd(18)}e  Teams`, `${'j  Meetings'.padEnd(18)}${'r  Stats'.padEnd(18)}x  Replies`, '9  Queue'],
      [`${'s  Find'.padEnd(18)}${'m  mine'.padEnd(18)}a  all`, `${'h  done'.padEnd(18)}${'c  close cards'.padEnd(18)}k  keys`],
      [`${'b  back'.padEnd(18)}${'f  forward'.padEnd(18)}p  week before`, 'l  week after'],
      ['o v w i n  only that status; again shows all'],
      ['ctrl+x tab, or a click: keys to the pane', 'Esc: keys back to Claude', 'ctrl+x x, or ✕: minimize the pane'],
    ])
  })

  test('the last block is the front end’s own keys, each line under its name, and a front end with none has no such block', () => {
    const own = keysBlocks(52, [{ name: 'quit', keys: 'x', words: ': quit' }]).at(-1)
    expect(own?.key).toBe('keys:focus')
    expect(own?.rows).toEqual([{ key: 'keys:focus:quit', spans: [{ text: 'x', bold: true }, { text: ': quit' }] }])
    expect(keysBlocks(52, []).map(block => block.key)).toEqual(['keys:views', 'keys:list', 'keys:pages', 'keys:bar'])
  })

  test('a narrower body takes fewer columns, one at least, and no row ends in padding', () => {
    expect(wordsOf(keysBlocks(48, []))[0]).toEqual([`${'z  Overview'.padEnd(18)}t  Tasks`, `${'d  Changes'.padEnd(18)}g  Conversations`, `${'u  Inbox'.padEnd(18)}e  Teams`, `${'j  Meetings'.padEnd(18)}r  Stats`, `${'x  Replies'.padEnd(18)}9  Queue`])
    expect(wordsOf(keysBlocks(10, []))[0]).toEqual(['z  Overview', 't  Tasks', 'd  Changes', 'g  Conversations', 'u  Inbox', 'e  Teams', 'j  Meetings', 'r  Stats', 'x  Replies', '9  Queue'])
  })

  test('a key is bold, its words plain; the bar line wraps under its words', () => {
    const [views, , , bar] = keysBlocks(48, [])
    expect(views?.rows[0]?.spans.slice(0, 2)).toEqual([{ text: 'z', bold: true }, { text: '  Overview' }])
    expect(bar?.rows[0]?.spans[0]).toEqual({ text: 'o v w i n', bold: true })
    expect(bar?.rows[0]?.hang).toEqual({ text: ' '.repeat(11) })
  })
})
