// The session names the pane words itself (hooks/session-names.ts), each beside the core copy's: a drift guard while
// the core copy ships with the pane.
import { describe, expect, test } from 'claude-code/testing'
import { sessionDisplay as coreSessionDisplay } from '../hooks/core/core/ids'
import { SESSION_NAME as CORE_SESSION_NAME } from '../hooks/core/register/model'
import { SESSION_NAME, sessionDisplay } from '../hooks/session-names'

describe("the pane's session names", () => {
  test("the id rule is the core copy's", () => {
    expect([SESSION_NAME.source, SESSION_NAME.flags]).toEqual([CORE_SESSION_NAME.source, CORE_SESSION_NAME.flags])
  })

  test('takes a lowercase id of 32 characters at most, and nothing that could leave its folder', () => {
    for (const id of ['a', 'tr-ui', 'a1', 'a'.repeat(32)]) expect(SESSION_NAME.test(id)).toBe(true)
    for (const other of ['', 'Lead', '1a', '-a', 'a b', '../a', 'a/b', 'a'.repeat(33)]) expect(SESSION_NAME.test(other)).toBe(false)
  })

  test("names the team once: its prefix goes, another team's or a bare prefix stays, as teamrig words it", () => {
    const named = [['app', 'app-lead'], ['app', 'lead'], ['app', 'app-'], ['app', 'shop-lead'], ['app', 'apple']] as const
    const shown = ['[app] lead', '[app] lead', '[app] app-', '[app] shop-lead', '[app] apple']
    expect(named.map(([team, name]) => sessionDisplay(team, name))).toEqual(shown)
    expect(named.map(([team, name]) => coreSessionDisplay(team, name))).toEqual(shown)
  })
})
