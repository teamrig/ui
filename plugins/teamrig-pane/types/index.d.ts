/** A task's status as teamrig's read entry spells it (hooks/log.ts fails to compile when they part). */
export type TaskStatus = 'open' | 'in-progress' | 'verifying' | 'waiting' | 'done' | 'dropped'

/**
 * One thing a waiting task waits for, as teamrig's read entry types it (hooks/log.ts fails to compile when they
 * part): a decision or approval by a session or the owner, another task, or a UTC time (`YYYY-MM-DD HH:MM`).
 */
export type WaitRow =
  | { readonly kind: 'decision' | 'approval'; readonly who: string }
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'time'; readonly at: string }

/** The lead's answer to a task's approval wait, as `teamrig approve` wrote it (hooks/log.ts fails to compile when they part). */
export type AnswerRow = {
  readonly verdict: 'approved' | 'declined'
  readonly by: string
  readonly at: string
  /** What the lead checked, or why it declined. */
  readonly note: string | null
}

/** The owner's decision on a task's card, as a leader recorded it with `teamrig decide` (hooks/log.ts fails to compile when they part). */
export type DecisionRow = {
  /** The leader who recorded it. */
  readonly by: string
  readonly at: string
  /** What the owner decided. */
  readonly note: string | null
}

/** The first few of a list, and how many it left out. */
export type Cut<T> = { items: T[]; more: number }

/** One task as teamrig's register folds it: the fields the pane draws. */
export type TaskRow = {
  id: string
  title: string
  /** What the task is and why, in plain words (`teamrig add --description`, a GitHub issue's body); null for a task written before teamrig kept one. */
  description: string | null
  /**
   * The mark of a description the register's snapshot left out to stay small (teamrig keeps the whole text in its
   * history, and `teamrig show` prints it): `chars` is the whole text's length. When not null, `description` is null.
   */
  descriptionCut: { readonly chars: number; readonly hash: string } | null
  owner: string
  /** 0 is the most urgent (teamrig's own level for work done right now); drawn `p0` in a list, `Priority 0` on a card. */
  priority: number
  /** What the item is (`teamrig add --type`); null when no one set it, which reads as a task. */
  type: 'task' | 'bug' | 'design' | null
  /** Whether the bug sits in a critical area (`teamrig add --critical`); only a bug takes it. */
  critical: boolean
  /** `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`, UTC; a bare day means its end. */
  due: string | null
  status: TaskStatus
  /** The note of the newest status change (why it waits, what was done). */
  note: string | null
  /** What proves a verifying task (`set --proof`); null in any other status, and for one set verifying before teamrig kept it, whose note says it. */
  proof: string | null
  /** The newest evidence recorded (a sha or a path); a status change without one keeps it. */
  evidence: string | null
  /** The skill the newest status change names (`none` for a one-off); null when it named none. */
  skill: string | null
  /** When the task took its status: its create, or the newest status event that changed it (a repeat keeps it). */
  statusAt: string
  /** Who asked: the config's `ownerSource` (the human owner), or a session name. */
  source: string
  /** Where the ask is written: `file:line` refs, `;`-separated, or a short quote ref; null when none. */
  ref: string | null
  /** The tracker item the ref names, when teamrig's `tasks` document says a tracker knows it; null for any other ref, and for none. */
  item: TaskItem | null
  /** Whether a tracker brought the task in (the served source is a connector), rather than the owner or a session asking. */
  isImported: boolean
  /** The goals it serves, as written. */
  goals: readonly string[]
  /** The `YYYY-MM-DD` start of the planning week it belongs to; null when none. */
  week: string | null
  /** Its size in percent of the weekly limit (`teamrig update --size`); null when no one sized it. */
  size: number | null
  /** The leader who pinned it to the top of its owner's list (`teamrig update --pin`); null when not pinned. */
  pin: string | null
  /** The work class it was given (`--class`); null when none, and it counts as the team's default class. */
  workClass: string | null
  createdBy: string
  createdAt: string
  /** The newest event of any kind, and the session that wrote it. */
  updatedAt: string
  updatedBy: string
  /** When the task took its priority: its create, or the newest update that changed it. */
  priorityAt: string
  /** When the current owner got the task: its create, or the newest handoff. */
  assignedAt: string
  /** The owner's newest event since then; null = the owner has not touched it. */
  ownerSeenAt: string | null
  /** What a waiting task waits for; empty in any other status, and for an old `blocked` line, which reads as waiting. */
  waits: readonly WaitRow[]
  /**
   * The lead's answer to the approval the task waits on, since its newest status change; null otherwise. An answered
   * approval holds the task no longer, either way, so plan order reads it as able to move, as teamrig list does.
   */
  answer: AnswerRow | null
  /** The owner's decision on the task's card, since its newest status change; null otherwise. A decided task goes on once its other waits clear. */
  decided: DecisionRow | null
  /** The tasks to finish before this one starts (`after T5`, its plan dependency); empty when none. */
  after: readonly string[]
}

/**
 * A tracker's item a task's ref names, as teamrig serves it (hooks/tasks-document.ts): the tracker's name, the item
 * as the tracker's own people write it, and its page; `url` is null when teamrig served none, or one the pane does
 * not take as a link (hooks/links.ts pageOf). The pane never works any of them out from the ref's text.
 */
export type TaskItem = { readonly tracker: string; readonly id: string; readonly url: string | null }

/**
 * How the pane knows this session's area: pinned by /teamrig-ui, or its newest `inbox read` mark, which teamrig's
 * prompt hook also writes when it binds a tab by its Claude Code title.
 */
export type AreaSource = 'pinned' | 'inbox-read'

/** Who leads the team's sessions: teamrig's lead tree (T781) over the team's config, as hooks/leads.ts reads it. */
export type TeamLeads = {
  /** The team's lead, `roles.lead`. */
  lead: string
  /** Each session on the team but the lead, to its direct leader: the sub-lead that lists it, else the lead. */
  leaderOf: Readonly<Record<string, string>>
}

/**
 * A register event a task's owner wrote on its own task (hooks/work.ts): the session, the task, and when (ms), what
 * the Log view titles a conversation by.
 */
export type WorkMark = { readonly session: string; readonly task: string; readonly at: number }

/**
 * A line of the session's own inbox as the Inbox view shows it (hooks/inbox.ts): its key, when it was posted (ms), who
 * sent it (null for a line with no `<from>: `), its words, and whether it lies past the area's read mark.
 */
export type InboxItem = {
  readonly key: string
  readonly at: number
  readonly from: string | null
  readonly text: string
  readonly unread: boolean
}

/** The kinds of tracker thread a reply is owed on, each with its own answer target (teamrig's `replies` document). */
export type ReplyKind = 'security' | 'bug' | 'pull' | 'comment' | 'feature'

/**
 * One reply the team owes as the Replies view shows it (hooks/replies-document.ts): a tracker thread an outsider waits
 * on for an answer of ours in words. `url` is the thread's page, kept only as an `https:` address the pane may open;
 * `title` and `author` are empty for a wait an older teamrig started; `since` and `due` are ms.
 */
export type ReplyRow = {
  readonly ref: string
  readonly url: string | null
  readonly kind: ReplyKind
  readonly title: string
  readonly author: string
  /** Whether the author is an active contributor, whose wait runs on the team's faster target. */
  readonly active: boolean
  /** The session the routing gives the thread to. */
  readonly owner: string
  /** The session a leader assigned the wait to in place of `owner`; null for none. */
  readonly assignedTo: string | null
  /** The session that answers it: `assignedTo`, else `owner`. */
  readonly answerer: string
  readonly since: number
  readonly due: number
}

/** Who made a call the Overview view lists: the owner, or a leader (teamrig's `decisions` document). */
export type CallKind = 'owner' | 'lead'

/**
 * What a call is about: `order` a task the owner asked for, `decision` the owner's answer to a card, `approval` a
 * verdict on an approval wait; the rest are task fields a leader changed on a task it does not own.
 */
export type CallCategory = 'order' | 'decision' | 'approval' | 'priority' | 'dates' | 'scope' | 'budget'

/** One field a call changed, each side as text (`p2`, `2030-01-09`); null for none. */
export type CallChange = {
  readonly field: string
  readonly from: string | null
  readonly to: string | null
}

