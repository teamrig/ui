// The team's plan from teamrig's `plan` document (T4759, interface 1.1): where teamrig's own tree places each active
// task, read field by field, so the pane ranks, parks and dates nothing itself. The document serves the active tasks
// in plan order, the place in the list being the rank, each with the keys of that order (so tasks of several teams
// sort together as teamrig sorts them), what its score was read from, the tasks it needs and the ones that need it,
// and who moves first so it can finish; beside them the finished tasks the register still holds, each with the work
// class its rank is shown with; and from interface 1.5 each session's cards on the owner, due now and later. It
// names tasks by id alone: a reader joins them to the `tasks` document's rows. The order served is kept. A planned
// or finished task, or a session's cards, with a field of another type is left out and the left-out ones are told
// in one line, rather than a task drawn at a place teamrig did not give it; a move of a kind this pane does
// not know reads as unknown, as the interface says a reader may pass one over. `validUntil` is the first moment an
// answer here may change with no file moving: teamrig's revision covers files and never the clock, so past it the
// caller asks again with no revision held. An `unchanged` answer holds no plan, so it is never handed here. Pure.
import { BY_ID, Fields, isList, leftOutLine, listOf, type BodyRead, type Naming } from './document-fields'
import type {
  FinishedTask,
  LaterCard,
  PlanDue,
  PlanGoal,
  PlanMove,
  PlanNeed,
  PlanNeeder,
  PlannedTask,
  PlanRead,
  PlanUnblocks,
  SessionCards,
} from '../types'
import type { ReadDocument } from './read-document'

// The plugin contract (types/index.d.ts) cannot import, so it declares what a plan says; its readers take it from here.
export type { FinishedTask, LaterCard, PlanDue, PlanGoal, PlanMove, PlanNeed, PlanNeeder, PlannedTask, PlanRead, PlanUnblocks, SessionCards }

function dueOf(due: Fields | null): PlanDue | null {
  return due === null ? null : { due: due.text('due'), at: due.moment('at'), from: due.textOrNull('from') }
}

function unblocksOf(unblocks: Fields | null): PlanUnblocks | null {
  return unblocks === null ? null : { first: unblocks.text('first'), priority: unblocks.number('priority'), count: unblocks.number('count') }
}

function goalOf(goal: Fields | null): PlanGoal | null {
  return goal === null ? null : { tag: goal.text('tag'), rank: goal.number('rank') }
}

function needOf(need: Fields): PlanNeed {
  return { id: need.text('id'), team: need.textOrNull('team'), owner: need.textOrNull('owner'), status: need.textOrNull('status') }
}

function neederOf(needer: Fields): PlanNeeder {
  return { id: needer.text('id'), owner: needer.text('owner'), due: dueOf(needer.partOrNull('due')) }
}

function moveOf(move: Fields | null): PlanMove | null {
  if (move === null) return null
  const kind = move.text('kind')
  switch (kind) {
    case 'work':
    case 'decision':
    case 'approval':
      return { kind, who: move.text('who'), task: move.text('task'), behind: move.textOrNull('behind') }
    case 'time':
      // teamrig serves null where it could not read a moment from the stored time: the move still stands, with no time.
      return { kind, who: move.text('who'), task: move.text('task'), behind: move.textOrNull('behind'), at: move.momentOrNull('at') }
    case 'elsewhere':
      return { kind, who: move.text('who'), task: move.text('task'), team: move.text('team'), need: move.text('need') }
    default:
      return { kind: 'unknown' }
  }
}

function plannedOf(task: Fields): PlannedTask {
  return {
    id: task.text('id'),
    parked: task.flag('parked'),
    pinned: task.flag('pinned'),
    band: task.number('band'),
    ready: task.flag('ready'),
    score: task.number('score'),
    started: task.flag('started'),
    due: dueOf(task.partOrNull('due')),
    unblocks: unblocksOf(task.partOrNull('unblocks')),
    inWeek: task.flag('inWeek'),
    size: task.numberOrNull('size'),
    costOfDelay: task.number('costOfDelay'),
    sizePct: task.number('sizePct'),
    workClass: task.text('workClass'),
    goal: goalOf(task.partOrNull('goal')),
    prep: task.flag('prep'),
    needs: task.parts('needs').map(needOf),
    neededBy: task.parts('neededBy').map(neederOf),
    next: moveOf(task.partOrNull('next')),
  }
}

function finishedOf(task: Fields): FinishedTask {
  return { id: task.text('id'), workClass: task.text('workClass') }
}

function laterOf(card: Fields): LaterCard {
  return { id: card.text('id'), until: card.text('until'), at: card.momentOrNull('at') }
}

function cardsOf(cards: Fields): SessionCards {
  return { session: cards.text('session'), due: cards.texts('due'), later: cards.parts('later').map(laterOf) }
}

const BY_SESSION: Naming<SessionCards> = { key: 'session', name: value => value.session }

function unreadable(why: string): BodyRead<PlanRead> {
  return { kind: 'unreadable', reason: `teamrig's plan document ${why}` }
}

/**
 * What `document` says of the team's plan, with the tasks left out told in a line for each list; unreadable with no
 * judging time, task list or finished list, which every `plan` document of this major holds.
 */
export function planOf(document: ReadDocument): BodyRead<PlanRead> {
  const head = new Fields(document.fields)
  const at = head.moment('at')
  const validUntil = head.momentOrNull('validUntil')
  const week = head.textOrNull('week')
  const [missing] = head.bad
  if (missing !== undefined) return unreadable(`cannot be read (${missing}): update teamrig`)
  const servedTasks = document.fields['tasks']
  if (!isList(servedTasks)) return unreadable('holds no task list: update teamrig')
  const servedFinished = document.fields['finished']
  if (!isList(servedFinished)) return unreadable('holds no finished list: update teamrig')
  const servedCards = document.fields['ownerCards']
  if (servedCards !== undefined && !isList(servedCards)) return unreadable('holds owner cards that are no list: update teamrig')
  const tasks = listOf(servedTasks, 'planned task', plannedOf, BY_ID)
  const finished = listOf(servedFinished, 'finished task', finishedOf, BY_ID)
  const cards = servedCards === undefined ? null : listOf(servedCards, 'session card list', cardsOf, BY_SESSION)
  return {
    kind: 'read',
    value: { at, validUntil, week, tasks: tasks.values, finished: finished.values, ownerCards: cards?.values ?? null },
    problems: [
      ...(tasks.left.length === 0 ? [] : [leftOutLine('planned task', tasks.left)]),
      ...(finished.left.length === 0 ? [] : [leftOutLine('finished task', finished.left)]),
      ...(cards === null || cards.left.length === 0 ? [] : [leftOutLine('session card list', cards.left)]),
    ],
  }
}
