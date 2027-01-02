// The snapshot the views draw, with what `teamrig read` serves laid over what the pane still folds from the team's
// files (T4742): the task rows, the area with its name and inbox, who leads whom and the drawn settings come from
// the `tasks`, `inbox`, `sessions` and `config` documents, and whose cards wait on the owner from the `plan` document
// (T4759), and the one-time steps teamrig needs its person to take from the `steps` document, asked only of a teamrig
// that serves it (interface 1.9, T5015); the files keep feeding what no document serves yet, ids and numbers only (the work marks, goals' ranks,
// spend, and the other teams' tasks the own ones are judged by, of which only the id, status and
// numbers are read). A title is drawn from
// a document's row or not at all: an owner card whose task the rows lack is left out, and until the first tasks
// document is read the list is empty under the reason, never the fold's rows. A failed run, or a document that
// cannot be read, keeps what was last drawn and names why.
// While one `teamrig events --publish` keeps the team's documents written (published-documents.ts, T5655), a poll
// takes each document that moved from its file instead of starting a run: only the area's inbox, which the publisher
// marks but does not write, and a file that cannot be read still start one, besides one whole read each
// STREAM_READ_EVERY_MS. A plan past its validUntil starts none: the publisher builds it again at the same revision, and
// its later build time in the index has the file read again (teamrig interface 1.16, T6145). The published documents are the team's, with no `self`, so the area keeps
// coming from the pane's own reads. Runs the CLI and reads files only; no model calls.
import { configOf, type SettingsRead } from './config-document'
import { Held } from './held-document'
import { isHeldFinished } from './done'
import { inboxShown } from './inbox'
import { inboxOf, type InboxRead } from './inbox-document'
import { laterWords } from './owner-cards'
import { planOf, type PlanRead } from './plan-document'
import { publishedMark, type PublishedIndex, type PublishedPort } from './published-documents'
import type { DocumentName, ReadDocument } from './read-document'
import { readDocuments, type ReadAsker, type ReadNarrowing, type ReadPorts } from './read-port'
import { nameOf, leadsOf } from './session-roster'
import { sessionsOf, type SessionPlace, type SessionsRead } from './sessions-document'
import { shownText } from './shown-text'
import { stepsOf } from './steps-document'
import { joinedProblems, type FilePoll, type PollInput } from './source'
import { tasksOf } from './tasks-document'
import type { CliSource } from './teamrig-cli'
import { isActive } from './view'
import { zoneNamed } from './zone'
import type { TimeZone } from './core/read/index'
import type { DrawnSettings, FoldSnapshot, SessionOwnerCards, Snapshot, TaskRow } from '../types'

/**
 * How long the documents stand unread while no file the pane watches moves: a change the files do not show (a
 * session's state, a rename made on another machine's mount) is drawn within it. Each read hands back the revisions
 * held, so teamrig builds only what moved.
 */
export const READ_EVERY_MS = 60_000

/**
 * How long the documents stand unread while a live stream tells which of them moved: a safety for what its frames
 * miss (a frame lost while the follower restarted, a one-time step), never the way a change is drawn.
 */
export const STREAM_READ_EVERY_MS = 600_000

/** The document whose revision moves on every session's turn (the scores read spend): its marks read once a READ_EVERY_MS. */
const PLAN = 'plan'

/** What a poll answers: a snapshot when anything it draws from changed (or `force`), else null. */
export type SnapshotSource = { poll(input: PollInput): Promise<Snapshot | null> }

/** The fold of the team's files beneath the documents: each poll says whether what moved feeds a served document. */
export type FileSource = { pollFiles(input: PollInput): Promise<FilePoll | null> }

/** The documents this source polls; `stats`, `replies`, `decisions` and `meetings` are their tabs' own, asked only while the tab is open. */
type PolledName = Exclude<DocumentName, 'stats' | 'replies' | 'decisions' | 'meetings'>

/** The documents every read asks for; `inbox` joins them once the area is known to be on the team. */
const ALWAYS: readonly PolledName[] = ['tasks', 'sessions', 'config']