/**
 * One decision or call as the Overview view shows it (hooks/decisions-document.ts): the owner's order, decision,
 * approval or edit, or a leader's approval or change to a task it does not own. `at` is ms.
 */
export type CallRow = {
  readonly task: string
  /** The task's title now; null for a task the register no longer holds. */
  readonly title: string | null
  readonly at: number
  /** The session that wrote it: the owner's source word, a leader's id, or a parent team's `<team>/<id>`. */
  readonly by: string
  readonly kind: CallKind
  readonly category: CallCategory
  /** What it changed; empty for an order or a decision. */
  readonly changes: readonly CallChange[]
  /** The note it was written with; null when it gave none, which the view shows as missing. */
  readonly why: string | null
  /** A leader's call on what the owner set: the view lists these first. */
  readonly ownerSet: boolean
  /** The task's status now; null as `title` is. */
  readonly outcome: TaskStatus | null
}

/** The decisions document as the Overview view reads it: its window, the owner's last meeting's end, and its calls oldest first; moments in ms. */
export type DecisionsRead = {
  readonly since: number
  readonly until: number
  /** When the owner's last finished meeting ended; null when none has. */
  readonly meetingEnded: number | null
  readonly calls: readonly CallRow[]
}

/** The date a task works to: its own due, or the earlier one of a task that needs it. */
export type PlanDue = {
  /** As stored: a day of the team's zone, or a day and time in UTC. */
  readonly due: string
  /** The same moment, in milliseconds. */
  readonly at: number
  /** The needing task whose due this is; null when it is the task's own. */
  readonly from: string | null
}

/** The best of the active tasks that need a task, and how many need it. */
export type PlanUnblocks = { readonly first: string; readonly priority: number; readonly count: number }

/** The ranked goal a task's score was read from. */
export type PlanGoal = { readonly tag: string; readonly rank: number }

/**
 * A task another one is planned after or waits on. `team` is null for a task of the same register; `owner` and
 * `status` are null for an id no register of the tree holds any more, which was retired, so finished.
 */
export type PlanNeed = { readonly id: string; readonly team: string | null; readonly owner: string | null; readonly status: string | null }

/** An active task of another session, in the same register, that needs a task. */
export type PlanNeeder = { readonly id: string; readonly owner: string; readonly due: PlanDue | null }

/**
 * Who moves first so a task can finish, on which task: its owner's work, a decision or an approval asked of `who`,
 * the owner again once `at` has come (null for a stored time teamrig could not read as a moment), or the owner of
 * `need`, an unfinished task `team`'s register holds. `behind` is an in-progress task of the same session it works
 * first. `unknown` is a move of a kind a later minor added.
 */
export type PlanMove =
  | { readonly kind: 'work' | 'decision' | 'approval'; readonly who: string; readonly task: string; readonly behind: string | null }
  | { readonly kind: 'time'; readonly who: string; readonly task: string; readonly behind: string | null; readonly at: number | null }
  | { readonly kind: 'elsewhere'; readonly who: string; readonly task: string; readonly team: string; readonly need: string }
  | { readonly kind: 'unknown' }

/** One active task as the team's plan places it. */
export type PlannedTask = {
  readonly id: string
  /** The park rule takes it out of the lists. */
  readonly parked: boolean
  readonly pinned: boolean
  /** 0 is expedite, 1 near-term prep, then the team's class bands; the lowest first. */
  readonly band: number
  /** No wait of it is pending and every task it is planned after is finished. */
  readonly ready: boolean
  /** Cost of delay over size; the highest first. */
  readonly score: number
  readonly started: boolean
  readonly due: PlanDue | null
  readonly unblocks: PlanUnblocks | null
  /** Tagged with the week plan in force. */
  readonly inWeek: boolean
  /** Its size in percent of the weekly limit; null when not sized. */
  readonly size: number | null
  readonly costOfDelay: number
  /** The work left the score divides by, in percent of the weekly limit. */
  readonly sizePct: number
  readonly workClass: string
  readonly goal: PlanGoal | null
  readonly prep: boolean
  readonly needs: readonly PlanNeed[]
  /** The one with the earliest date first, then in plan order. */
  readonly neededBy: readonly PlanNeeder[]
  /** Null when every unfinished need of it runs into a loop. */
  readonly next: PlanMove | null
}

/** A finished task and the work class its rank is shown with. */
export type FinishedTask = { readonly id: string; readonly workClass: string }

/** A card the owner put off: the time it comes back as stored, and the same moment; null for a text that reads as no time. */
export type LaterCard = { readonly id: string; readonly until: string; readonly at: number | null }

/** One session's cards on the owner, as `teamrig meet` asks them. */
export type SessionCards = {
  readonly session: string
  /** The ids the lead asks the owner now, in plan order. */
  readonly due: readonly string[]
  /** The cards the owner put off, the soonest back first. */
  readonly later: readonly LaterCard[]
}

/** What the `plan` document says. */
export type PlanRead = {
  /** When teamrig judged the plan, in milliseconds. */
  readonly at: number
  /** The first moment after `at` an answer may change with no file moving; null with none ahead. */
  readonly validUntil: number | null
  /** The week plan in force; null with none. */
  readonly week: string | null
  /** The active tasks in plan order: the place in this list is the rank. */
  readonly tasks: readonly PlannedTask[]
  /** The finished tasks the register still holds, in the order served. */
  readonly finished: readonly FinishedTask[]
  /** Each session with a card on the owner, in the order served; null from a teamrig older than interface 1.5. */
  readonly ownerCards: readonly SessionCards[] | null
}

/** One step teamrig needs its person to take. */
export type PendingStep = {
  /** The step's kind, such as `config-format`: what `teamrig steps run` takes. */
  readonly id: string
  readonly title: string
  readonly why: string
  /** What the step changes, a line each. */
  readonly preview: readonly string[]
  /** What the person types in a tab to take the step. */
  readonly command: string
}

/** Everything a drawing needs, rebuilt when a register file changes. */
export type Snapshot = {
  /** The tasks a drawing can show: the active ones and those finished within HELD_DAYS of the fold (hooks/done.ts isHeldFinished). */
  tasks: TaskRow[]
  area: string | null
  areaSource: AreaSource | null
  /** The session's team, as the pane found it (hooks/places.ts TeamFiles); null when it found none. */
  team: string | null
  /**
   * The area's name on its team, what teamrig's commands message it by: teamrig's Roster over the team's config and
   * rename log (hooks/source.ts), so a rename shows on the next poll. Null with no area, no team or no config file
   * teamrig reads, or an area that is not on the team.
   */
  areaName: string | null
  /**
   * Who leads whom on the team, for the card's Lead row: re-read with the names when the team's config moves
   * (hooks/source.ts). Null with no team or no config file teamrig reads.
   */
  leads: TeamLeads | null
  /**
   * Each session's events on its own tasks over the hours the team keeps its turn log (`turnLog.keepHours`), oldest
   * first (hooks/work.ts): the Log view titles each conversation by the tasks its session worked in it. Re-read with
   * the tasks when the register moves; empty with no team or no team config, which have no turn log.
   */
  work: readonly WorkMark[]
  /** Unread lines in `<inbox>/<area>.md`, past its read mark as teamrig finds it; null when the area never ran `inbox read`. */
  unreadInbox: number | null
  /**
   * The lines of `<inbox>/<area>.md` the Inbox view shows (hooks/inbox.ts inboxItems): those of the last 24 hours and
   * the unread ones, in the file's order, as the last poll found them; empty with no area.
   */
  inbox: readonly InboxItem[]
  /** What the pane could not read: a failed load (the last good tasks stay drawn), or the lines teamrig's reader skipped. */
  problem: string | null
  /**
   * Hours a task may stand untouched by its owner before it reads NOT PICKED UP: the team config's
   * `register.check.notPickedUpAfterHours`, as teamrig's `register check` reads it.
   */
  notPickedUpAfterHours: number
  /**
   * The IANA name of the team's zone (`Asia/Jerusalem`): the team config's `timeZone`, else the machine's, as teamrig
   * resolves it. Every time prints on its clock, and a stored bare day is a day of it (hooks/zone.ts).
   */
  timeZone: string
  /**
   * Who the owner is in a task's `source`: the team config's `register.ownerSource` (default `owner`), which the Done
   * page's Owner asked group reads (core register/done-groups.ts).
   */
  ownerSource: string
  /** How the team ranks its tasks: the team config's `focus`, as teamrig serves it in the config document. */
  focus: RankFocus
  /**
   * Each session's cards on the owner, keyed by its id, as teamrig's plan document last served them
   * (hooks/document-source.ts titledCards): the plan is read again by its `validUntil`, so a card put off comes back
   * with no file change. A session with none is absent; none at all from a teamrig older than interface 1.5.
   */
  ownerCards: Readonly<Record<string, SessionOwnerCards>>
  /** Each session's tasks counted, as the register last folded (hooks/task-counts.ts): recounted when it moves. */
  taskCounts: TaskCounts
  /**
   * teamrig's plan document as last read (hooks/plan-document.ts): the active tasks in plan order with the answers
   * teamrig's own tree gives of each. Null before a read, from the file fold alone, and from a teamrig that serves
   * none (older than interface 1.1).
   */
  plan: PlanRead | null
  /**
   * The one-time steps teamrig needs its person to take, in the order they are taken, as teamrig's steps document last
   * served them (hooks/steps-document.ts): the band above the prompt shows them and offers to type each one's command.
   * Empty with none pending, before a read, and from a teamrig that serves none (older than interface 1.9).
   */
  steps: readonly PendingStep[]
  /** When it was built, so due and age labels move on without a file change. */
  now: number
}

