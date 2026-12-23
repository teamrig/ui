// The Bottlenecks section's areas (T1866), as teamrig's `stats` document serves them: the key an area cell's tasks are
// kept under as list rows, for a press to list, and which areas stand out. The document serves each cell's level and no
// mark, so the mark is worked out here from the levels alone, by the rule `teamrig stats` marks by; the spec holds the
// two equal. Pure.
import type { StatsArea, StatsAreaPick, StatsListRow } from '../types'
import { AREA_MEASURES } from './stats-terms'

/** Each area cell's tasks as list rows, by areaListKey. */
export type AreaLists = ReadonlyMap<string, readonly StatsListRow[]>

/** A cell's key among the area lists: `<team>/<session>:<measure>`, the session empty for a whole team. */
export function areaListKey({ team, session, measure }: StatsAreaPick): string {
  return `${team}/${session ?? ''}:${measure}`
}

/**
 * The areas of one kind, each marked: one stands out by a red cell among several areas, and by an amber cell when it is
 * the only one, since a lone area has no peers to be red against.
 */
export function markStandingOut(areas: readonly Omit<StatsArea, 'standsOut'>[]): StatsArea[] {
  const mark = areas.length > 1 ? 'bad' : 'warn'
  return areas.map(area => ({ ...area, standsOut: AREA_MEASURES.some(measure => area.cells[measure].level === mark) }))
}