/** The interface minor that first serves the `steps` document: an older teamrig refuses a whole run that names it. */
export const STEPS_MINOR = 9

/** The interface minor that first takes `--finished-within`: an older teamrig refuses a whole run that names it. */
export const FINISHED_WITHIN_MINOR = 12

/** What one run asks for: the documents of every read, the inbox when a session is named, then the plan and the steps. */
function namesAsked(session: string | null, withPlan: boolean, withSteps: boolean): PolledName[] {
  return [...ALWAYS, ...(session === null ? [] : ['inbox' as const]), ...(withPlan ? ['plan' as const] : []), ...(withSteps ? ['steps' as const] : [])]
}

/** Where the pane's conversation stands on `team`, as the held sessions document says. */
type Place = {
  /** The session drawn: the pinned one, else the session of `team` this conversation runs. */
  readonly area: string | null
  /** The area's name on the team; null for no area, or one the document does not hold on the team now. */
  readonly areaName: string | null
}

/**
 * Each session's cards on the owner with the titles `rows` serve: the `plan` document says whose tasks wait on the
 * owner, in its order (a Later card soonest back first), the `tasks` document how each is titled, and a Later card's
 * time is told in `zone`. A card whose task the rows lack is left out, and a session left with none is absent; a
 * teamrig older than interface 1.5 serves no cards, so none are drawn.
 */
export function titledCards(cards: PlanRead['ownerCards'], rows: readonly TaskRow[], zone: TimeZone): Snapshot['ownerCards'] {
  const titles = new Map(rows.map(row => [row.id, row.title]))
  const titled: Record<string, SessionOwnerCards> = {}
  for (const { session, due, later } of cards ?? []) {
    const dueNow = due.flatMap(id => {
      const title = titles.get(id)
      return title === undefined ? [] : [{ id, title }]
    })
    const putOff = later.flatMap(({ id, until }) => {
      const title = titles.get(id)
      return title === undefined ? [] : [{ id, title, until: shownText(laterWords(until, zone)) }]
    })
    if (dueNow.length > 0 || putOff.length > 0) titled[session] = { due: dueNow, later: putOff }
  }
  return titled
}

export class DocumentSource implements SnapshotSource {
  private readonly files: FileSource
  private readonly cli: CliSource
  private readonly ports: ReadPorts
  private readonly tasks = new Held(tasksOf)
  private readonly inbox = new Held(inboxOf)
  private readonly sessions = new Held(sessionsOf)
  private readonly config = new Held(configOf)
  private readonly plan = new Held(planOf)
  private readonly steps = new Held(stepsOf)
  private readonly held: Readonly<Record<PolledName, { take(document: ReadDocument): void }>>
  /**
   * The newest interface minor the last run that answered printed; -1 before one did. The steps document is asked
   * only from STEPS_MINOR on, since naming it to an older teamrig would refuse the whole run.
   */
  private servedMinor = -1
  /**
   * The interface minor of the last tasks document taken, before one was the live publisher's (learnTasksMinor); -1
   * while neither is known. `--finished-within` narrows tasks, so once a tasks document was taken only the next one
   * says whether the flag is: a later run of the other documents alone (the inbox, the steps) says nothing about it,
   * and its minor must not turn the flag off.
   */
  private tasksMinor = -1
  /** The file source's last snapshot: a poll of it answers null while nothing it reads moved. */
  private base: FoldSnapshot | null = null
  /** When the documents were last asked for; null before the first read. */
  private readAt: number | null = null
  /** True when a stream marked the plan moved since the last read: it is read once READ_EVERY_MS passed since then. */
  private isPlanMarked = false
  /** What the last read's runs could not answer. */
  private runProblems: readonly string[] = []
  /** Who the last run that answered asked as; null before one did. */
  private lastAsker: ReadAsker | null = null
  /** The team's published documents; null where the pane reads only through runs. */
  private readonly published: PublishedPort | null
  /**
   * The conversation's own session, from the newest sessions document a run read whole: a published one is the
   * team's, its `self` null, so the area is never taken from it.
   */
  private ownSelf: SessionPlace | null = null
  /**
   * The sessions revision `ownSelf` was read at. Only that revision is handed back on a run: one taken from a
   * published file carries no `self`, and naming it would have teamrig answer `unchanged` and keep the area unknown
   * (T7624: a tab teamrig starts records its conversation after the pane's first read).
   */
  private selfRevision: string | null = null
  /** When a run last asked the sessions for `self` while the area was unknown or moved; null for never since it moved. */
  private selfAskedAt: number | null = null
  /**
   * Whether the area the files name moved since a run last answered `self`: the tab was bound, or bound to another
   * session (T7715). `ownSelf` is drawn until a run answers, so a failed one leaves the tab on the session it had.
   */
  private isSelfStale = false
  /** The mark (revision and build time) each published file that could not be read was at: a run read it, and that file is not tried again until it moves. */
  private readonly fellBack = new Map<PolledName, string>()
  /** The area and index revision a run last read the inbox for: one the index marks the same is not read again. */
  private inboxAsk: string | null = null
  /** When each document held was built, in ms: its file's build time in the index, or the time of the run that read it whole. */
  private readonly heldBuiltAt = new Map<PolledName, number>()
  /** What the last poll that took published documents could not take, shown with that poll's snapshot. */
  private publishedProblems: readonly string[] = []
  /**
   * How many days back a run asks `tasks` to serve done and dropped tasks (`--finished-within`); null asks for every
   * one. Asked only of a teamrig whose last tasks document, or before one its publisher's index, said it takes the
   * flag (FINISHED_WITHIN_MINOR).
   */
  private readonly finishedWithinDays: number | null