/**
 * What the fold of the register's files gives (hooks/source.ts): a snapshot without the cards on the owner and the
 * person's steps, which only teamrig's plan and steps documents serve (hooks/document-source.ts adds them).
 */
export type FoldSnapshot = Omit<Snapshot, 'ownerCards' | 'steps'>

/**
 * The `priorities` keys a ranking reads, as teamrig's config sets them (core register/ranking.ts RankingFocus). This contract
 * cannot import, so it spells them out, and hooks/log.ts holds the two equal.
 */
export type RankFocus = {
  readonly defaultClass: string
  readonly roadmapClass: string
  readonly maintenanceClass: string
  readonly parkAfterDays: number
  readonly score: {
    readonly rankValues: readonly number[]
    readonly roadmapUnranked: number
    readonly maintenanceValue: number
    readonly maintenanceBug: number
    readonly maintenanceCritical: number
    readonly improvementsValue: number
    readonly overdueValue: number
    readonly dueSoonValue: number
    readonly dueSoonDays: number
    readonly unblocksShare: number
    readonly ownerOrderValues: readonly number[]
    readonly defaultSizePct: number
    readonly minSizePct: number
  }
  readonly expedite: { readonly critical: boolean; readonly ownerP1: boolean }
}

/** What the team config sets that the snapshot carries: the NOT PICKED UP hours, the team's zone, the owner's marker and how it ranks. */
export type DrawnSettings = Pick<Snapshot, 'notPickedUpAfterHours' | 'timeZone' | 'ownerSource' | 'focus'>

/** What the team config says about the owner's waits: its `register.ownerSource` and `register.requireDecisionCard`, and how they rank. */
export type OwnerSettings = { readonly ownerSource: string; readonly requireDecisionCard: boolean; readonly focus: RankFocus }

/** What the pane reads from the team config: what the snapshot carries, and what decides which cards are the owner's. */
export type TeamSettings = DrawnSettings & OwnerSettings

/** A card waiting on the owner (hooks/owner-cards.ts): its task's id and title. */
export type OwnerCard = { readonly id: string; readonly title: string }

/** A card the owner put off (Later), with when the lead asks it again, in teamrig's words (`Mon 11-02`). */
export type LaterOwnerCard = OwnerCard & { readonly until: string }

/** One session's cards on the owner, as `teamrig meet` asks them: those the lead asks now, then those put off, soonest back first. */
export type SessionOwnerCards = { readonly due: readonly OwnerCard[]; readonly later: readonly LaterOwnerCard[] }

/** One session's tasks (hooks/task-counts.ts): those done, those verifying, and every one it owns but the dropped. */
export type SessionTaskCounts = { readonly done: number; readonly verifying: number; readonly total: number }

/**
 * The register's tasks counted by owner (hooks/task-counts.ts), an owner of none absent, and whether a compaction
 * archived the tasks finished long ago, which the counts then miss.
 */
export type TaskCounts = { readonly bySession: Readonly<Record<string, SessionTaskCounts>>; readonly archived: boolean }

/** Lines quoted for a task (hooks/details.ts) from one part of its ref; `ref` names that part. */
export type RefQuote = { ref: string; lines: string[] }

/** A goal's roadmap item (hooks/details.ts): the goal id and the item's text as plain words, which starts with the id. */
export type GoalItem = { goal: string; text: string }

/**
 * What an open task's card (hooks/card.ts) reads beyond the register: the quotes, read for the ref the task had then,
 * and the roadmap items of its goals that no quote already holds.
 */
export type TaskDetail = { ref: string | null; quotes: RefQuote[]; goals: GoalItem[] }

/** A file a task's ref names (hooks/ref-file.ts): as the ref writes it (`~/`, relative or absolute), and the line it points at, null for none. */
export type RefFile = { readonly file: string; readonly line: number | null }

/**
 * A reference file as its page read it (hooks/ref-file.ts): the path it was found at and its text, the paths looked at
 * when none held it, or the path and why it is not shown (too big, not text, a failed read).
 */
export type RefFileRead =
  | { readonly kind: 'read'; readonly path: string; readonly text: string }
  | { readonly kind: 'missing'; readonly tried: readonly string[] }
  | { readonly kind: 'unreadable'; readonly path: string; readonly reason: string }

/** The tasks whose card the person opened, by id; a task absent shows its meta line. */
export type ExpandedTasks = { readonly [id: string]: TaskDetail }

/** `open`: the pane in full; `minimized`: its one-row strip (hooks/size.ts), what the person's close (✕) does. */
export type PaneSize = 'open' | 'minimized'

/**
 * A file's changed lines: added and removed against HEAD (`git diff --numstat`), an untracked file's (or folder's)
 * all added; `binary` when git counts no lines in it.
 */
export type LineCount = { kind: 'text'; added: number; removed: number } | { kind: 'binary' }

/**
 * One file `git status` lists: its two-letter code (`XY`: ` M`, `A `, `??`), its path from the repo root, where a
 * rename or copy came from, and its changed lines (null when git could not count them).
 */
export type FileChange = { code: string; path: string; from: string | null; lines: LineCount | null }

/** One repo the session works in, as its last `git status` left it (hooks/changes.ts). */
export type RepoChanges = {
  /** The repo's root, as `git rev-parse --show-toplevel` spells it: a worktree's own. */
  root: string
  /** The checked-out branch; null when detached or unread. */
  branch: string | null
  /** The changed files, the first CHANGES_KEPT of them, and how many more there are. */
  files: Cut<FileChange>
  /** True when git wrote more than the 4 MiB a run keeps, so the list stops short. */
  isPartial: boolean
  /** True on a branch with no commit yet: there is no HEAD, so its lines are the staged ones (against the empty tree). */
  isUnborn: boolean
  /** Why the repo could not be read; null when it was. */
  problem: string | null
}

/** The Changes view's data: each repo the session works in, then the files it wrote outside any repo, newest first. */
export type ChangesSnapshot = { repos: RepoChanges[]; outside: string[]; isRead: boolean }

/** The repo roots and outside files the session has found, all a reloaded pane needs to read them again. */
export type KnownChanges = { roots: string[]; outside: string[] }

/**
 * One line of a file's diff as drawn (hooks/diff.ts): a hunk's `@@` line, a line added, removed or the same around
 * them (its text without git's marker), or a note git writes (`\ No newline at end of file`, `Binary files … differ`).
 */
export type DiffLine = { kind: 'hunk' | 'add' | 'del' | 'same' | 'note'; text: string }

/**
 * A Changes file's open diff (hooks/diff.ts): being read; read, its first DIFF_KEPT lines and how many more it has
 * (`isCut` when git wrote more than the 4 MiB a run keeps, so the count stops short too); or why git could not read it.
 */
export type FileDiff =
  | { kind: 'reading' }
  | { kind: 'read'; lines: DiffLine[]; more: number; isCut: boolean }
  | { kind: 'failed'; problem: string }

