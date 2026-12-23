// The Bottlenecks areas (hooks/stats-areas.ts): a cell's key among the lists a press opens, and which areas stand out,
// held equal to the core copy's standingOut while the copy ships with the pane.
import { describe, expect, test } from 'claude-code/testing'
import { readEvents, registerStats, standingOut, TimeZone, type AreaGroup } from '../hooks/core/read/index'
import { areaListKey, markStandingOut } from '../hooks/stats-areas'
import type { HealthLevel, StatsArea } from '../types'
import { createLine, NOW } from './fixtures'
import { slimAreas } from './slim-areas'

const HOUR = 3_600_000
const DAY = 24 * HOUR

/** api holds two p1 bugs opened today, one past its due date, so it stands out; dev a p3 task, tools' ops one p2 task. */
const ACME = [
  createLine('T1', { at: NOW - HOUR, by: 'lead', owner: 'api', priority: 1, due: '2026-10-10', taskKeys: { type: 'bug' } }),
  createLine('T2', { at: NOW - HOUR, by: 'lead', owner: 'api', priority: 1, taskKeys: { type: 'bug' } }),
  createLine('T3', { at: NOW - DAY, by: 'lead', owner: 'dev', priority: 3 }),
]
const TOOLS = [createLine('T1', { at: NOW - DAY, by: 'lead', owner: 'ops', priority: 2 })]

const eventsOf = (lines: readonly string[]) => readEvents(lines.map(line => `${line}\n`).join('')).events

const areasOf = (teams: Readonly<Record<string, readonly string[]>>) =>
  registerStats({
    teams: Object.entries(teams).map(([team, lines]) => ({ team, lead: 'lead', events: eventsOf(lines) })),
    range: '7d',
    now: new Date(NOW),
    zone: TimeZone.UTC,
    ownerMarker: 'owner',
  }).areas

/** An area whose bugs cell is at `level`, every other cell clear. */
function area(session: string, level: HealthLevel): Omit<StatsArea, 'standsOut'> {
  const clear = { value: 0, usual: 0, level: 'good', listed: 0 } as const
  return { team: 'acme', session, active: 1, cells: { bugs: { ...clear, level }, p1: clear, p1Late: clear, low: clear, waits: clear } }
}

const markedOf = (areas: readonly Omit<StatsArea, 'standsOut'>[]) => markStandingOut(areas).map(each => each.standsOut)

describe('areaListKey', () => {
  test("keys a cell by its team, session and measure, a whole team's with an empty session", () => {
    expect(areaListKey({ team: 'acme', session: null, measure: 'low' })).toBe('acme/:low')
    expect(areaListKey({ team: 'acme', session: 'api', measure: 'p1Late' })).toBe('acme/api:p1Late')
  })
})

describe('markStandingOut', () => {
  test('among peers an area stands out by a red cell, never an amber one', () => {
    expect(markedOf([area('api', 'bad'), area('dev', 'warn'), area('ops', 'good')])).toEqual([true, false, false])
  })

  test('a lone area, with no peers to be red against, stands out by an amber cell', () => {
    expect(markedOf([area('api', 'warn')])).toEqual([true])
    expect(markedOf([area('api', 'good')])).toEqual([false])
    expect(markedOf([])).toEqual([])
  })

  test("marks the areas teamrig's standingOut names, and only those, keeping their order and numbers", () => {
    const both = areasOf({ acme: ACME, tools: TOOLS })
    const alone = areasOf({ acme: ACME.slice(0, 2) })
    const groups: readonly (readonly [AreaGroup, readonly StatsArea[]])[] = [
      [both.sessions, slimAreas(both).sessions.areas],
      [both.teams, slimAreas(both).teams.areas],
      [alone.sessions, slimAreas(alone).sessions.areas],
    ]
    for (const [group, areas] of groups) {
      const marked = markStandingOut(areas)
      expect(marked).toEqual([...areas])
      expect(marked.filter(each => each.standsOut).map(each => each.session)).toEqual(standingOut(group).map(each => each.session))
    }
    expect(slimAreas(both).sessions.areas.filter(each => each.standsOut).map(each => each.session)).toContain('api')
  })
})