  constructor(files: FileSource, cli: CliSource, ports: ReadPorts, published: PublishedPort | null = null, finishedWithinDays: number | null = null) {
    this.files = files
    this.cli = cli
    this.ports = ports
    this.published = published
    this.finishedWithinDays = finishedWithinDays
    this.held = { tasks: this.tasks, inbox: this.inbox, sessions: this.sessions, config: this.config, plan: this.plan, steps: this.steps }
  }

  /** Whether the teamrig that last answered serves the steps document. */
  private get servesSteps(): boolean {
    return this.servedMinor >= STEPS_MINOR
  }

  /** What a run narrows `tasks` to: the finished tasks of `finishedWithinDays`, once `tasksMinor` says the flag is taken. */
  private get narrowing(): ReadNarrowing {
    const days = this.finishedWithinDays
    return days !== null && this.tasksMinor >= FINISHED_WITHIN_MINOR ? { finishedWithin: days } : {}
  }

  /** The sessions document last read, for a caller that looks a session up by a typed word; null before one is. */
  get sessionsRead(): SessionsRead | null {
    const sessions = this.sessions.value
    return sessions === null ? null : { ...sessions, self: this.ownSelf }
  }

  /** The config document last read; null before one is. */
  get settingsRead(): SettingsRead | null {
    return this.config.value
  }

  /**
   * Who the last run that answered asked as, or the area whose inbox was last taken from its file: the session whose inbox is held, else none. An event follower asks as
   * the same, so the revisions it marks are of the documents this source holds. Null before a run answered.
   */
  get asker(): ReadAsker | null {
    return this.lastAsker
  }

  /** The revision held of the document named `document`, as `teamrig events` names it; null for none or an unknown name. */
  heldRevision(document: string): string | null {
    switch (document) {
      case 'tasks':
        return this.tasks.revision
      case 'sessions':
        return this.sessions.revision
      case 'config':
        return this.config.revision
      case 'plan':
        return this.plan.revision
      case 'inbox':
        return this.inbox.revision
      case 'steps':
        return this.steps.revision
      default:
        return null
    }
  }