/** The Changes files whose diffs are open, by their row's key (`<repo root>:<path>`, hooks/changes-rows.ts). */
export type OpenDiffs = { readonly [file: string]: FileDiff }

/**
 * A file written outside git as it was before the session first wrote it (hooks/outside-copies.ts), what its diff is
 * drawn against: not there yet; its text; too big to keep (its size); not text; or why it could not be read.
 */
export type OutsideCopy =
  | { readonly kind: 'none' }
  | { readonly kind: 'text'; readonly text: string }
  | { readonly kind: 'large'; readonly bytes: number }
  | { readonly kind: 'binary' }
  | { readonly kind: 'unread'; readonly problem: string }

/** The copies kept of the files written outside git, by path as the tool call named it. */
export type OutsideCopies = { readonly [path: string]: OutsideCopy }

/** A version's three numbers: `2.1.295` is major 2, minor 1, patch 295. */
export type Version = { major: number; minor: number; patch: number }

/**
 * What the pane needs and lacks (hooks/requirements.ts), each drawn as one line with its fix. `claude-code-old`
 * is the Claude Code dock's own (hooks/claude-code-version.ts): it finds it and words its line.
 */
export type RequirementProblem =
  | { kind: 'claude-code-old'; running: Version }
  | { kind: 'git-unstartable'; reason: string }
  | { kind: 'check-failed'; requirement: 'Claude Code'; reason: string }

/**
 * What the pane's body shows, picked with the switch over it: the owner's decisions and the leaders' calls
 * (hooks/overview-source.ts), the register's tasks, the session's git changes (hooks/changes.ts), the team sessions'
 * prompts and replies (hooks/turn-log.ts), the session's inbox lines (hooks/inbox.ts), the team tree (hooks/team.ts),
 * the team's meetings (hooks/meetings.ts), the registers' numbers (hooks/stats-source.ts), or the replies owed on the
 * team's trackers (hooks/replies-source.ts).
 */
export type PaneView = 'overview' | 'tasks' | 'changes' | 'log' | 'inbox' | 'team' | 'meetings' | 'stats' | 'replies'

/**
 * A team folder a tab could not show the read of: its team id, why, and whether the tab draws the team as it last read
 * it (true) or leaves it out (false). The Stats tab's are folders its own read failed on (hooks/stats-source.ts); the
 * Teams tab's are the ones teamrig's `sessions` document names as not served, always left out (hooks/team-source.ts).
 */
export type TeamFolderFailure = { readonly team: string; readonly reason: string; readonly isLastRead: boolean }

/** The model and effort a session starts on, each null when left to the host's default. */
export type SessionLaunch = {
  readonly model: string | null
  readonly effort: string | null
  /** The two in words; null for a team beside or below the asking one. */
  readonly text: string | null
}

/** The hire a session is on its team by. Its `scope` and `reason` are null for a team beside or below the asking one. */
export type SessionHire = {
  readonly at: number
  readonly by: string
  readonly scope: string | null
  readonly reason: string | null
  /** The day the hire is reviewed, `YYYY-MM-DD` (UTC). */
  readonly reviewBy: string
  readonly approvedBy: string | null
  /** The start of the burst it was hired for; null for a hire outside a burst. */
  readonly burst: number | null
}

/** A session's retirement. Its `reason` is null for a team beside or below the asking one. */
export type SessionRetire = {
  readonly at: number
  readonly by: string
  readonly reason: string | null
  /** The session its open tasks went to. */
  readonly heir: string | null
}

/** A task a session has in progress. */
export type CurrentTask = { readonly id: string; readonly title: string }

/** A session's tasks counted, and whether a compaction archived its team's tasks finished long ago, which they miss. */
export type SessionTasks = SessionTaskCounts & { readonly archived: boolean }

/** A team's week with its child teams': used and planned to the week's end, in percent of the account's week (hundredths), and how far the week is, in whole percent. */
export type TeamWeek = { readonly usedPct: number; readonly plannedPct: number; readonly elapsedPct: number }

/** A team as its node in the Teams tab's tree shows it (hooks/team.ts). */
export type TeamFacts = {
  readonly team: string
  /** The parent team the config names (`team.parent`); null for a root. */
  readonly parent: string | null
  /** The sessions on the team now: the config's `sessions`. */
  readonly active: number
  /** The sessions retired and no longer on the team. */
  readonly retired: number
  /** Its week with its child teams', in percent of the account's week; null when none of them has a week file for this week. */
  readonly week: TeamWeek | null
}

/** A session as its node in the Teams tab's tree shows it (hooks/team.ts). */
export type SessionFacts = {
  readonly team: string
  readonly id: string
  /** The name it runs under now; for a retired session, the last name it held. */
  readonly name: string
  /** On the team's config now; false for a retired session no longer on it. */
  readonly active: boolean
  /** The roles its team config gives it, as teamrig serves them; one the pane has no words for by its key (hooks/team-card.ts). */
  readonly roles: readonly string[]
  /** The service roles it holds by name, in name order; none for a retired session. */
  readonly serviceRoles: readonly string[]
  /** It hears its team's GitHub news no task owner takes. */
  readonly githubWatcher: boolean
  /** How many sessions it leads directly, as the lead or a sub-lead; 0 when it leads none. */
  readonly leads: number
  /** The leaders over it, nearest first, ending at the lead; none for the lead and a retired session. */
  readonly ledBy: readonly string[]
  /**
   * The model and effort teamrig launches it on, and the two in teamrig's words (null for a team beside or below the
   * pane's own); null for a retired session, which teamrig no longer launches.
   */
  readonly launch: SessionLaunch | null
  /** Its newest hire, for a hired session; null for one the team was set up with. */
  readonly hire: SessionHire | null
  /** The retire a rehired session came back from; null for a first hire and a session never hired. */
  readonly rehiredFrom: SessionRetire | null
  /** Its retire, for a retired session; null for an active one. */
  readonly retire: SessionRetire | null
  /** Its tasks in progress, in the register's order; none for a retired session, null when the pane does not read its team's register. */
  readonly now: readonly CurrentTask[] | null
  /** Its tasks counted, zeros for one that owns none; null for a retired session and when the pane does not read its team's register. */
  readonly tasks: SessionTasks | null
  /** Its unread inbox lines as teamrig serves them; null for a retired session and one that never marked its inbox read. */
  readonly unread: number | null
  /** Its cards on the owner, due now and put off; none for a retired session, null when the pane does not read its team's register. */
  readonly decisions: SessionOwnerCards | null
}

/** What every node of the Teams tab's tree holds. */
export type TeamNodeBase = { readonly key: string; readonly children: readonly TeamTreeNode[] }

/**
 * A node of the tab's tree: a team (over its lead, its retired group and its child teams), a session (over the sessions
 * it leads), or a team's retired group (over its retired sessions). The key names it across reads, for its open state.
 */
export type TeamTreeNode =
  | (TeamNodeBase & { readonly kind: 'team'; readonly team: TeamFacts })
  | (TeamNodeBase & { readonly kind: 'session'; readonly session: SessionFacts })
  | (TeamNodeBase & { readonly kind: 'retired'; readonly team: string })

/**
 * The Teams tab's tree (hooks/team-source.ts): the tree of teams that holds the pane's team (hooks/team.ts), its root
 * null when teamrig's `sessions` document does not serve the pane's team, and the team folders teamrig could not
 * serve; or that no `sessions` document is read yet, that the pane found no team, or why the register or the teams'
 * week files could not be read.
 */
export type TeamView =
  | { readonly kind: 'tree'; readonly root: TeamTreeNode | null; readonly failures: readonly TeamFolderFailure[] }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * What the Stats tab folds (hooks/stats-source.ts): every team in the tree of teams that holds the pane's team, one
 * team with the teams under it, or one session's tasks in its team.
 */
export type StatsChoice =
  | { readonly kind: 'tree' }
  | { readonly kind: 'team'; readonly team: string }
  | { readonly kind: 'session'; readonly team: string; readonly session: string }

/**
 * The scope a Stats view folds (hooks/stats-source.ts scopeIn): the pane's team or a team above it, or one session's
 * tasks in its team. A pick of the whole tree folds as the pane's team, since teamrig serves stats a team at a time.
 */
