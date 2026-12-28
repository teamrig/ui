// A list's tasks with each feature's parts under it (T5208), as `teamrig list` nests them (teamrig's
// src/register/feature.ts groupUnderFeatures): a feature is a task that is the whole its parts make, and its parts are
// the tasks it is planned after (`after`). Pure.
import type { TaskRow } from '../types'

/** A listed task and how deep it sits under the features listed with it: 0 for one no listed feature holds. */
export type Nested = { readonly task: TaskRow; readonly depth: number }

export function isFeature(task: Pick<TaskRow, 'level'>): boolean {
  return task.level === 'feature'
}

/** The id of the feature that holds each part of `tasks`' features, by the part's id; a part of several is the first's. */
export function featuresByPart(tasks: readonly TaskRow[]): ReadonlyMap<string, string> {
  const featureOf = new Map<string, string>()
  for (const feature of tasks) {
    if (!isFeature(feature)) continue
    for (const part of feature.after) {
      if (part !== feature.id && !featureOf.has(part)) featureOf.set(part, feature.id)
    }
  }
  return featureOf
}

/**
 * `tasks` with each listed feature's listed parts moved right under it, one level deeper, in the order `tasks` gives
 * them; a feature that is itself a part nests with its own. Features that hold each other in a loop, which an older
 * teamrig could write, follow the rest, so no task of the list is lost.
 */
export function nestUnderFeatures(tasks: readonly TaskRow[]): Nested[] {
  const featureOf = featuresByPart(tasks)
  if (featureOf.size === 0) return tasks.map(task => ({ task, depth: 0 }))
  const partsOf = new Map<string, TaskRow[]>()
  for (const task of tasks) {
    const feature = featureOf.get(task.id)
    if (feature !== undefined) partsOf.set(feature, [...(partsOf.get(feature) ?? []), task])
  }
  const placed = new Set<string>()
  const place = (task: TaskRow, depth: number): Nested[] => {
    if (placed.has(task.id)) return []
    placed.add(task.id)
    return [{ task, depth }, ...(partsOf.get(task.id) ?? []).flatMap(part => place(part, depth + 1))]
  }
  const top = tasks.flatMap(task => (featureOf.has(task.id) ? [] : place(task, 0)))
  return [...top, ...tasks.flatMap(task => place(task, 0))]
}