  /**
   * A new snapshot when a file moved, on `force`, or when the documents were read. They are read on `force`, when a
   * file a served document is built from moved, and each READ_EVERY_MS without a read. A move of spend alone, which
   * the budget hooks write on every session's turn, is drawn with the documents held and starts no run: each run is
   * a `node` start every open pane would pay, and the plan, whose scores read the metered sizes, is read within
   * READ_EVERY_MS of such a move. A throw of the file source passes through, as the caller shows it.
   *
   * While a live stream serves every document (`input.stream`), its marks say when to read instead of the files: a
   * file move it marks too would read twice, and an unchanged team would still read each READ_EVERY_MS (T5655).
   */
  async poll(input: PollInput): Promise<Snapshot | null> {
    const moved = await this.files.pollFiles(input)
    if (moved !== null) this.base = moved.snapshot
    if (moved?.isAreaMoved === true) {
      this.isSelfStale = true
      this.selfAskedAt = null
    }
    const base = this.base
    if (base === null) return null
    const index = await this.publishedIndex(input)
    if (index !== null) {
      const isTaken = await this.takePublished(index, base.team, input)
      return isTaken || moved !== null ? this.drawn(base, input) : null
    }
    this.publishedProblems = []
    if (this.isReadDue(moved, input)) await this.read(base.team, input)
    else if (moved === null) return null
    return this.drawn(base, input)
  }

  /**
   * The live publisher's index, when this poll may take the published documents: not on `force`, and only after a
   * run read them whole within STREAM_READ_EVERY_MS, which gives the area and the interface served. Null otherwise.
   */
  private async publishedIndex(input: PollInput): Promise<PublishedIndex | null> {
    const readAt = this.readAt
    if (this.published === null || input.force === true || readAt === null || input.now - readAt >= STREAM_READ_EVERY_MS) return null
    return this.published.look(input.now)
  }

  /** The published documents this poll may take: the steps only from a teamrig that serves them. */
  private get publishedNames(): readonly PolledName[] {
    return [...ALWAYS, PLAN, ...(this.servesSteps ? ['steps' as const] : [])]
  }

  /**
   * Takes each document `index` marks at another revision than the one held, or built later at that one, from its file, the area's inbox too when
   * the index gives its file a build time (T7801). One run reads what the files cannot serve: an area's inbox no file
   * holds, marked at another revision than the one held (once per revision marked), and each file that could not be read (once per mark). True when anything was taken.
   */
  private async takePublished(index: PublishedIndex, team: string | null, input: PollInput): Promise<boolean> {
    const published = this.published
    if (published === null) return false
    const problems: string[] = []
    const fallback: PolledName[] = []
    let isTaken = false
    let minor = -1
    for (const name of this.publishedNames) {
      const mark = publishedMark(index, name)
      if (mark === null || !this.isFileNewer(index, name) || this.fellBack.get(name) === mark) continue
      const read = await published.document(name)
      if (read.kind === 'unreadable') {
        problems.push(read.reason)
        this.fellBack.set(name, mark)
        fallback.push(name)
        continue
      }
      this.held[name].take(read.document)
      const builtAt = index.builtAt.get(name)
      if (builtAt !== undefined) this.heldBuiltAt.set(name, builtAt)
      this.fellBack.delete(name)
      isTaken = true
      minor = Math.max(minor, read.document.interface.minor)
      if (name === 'tasks') this.tasksMinor = read.document.interface.minor
    }
    if (minor >= 0) this.servedMinor = minor
    if (this.isSelfDue(input.now) && !fallback.includes('sessions')) {
      this.selfAskedAt = input.now
      fallback.push('sessions')
    }
    const place = this.placeOf(team, input.pinned)
    const area = place.areaName === null ? null : place.area
    if (area !== null && this.isInboxDue(index, area)) {
      if (index.inboxBuiltAt.has(area) && (await this.hasTakenInbox(published, area, problems))) {
        // The inbox held is this area's from here on, as after a run that asked as it: what follows the asker moves with it.
        this.lastAsker = { session: area, conversation: input.claudeSession }
        isTaken = true
      }
      else fallback.unshift('inbox')
    }
    const names: readonly PolledName[] = fallback
    if (names.length > 0 && (await this.run(names, area, input, problems))) isTaken = true
    this.publishedProblems = [...new Set(problems)]
    return isTaken
  }