export type StatsScope = Exclude<StatsChoice, { readonly kind: 'tree' }>

/** The days a Stats view counts (hooks/stats-terms.ts STATS_RANGES, which fails to compile when they part, as for the unions below). */
export type StatsRange = '7d' | '30d' | '90d' | '180d' | '1y' | 'all'

/** A status a day's end counts as active (hooks/stats-terms.ts STATS_ACTIVE_STATUSES). */
export type ActiveStatus = 'open' | 'in-progress' | 'verifying' | 'waiting'

/** The active tasks in each active status. */
export type ActiveCounts = Readonly<Record<ActiveStatus, number>>

/** Who asked for new work (hooks/stats-terms.ts WORK_SOURCES). */
export type WorkSource = 'self' | 'owner' | 'lead' | 'github' | 'session'

/** What a waiting task waits on (hooks/stats-terms.ts WAIT_KINDS). */
export type WaitKind = 'decision' | 'approval' | 'task' | 'time'

/** A Health tile's or an area cell's level (hooks/stats-terms.ts HEALTH_LEVELS). */
export type HealthLevel = 'good' | 'warn' | 'bad'

/** A Bottlenecks measure (hooks/stats-terms.ts AREA_MEASURES). */
export type AreaMeasure = 'bugs' | 'p1' | 'p1Late' | 'low' | 'waits'

/** One day of the range, as the `stats` document serves it. */
export type StatsDay = {
  /** `YYYY-MM-DD` on the team's calendar. */
  readonly day: string
  readonly opened: number
  /** Closes from an active status that day: a task reopened and closed again counts at each close. */
  readonly done: number
  readonly dropped: number
  /** The active tasks in each status at the day's end. */
  readonly active: ActiveCounts
  /** True when the week sat at its usage limit for part of the day (the `$` mark): its quiet is no slack. */
  readonly atLimit: boolean
}

/** Durations in days: their count, the median and the 85th percentile; null with no durations. */
export type Spread = {
  readonly count: number
  readonly median: number | null
  readonly p85: number | null
}

/** A team's speed and delays. */
export type TeamPart = {
  readonly active: number
  /** Created to done, over the tasks done in the range. */
  readonly leadTime: Spread
  /** First in progress (or verifying) to done, over the tasks done in the range that were ever started. */
  readonly cycleTime: Spread
  /** The active tasks past their due date now, and how many of them are p1. */
  readonly overdue: { readonly count: number; readonly p1: number }
  /** The tasks done in the range that had a due date, and how many of them were done by it. */
  readonly due: { readonly total: number; readonly onTime: number }
}

/** One team's speed and delays, by name. */
export type TeamStats = TeamPart & { readonly team: string }

/** A count of tasks under a label, as an age or lateness band. */
export type StatsBand = { readonly label: string; readonly count: number }

/** The tasks created in the range. A task with two goals counts once under each. */
export type NewWork = {
  readonly total: number
  readonly bySource: Readonly<Record<WorkSource, number>>
  readonly bugs: number
  /** Most urgent first. */
  readonly byPriority: readonly { readonly priority: number; readonly count: number }[]
  /** Most tasks first, then by name. */
  readonly byGoal: readonly { readonly goal: string; readonly count: number }[]
  readonly noGoal: number
}

export type WaitStats = {
  readonly waiting: number
  /** The waiting tasks with a reason of each kind: a task waiting on two kinds counts under both. */
  readonly byKind: Readonly<Record<WaitKind, number>>
  /** The active tasks waiting, or whose proof waits, on the owner's decision or approval, and the longest such wait. */
  readonly ownerDecisions: { readonly count: number; readonly oldestDays: number | null }
}

export type BugStats = {
  readonly active: number
  /** Bugs created in the range. */
  readonly opened: number
  /** Bugs done in the range. */
  readonly fixed: number
}

/** The tasks a session closed done in the range, in one team. */
export type PersonDone = { readonly team: string; readonly session: string; readonly done: number }

/** The tasks that moved from one team to another on a day (a team split): a team's chart before it lacks them. */
export type StatsSplit = { readonly day: string; readonly from: string; readonly to: string; readonly tasks: number }

/**
 * teamrig's stats fold as the `stats` document serves it (hooks/stats-document.ts statsOf), less the tasks behind its
 * counts: the view keeps only the list a press opened and each goal's tasks, as slim rows (StatsListRow).
 */
export type StatsNumbers = {
  readonly range: StatsRange
  readonly days: readonly StatsDay[]
  /** Tasks created in the range. */
  readonly opened: number
  /** Tasks done or dropped now whose close fell in the range: each task once. */
  readonly closedTasks: number
  readonly droppedTasks: number
  /** `opened - closedTasks`: what the backlog grew by. */
  readonly net: number
  /** Every close in the range: a task closed twice counts twice. */
  readonly closes: number
  /** The net over the last `days` days, whatever the range. */
  readonly recent: { readonly days: number; readonly net: number }
  /** The active tasks now. */
  readonly active: ActiveCounts
  readonly all: TeamPart
  /** The team counted: one, since teamrig serves stats a team at a time. */
  readonly teams: readonly TeamStats[]
  readonly newWork: NewWork
  /** The active tasks by age since created. */
  readonly activeByAge: readonly StatsBand[]
  /** Tasks done in the range that were never in progress or verifying: the cycle time leaves them out. */
  readonly neverStarted: number
  /** The tasks done late in the range by whole days late, rounded up. */
  readonly lateDays: readonly StatsBand[]
  /** Tasks whose set due date was changed or cleared in the range. */
  readonly dueMoved: number
  readonly waits: WaitStats
  readonly bugs: BugStats
  /** Most done first, then by team and session. */
  readonly people: readonly PersonDone[]
  /** Oldest first. */
  readonly splits: readonly StatsSplit[]
  readonly goals: StatsGoals
  readonly areas: StatsAreas
}

/** The Health tiles: each one's level and the numbers its words show. */
export type StatsHealth = {
  /** Closed per opened; null when nothing was opened in the range. */
  readonly closeOpen: { readonly level: HealthLevel; readonly ratio: number | null }
  readonly backlog: { readonly level: HealthLevel; readonly net: number; readonly active: number }
  readonly overdue: { readonly level: HealthLevel; readonly count: number; readonly p1: number }
  readonly ownerDecisions: { readonly level: HealthLevel; readonly count: number; readonly oldestDays: number | null }
  /** Whole weeks at the recent net; null when the backlog does not shrink. */
  readonly backlogClears: { readonly level: HealthLevel; readonly weeks: number | null }
}

/** An area's cell less its tasks: `listed` counts them, for its press. */
export type StatsAreaCell = {
  /** The count now; for `low`, the low-priority share of the area's active tasks in whole percent. */
  readonly value: number
  /** The median of the same value at each day-end before today. */
  readonly usual: number
  readonly level: HealthLevel
  readonly listed: number
}

/** A team's or session's numbers, each cell slim, and whether teamrig says it stands out (core standingOut). */
export type StatsArea = {
  readonly team: string
  /** Null for a whole team, its sessions summed. */
  readonly session: string | null
  readonly active: number
  readonly cells: Readonly<Record<AreaMeasure, StatsAreaCell>>
  readonly standsOut: boolean
}

/** The areas of one kind held against each other, in teamrig's order (most red cells first), and their medians. */
export type StatsAreaGroup = {
  readonly areas: readonly StatsArea[]
  /** The middle area on each measure and on its active tasks; 0 with no area. */
  readonly median: Readonly<Record<AreaMeasure | 'active', number>>
}

/** The Bottlenecks section's numbers (hooks/stats-areas.ts): teams against teams, sessions against sessions. */
export type StatsAreas = { readonly teams: StatsAreaGroup; readonly sessions: StatsAreaGroup }

/** One area cell a Bottlenecks press lists: its team, its session (null for the whole team) and its measure. */
export type StatsAreaPick = {
  readonly team: string
  readonly session: string | null
  readonly measure: AreaMeasure
}

/** What a Stats list holds: a Health count's tasks, or one area cell's. */
export type StatsListPick = StatsListKind | StatsAreaPick

