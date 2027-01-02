# teamrig-ui

**Your tasks, beside the conversation.**

A Claude Code plugin that docks your session's tasks on the right of the conversation, and flips to
the files you changed with one press. Part of [teamrig](https://github.com/GeneralA6/teamrig).

![Claude Code with teamrig-ui docked beside the conversation: the session's tasks under Working on, Up next, Waiting, Asked of others and Done today, each with a dim line saying why it stands there, then one press on Changes lists the files changed in its repo.](docs/images/hero.svg)

> **Pre-release.** The pane is built on Claude Code's function hooks, an early-access plugin surface
> that may change between releases. Nothing is stable yet and there is no release.

## Get started

```sh
claude plugin marketplace add teamrig/ui
claude plugin install teamrig-ui@teamrig-pane
```

Then run `/teamrig-ui` in a session. In the fullscreen layout the pane docks on the right from 110
columns and opens by itself from 144; anywhere else it sits above the prompt.

### Moving from teamrig-pane

The pane was called teamrig-pane. An install under that name keeps working and keeps updating; to move to the new
name, refresh the marketplace, then swap the plugin:

```sh
claude plugin marketplace update teamrig-pane
claude plugin uninstall teamrig-pane@teamrig-pane
claude plugin install teamrig-ui@teamrig-pane
```

If both are installed, teamrig-pane stands down at each session start and says how to uninstall it, so one pane docks.

### Requirements

Claude Code 2.1.295 or later in its fullscreen layout (`"tui": "fullscreen"` in its settings), and teamrig.
It checks the rest itself: if something is missing, such as git, a newer Claude Code, room to dock or a team,
the pane says so and how to fix it.

## Update

The marketplace installs the pane from this repo's `release` branch, which moves only when a release is cut, so
commits on `main` that are not released yet never reach you. Claude Code moves an install only when the version in
the plugin's `plugin.json` rises, and every release raises it. To take the newest one:

```sh
claude plugin marketplace update teamrig-pane
claude plugin update teamrig-ui@teamrig-pane
```

Then run `/reload-plugins` in each open session, or restart it. Claude Code does not check this marketplace for
updates by itself unless you turn on its auto-update in `/plugin`, under Marketplaces.

## Why it's different

![Six cards. Your tasks, always in view: docked beside the conversation, in plan order. The whole team at a glance: every owner's tasks with how many are active or waiting. What needs you stands out: waiting, overdue, new and not picked up are marked. Details on a click. Changes, one press away. Fast, and costs no tokens: it reads files, never the model.](docs/images/features.svg)

It is part of Claude Code's own screen, not another window: nothing to switch to, nothing else to keep running.
Docked, its title and controls stay put while the list scrolls under them, a scroll bar at its side.

## What it shows

- **Overview:** what the owner decided and what the leaders called since the last daily meeting, or over 24 h or 7 d:
  the cards waiting on the owner, the owner's decisions, then the leaders' calls, those on what the owner set first,
  each with who, when, the task, what changed from → to, why (`why: none given` when the call gave none) and what the
  task is now; the leaders' approvals fold to one row a press opens.
- **Tasks:** a bar of how your work stands (done today, verifying, working, waiting, not
  started; a click shows one status alone), then your tasks under Verifying, Working on, Up next,
  Waiting, Asked of others and Done today, each with a dim line saying why it stands there (what a waiting one
  waits for, what an open one comes after, which other session's task needs it, whose a task you asked for is).
  `/teamrig-ui all` shows every owner's tasks, your own first, and `/teamrig-ui <session>`
  shows another session's, named by its id or its name.
- **Details:** click a task, or press Enter on it, to open its card in place of its dim line: its
  description, status, note and proof, its priority, due date and week, the tasks it comes after and
  those of other sessions that need it, its
  goals, who asked, when it was added and by whom, where its ask is written, its evidence and its links. `c` closes every card. A click on a task
  id in a card opens that task's page, and a click on a file it references opens the file at the line it names, with
  back and forward (`b`, `f`) and a trail of where you went. In the dock a card ends in `[Note]`, which sends what you
  type to the task's session through `teamrig owner note`, and `[Next]`, which shows what `teamrig owner next` would
  do and, once confirmed, puts the task atop its session's list.
- **Find:** in the Tasks view the dock shows a Find field under its Overview, Tasks, Changes, Conversations, Inbox, Teams, Meetings, Stats, Replies and Queue switch (`s` or a click puts the cursor in it) that lists, as you type, the
  tasks the pane holds whose id, title, owner, goals, note, evidence or ref match your words, the matches underlined; Enter opens the top one's page.
  On the Inbox view the same field finds lines by sender or words, over the Conversations list conversations by their
  tasks, how they opened or their session, on the Changes view changed files by path, repo or branch, and on the Teams
  tab sessions by id, name, roles or hire scope.
  A line under it says where your keys go: into the search, to the pane's keys, or to Claude's prompt.
- **Done:** `h` lists the tasks finished this week, day by day in groups that fold; `p` and `l` step a week back
  and forward over the last 8 days the pane holds, and `teamrig list --status done,dropped` lists older ones.
- **Changes:** the files changed in each git repo the session works in, each with its lines added and removed;
  a click on a file opens its diff under it, `+` lines green and `-` lines red.
- **Conversations:** each conversation of the team's sessions in the last 24 h, from the turn log teamrig writes, so a `/clear`
  or a compaction never takes away what a tab showed: the newest first, each titled by the task its session worked
  while it ran (else by how it opened) over its session, its times and its count of lines; a press opens one, its
  lines oldest first, kept current as it writes, each split by who spoke (owner,
  Claude, another session, a subagent, the harness's dim notices) with its markdown drawn, and `b` goes back to the
  list.
- **Inbox:** the session's own inbox lines of the last 24 hours and every unread one, the newest first, each with
  its sender and time and the unread ones marked `●`; the switch's button counts them, `Inbox (2)`. Reading them
  there marks nothing read: `teamrig inbox read` does.
- **Teams:** the tree of teams the session's team is in, read from teamrig's team folders: each team's counts of
  active and retired sessions, its lead over the sessions each leader leads, the retired ones in a group of their own
  and the child teams under their parent; each session's row gives its name, how many sessions it leads
  (`(2)`), its roles, each in a colour of its own, and how many of its cards wait on the owner, with a `[Meet]` press
  that has teamrig ask it to bring them now, and a `[Wake]` press that wakes it by hand; the pane's own row starts with a green triangle pointing right; the switch's button counts the
  cards, `Teams (2)`. A press on a row closes or opens what lies under it; a session's card adds its hire or retire and
  how many of its tasks are done and verifying. `[Stats]` on a team's or session's row opens the Stats tab on it, and
  back returns to that row.
- **Meetings:** the meetings booked for the session's team, by time: each one's time, length, who meets and what it
  settles, the next one marked and a missed one red. A press opens its card (what it is about, who joins, its tasks
  with their status, its brief) and its presses: a scheduled one's `[Start meeting]`, `[Move]` and `[Drop]`, a started
  one's `[End]` and `[Postpone]`, which run `teamrig meeting` for you, a second line asking first where a stray press
  would cost.
- **Stats:** the tree's registers folded as `teamrig stats` folds them, for the whole tree, a team or a session over 7,
  30, 90 or 180 days, a year or all: Health tiles in green, amber and red, then the flow of work (opened, closed, net, the active
  tasks by day, a burn-up and the cumulative flow), then Bottlenecks, New work, Speed, Delays, Waits, Bugs and People, each a
  section a press folds or opens, its header the numbers at a glance.
- **Replies:** the replies the team owes on its trackers (security reports, bugs, pull requests, comments, feature
  asks), first due first, the session's own or the team's: each one's kind, a link to its thread, its title, its author,
  who answers it, and when it is due, red once passed.
- **Queue:** the host's builds, tests and merges, running, waiting in line and finished, each a press to its card: its
  times, a merge's pull request and checks, and the last lines of its log.
  Press the switch, or `z`, `t`, `d`, `g`, `u`, `e`, `j`, `r`, `x` and `9` while the pane holds the keyboard.

## How it reads teamrig

- **The same reader.** teamrig's own read modules are copied into the plugin at a pinned commit, and
  a golden test holds the pane's rows to what `teamrig list` prints.
- **Told, not polled.** The task list follows `teamrig events` (teamrig 0.504.0 or later) and reads the
  register again only when the stream marks a document it draws, at most once every 5 s; with no stream it
  reads every 10 s. One tab per team follows it as `teamrig events --publish`, which writes the team's documents
  for every other tab to read as files, so more tabs cost no more reads. Other views stat their files every 3 s and re-read a file only when its size or time
  moved, plus a tick every 60 s. Its other CLI runs, through the teamrig plugin installed in Claude Code, are the Meetings view
  (`teamrig meeting list` every 60 s while it shows, `teamrig meeting start`, `move`, `drop`, `end` or `postpone` on a press) and the Teams tab's `[Meet]`
  and `[Wake]` (`teamrig meet` and `teamrig owner wake` on a press). No model calls, so no tokens.
- **Your team's register.** The team comes from `$TEAMRIG_TEAM` or the nearest `.teamrig.json`; a project
  with none shows how to set it up. See [Where the register is](plugins/teamrig-ui/README.md#where-the-register-is).

Using an AI assistant? Point it at [llms.txt](llms.txt): the pane explained for language models, with a link
to teamrig's guide.

[Plugin README](plugins/teamrig-ui/README.md) (every view, key and limit) ·
[Contributing](CONTRIBUTING.md) · [teamrig](https://github.com/GeneralA6/teamrig)

## Licence

[Apache License 2.0](LICENSE). Every copy keeps the [NOTICE](NOTICE) file, and a changed copy you share takes a name of
its own ([the name policy](TRADEMARKS.md)).