  /** Takes `area`'s inbox from its published file; false, with the reason added to `problems`, when it cannot be read. */
  private async hasTakenInbox(published: PublishedPort, area: string, problems: string[]): Promise<boolean> {
    const read = await published.inbox(area)
    if (read.kind === 'unreadable') {
      problems.push(read.reason)
      return false
    }
    this.inbox.take(read.document)
    return true
  }

  /**
   * Whether a run asks the sessions for `self` now: the area the files name moved since a run answered it, or the
   * conversation's session is unknown and the sessions held moved past the revision it was last asked at (a published
   * file, which names no `self`); and no run asked within READ_EVERY_MS, or since that move. A tab teamrig wakes or
   * opens is so bound in the poll that sees its mark (T7715), and one with a start record alone within a minute of it.
   */
  private isSelfDue(now: number): boolean {
    const askedAt = this.selfAskedAt
    const isUnknown = this.ownSelf === null && this.sessions.revision !== this.selfRevision
    return (this.isSelfStale || isUnknown) && (askedAt === null || now - askedAt >= READ_EVERY_MS)
  }

  /** Whether `index` marks the file of `name` at another revision than the one held, or built later than what is held. */
  private isFileNewer(index: PublishedIndex, name: PolledName): boolean {
    if (index.revisions.get(name) !== this.heldRevision(name)) return true
    const builtAt = index.builtAt.get(name)
    const heldAt = this.heldBuiltAt.get(name)
    return builtAt !== undefined && heldAt !== undefined && builtAt > heldAt
  }

  /**
   * Whether `area`'s inbox is read now: the index marks it at another revision than the one held for it, or marks
   * none, and no run read it for that mark yet.
   */
  private isInboxDue(index: PublishedIndex, area: string): boolean {
    const revision = index.inbox.get(area) ?? null
    const held = this.inbox.value?.session.id === area ? this.inbox.revision : null
    const ask = `${area}\n${revision ?? ''}`
    if ((revision !== null && revision === held) || ask === this.inboxAsk) return false
    this.inboxAsk = ask
    return true
  }

  /**
   * Whether this poll reads the documents: on `force` and at the first poll always. Without a stream, when a file a
   * served document is built from moved or READ_EVERY_MS passed. With one, when the area moved (its inbox is not the
   * one followed), a frame marked a document other than the plan, the plan was marked and READ_EVERY_MS passed since
   * the last read, the plan held went past its `validUntil` since that read (no frame marks the clock), or
   * STREAM_READ_EVERY_MS passed.
   */
  private isReadDue(moved: FilePoll | null, input: PollInput): boolean {
    const readAt = this.readAt
    if (input.force === true || readAt === null) return true
    const since = input.now - readAt
    const stream = input.stream
    if (stream === undefined) return moved?.isServedMoved === true || since >= READ_EVERY_MS
    if (stream.marked.includes(PLAN)) this.isPlanMarked = true
    const validUntil = this.plan.value?.validUntil ?? null
    const isPlanExpired = validUntil !== null && readAt < validUntil && input.now >= validUntil
    return (
      moved?.isAreaMoved === true ||
      stream.marked.some(document => document !== PLAN) ||
      (this.isPlanMarked && since >= READ_EVERY_MS) ||
      isPlanExpired ||
      since >= STREAM_READ_EVERY_MS
    )
  }