/**
 * The goals' progress as the `stats` document serves it (hooks/stats-document.ts goalsOf), each goal's tasks as slim
 * rows, and the team's day the fold counted them on (`YYYY-MM-DD`), which the Goals section's timeline marks and its
 * late days count from.
 */
export type StatsGoals = {
  /** In the order the goals were added. */
  readonly goals: readonly StatsGoal[]
  /** Of `doneInRange`, the tasks with no goal tag. */
  readonly offGoal: number
  /** The tasks done in the stats range. */
  readonly doneInRange: number
  readonly today: string
}

/** A goal's state as the pane draws it; one a later interface minor adds reads as `at risk` (stats-document.ts stateOf). */
export type GoalState = 'done' | 'on track' | 'at risk' | 'late'

/** One move of a goal's target: when (an ISO time), by whom, from and to which day, and why. */
export type GoalSlip = {
  readonly at: string
  readonly by: string
  readonly from: string
  readonly to: string
  readonly note: string
}

/**
 * One goal's progress over its whole history as the `stats` document serves it, its tasks as slim rows in the order
 * served, a dropped one left out.
 */
export type StatsGoal = {
  readonly tag: string
  readonly title: string
  /** The first and the target day of its window, `YYYY-MM-DD`. */
  readonly start: string
  readonly target: string
  readonly parent: string | null
  readonly slips: readonly GoalSlip[]
  /** Its tasks done; a dropped task counts for neither this nor `open`. */
  readonly done: number
  readonly open: number
  /** Only the days with a task done, the oldest first. */
  readonly doneDays: readonly { readonly day: string; readonly done: number }[]
  /** Tasks done per day over the last two weeks (hooks/stats-goals.ts PACE_DAYS). */
  readonly pace: number
  /** The day the open tasks end at that pace; null with no pace, or with none open. */
  readonly forecast: string | null
  readonly state: GoalState
  readonly rows: readonly StatsListRow[]
}

/**
 * The tasks behind a Health count a tile's press lists (the `stats` document's `behind`): the active ones, those
 * opened or closed in the range, the overdue ones, their p1 part, and those waiting on the owner.
 */
export type StatsListKind = 'active' | 'opened' | 'closed' | 'overdue' | 'overdueP1' | 'ownerDecisions'

/** One task of a Stats list: the team that holds it now and the fields its row draws. */
export type StatsListRow = {
  readonly team: string
  readonly id: string
  readonly title: string
  readonly owner: string
  readonly status: TaskStatus
  readonly priority: number
  /** As teamrig keeps it: `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`, UTC; a bare day means its end. */
  readonly due: string | null
}

/**
 * The tasks behind one Health count (hooks/stats-source.ts listsOf) or one area cell (hooks/stats-areas.ts): p1 first,
 * then by due date, but the owner's waits the oldest first.
 */
export type StatsList =
  | { readonly kind: StatsListKind; readonly rows: readonly StatsListRow[] }
  | { readonly kind: 'area'; readonly area: StatsAreaPick; readonly rows: readonly StatsListRow[] }

/**
 * The Stats tab's numbers (hooks/stats-source.ts): the scope they fold, the tree or a team not above the pane's
 * folded as the pane's team; the range; the pane's team and the teams above it, root first, for the scope presses; teamrig's stats fold and its
 * Health tiles; the tasks behind the count a tile's press picked, null while none is; the scope's week, its teams'
 * week files summed (hooks/team.ts weekOf), null for none this week; and the team folders and registers whose read
 * failed. Or that it is not read yet, that the pane's team has no config teamrig takes, or why the team folders could
 * not be listed or the pane's own team read before any read of it worked.
 */
export type StatsView =
  | {
      readonly kind: 'stats'
      readonly scope: StatsScope
      readonly range: StatsRange
      readonly teams: readonly string[]
      readonly stats: StatsNumbers
      readonly health: StatsHealth
      readonly list: StatsList | null
      readonly week: TeamWeek | null
      readonly failures: readonly TeamFolderFailure[]
    }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'failed'; readonly reason: string }

/** Whose replies the Replies view lists: those the pane's session answers, or every one the team owes. */
export type RepliesScope = 'own' | 'team'

/**
 * What the Replies view draws (hooks/replies-source.ts): the scope read (`team` when the pane draws no session), the
 * session it names, the replies owed first due first, and the lines of what teamrig or the pane could not serve, with
 * whether the rows are the ones last read because a newer read failed. Or that it is not read yet, that the pane has
 * no team, or why no read worked yet.
 */
export type RepliesView =
  | {
      readonly kind: 'replies'
      readonly scope: RepliesScope
      readonly session: string | null
      readonly rows: readonly ReplyRow[]
      readonly problems: readonly string[]
      readonly isLastRead: boolean
    }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'failed'; readonly reason: string }

/** The window the Overview view lists calls in: since the owner's last meeting ended, the last 24 h, or the last 7 days. */
export type OverviewWindow = 'meeting' | 'day' | 'week'

/** What the Overview tab draws of the decisions document: the window and calls served, last read when `isLastRead`, with the problems beside. */
export type OverviewView =
  | {
      readonly kind: 'overview'
      readonly decisions: DecisionsRead
      readonly problems: readonly string[]
      readonly isLastRead: boolean
    }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'failed'; readonly reason: string }

/** A meeting's status as teamrig keeps it (its meeting schedule's statuses). */
export type MeetingStatus = 'scheduled' | 'started' | 'done' | 'dropped'

/**
 * A meeting the Meetings view lists (hooks/meetings.ts), as `teamrig meeting list --all --json` prints it: its id (`M<n>`),
 * when it starts (epoch ms) and that time on the team's clock, its length in minutes, the session met (whose tab a
 * start brings to the front, or opens), the others joining, the tasks it settles, what it is about, its brief's path
 * (null for none), its status, and whether it is missed: scheduled, its slot over with no start.
 */
export type Meeting = {
  readonly id: string
  readonly at: number
  readonly atText: string
  readonly minutes: number
  readonly session: string
  readonly with: readonly string[]
  readonly tasks: readonly string[]
  readonly about: string
  readonly brief: string | null
  readonly status: MeetingStatus
  readonly missed: boolean
}

/**
 * The Meetings view's list (hooks/meetings.ts): the team's scheduled and started meetings and those done or dropped in
 * the last week, by time (the view shows the day's: hooks/meetings-rows.ts), and how many of the
 * meetings teamrig printed the pane could not read (a newer teamrig's); or that it is not read yet, that the pane found
 * no team, or why the list could not be read (no teamrig CLI, a refusal).
 */
export type MeetingsView =
  | { readonly kind: 'list'; readonly meetings: readonly Meeting[]; readonly unreadable: number }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * A press on a meeting's card that asks a second line before anything runs (T2778): Move a scheduled meeting or
 * Postpone a started one to a time, Drop one with why, End a started one.
 */
export type MeetingAsk = 'move' | 'postpone' | 'drop' | 'end'

/** The second line one meeting's card shows, asked by a press (hooks/meetings-rows.ts). */
export type MeetingAsked = { readonly id: string; readonly ask: MeetingAsk }

/** Why a Drop press drops a meeting: the note `meeting drop` sends those it would meet. */
export type DropWhy = 'Not needed' | 'Covered elsewhere'

/**
 * Where a Move or Postpone press moves a meeting: an hour from the press, or tomorrow at the wall time of `from`, the
 * meeting's time now (hooks/meetings.ts movedAt).
 */
export type MeetingTo = { readonly kind: 'in-1h' } | { readonly kind: 'tomorrow'; readonly from: number }

/** What a press runs on a meeting through the teamrig CLI (hooks/meetings.ts meetingWords). */
export type MeetingRun =
  | { readonly verb: 'start' }
  | { readonly verb: 'end' }
  | { readonly verb: 'drop'; readonly why: DropWhy }
  | { readonly verb: 'move' | 'postpone'; readonly to: MeetingTo }

/** A press on a Meetings view card (hooks/meetings-rows.ts): one that asks a second line, one that closes it, or one that runs. */
export type MeetingPress =
  | { readonly kind: 'ask'; readonly id: string; readonly ask: MeetingAsk }
  | { readonly kind: 'back'; readonly id: string }
  | { readonly kind: 'run'; readonly id: string; readonly run: MeetingRun }

