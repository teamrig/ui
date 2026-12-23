// The one problem line of a snapshot (hooks/source.ts joinedProblems): the parts' own problems in their order, one two
// parts share said once (T7637: a config document that could not be read was named over and over in one line).
import { describe, expect, test } from 'claude-code/testing'
import { joinedProblems } from '../hooks/source'

describe('joinedProblems', () => {
  test('joins the problems in order and says one that parts share once', () => {
    expect(joinedProblems(['no config', null, 'no plan', 'no config'])).toBe('no config; no plan')
  })

  test('is null when no part has a problem', () => {
    expect(joinedProblems([null, null])).toBeNull()
  })
})