  /**
   * Reads the documents in one run, as the area when the held sessions document says it is on the team, with its
   * inbox: teamrig refuses a whole run for a session it does not know, so a pinned word it never held asks for no
   * inbox and names no session. An area first known from this run's own answer has its inbox read at once in a
   * second run. A failed run that named a session is tried again with none: a session retired since the document
   * was held must not refuse every later read, the one that would say so among them. Two runs failing for one reason
   * name it once.
   *
   * The plan rides the same run, a second one being a second `node` start each read. A teamrig older than interface
   * 1.1 refuses a whole run that names it, so a failed run is first tried again without the plan, and only then
   * without the session: the other documents are still drawn, under the reason the first run gave, and the plan last
   * held is kept as any document of a failed run is.
   *
   * The steps ride it too once a run's documents said the teamrig serves them (interface STEPS_MINOR); the retries
   * drop them with the plan. A read that first learns the teamrig serves them, or is answered only by a retry, asks
   * for them in the second run, with the inbox when that is due too.
   *
   * The first run narrows the finished tasks served once the teamrig, or before its first answer a live publisher's
   * index, said it takes `--finished-within` (FINISHED_WITHIN_MINOR); the retries drop it with the plan, so a teamrig
   * moved back past that minor, or older than the publisher, is still read.
   */
  private async read(team: string | null, input: PollInput): Promise<void> {
    this.readAt = input.now
    await this.learnTasksMinor(input.now)
    this.isPlanMarked = false
    const problems: string[] = []
    const known = this.placeOf(team, input.pinned)
    let asked = known.areaName === null ? null : known.area
    const withSteps = this.servesSteps
    let isStepsAsked = withSteps
    let isRead = await this.run(namesAsked(asked, true, withSteps), asked, input, problems, this.narrowing)
    if (!isRead) {
      isStepsAsked = false
      isRead = await this.run(namesAsked(asked, false, false), asked, input, problems, {})
    }
    if (!isRead && asked !== null) {
      asked = null
      isRead = await this.run(namesAsked(null, false, false), null, input, problems, {})
    }
    if (isRead) {
      const now = this.placeOf(team, input.pinned)
      const isInboxDue = now.area !== null && now.areaName !== null && now.area !== asked
      const second: PolledName[] = [...(isInboxDue ? ['inbox' as const] : []), ...(!isStepsAsked && this.servesSteps ? ['steps' as const] : [])]
      if (second.length > 0) await this.run(second, isInboxDue ? now.area : asked, input, problems, {})
    }
    this.runProblems = [...new Set(problems)]
  }

  /**
   * Takes the interface minor of a live publisher's index while no tasks document told one: a tab's first read would
   * otherwise ask for every finished task, which a long-lived team's register makes too long for one answer (T8462).
   */
  private async learnTasksMinor(now: number): Promise<void> {
    if (this.finishedWithinDays === null || this.tasksMinor >= 0 || this.published === null) return
    this.tasksMinor = (await this.published.look(now))?.minor ?? -1
  }

  /**
   * One run for `names` as `session`, narrowed by `narrowing` (the source's own, `this.narrowing`, unless the caller
   * drops it); false when it answered no document, its reason added to `problems`.
   */
  private async run(names: readonly PolledName[], session: string | null, input: PollInput, problems: string[], narrowing: ReadNarrowing = this.narrowing): Promise<boolean> {
    const asks = names.map(name => ({ name, held: this.revisionOf(name, session, input.now) }))
    const asker: ReadAsker = { session, conversation: input.claudeSession }
    const result = await readDocuments(this.cli.current(), this.ports, asks, asker, narrowing)
    if (result.kind === 'failed') {
      problems.push(result.reason)
      return false
    }
    this.lastAsker = asker
    problems.push(...result.problems)
    let minor = -1
    for (const [name, document] of result.documents) {
      this.held[name].take(document)
      if (!document.isUnchanged) this.heldBuiltAt.set(name, input.now)
      minor = Math.max(minor, document.interface.minor)
      if (name === 'tasks') this.tasksMinor = document.interface.minor
      if (name === 'sessions' && !document.isUnchanged && this.sessions.trouble === null) {
        this.ownSelf = this.sessions.value?.self ?? null
        this.selfRevision = this.sessions.revision
        this.isSelfStale = false
      }
    }
    if (minor >= 0) this.servedMinor = minor
    return true
  }