/**
 * What the last run press answered (hooks/meetings.ts): the meeting and what ran on it, whether teamrig is still running
 * it, did it or refused, and the lines it printed after its first (who it told, the tab it fronted or opened), or why
 * it refused.
 */
export type MeetingAnswer = {
  readonly id: string
  readonly verb: MeetingRun['verb']
  readonly outcome: 'running' | 'done' | 'refused'
  readonly lines: readonly string[]
}

/**
 * A press on a session's row of the Teams tab that runs the teamrig CLI on that session (hooks/session-acts.ts):
 * [Meet] runs `teamrig meet`, which asks it to bring the owner its cards; [Wake] runs `teamrig owner wake`, which wakes
 * it by hand to work its task list.
 */
export type SessionAct = 'meet' | 'wake'

/** A session act pressed on a session's row: which act, and the session it acts on, by its team and id. */
export type SessionPress = { readonly act: SessionAct; readonly team: string; readonly session: string }

/**
 * What the last session act pressed on the Teams tab answered (hooks/session-acts.ts): the press, whether teamrig
 * still runs it, did it, or refused, and the lines it printed (what it did) or why it refused; and when (`at`, epoch
 * ms): the press while it runs, the CLI's answer once done or refused.
 */
export type SessionAnswer = SessionPress & { readonly outcome: 'running' | 'done' | 'refused'; readonly lines: readonly string[]; readonly at: number }

/** The owner's two acts on a task card (hooks/owner-acts.ts): a Note to its session, or putting it Next on its list. */
export type OwnerActName = 'note' | 'next'

/** A press of an owner act on a task card: open the Note field, ask Next's preview, send the Note, cancel, confirm Next. */
export type OwnerActPress = 'note' | 'next' | 'send' | 'cancel' | 'confirm'

/**
 * Where the owner's act on a task card stands (hooks/owner-acts.ts), one at a time in the pane: the Note field open
 * (each opening a new round, so a new field), Next's preview being read, the preview waiting on a confirm, an act
 * running, or what the last one answered: its lines on success, its refusal verbatim.
 */
export type OwnerAct =
  | { readonly kind: 'noting'; readonly task: string; readonly round: number }
  | { readonly kind: 'previewing'; readonly task: string }
  | { readonly kind: 'confirming'; readonly task: string; readonly lines: readonly string[] }
  | { readonly kind: 'sending'; readonly task: string; readonly act: OwnerActName }
  | {
      readonly kind: 'told'
      readonly task: string
      readonly act: OwnerActName
      readonly outcome: 'done' | 'refused'
      readonly lines: readonly string[]
    }

/** What a turn log line records: a prompt the person sent, a reply the session showed, or a clear or compaction of its context. */
export type TurnKind = 'prompt' | 'reply' | 'clear'

/**
 * One line of a session's turn log (hooks/turn-log.ts), as teamrig writes it: when, what, its text (secret shapes
 * redacted, at most 64k characters), the Claude Code session it came from (a /clear starts a new one in the same
 * tab), and whether teamrig cut its text, keeping the end.
 */
export type TurnEntry = {
  readonly at: string
  readonly kind: TurnKind
  readonly text: string
  readonly claude: string
  readonly isCut: boolean
}

/** How a conversation opened: the first line of the owner's first words in it, else of Claude's first reply. */
export type LogOpening = { readonly by: 'owner' | 'claude'; readonly line: string }

/**
 * A conversation the Log view lists (hooks/turn-log.ts): a session's lines with one Claude Code session id (a /clear
 * starts a new one, a compaction keeps it), when its first and last lines of the window were written (ms), when the
 * session's next conversation began (null for its newest), how many lines it has in the window, and how it opened
 * (null when it holds harness notices alone).
 */
export type LogConversation = {
  readonly session: string
  readonly claude: string
  readonly firstAt: number
  readonly lastAt: number
  readonly nextAt: number | null
  readonly lines: number
  readonly opening: LogOpening | null
}

/** What a press on the Log view's list opens: a session's conversation, by its Claude Code session id. */
export type LogRead = { readonly session: string; readonly claude: string }

/**
 * The Log view's list (hooks/turn-log.ts): each session's conversations with a line in the last `hours` (the team
 * config's `turnLog.keepHours`), the newest last line first; or that it is not read yet, that the pane found no team,
 * that the team has no config file (teamrig refuses such a team and writes it no turn log), that it has no turn log
 * folder (teamrig writes none before its turn log version or with turnLog.enabled false), or why the folder could not
 * be read.
 */
export type LogList =
  | { readonly kind: 'conversations'; readonly hours: number; readonly conversations: readonly LogConversation[] }
  | { readonly kind: 'reading' }
  | { readonly kind: 'no-team' }
  | { readonly kind: 'no-config' }
  | { readonly kind: 'no-log' }
  | { readonly kind: 'failed'; readonly reason: string }

/**
 * A conversation's page in the Log view: the session's newest lines with its Claude Code session id `claude`, of the
 * last `hours` (the team config's `turnLog.keepHours`), oldest first, at most LOG_PAGE_CHARS of text (`isCut` when
 * older lines are left out), and why a file of it could not be read (null when all were).
 */
export type LogPage = {
  readonly session: string
  readonly claude: string
  readonly hours: number
  readonly entries: readonly TurnEntry[]
  readonly isCut: boolean
  readonly problem: string | null
}

/**
 * A place the tasks view shows (hooks/nav.ts): the list, remembering the key of the element a page was opened from
 * (null when none) so a return scrolls back to it, a task's page by its id, or a search (hooks/search.ts) by its
 * query, the words its Find field holds ('' before any is typed), the Done page (hooks/done-rows.ts) by its week,
 * the `YYYY-MM-DD` Monday it shows, a reference file's page (hooks/file-page.ts) by the file as its ref writes it
 * and the line it lands on, or the Keys page (hooks/keys-page.ts), one page.
 */
export type Place =
  | { readonly kind: 'list'; readonly row: string | null }
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'search'; readonly query: string }
  | { readonly kind: 'done'; readonly week: string }
  | { readonly kind: 'file'; readonly file: string; readonly line: number | null }
  | { readonly kind: 'keys' }

/** The places the person went through, oldest first (at most hooks/nav.ts NAV_PLACES), and the index of the one shown. */
export type Nav = { readonly places: readonly Place[]; readonly at: number }

/**
 * The Find field's round (hooks/find-field.ts): the field is drawn under a key naming `round`, holding `text` as drawn,
 * what it should hold when the round started (the query of the search shown, else ''). Typing never starts a round;
 * a step that changes what the field should hold does.
 */
export type FindField = { readonly round: number; readonly text: string }

/** What the focus ring last landed on (hooks/find-field.ts): the Find field, a result of the Tasks search, or any other element. */
export type RingStop = 'field' | 'result' | 'other'

/** How many times the pane's focus ring landed on an element (the engine's ui.focus event, hooks/find-field.ts), and what the last landing was on. */
export type RingLandings = { readonly count: number; readonly on: RingStop }

/** What each page a place names read for its task when it opened (hooks/details.ts), by task id. */
export type PageDetails = { readonly [id: string]: TaskDetail }

/** What each file page a place names read when it opened (hooks/ref-file.ts), by the file as its ref writes it. */
export type FilePages = { readonly [file: string]: RefFileRead }

/** `mine`: this session's area; `all`: every owner's active tasks. */
export type ViewMode = 'mine' | 'all'

/** A segment of the status bar over the area's tasks (hooks/status-bar.ts): done today, verifying, in progress, waiting, open. */
export type BarStatus = 'done-today' | 'verifying' | 'working' | 'waiting' | 'not-started'

/**
 * A project teamrig is not set up for (hooks/places.ts): the session's folder, where a pointer file would tie it to a
 * team, and the teams in the kit home, by id: none on the machine likely means teamrig is not installed.
 */
export type ProjectSetup = { readonly project: string; readonly teams: readonly string[] }

/** What the Tasks view shows in place of tasks in a project teamrig is not set up for (hooks/setup.ts): its setup, and the problem the last look found. */
export type SetupView = { readonly setup: ProjectSetup; readonly problem: string | null }

/** Where a reveal lands its target in the docked body's window (hooks/frame.ts revealed): its top, middle or bottom, or the least move that shows it. */
export type RevealBlock = 'start' | 'center' | 'end' | 'nearest'

