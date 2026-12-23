// The Bottlenecks section's numbers for the view specs: the core copy's areas fold made the shape the `stats` document
// gives the view. Each cell keeps a count of its tasks and loses the tasks; which areas stand out is the fold's own
// standingOut, so a spec draws what teamrig marks.
import { standingOut, type AreaGroup, type AreaMeasure, type AreaStats, type RegisterAreas } from '../hooks/core/read/index'
import type { StatsArea, StatsAreaCell, StatsAreaGroup, StatsAreas } from '../types'

function slimArea(area: AreaStats, standsOut: boolean): StatsArea {
  const cell = (measure: AreaMeasure): StatsAreaCell => {
    const { tasks, ...numbers } = area.cells[measure]
    return { ...numbers, listed: tasks.length }
  }
  return {
    team: area.team,
    session: area.session,
    active: area.active,
    standsOut,
    cells: { bugs: cell('bugs'), p1: cell('p1'), p1Late: cell('p1Late'), low: cell('low'), waits: cell('waits') },
  }
}

function slimGroup(group: AreaGroup): StatsAreaGroup {
  const out = new Set(standingOut(group))
  return { median: group.median, areas: group.areas.map(area => slimArea(area, out.has(area))) }
}

/** The fold's areas as the view holds them. */
export function slimAreas(areas: RegisterAreas): StatsAreas {
  return { teams: slimGroup(areas.teams), sessions: slimGroup(areas.sessions) }
}