  /**
   * The revision to hand back for `name`; the inbox's only when it is held for the session asked as, and the plan's
   * only before its `validUntil`: its revision covers what it was built from, never the clock, so past that moment
   * teamrig would answer `unchanged` for a plan the time alone has moved. The sessions' is none while `self` is
   * stale, so the answer always names it.
   */
  private revisionOf(name: PolledName, session: string | null, now: number): string | null {
    if (name === 'tasks') return this.tasks.revision
    if (name === 'sessions') return !this.isSelfStale && this.sessions.revision === this.selfRevision ? this.selfRevision : null
    if (name === 'config') return this.config.revision
    if (name === 'steps') return this.steps.revision
    if (name === 'plan') {
      const validUntil = this.plan.value?.validUntil ?? null
      return validUntil !== null && now >= validUntil ? null : this.plan.revision
    }
    return this.inbox.value !== null && this.inbox.value.session.id === session ? this.inbox.revision : null
  }

  private placeOf(team: string | null, pinned: string | null): Place {
    const sessions = this.sessions.value
    const self = this.ownSelf
    const area = pinned ?? (self !== null && self.team === team ? self.session : null)
    const areaName = area === null || team === null || sessions === null ? null : nameOf(sessions, team, area)
    return { area, areaName }
  }

  /** The inbox held, when it is the area's and the area is on the team: another session's is never drawn. */
  private inboxOf({ area, areaName }: Place): InboxRead | null {
    const inbox = this.inbox.value
    return inbox !== null && areaName !== null && inbox.session.id === area ? inbox : null
  }

  /**
   * The inbox's lines to show: the drawn inbox's, else why the area's could not be read. What teamrig could not serve
   * of another session's inbox, held from before the area changed, is not this area's to show.
   */
  private inboxLines({ areaName }: Place, drawn: InboxRead | null): readonly string[] {
    if (drawn !== null) return this.inbox.lines
    const why = this.inbox.trouble
    return areaName === null || why === null ? [] : [why]
  }

  /** The drawn settings of the pane's own team as the config document holds them; null before one is read. */
  private settingsOf(team: string | null): DrawnSettings | null {
    const config = this.config.value
    if (config === null || config.kind !== 'team' || config.team !== team) return null
    const { notPickedUpAfterHours, timeZone, ownerSource, focus } = config.settings
    return { notPickedUpAfterHours, timeZone, ownerSource, focus }
  }

  /** Said when teamrig answers for another team than the one whose files the pane folds: the two would not agree. */
  private otherTeam(team: string | null): string | null {
    const config = this.config.value
    if (config === null || config.kind !== 'team' || team === null || config.team === team) return null
    return `teamrig read answers for team ${config.team}, the pane found team ${team}`
  }

  private drawn(base: FoldSnapshot, { pinned, now }: PollInput): Snapshot {
    const place = this.placeOf(base.team, pinned)
    const sessions = this.sessions.value
    const inbox = this.inboxOf(place)
    const rows = this.tasks.value ?? []
    const settings = this.settingsOf(base.team)
    return {
      ...base,
      ...settings,
      tasks: rows.filter(task => isActive(task) || isHeldFinished(task, now)),
      plan: this.plan.value,
      area: place.area,
      areaSource: pinned !== null ? 'pinned' : place.area !== null ? 'inbox-read' : null,
      areaName: place.areaName,
      leads: sessions === null || base.team === null ? null : leadsOf(sessions, base.team),
      unreadInbox: inbox?.unread ?? null,
      inbox: inbox === null ? [] : inboxShown(inbox.items, now),
      ownerCards: titledCards(this.plan.value?.ownerCards ?? null, rows, zoneNamed(settings?.timeZone ?? base.timeZone)),
      // A teamrig moved back past STEPS_MINOR serves no steps, so the ones held from the newer one are not drawn.
      steps: this.servesSteps ? (this.steps.value ?? []) : [],
      problem: joinedProblems([
        base.problem,
        ...this.runProblems,
        ...this.publishedProblems,
        ...this.tasks.lines,
        ...this.sessions.lines,
        ...this.config.lines,
        ...this.plan.lines,
        ...(this.servesSteps ? this.steps.lines : []),
        ...this.inboxLines(place, inbox),
        this.otherTeam(base.team),
      ]),
      now,
    }
  }
}