/**
 * Where a step wants the docked body's window (hooks/body-scroll.ts): at an offset (the person's scrolls), at the
 * body's end (a Log page, which stays there as its lines come in), or where the element keyed `key` shows (a step back
 * to the list, into a file's page).
 */
export type ScrollTarget =
  | { readonly kind: 'offset'; readonly offset: number }
  | { readonly kind: 'end' }
  | { readonly kind: 'reveal'; readonly key: string; readonly block: RevealBlock }

/** The last step's target, `seq` counting the steps, so a drawing tells a new reveal from one it settled. */
export type BodyScroll = { readonly seq: number; readonly to: ScrollTarget }

/**
 * What the pane holds between drawings, by key: what its readers last read and where the person left each view. Any
 * front end keeps it behind the store port (hooks/pane-store.ts); the Claude Code dock keeps it in the engine's
 * `$.state`, declared below.
 */
export type PaneState = {
  snapshot: Snapshot
  mode: ViewMode
  expanded: ExpandedTasks
  /** The Tasks view's headings whose tasks are folded away (hooks/rows.ts paneBlocks): a section's key in mine, `owner:<id>` in all. */
  tasksFolded: readonly string[]
  size: PaneSize
  view: PaneView
  changes: ChangesSnapshot
  known: KnownChanges
  /** The Changes files whose diffs are open (hooks/diff.ts), as git last read them. */
  diffs: OpenDiffs
  /** The files written outside git as they were before the session first wrote them (hooks/outside-copies.ts). */
  copies: OutsideCopies
  /** The conversations the Log view lists (hooks/turn-log.ts), as last read. */
  logList: LogList
  /** The conversation page the Log view shows, as last read; null while it shows the list. */
  logPage: LogPage | null
  /** The area's conversation before the one the host runs now (hooks/previous-conversation.ts), which the band names; null for none. */
  previousConversation: LogConversation | null
  requirements: RequirementProblem[]
  /** The status the status bar filters the mine view to, null for all; cleared at each session start, a hot reload's too. */
  filter: BarStatus | null
  /** Where the tasks view is (hooks/nav.ts): the list, a task's page, a search with its query, the Done page with its week or a file's page, and the way back. */
  nav: Nav
  pages: PageDetails
  filePages: FilePages
  /** The Find field's round and the text it holds as drawn (hooks/find-field.ts). */
  findField: FindField
  /** The focus ring's landings in the pane (hooks/find-field.ts): the line under the Find field reads them. */
  ring: RingLandings
  /** Whether the banner (hooks/banner.ts) in the band above the prompt shows its task's card; a press on it opens and closes it. */
  banner: boolean
  /** Whether the band's previous conversation (hooks/banner.ts previousBlock) shows its whole titles and facts; a press on its title opens and closes it. */
  previousOpen: boolean
  /** What the Tasks view shows in a project teamrig is not set up for (hooks/setup.ts), null once a register is found. */
  setup: SetupView | null
  /** Where the docked body's window is to stand: the last step that moved it (hooks/body-scroll.ts). */
  bodyScroll: BodyScroll
  /** The team tree the Teams tab shows (hooks/team-source.ts), as last read. */
  teamTree: TeamView
  /** The Teams tab's nodes the person opened or closed against their default (hooks/team.ts teamRows), by key. */
  teamToggled: readonly string[]
  /** The team's meetings the Meetings view shows (hooks/meetings.ts), as last read. */
  meetings: MeetingsView
  /** The Meetings view's meetings whose cards are open (hooks/meetings-rows.ts meetingKey), by key. */
  meetingsOpen: readonly string[]
  /** What the last run press on a meeting answered; null before one, and after a session start or a switch to the view. */
  meetingAnswer: MeetingAnswer | null
  /** The second line a meeting's card shows (Move, Postpone, Drop or End asked); null when none. */
  meetingAsked: MeetingAsked | null
  /** What the last session act pressed on the Teams tab answered; null before one, and after a session start or a switch to the tab. */
  sessionAnswer: SessionAnswer | null
  /** Where the owner's Note or Next on a task card stands (hooks/owner-acts.ts); null before one, after a cancel and after a session start. */
  ownerAct: OwnerAct | null
  /** The Stats tab's numbers (hooks/stats-source.ts), as last folded. */
  stats: StatsView
  /** What the Stats tab folds: the tree, a team or a session (its scope row's presses pick it). */
  statsScope: StatsChoice
  /** The days the Stats tab folds (its range row's presses pick them). */
  statsRange: StatsRange
  /** The Health count or area cell whose tasks the Stats tab lists in place of its numbers (a press picks it, back clears it); null for the numbers. */
  statsList: StatsListPick | null
  /** The Teams tab row whose [Stats] opened the Stats tab, back's landing; null when the tab shows from its switch. */
  statsFrom: string | null
  /** The Stats tab's sections the person opened or closed against their default (hooks/stats-rows.ts isSectionOpen), by key. */
  statsToggled: readonly string[]
  /** The Done page's days, groups and `n more` rows the person flipped against their default (hooks/done-rows.ts), by key. */
  doneToggled: readonly string[]
  /** The replies owed the Replies tab shows (hooks/replies-source.ts), as last read. */
  replies: RepliesView
  /** Whose replies the Replies tab lists, as its scope row's press picked; null until one does (hooks/replies-source.ts scopeOf). */
  repliesScope: RepliesScope | null
  /** The decisions and calls the Overview tab shows (hooks/overview-source.ts), as last read. */
  overview: OverviewView
  /** The window the Overview tab lists calls in (hooks/overview-window.ts), as its window row's press picked. */
  overviewWindow: OverviewWindow
  /** The Overview tab's folds the person opened against their default (hooks/overview-rows.ts): its approvals row, by key. */
  overviewToggled: readonly string[]
}

declare module 'claude-code' {
  interface PluginState {
    // The pane's state as the engine keeps it. Each key is written out, never mapped over PaneState: Claude Code reads
    // the names off this text, and a mapped type names none. The `Shaped` ones are kept under a shape tag
    // (hooks/register.tsx SNAPSHOT_SHAPE and the other `_SHAPE` tags), so a reload never draws a value an older pane wrote.
    'teamrig-pane': {
      snapshot: Shaped<PaneState['snapshot']>
      mode: PaneState['mode']
      expanded: Shaped<PaneState['expanded']>
      tasksFolded: PaneState['tasksFolded']
      size: PaneState['size']
      view: PaneState['view']
      changes: Shaped<PaneState['changes']>
      known: Shaped<PaneState['known']>
      diffs: Shaped<PaneState['diffs']>
      copies: Shaped<PaneState['copies']>
      logList: Shaped<PaneState['logList']>
      logPage: Shaped<PaneState['logPage']>
      previousConversation: Shaped<PaneState['previousConversation']>
      requirements: PaneState['requirements']
      filter: PaneState['filter']
      nav: Shaped<PaneState['nav']>
      pages: Shaped<PaneState['pages']>
      filePages: Shaped<PaneState['filePages']>
      findField: PaneState['findField']
      ring: Shaped<PaneState['ring']>
      banner: PaneState['banner']
      previousOpen: PaneState['previousOpen']
      setup: Shaped<PaneState['setup']>
      bodyScroll: Shaped<PaneState['bodyScroll']>
      teamTree: Shaped<PaneState['teamTree']>
      teamToggled: PaneState['teamToggled']
      meetings: Shaped<PaneState['meetings']>
      meetingsOpen: PaneState['meetingsOpen']
      meetingAnswer: PaneState['meetingAnswer']
      meetingAsked: PaneState['meetingAsked']
      sessionAnswer: PaneState['sessionAnswer']
      ownerAct: PaneState['ownerAct']
      stats: Shaped<PaneState['stats']>
      statsScope: PaneState['statsScope']
      statsRange: PaneState['statsRange']
      statsList: PaneState['statsList']
      statsFrom: PaneState['statsFrom']
      statsToggled: PaneState['statsToggled']
      doneToggled: PaneState['doneToggled']
      replies: Shaped<PaneState['replies']>
      repliesScope: PaneState['repliesScope']
      overview: Shaped<PaneState['overview']>
      overviewWindow: PaneState['overviewWindow']
      overviewToggled: PaneState['overviewToggled']
    }
  }
}
