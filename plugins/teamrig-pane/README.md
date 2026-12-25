# teamrig-ui

Install it from a session. It needs Claude Code 2.1.295 or later, the oldest it is tested on, and says so on
an older one:

    /plugin install teamrig-ui --marketplace teamrig/ui

Docks the session's tasks from teamrig's task register (its tasks folder: `events.jsonl`, with the
`inbox-marks.jsonl` that `teamrig inbox read` writes, the `goals.jsonl` that ranks the plan and the `usage/tasks.week.json` that sizes
its tasks; see Where the register is, below) on the right of
Claude Code's fullscreen UI. It reads files only (the Meetings view and the Teams tab's `[Meet]` and `[Wake]` aside, which run teamrig's CLI): the task
list reads the register again when `teamrig events` (teamrig 0.504.0 or later) marks a document it draws, at
most once every 5 s, else every 10 s. One tab per team runs that follower as `teamrig events --publish`, which
writes the team's documents to its state folder, and every other tab reads those files instead of starting a read
of its own (a teamrig older than `--publish` is followed per tab, as before). The dedicated UI (`teamrig ui`) follows
the stream the same way, starting no follower of its own while a tab's publisher is live; other views stat their files every 3 s and re-read one only when its size
or mtime moved; and a 60 s tick moves the due/age labels on. No model calls, so no tokens. Every time is on the team's clock and zone-marked
(`14:20 IDT`), as teamrig prints it: the team config's `timeZone`, else the machine's zone (the
session's `TZ`, else the system's). A switch over the list flips it to the session's git changes, or
to each team session's prompts and replies, or to its own inbox lines, or to the team's tree, or to the team's
meetings, or to the tree's flow of work, or to the owner's decisions and the leaders' calls, or to the host's queue of builds, tests and merges (Overview, Tasks, Changes, Conversations, Inbox, Teams, Meetings, Stats, Replies and Queue, below). Docked, its first line
names the session as its tab title does (`[acme] pane`: the team, then the name without the team's prefix), so
panes open in several tabs tell apart at a glance. That line and the controls under it stay put, and the body
scrolls under them in a window of the pane's own: the mouse wheel moves it 3 rows a tick, PgUp and PgDn a
window, and Tab or an arrow onto a row out of sight moves it the least that shows the row. A one-column scroll
bar at its right shows where it stands while the body holds more than the window shows. A dock too narrow for
its buttons, whose header would take over half its rows, scrolls as one.

- **mine**: the session's area, under its status bar (Status bar, below) and a header counting its
  active tasks (`3 active`; a pin names the area first, `web (pinned) · 3 active`; the switch's Inbox
  button counts the unread inbox lines). Its tasks follow in sections, each in teamrig's plan order (the pinned
  task, then band, then score, the highest first, then a started task, then the date it works to with undated
  last: its own due, or an earlier one of an active task that needs it) under a bold heading with its count, an
  empty one left out:
  `Verifying` (the nearest to done, so closing them comes first), `Working on`, `Up next`, `Waiting`
  (its own waiting tasks, then the first 8 it asked of other sessions, each saying `on <owner>`) and
  `Done today` (its tasks done or dropped on the team's day, the newest 6). A heading's count is the
  status bar's count for its section, the tasks past a cap included; under a capped section a dim line
  says how many more and the key that lists them all (`i`, `o`). A parked task (teamrig's park rule) is left
  out, as `teamrig list` leaves it out; a search still finds it. Both come from teamrig's plan, which
  reads the tasks the team tree's other registers hold: a task after another team's open task waits behind those
  that can move, and one another team's active task needs is never parked.
- **all**: every owner's active tasks, each owner's heading with its counts, a count with none left
  out (`api · 4 active · 1 waiting · 1 verifying`), and the verifying tasks first in
  each group.

A press on a heading in either (a click, Enter or Space) folds its tasks away under `▸ Done today (8)`;
a second shows them again.

A task is two lines: its status mark, bold id and title (cut at two lines, whole while its card is open), then a dim meta line under
the title. The mark is its status as `teamrig list` names it: `○` open, `◐` in progress, `◑` verifying,
`■` waiting, `✓` done, `✗` dropped. The meta line reads
`Roadmap · score 6.67 · p2 · due Sat 10-17 · in progress since 11:55 IDT`: its work class and score, as
`teamrig list` prints them (a finished task keeps its class and has no score), its priority, `pinned` on the task
a leader pinned, `bug` or `critical bug` for a bug, the date it works to (its own due, or an earlier one of an active task that needs it,
which it names: `due Wed 10-14 (from T7)`; `verify by` while verifying), since when it stands at its status
and why, whom it holds up, then what needs a look. A verifying task's change has landed and waits for what proves it works: its
note says what that is (`verifying since 09:10 IDT: tests pass on main`). A waiting task waits on a
decision, an approval, another task or a time (`teamrig set --status waiting --waits`): in red, its line
names each, a cleared one `ready`, then its note (`waiting since 14:00 IDT: decision owner, on T1 ready,
until Fri 10-16 14:00 IDT; the copy first`). An old `blocked` line reads as waiting, with only its note. A
task not started names the tasks planned before it that are still unfinished (`after T1, T2`). A task the
active task of another session needs says so, as `teamrig list` does: `needed by T7 (beta, due Thu 10-22) +1`,
the one due first, its owner and due (left out when the due already says `(from T7)`), and how many more.
Then the flags: `late 1d` (red, past its due), `new` (its owner has not touched it yet), `not picked up 2d` (red,
still untouched 24 hours after it was assigned) and `asked by lead` on a task not started that another
session asked for. A task done today is one dim line, `✓ T11  Signup API`, the time it closed at the
right edge.

The area is taken from the session's newest `teamrig inbox read --session <id>` (its mark in
`inbox-marks.jsonl` names the Claude Code session), or pinned with `/teamrig-ui <session>`. A tab
teamrig binds by its Claude Code title (`/rename web`) gets the same mark, so the pane follows it too.
A tab with none of these says `This tab is not tied to a session of team web yet. Press the one this
tab is:` over the team's sessions, each a press that pins the tab to it.

`/teamrig-ui [mine | all | auto | <session>]` opens the pane, switches the view, follows the inbox read
again (`auto`) or pins a session, named by its id or its name; a word that names no session pins nothing
and lists the team's sessions. In the pane, `m` and `a` switch views, and `o`, `v`, `w`, `i` and `n`
show one status's tasks alone (Status bar, below); on a task's page `b` and `f` go back and forward, and
in the dock the Find field (`s`) searches the tasks, `done ›` (`h`) lists the finished ones a week at a time
(below), and `k: keys` (`k`), at the end of the mode row, opens the Keys page: every key the pane answers, on one
page, back returning to where it was opened from.

In the side dock the tasks sit a blank line apart, each wrapped title and meta line starting under the
title, and a blank line and a bold heading open each section (each owner in `all`).
Lines are measured in display cells, per character as the reader sees it (`hooks/width.ts`): CJK,
fullwidth forms and emoji take two cells, an emoji sequence (a ZWJ family, a skin tone, a flag) is one
character, and a cut never lands inside one, so no line runs past the pane's edge. However narrow the
dock is resized, its lines wrap to its own width, a wrapped line's indent cut to half the line.

A task's card shows what the register records for it, in the words a task tracker uses. Click a
task, or focus the pane and press Enter on it, to open its card: its title shows whole and the card
takes its meta line's place; again closes it, and `c` closes every card. A done-today row opens the
same card. Each row of the card hangs on a dim `│` guide, a dim label, then its value, wrapped under
the value column, and shows only when it has a value:

- **Description:** what the task is and why, as written with it (`teamrig add --description`, or the
  body of the GitHub issue it came from); a task written before teamrig kept one shows the ask quoted as
  plain text from where its ref points (`file:N`, `N-M` up to 3 lines, or `N,M`); one whose description
  the register's snapshot left out to stay small (set more than two days ago) says
  `description cut (N characters): teamrig show T<id> prints it`;
- **Status:** `not started`, `in progress`, `waiting`, `verifying`, `done` or `dropped`, since when,
  and who set it when that was the task's newest change, then why a waiting task waits, in red;
- **Note:** its newest status note;
- **Proof:** what proves a verifying task, in green;
- **Owner:** the session that owns it, on every card;
- **Lead:** the lead its owner answers to, from the team's config: the sub-lead that lists it, else the
  lead (for the lead's own tasks too); none when the pane read no team config;
- **Priority:** its number;
- **Class:** its work class: `Roadmap`, `Maintenance` or `Improvements`;
- **Score:** its score in plan order; none on a finished task;
- **Type:** `bug` or `critical bug`; none for a task;
- **Due:** the date it works to, `late 2d` in red once past it, a date taken from a task that needs it
  naming that task (`Wed 10-14 (from T7)`); **Verify by** while it is verifying;
- **Planned:** the week plan it is in, against the team's week: `this week`, `next week`,
  `week of Mon 10-26`, or `not in a week plan`;
- **After:** the tasks planned before it, each with its status (`T5 (done)`);
- **Needed by:** each active task of another owner that needs it, with its owner and due
  (`T7 (beta, due Thu 10-22)`), the one due first;
- **Goal:** the roadmap item of each of its goals (`--goals G10.1g`, `S4`), else the bare id;
- **Origin:** who asked, then who wrote it and when (`Asked by owner, added by lead Tue 10-13`;
  `Asked and added by lead 13:00 IDT` when one session did both; the tracker and the item it came from,
  `GitHub acme/app#12, added by ...`, for a task a tracker brought in);
- **Reference:** where its ask is written: each file by its folder and name (`inbox/po.md`), a click
  away from its page (below), other words as written;
- **Evidence:** its evidence;
- **Links:** up to 5 addresses, each a link: the page of the tracker item its ref names, as teamrig
  serves it (a whole `https://` address only), then each web address written in its description, its ref,
  its newest note, its proof and its evidence, once each. A link never splits; one wider than its line is shortened with
  `…` and still opens its whole address. Each task id the pane holds is underlined and opens that
  task's page (below); one inside a web address stays part of it.

The card has no row for a parent, sub-tasks or history: the register keeps none of them for a task.

In the side dock, with a team, a card ends in the owner's acts, run through the teamrig CLI as Meetings runs it:
`[Note]` opens an empty field, and Enter or `[Send]` runs `teamrig owner note <task> --text "..."`, which keeps the
Note in the task's history and sends it to the task's session; `[Next]`, on a task not in progress yet, shows what
`teamrig owner next <task> --preview` says it would do, and `[Confirm]` runs `teamrig owner next <task>`, which puts
the task atop its session's list. `[Cancel]` closes the field or the confirm; Esc only hands the keys back to the
prompt. While the field is open the list holds still, so the cursor stays in it. teamrig's answer shows over the
presses, green when done, red with why when refused. A task done or dropped has none, nor does a card above the
prompt.

A click on a task id in a card (in its `After` or `Needed by` row, or written in a note) opens that task's page: its
title whole and its card, the body to itself. Over it, `‹ back` and `forward ›` (`b`, `f`; dim words when
there is nowhere to go) step through the places you went, as a browser does, and a trail under them names
the last 4 (`Tasks › T50 › T58`): the one shown bold, those ahead of it dim, the rest a click away, `…` where
places were left out. The pane keeps 20 places, the oldest dropped first, and a click from an older place
drops those ahead of it. A page opens at its top and has no status bar; back to the list brings the card
you left to the middle of the dock, and the list keeps back and forward while a page lies ahead of it.
`Tasks` (`t`), `mine` and `all` show the list alone. A task that closed over 8 days ago says so on
its page. Above the prompt ids are plain words and no page shows.

A click on a file in a card's `Reference` row opens that file's page, a place among the others: its folder and
name, where it was read, then its text as plain lines, read whole as the page opens (tabs as two spaces, a wrapped
line under its own indent). A ref that names a line (`board.md:6`) opens the page at that line, drawn bold. The pane
looks for the file where it looks for the lines a card quotes: an inbox in the inbox folder, `~/` under the home
folder, a relative path in the session's folder and each folder above it, then in the team's folder. A file it does
not find lists each path it looked at; one over 256 KiB, or not text, says why it is not shown.

In the Tasks view, the Inbox view, the Changes view, over the Conversations list and on the Teams tab (see Changes, Conversations,
Inbox and Teams, below), the dock shows a Find field under its switch (the Meetings view, a few rows, the Stats
tab, numbers, and the Replies and Queue tabs show none); `s` or a click
puts the cursor in it, and
it never takes the keys by itself, so the pane's other keys keep working. Each word typed must match, case
aside, a task's id (`T52` or `52`) or the start of a word in its title, owner, who asked, goals, week, note,
evidence or ref (one that starts with a mark, `.md`, matches anywhere), and the body lists the matches as
you type, the matched words underlined: an active task as its title and a dim line of whose it is and the
fields matched, a finished one on one dim line with when it closed. It searches what the pane holds, every
area's active tasks and those finished in the last 8 days, never older ones: the active ones in plan order, then
the finished ones newest first, at most 30, under a dim line counting them. A click on a result opens
its page, and back returns to the results; the trail names the search by its words. Enter with one match
opens its page and moves the cursor onto the page's `‹ back`, so `b`, `f` and `s` work there; with more, it
moves the cursor onto the first result, where Enter opens it and ↑↓ move on. Emptying the field or `clear`
(shown while searching) closes the search, the cursor staying in the field. Esc only hands the keys back.
A line under the field says where the keys go: `Typing searches` (bold) while they type into it,
`On a result` while the cursor is on one, `Keys on the pane` while the pane's keys answer (`s` moves them into
the field), and `Keys go to Claude` while Claude's prompt has them (a click on the field gives them back, the
query kept). A Claude dialog, such as a permission prompt, takes the keys, clicks and wheel scroll from the pane
until it is answered: that is Claude Code's rule, not the pane's.

`done ›` (`h`, in the dock's mode row after `mine` and `all` and a dim `·`, its `›` saying a press opens a page)
opens the Done page on this week, the team's planning week (starting on the plan's weekday, Monday with no plan, at
00:00 on the team's clock): the view's tasks closed done or dropped, each day a heading that folds, newest first and
open, a closed day counting what it holds. Under an open day each group (`Owner asked`, a goal, `Urgent p1`, `This
week's plan`, `Other work`, `Dropped`) folds too, the last two closed at first; a group shows four tasks, each on one
dim line with when it closed (in `all`, its owner too), then `▸ n more`, which opens the rest in place. Its
head names whose tasks and how many were done and dropped. `‹ prev` (`p`) and `next ›` (`l`) step a
week back and forward in place, so back returns to where the page was opened from; a click on a task
opens its page, and back returns to the week. The pane holds the tasks finished in the last 8 days, so
the steps reach back to the week those days start in, and that week ends with a dim line naming
`teamrig list --status done,dropped` for older ones.

Boards, agendas and docs are rewritten and their line numbers drift, so a line is quoted only while
something still ties it to the task: an inbox line by its date (inboxes are append-only; one dated
more than a day after the task was created is dropped), and any other line when it is a roadmap item
of one of the task's goals, sits inside one, or names the task's id. A goal's own item is found by
its id in the goals document (`TEAMRIG_PANE_GOALS_DOC`, a path from the workspace root; unset, no goal items are quoted), so it never drifts. A task with no description, no goals
and refs that point at boards may quote nothing: its card then has no Description row, only its Reference.

The pane docks on the right only in the fullscreen layout (`"tui": "fullscreen"`) with the terminal at
least 110 columns wide; anywhere else it sits above the prompt, and `/teamrig-ui` says which condition
failed. A session opens it by itself from 144 columns; `/teamrig-ui` opens it at any width.

Above the prompt it shows at most 6 one-line rows, the last saying how many it left out: that area
is redrawn on every keystroke, so a full list there slows typing. The status bar takes only the rows
past the 4 the list keeps, its own lines first to last, so it never pushes the tasks out. The side
dock shows the whole list.

## Status bar

Over the mine view's tasks, a row as wide as the pane shares its cells among the tasks of its sections,
a status for each, in this order: done today (green `█`), verifying (green `▓`), working, that is in
progress (amber `█`), waiting (red `█`: its own waiting tasks and those it asked of other sessions) and
not started, that is open (dim `░`). Today is the team's day, the one the due labels are in: a task done
or dropped today is done today, one closed on an earlier day is left out. Each count is the one its
section's heading names. The cells are
shared by largest remainder, and a status with any task gets at least one. Under the row a dim line
counts them, each behind its key and the glyph its section's rows wear, in their color
(`o: ✓ 1 done today · v: ◑ 1 verifying · w: ◐ 2 working`), so the counts are the glyphs' legend, skipping a
status with none; where the counts, keys included, are wider than the pane they wrap onto more lines.
An area with none of these tasks draws no bar, and the all view has none.

A press on a status's cells or its count, or its key while the pane holds the keyboard (`o` done
today, `v` verifying, `w` working, `i` waiting, `n` not started), shows only that status's tasks
under the header, every one its count names: done today newest first, the others in plan order (the
waiting ones the area's own first), every other section hidden. Its
cells and count turn bold, and a dim line under the counts reads `showing verifying only, click again
for all`. The same press again shows every task; one on another status switches to it. A shown status
that empties keeps its count at 0 (`0 waiting`), so a press still clears it, and the list says so
(`Nothing waiting.`). The filter is the pane's own state: it holds while you switch to all (which it
does not filter) or to Changes or Conversations, and is never kept across a reload; a new session, or a reload, shows
every task again.

## The banner

The band above the prompt leads with the session's name, then the task the session works on, after a dim label
named as the list's sections are: its area's task in progress that took its status last
(`acme-po · working on · ◐ T595  Current-task banner outside the pane`), else its first open task in plan order
(`acme-po · up next · ○ T595  ...`), else a dim `nothing in progress or open`. It follows the register as the list does, cut at one
line, whether the pane is open, minimized or never drawn; a session with no area gets no band from the pane. A
click on it opens the task's description, status, note, proof, priority and due under its title; a second
click closes it. The `open in pane` button at the band's right end opens the pane, minimized or never opened too, at the
task's page; back from there shows the list at the task's row, so a status filter or a folded heading that would hide
that row gives way. The band is the engine's, directly above the
prompt input, in the terminal and the desktop app: the one place outside a pane where a plugin draws a part a click reaches, as no plugin gets a row atop the
terminal. A survey takes the band while it is up, its `[-]` (or `ctrl+x ctrl+a`) folds it, and a card taller
than the band scrolls in it. Neither press has a key of its own: a band's key would answer that key typed in an
empty prompt.

Over the banner, a dim round frame of its own holds the area's previous conversation, so after a `/clear` the band
says what came before. Its first row is a dim `previous conversation` label with two buttons: `open in pane` opens
the pane at that conversation's page, and `all conversations` at the Conversations list. Under it, its title as the
Conversations list draws it (the tasks its session worked, else how it opened), cut at one line at the frame's
whole width. A click on its title opens it: each task its session worked on a row of its own with its whole title,
then when it ran and its count of lines, then how it opened when its tasks title it; a second click closes it. The
label has a row of its own because Claude Code lets a plugin draw no text on a frame's edge. The previous conversation is the newest one of the session's area, in the
hours teamrig keeps its turn log, that is not the one running now; it is read again when the session's conversation
changes (a `/clear`), from the turn-log files only. With none to name, no turn log or a session with no area, the
band is the banner alone.

On top of the band, a step teamrig needs its person to take once, such as moving a config to a new format, after an
update: a dim `step to take` label, the step's title, a dim line of why, then what it changes, a line each, and a dim
count of the steps after it. Only the first pending step shows, the one to take now. Its `type it in` button types
the command teamrig serves for the step, teamrig's own `steps run` with `--yes`, into your own prompt box as a draft
and sends nothing; your Enter, under the lines of what it changes, takes the step. A toast says whether the box took
it, or what to type in its place. The notice shows in a session with no area too, and never with a teamrig older than interface 1.9, which
serves no `steps` document.

## Minimizing, not closing

The close mark (`✕`, or `ctrl+x x`) minimizes the pane to a one-row strip instead of closing it, so a
stray click never loses it. The close is refused (a `ui.close` veto), so the pane also keeps its place
among the panes the person opened: a later open needs 110 columns, not the 144 an unasked open needs.
The strip is the view switch (below), its Inbox button counting the unread lines, then a dim `· minimized, press a view` (on a row of
its own, with no `·`, in a dock too narrow for both). To open it
in full again, click any of its buttons, which opens the pane on that view, press `t`, `d`, `g`, `u`, `e` or `j` while the
pane holds the keyboard
(`ctrl+x tab` or a click on it), or run `/teamrig-ui`. The size is kept in `$.store` (`paneSize`, one
for the plugin), so the next session, after a restart or a hot reload too, opens as the last one was
left. The plugin's own close and an unload still close it.

A mod can't bind a key that works from anywhere. For one, add `"ctrl+x t": "command:teamrig-ui"` to
`~/.claude/keybindings.json` (the context it belongs under is unverified).

What the host draws and the mod can't change:

- the `✕` is on every pane and can't be hidden: only what it does is the mod's;
- docked, a minimized pane keeps the dock width the person gave it (the host has no collapsed dock, its
  floor is 24 columns and the person's width beats the mod's request), so minimizing frees no
  transcript width; above the prompt the frame fits its one row.


## Where the register is

By default the pane reads the register where teamrig keeps it for the session's team:
`<kit home>/teams/<team>/state` (the kit home is `$TEAMRIG_HOME`, else `~/.teamrig`; the team is
`$TEAMRIG_TEAM`, else the nearest `.teamrig.json` up from the session's folder), with its inbox in
`state/inbox`. A team config's `paths.state` and `paths.inbox` move them, as they do for teamrig.

In a project teamrig is not set up for (no team), the pane shows how to set it up
and nothing else, with no view buttons, Find row or mine/all/done until it finds a team (the minimized
strip keeps its buttons, and a press opens the setup): one step, set up a team (ask Claude, or run
`/teamrig:team-setup`, which makes the team and ties the project to it), opening with installing teamrig
while teamrig serves no team to join (`teamrig read config`, asked once a minute), which is also when it is
not installed. Joining a team already made (write `{"team": "<id>"}` to the
project's `.teamrig.json`) still works; the pane no longer lists it. The
pane looks again every 3 s and lists the tasks once it finds a team, with no restart; a problem a look
finds, such as a pointer with no team in it, is a `WARN` line over the step.

The register is always the team's: a team config is the one setup, and the folders can no longer be
named apart from it (`TEAMRIG_PANE_TASKS_DIR`, `TEAMRIG_PANE_INBOX_DIR` and the settings `tasksDir` and
`inboxDir` are gone; a settings file still holding one is a `WARN` naming the key). To keep a register
somewhere else, set the team config's `paths.state` and `paths.inbox`. One setting is the pane's own; its
variable wins over the settings file:

| Variable | Setting | What it holds |
| --- | --- | --- |
| `TEAMRIG_PANE_GOALS_DOC` | `goalsDoc` | the goals document, a path from the workspace root (unset: no goal items are quoted) |

The settings file is `<kit home>/pane.json`, or the file `TEAMRIG_PANE_SETTINGS` names, a JSON object
of that setting:

    { "goalsDoc": "docs/GOALS.md" }

The variables are read from the environment Claude Code runs in (its settings' `env` block works
too), all of it once when the session starts. When the settings file, the pointer file or the team
config cannot be used, or the session has no folder or no home folder to find a team from, the pane
draws one `WARN` line saying what to set or what is wrong.

## Overview, Tasks, Changes, Conversations, Inbox, Teams, Meetings, Stats, Replies and Queue

The switch, `[Overview] [Tasks] [Changes 3] [Conversations] [Inbox (2)] [Teams] [Meetings] [Stats] [Replies] [Queue]`, shows in every state: open, in a dock however narrow (its
buttons wrap under each other rather than clip) under the title line, above the prompt, and as the
minimized strip. While
the pane holds the keyboard, `z` presses Overview, `t` Tasks, `d` Changes, `g` Conversations, `u` Inbox, `e` Teams, `j` Meetings, `r` Stats, `x` Replies and `9` Queue
(`c` already closes the cards, `i` shows the waiting tasks alone, `m` and `w` the session's own and its working ones,
`n` the not-started ones, and `ctrl+x x` minimizes the pane).

Changes lists the files changed in the git repos the session works in: the repo of the session's folder,
and the repo of each file the session or one of its agents writes (Edit, Write, NotebookEdit; a file a
shell command changes adds no repo). Until one is found it says why: `No git repo yet: the session folder
is in none, and no file the session or its agents edited (Edit, Write) is in one.` A worktree is its own repo
(`git rev-parse --show-toplevel`, asked once a folder), and leaves the list once its folder is removed:
git never runs in a folder that is gone. Each repo gets a ruled header (`mods-pane-v2 · branch pane-v2 ·
3 files`, `1 file`, or `clean`; `no branch` while detached; the branch is left out when the folder bears its
name, as a worktree's often does), then its files, the first repo with a diff to open led by a dim
`click a file for its diff` (the files written outside git, when no repo has one). Each file's row says what git's two-letter code means, in a column of its own so
the paths line up: `changed`, `added`, `deleted`, `renamed` or `copied`, green when the change is staged and
yellow when it is in the work tree alone, `new` dim for a file not in git yet, `conflict` red for one a merge
left in conflict. Then the path from the repo root, its lines (`+12` added in green, `-3` removed in red;
`+0 -0` or `binary` dim; an untracked folder sums its files), a rename's source (`← old.ts`), and dim, where
the change is: `(staged)`, `(staged, changed since)` when the work tree changed it again, or `(not in git
yet)`. A row too long for the dock goes on under its path. The first 200 files a repo are listed and the
rest counted; a repo git can't read shows only its folder in the header and git's first error line under it. Files written outside any repo come last, the newest 20. When git can't be
started at all (`git --version`, run once a session), a `WARN` line above the view says so, and the view lists
nothing rather than wait on git.

A press on a file's row (a click, or Enter on it) opens its diff under it, as `/diff` shows one, and a second
press closes it: each hunk's `@@` line dim, then its lines, `+` added in green, `-` removed in red and the
lines around them plain. A tracked file's diff is `git --no-optional-locks diff HEAD -- <path>`, its staged and
unstaged edits as its row counts them (`--cached`, the staged lines, on a branch with no commit yet; a rename's
names its old path too, so it shows as one file); an untracked file's is `git diff --no-index` against nothing.
Color, external diff tools and textconv filters are off, whatever git's config says. The first 200 lines show
and the rest are counted (`… 40 more lines`); a line wraps under its text and stops at 3 screen lines, ending in
`…`, so a minified line can't fill the pane. A binary file shows git's `Binary files … differ`, a diff git
can't read a `WARN` line with git's first error line. An untracked folder opens no diff. An open diff is read
again with each read of the changes below, one git run per open file, so it follows the edits; a file that
leaves the list (committed, say) closes its diff. The open diffs stay open across a hot reload.

A file written outside any repo opens its diff the same way. git keeps no earlier version of it, so the pane keeps
one: just before the session's first Edit, Write or NotebookEdit of the file it reads the file (one not there yet as
empty, so a new file's every line shows added) and keeps that copy while the file is listed. The diff is the file as
it is now against its copy, drawn as git draws one and read again with each read of the changes, no git run. A file
over 64 KiB, or not text, shows a note in place of its lines; one the session wrote before the pane kept a copy says
`No copy from before its first write`, and one with no line changed says so. The copies stay across a hot reload.

The Find field in the dock searches the listed files: each word must match, case aside, the start of a word in a
file's path, the path it was renamed from, or its repo's folder name or branch (a file written outside any repo by its
path alone). The body counts the files it names (`2 files match`) and draws each as its row does, over its repo and
branch (`written outside git` for a file outside any repo), the matched words underlined. A press on a result opens
its diff under it, as on its row. Enter with one match opens its diff, with more moves the cursor onto the first match
that has a diff. A switch to another view closes the search.

Each repo costs one `git --no-optional-locks status --porcelain=v1 -b -z` (no index lock, so it never
blocks a commit; 10 s timeout), and while it has changed files one `git diff HEAD --numstat -z` and up
to two `git grep --untracked -c` runs for their lines (also lock-free; a count git can't give is left
out, with no warning): on the next 3 s poll after a write or a shell call (Bash, PowerShell; a burst of
edits costs one run), every 60 s for changes made from elsewhere, and at once on a switch to Changes;
each open diff of a repo's file is one more run then (one outside git reads the file). Git only, no model calls. After a hot reload the repos and files already found stay known, also after a
version that changes how the drawn changes are kept.

The number on the Changes button, `Changes 3`, counts the files the view lists, and so does the pane's tab title
(`Tasks · 3 changed`). The title is set by opening the open pane again under the same id, only when the count
moves.

What the host draws and the mod can't change:

- the tab strip, and so the title's count, shows only while more than one pane is open;
- a mod can't show or focus the built-in Diff pane (`/diff`), so Changes is the plugin's own list of
  git's changes, and its own diff of each file under it.

### Conversations

Conversations shows each session's prompts and replies of the hours teamrig keeps them, from the turn log it writes for every
session of the team (`<team state>/turn-log/<session>/<UTC hour>.jsonl`, one file an hour, kept the team config's
`turnLog.keepHours`, 24 by default), so a `/clear` or a compaction never takes away what a tab showed. It reads each
line with teamrig's own reader, and files only, only while it shows: no model calls, no tokens.

The view lists each conversation that wrote a line in those hours, the one with the newest line first. A conversation
is what one session said from a `/clear` to its next one: a `/clear` starts a new conversation, a compaction keeps it.
Each is titled by the tasks its session worked while it ran, read from the register: a task the session owns whose
status or details it changed, from the conversation's first line until its next one began, its id bold before its
title (each title cut to 48 characters when it worked several, in the order it first worked them). One that worked no
task is titled by how it opened, in two lines at most: the owner's first words plain, else Claude's first reply dim,
else `no prompt or reply`; teamrig's own wake-up prompts still read as the owner's words. With `turnLog.keepHours` past
the 2 days of events the register's snapshot keeps, the older work is read from the archive segments, each once a
compaction; one that cannot be read is named on the `WARN` line. Under the title, dim, its
session, the times of its first and last lines and how many lines it holds. Until there is one it says why: no team, a
team with no config file (teamrig writes no turn log for one), no turn log yet (teamrig writes none while the team's
`turnLog.enabled` is off), a folder it could not read, or no conversation in the window.

The Find field over the list searches its conversations: each word must match, case aside, the start of a word in a
conversation's title as the list draws it (a task's id among them) or in its session's name. The body counts the
conversations it names (`1 conversation matches`) and draws each as the list does, the matched words underlined. Enter
with one match opens its page, with more moves the cursor onto the first; back from the page returns to the results.
A page draws no field. A switch to another view closes the search.

A press on a conversation (a click, or Enter on it) opens its page under a `back` button (`b`) and the trail
`Conversations › <title>`, which says where the page is as a task's page does: its title as the list draws it, over its session and how many lines it shows, then its lines oldest first, so the newest is at the end, where
the page opens. Each prompt and
reply is split by who spoke, each part a head line over its words: `owner · 20:05 IDT` for the words typed at the tab,
`Claude · 20:06 IDT` for a reply, `message from <session>` for another session's message and `subagent report` for a
subagent's (a time of an earlier day with its day). The harness's own words in a prompt, a background command's or a
monitor's notice and a hook's reminder, are dim lines led by their time, without the tags, ids and file paths around
them. Markdown is drawn, never shown as its marks: bold, code and links, headings, bullet and numbered items wrapped
under their words, quotes and code blocks behind a dim bar, rules and tables. teamrig keeps a text's last 64,000
characters, and a cut one says `cut, its end kept`. A `/clear` is a dim rule, `── 20:07 IDT · context cleared (/clear) ──`. The page holds the newest 256 KiB of text and
says when it left older lines out; a file it could not read is named in a `Not all read` line, and the rest still
shows.

While it shows, the list or the open page is read again on each 3 s poll: the session folders are listed, and an hour's
file is read again only when its size or time moved. The Conversations button, from a page or another view, shows
the list.
Above the prompt the list shows, never a page.

### Inbox

Inbox shows the session's own inbox (`<area>.md` in the inbox folder; a pin's area when pinned): the lines posted in
the last 24 hours, read ones too, and every line past its last `teamrig inbox read` whatever its age, the newest first.
A dim line counts them (`2 unread · 1 read in the last 24 hours`); each line gives its sender, bold, and when it was
posted on the team's clock (`13:00 IDT` today, else `Mon 10-12 09:00 IDT`), over its words drawn whole, an unread
one marked `●`. A line teamrig did not stamp (`- YYYY-MM-DD HH:MM <from>: <text>`) is left out. The switch's button
counts the unread lines, `Inbox (2)`, and reads `Inbox` alone with none; an area that never ran `teamrig inbox read`
marks none unread, its count unknown. With no line to show, the view says so. Reading it marks nothing read.

The Find field searches the lines shown: each word must match, case aside, the start of a word in a line's sender or
words. The body counts the lines it names (`1 line matches`) and draws each with the matched words underlined. A line
has nothing to open, so Enter leaves the results as they are. A switch to another view closes the search.

### Teams

Teams shows the tree of teams the session's team is in, from the top team down, read from the team folders teamrig
keeps under the kit home (`~/.teamrig/teams/<team>`). A team's row counts its active and retired sessions, then gives
its week with its child teams' (`▾ acme · 4 active · 1 retired · week ███████░░░ 35% of 52%`): a bar of ten cells for
the part of the account's week planned for it, filled as far as it used it, green up to how far the week has gone and
amber past that, as it runs ahead of its plan. Behind its plan, a dim `│` marks how far the week has gone
(`████░│░░░░`). The percents are its used and planned parts of the account's week. A team planned no part of the week
draws an empty bar until it uses some, then an amber one. The week comes from the week file teamrig's budget hooks
write in each team's state folder (`usage/team.week.json`); a team with none for the running week draws no week. A
team's week adds a child team's only on one account and one reset: a child team on another keeps its week on its own
row. Under it come its lead, each leader over the sessions it leads (the config's
`leads`), the retired sessions in a group of their own (`▸ retired (1)`), and each child team (whose config names it as
`team.parent`). A session's row is a `●` and its current name in bold, its id staying on its card, then how
many sessions it leads, when it leads any, dim (`acme-web (2)`), whether its tab runs (`busy`, `idle`, or `asking` in amber when only a person can move it on) or is `closed`, as `teamrig read sessions` serves it (a teamrig that serves no state draws none), and its roles, each in a colour of its own so the
eye finds a role without reading it: lead, sub-lead (a leader that is not the lead), delivery owner, security reviewer,
and by its key any other role its team config gives it. After them come the service roles its team config gives it, by their own names (`github`), and `GitHub watcher` on the
session that hears the team's GitHub news no task owner takes, all in one shared colour. Then come how many of its cards wait on the owner now (`? 2 decisions`) with a `[Meet]` press, and when the next card the
owner put off comes back (`later Mon 11-02`, dim), then a `[Wake]` press on an active session's row. Its hire, review and retire days are on its card, keeping the row
short. The row of the session whose pane it is starts with a green triangle pointing right, so you find yourself at a
glance. A retired session's row is a dim `○`.
Teams under another top team are left out. Until there is a tree, the tab says why: no team, a team with no config
file teamrig can read, or a failed read of the team folder list, or of its own team's folder before one worked. Any
other team folder it cannot read (a locked or half-written file) never fails the tab: a `WARN team <id> could not be
read: …` line above the tree names it, and the team draws as it was last read, or is left out until a read of it works.

Docked, a row's presses sit on its words. A press on a team's mark or name, or on a retired group's row (a click, or
Enter or Space on it), closes it (`▸`), and a second press opens it again (`▾`). Teams and leaders start open, and a
retired group starts closed. A press on a session's name opens its card under it, and a second closes it. A leader's mark
closes or opens the sessions it leads. Inline, where a row is one press, the row does the first of these. What was
opened or closed stays so across a hot reload. ↑ and ↓ move between rows. There are no ← and → keys, since the engine
binds keys only to buttons.

Each team's and session's row ends in `[Stats]`, which opens the Stats tab on that team or that session (the tasks it
owns), when the team is the session's own or one above it; any other opens it on the session's own team. `‹ back` (`b`) and the trail `Teams › Stats` then lead the tab, and back shows the
Teams tab at that row. A Health count's list keeps its own back first, and a press on the switch drops the row's.
Inline `[Stats]` is words only, as `[Meet]` and `[Wake]` are.

`[Meet]` runs `teamrig meet <session>`: teamrig brings a running session's tab to the front, then wakes it with an inbox
line asking it to bring the owner its cards now, or opens it in a new tab to do so, and refuses a session with no card
waiting on the owner. What teamrig answered leads the tab: `Asking web for its cards…`, then `Asked web for its cards:` with teamrig's lines (the tab it
woke or opened), or `web was not asked:` and why. The session's row answers too, in the press's place, so the answer
shows where it was pressed: `Asking…`, then `Asked 19:41 IST`, when teamrig asked it, on the team's clock, with no
press until the Teams tab opens again from the switch or the session starts, so it cannot be asked twice; a refused one
keeps the press, then `not asked`. One press runs at a time, a meet or a wake; a meet is given 60 s. Inline, a row with a `[Meet]`
opens the card. It needs the teamrig plugin 0.209.0 or later installed in Claude Code (found as for Meetings, below) and `node` on the PATH. The switch's Teams button counts
the cards waiting on the owner now across the team's sessions, `Teams (2)`; a card the owner put off counts again once it
comes back.

`[Wake]` runs `teamrig owner wake <team>/<id>`, your wake by hand of any session of the tree: an idle running session
gets an inbox line that wakes it to work its task list, one not running opens in a new tab, and one in a turn, at a tool
call or waiting on the person is refused with nothing posted. Its answer shows as a meet's does: `Waking web…`, then
`Woke web:` with teamrig's line, or `web was not woken:` and why, leads the tab, and the row shows `Waking…`, then
`Woke 19:41 IST` with no press, or the press again, then `not woken`. A wake is given 120 s, as opening a tab waits
for it to come up. A retired session's row has none, nor the row of the session whose pane it is: that is the tab you
type in. It needs the teamrig plugin 0.319.0 or later.

A card has one labelled line per fact the team's files hold, each only when it has a value: Id (where it differs from the name), Role (its roles in their
colours and how many sessions it leads, `leads 2 sessions`, or the area it owns), Led by (its leaders, nearest first),
Launch (the model and effort teamrig starts it on), Hired or Rehired (the day, who hired it, the review day), Scope and
Reason (its job and why), Now (its tasks in progress, each id a press that opens the task's page), Tasks (how many are
active, how many of those wait on their proof, and how many it finished in the 8 days the pane holds: `3 active · 1
verifying · 1 done in 8 days`; a dropped one counts nowhere, and a session with neither reads a dim `none active or
done in 8 days`), Decisions (its cards waiting on the owner now) and Later (those the owner put off, soonest back first, each
with when it comes back), each id a press that opens the task's page, and Inbox (its unread lines, a press that opens
its inbox at the first of them, the pane's own area's in the Inbox view). A retired session's card is its id and its retire
instead: the day and who retired it, why, and the session its tasks went to (Heir). Now, Tasks, Decisions, Later, Inbox and the counts of cards on the owner show only for the
pane's own team, whose register and inboxes it reads; a session that never marked its
inbox read has no Inbox count. A page a
card opens shows in the Tasks view, and back from it shows the tasks list.

The Find field searches the tree here. Each word must match, case aside, the start of a word in a session's id, name,
roles or hire scope, retired sessions too. The body counts the sessions it names (`1 session matches`) and
draws each under its team and the leaders over it, the matched words underlined and a matched scope, or an id the name does not hold, on a dim line under
its row; a press on one opens or closes its card. Enter moves the cursor onto the first match, and with one match opens
its card too. The Tasks view and the Teams tab share the search, so a switch between them closes it. Cleared, the
tree draws as it stood: a session found under a closed row stays hidden there, though a card the search opened stays
open.

Its teams and sessions are the ones teamrig serves (the `sessions` document of `teamrig read`, the one the pane
already holds: read again when a file of its own team moved and at least once a minute, so another team's change
shows up to a minute late, and the tab says it is reading until the first one). From files it reads only each
team's week file, in the state folder that team's config names, and only while it shows: on each 3 s poll a file is
read again only when its size or time moved. It only reads (`[Meet]` and `[Wake]` aside).
No model calls,
no tokens.

### Meetings

Meetings lists the meetings booked for the session's team (`teamrig meeting schedule`), the scheduled and started
ones and those done or dropped today on the team's clock (the whole day's schedule; an earlier day's are left out), by
time, as `teamrig meeting list --all --json` prints them. A ruled header counts them and the missed ones
(`3 meetings · 1 missed`). A meeting's row is its mark, its id in bold, when it starts on the team's clock, its length
and the session met with those joining; under it, dim, what it is about and the tasks it settles:

    › M3  Tue 10-13 15:00 IDT · 30 min · web with lead · next
          the pricing tiers · T1

The first scheduled meeting not missed is `›` and `next` (`now` once its time came), one more scheduled meeting a dim
`○`, a missed one (scheduled, its slot ended with no start) a red `!` and `missed`, a started one `◐` and `started`,
one done today a dim `●` and `done`, one dropped today a dim `×` and `dropped`. Marks are one cell of plain text, never an emoji.

A press on a row (a click, or Enter or Space on it) opens its card in place of the dim line, and a second closes it:
About whole, With, Tasks (each with its title and status, an id the register holds a press that opens its page; one it
lacks says so), Brief (a press that opens the file) and its presses. A scheduled meeting has `[Start meeting]`, which
runs `teamrig meeting start <id>` at once, `[Move]` and `[Drop]`; a started one `[End]` and `[Postpone]`. Those four
first ask a second line on the card, so one stray press never moves, drops or ends a meeting, each with `[Back]`:

    Move M3 to:  [In 1 h]  [Tomorrow 15:00 IST]  [Back]      → teamrig meeting move <id> --at <time>
    Drop M3?  [Not needed]  [Covered elsewhere]  [Back]      → teamrig meeting drop <id> --note <reason>
    End M3 now?  [Yes, end]  [Back]                          → teamrig meeting end <id>
    Postpone M1 to:  [In 1 h]  [Tomorrow 13:00 IST]  [Back]  → teamrig meeting postpone <id> --at <time>

In 1 h is an hour from the press, up to the whole minute after; Tomorrow is the team's next day at the meeting's time
on its clock, kept across a clock change. Each runs with `--session <caller>`, the caller being `$TEAMRIG_SESSION`,
else the area the pane shows, as typing it would. What teamrig answered leads the list: `Moving M3…`, then `Moved M3.`
with teamrig's lines (`TOLD lead`), or `M3 was not moved:` and why (a teamrig too old for a verb refuses it there). One
press runs at a time, and the list is read again once it ends. The meeting is drawn at the press as teamrig will leave
it, with a dim `saving` on its row and no presses on its card, until that list is read; a press teamrig refused, or that
did not finish, is drawn back.

While the team's publisher keeps the meetings written (a teamrig that serves them), the view draws its file as soon as
it moves and runs no list; after a press the list is run until a newer file is written. A brief outside the team's
folder is then a plain name, not a press. With no publisher, the list is run every 60 seconds while the view shows.

It runs the CLI of the teamrig plugin installed in Claude Code, found once a session from Claude Code's plugin list
(`plugins/installed_plugins.json` under `$CLAUDE_CONFIG_DIR`, else `~/.claude`), else as the `dist/cli/main.js` beside
the first `teamrig` (or `teamrig.cmd`) command on the PATH, as with a teamrig folder loaded by `--plugin-dir` (a linked
or npm-made shim is not followed), with `node`: teamrig 0.208.0 or
later and `node` on the PATH. The dedicated UI, which runs under any AI CLI, runs the CLI `teamrig ui` names in
`TEAMRIG_CLI`, else the one beside the `teamrig` command on the PATH, and only then the one in Claude Code's plugin
list. It reads the list when the view opens and every 60 s while it shows, giving teamrig
30 s to answer and a start 60 s; on another view, or minimized, it runs nothing. A list it cannot read says why: no
teamrig plugin, one too old to print the list, or teamrig's own error. A meeting in a newer format than the pane
reads is counted on a `WARN` line, the rest still shown. There is no Find field: a schedule is a few rows.

### Stats

Stats draws the numbers `teamrig stats` prints, as teamrig serves them, for the scope and the days it picks. Two rows
of presses lead it, the pick in brackets: the scope (the session's own team or a team above it, the root first, and a
session once one is picked, whose press goes back to its team) and the range (7, 30, 90 or 180 days, a year, or all):

    Scope  acme  [tools]
    Range  [7 d]  30 d  90 d  180 d  1 y  all

Then the Health section under its heading: tiles, each a `●` in its level's colour (green good, amber warn, red bad)
beside teamrig's words for it (the HEALTH line of `teamrig stats`, but for its `backlog clears` forecast, which has
no tasks behind it), two a row where they fit. Each count of tasks above none
(`64 closed`, `81 opened`, `308 active`, the overdue count and its `p1 10`, the owner decisions) is a press that lists
those tasks in place of the numbers, under `‹ back` and a trail such as `Stats › Overdue (35)`: a dim line saying what
the list holds and in what order, then each task's row over a dim line of its owner, priority, due date and, for
another team's task, that team. A press on one of the own team's tasks the pane holds opens its page; back (`b`)
returns to the numbers. Then the Flow section, its header carrying its range and headline
(`▾ Flow · last 7 d · opened 540 · closed 428 (3 dropped) · net +112`), so it still answers folded: a press on the
header folds it (`▸`) and again opens it. Open, it draws the active tasks at each day's end, the newest 14 days with
bars of what opened and closed, then the burn-up and the cumulative flow over the whole range, each part after a blank
row and each day's bar a blank column from the next. (A `$` is to mark a day the week sat at its usage limit, so a
quiet day there is not read as slack; the pane has no source for those days yet, so none shows.) A team's charts say
where a split moved tasks out of it, as only the whole tree's numbers are whole before one.

Eight more sections follow Flow, closed by default, each header answering the glance on its own; a press on one opens
it:

    ▸ Bottlenecks · 2 areas stand out
    ▸ New work · 556 in 7 d · 548 with no goal
    ▸ Speed · lead time median 0.7-1.3 d · 126 never started
    ▸ Delays · 104 overdue · p1 26
    ▸ Waits · 84 waiting · owner decisions 8, oldest 15.5 d
    ▸ Bugs · 108 active · opened 138, fixed 79 in 7 d
    ▸ People · done in 7 d · 19 sessions
    ▸ Goals · 1 at risk · 1 late

Bottlenecks holds the areas whose work piles up now, whatever the range: the teams against each other (when the scope
holds two or more), then the sessions against each other, each a table of its active tasks, bugs, p1, late p1, the
low-priority share and the long waits. A cell high against both the other areas and its own usual carries a red `▲`,
high against one an amber `△`, as `teamrig stats` marks them; its header counts the areas that stand out. A cell with
tasks is a press that lists them (`Stats › api bugs (5)`), and an area's name a press that scopes the tab to it. Each
group draws its 6 most marked areas, a dim median row and a line counting the rest; a pane too narrow for the table
draws a line an area.

New work draws where the range's new tasks came from (another session, self-made, the owner, the lead, GitHub) as a
share bar over its legend, then their type, priority and how many have no goal. Speed draws each team's lead and cycle
time, median and p85, as a table (a line a team where the pane is too narrow for it), then the active tasks by age.
Delays draws the overdue count and its p1, each a press that lists them as the Health tiles' do, each team's count when
the scope holds two or more, the share done by its due date as a bar a team, the days late and the dues moved. Waits
draws what the waiting tasks wait on (another task, a time, a decision, an approval) as a share bar, with a note when a
task waiting on two things makes the kinds add past the count, and the owner's decisions, a press that lists them. Bugs
draws the bugs opened and fixed as bars on one scale, their share of new work and the dropped share of the closes.
People draws the 8 sessions that closed the most tasks done, each name over a bar and a press that scopes the tab to
that session, then a dim line counting the rest.

Goals holds the goals the scope's tasks can serve, its teams' and those of the teams above them, each over its whole
history whatever the range; its header names the goals at risk and late, else counts them (`no goals` with none). Open,
it draws a row a goal under a dim row naming the columns:

    ▾ Goals · 1 at risk · 1 late
        goal   09-20                  11-22  done  forecast  state
      ▸ G10.2  ░░░█░░░█░░░░░  │              1/5   11-22     late 3 d
      ▸ A2           ░░░█░░░█░│░░░░░░░       3/5   10-23     on track
      ▸ A4               ░░░░░│░░░░░░░░░░    0/3   —         at risk
      ▸ O1     ░░░░█░░░█░     │              2/2   —         done
      off goal: 750 of 774 done tasks (97%)

The timeline puts every goal on one axis, its first and last day over it: `░` a goal's days from its start to its
target, `█` a day a task of it was done, `│` today; a pane too narrow for it leaves it out. Then the goal's done tasks
of all its tasks, the day its open tasks end at its pace of the last 14 days (`—` with no pace or none open), and its
state: `late N d` in red, `at risk` amber, `on track` green, `done` dim. A press on a goal's row opens its card under
it: its title, its start and target days and its parent goal, each move of its target (from, to, when, by whom and
why), its pace, then its tasks, the active ones p1 first and by due date, then the done ones, the latest first. The dim
line under the goals counts the range's done tasks that served no goal; with no goals, a note says
`No goals: teamrig goal add sets one.` over it.

It reads no register, goals or team file: one run of the installed teamrig's `read` command serves its `stats`
document for the scope's team (`--team` for a team above the session's own), session (`--owner`) and range (`--range`),
the tasks behind each count with it. It reads every 3 s while it shows, and only then; a press reads at once. teamrig
answers `unchanged` while its files and the pick stand, until the document's `validUntil`, when a count of days of age
moves with the clock alone. A run that fails, or a document the pane cannot read, draws the numbers last read on a
`WARN` line saying why; before any read worked, the tab says why. There is no Find field.

### Replies

Replies lists the replies the team owes on its trackers: security reports, bugs, pull requests, comments and feature
asks waiting on the team's answer, first due first, as teamrig serves them. A dim line counts them and says whose they
are, then a Scope row picks the session's own replies or the team's, the pick in brackets:

    5 replies the team owes
    Scope  api  [team]

The team's lead starts on the team's list, every other session on its own. Each reply draws its kind, its ref (a link
to the thread when teamrig gave an `https:` address) and its title, over a dim line of its author, who answers it (on
the team's list), whether a leader assigned it, its due time (red once passed) and since when it waits.

It reads no tracker or reply file: one run of the installed teamrig's `read` command serves its `replies` document
(`--owner` for one session's), every 3 s while the tab shows, and only then; a press reads at once, and teamrig answers
`unchanged` while its files stand. It needs teamrig 0.534.0 or later: an older one refuses the read, and the tab says
`The replies owed could not be read:` and why. A problem teamrig names in the document draws a `WARN` line over the
replies; a run that fails after one worked keeps the replies last read under a `WARN` line. There is no Find field.
While a tab's `teamrig events --publish` keeps the `replies` document written, the tab reads that file in place of the
run, as soon as the publisher's index says it moved, and a file it cannot read has the run answer.

### Queue

Queue shows the host's builds, tests and merges as `teamrig queue --json` prints them, never from the queue's own
files. A ruled header counts the steps running and waiting and says when they were printed; warnings follow it: a step
past its time limit, a merge's check still running after its step ended, steps in a newer format. Running steps show
their session, task, priority, kind, run time against their rough length, the ship slot they hold and a merge set aside
while GitHub runs its checks; waiting ones their place in line, how long they waited and why, the first 20 of them and
then `▸ n more`, a press on it showing the rest; the finished ones teamrig prints (`✓` passed or merged, `✗` failed,
timed out or killed, `!` refused, a dim `–` withdrawn) when they ended and their reason line. A press on a step opens
its card: run id, log, start, rough finish and time limit, a merge's pull request and each GitHub check, and the last 8
lines of its log, read again only when the log moved. It runs the CLI every 5 s while the view shows, resting after a
read for at least as long as that read took, and never on another view or minimized; a press reads at once. It needs
teamrig 0.580.0 or later. No model calls, no tokens.

### Overview

Overview, first on the switch, lists what the owner decided and what the leaders called, so the owner sees every
call made on the team's work and why. A window line leads it: which window shows and from when, then the three
windows, the picked one in brackets, a press on another picking it:

    since the last meeting, Tue 12-08 10:00 IST  [since meeting]  24 h  7 d

It starts since the last daily meeting, so what the owner saw there is not repeated (with no meeting yet, from a week
back). Under it come the cards waiting on the owner now, the owner's own decisions, and the leaders'
calls: first those on what the owner set (`!`), then priority (`⇅`), dates (`⏱`), budget (`$`) and scope (`⤳`), the
heading counting each group. Each call is its glyph, who made it, when, the task (a press to its page) and its title,
over what changed (`due 12-03 → 12-10`) and what the task is now, then its why: the call's note quoted, or
`why: none given` in amber, so a missing why is seen. After them come the leaders' budget holds on sessions (`teamrig
budget cut`, `cut --stop` and `lift`, counted as `holds N`), each marked `$`: who gave it, when, the session (or a
sub-lead's group), over what it does until when (`budget lift to 40% of its parent's daily budget, stopping at 90% of
the week, until 18:00 IST`) and its why; a teamrig before 0.567.0 serves none. The leaders' approvals, many and
routine, fold to one `▸ approvals 6` row a press opens to the list and closes again.

It reads no register: one run of the installed teamrig's `read` command serves its `decisions` document, the whole
team's, every 3 s while the tab shows, and only then; a press on the window cuts what was served and reads nothing,
and teamrig answers `unchanged` while its files stand. It needs teamrig 0.554.0 or later: an older one refuses the
read, and the tab says `The decisions could not be read:` and why. A problem teamrig names in the document draws a
`WARN` line over the calls; a run that fails after one worked keeps the calls last read under a `WARN` line. There is
no Find field.

## Reading the register

Every word the Tasks view, the Inbox view and the Teams tab draw of a team comes from teamrig itself: the
pane runs the installed teamrig's `read` command (`node <teamrig>/dist/cli/main.js read`, no shell) for its
`tasks`, `inbox`, `sessions`, `config` and `plan` documents, one run for all of them, when a file of its own team
that a document is built from moved (the register, the team config or its rename log, the session's inbox,
the inbox read marks) and at least once a minute. The files that hold numbers alone start no run: the
tasks' week file, which the budget hooks write on every session's turn, and the goals are drawn from the
files as they move. Another team's register is never read: what it decides reaches the pane through the
plan. Each run hands back the revision it holds of each document, so teamrig
builds only what changed. A run that fails, or a document the pane cannot read, keeps what was last drawn
under a `WARN` line naming why (`teamrig read did not finish: …`, `teamrig read printed no tasks document`);
the pane never falls back to reading the team's files for it. A document of another major interface version
is not read, and the line says which side to update. One run takes about half a second.

A register too big for one run (the engine keeps 4 MiB of what a run prints) is still read whole: when a run
asking for `tasks` was cut, the pane reads the other documents again in one run and `tasks` a page of 2 MiB at
a time (`--max-bytes`, teamrig interface 1.10), joining the pages when all carry one revision and starting
again from the first page when the register moved between them, three times at most. A register unchanged
since the last read still costs one run. A teamrig older than 1.10 cannot page: the `WARN` line then names its
refusal, and updating teamrig is the fix.

The `plan` document (the order teamrig plans the tasks in, with what each waits on) is served from teamrig's
interface 1.1. An older teamrig refuses a run that names it, so the pane asks again without it: the other
documents are drawn as ever, under a `WARN` line with teamrig's reason (`unknown document "plan"; …`) until
teamrig is updated. The plan's revision is handed back only until the moment the plan itself says it holds
to (`validUntil`); from then it is asked for whole, since the time alone moves it. While the team's publisher
serves, that moment starts no run: the publisher builds the plan again and the pane reads its file (teamrig
interface 1.16; an older publisher's plan waits for the next whole read). The task list's order,
its ranks and parks, a card's After row and, from interface 1.5, each session's cards on the owner (the
Teams tab's counts) come from the plan; with no plan served, the tasks draw unranked and no session shows
cards on the owner. From interface 1.6 the `tasks` document marks a description it left out, and the
card says so (`description cut (N characters)`); an older teamrig's cards show none.

The team's files still feed what no document serves yet, ids and numbers only (the work marks, the goals'
ranks, spend, whose cards wait on the owner): for these the pane parses and folds the
register with teamrig's own modules, so every event type and status teamrig writes reads here too, and a line the pane cannot
read is one teamrig cannot read either. The lines teamrig's reader skips (unreadable, from a newer
teamrig, or an event naming no task) are counted on one `WARN` line worded as teamrig's own
(`events.jsonl: 1 unreadable line(s), ...`), above the tasks. `scripts/sync-core.ts` copies teamrig's read entries (`src/read/index.ts`, and
`src/sessions/last-typed-format.ts` for the session the UI follows) and every module they reach into `hooks/core/`,
each at its path under teamrig's `src/` (which ones and how: `scripts/vendor.ts`), from the teamrig commit
`scripts/teamrig-pin.json` names. It refuses a module that imports anything outside the copied set, and a listed
module the read entries no longer reach. Never edit `hooks/core/`
by hand: change teamrig, then sync.

A read that fails leaves the last good tasks drawn under a `WARN` line naming the problem, and the next
poll reads again. A file refused as locked or denied (`EBUSY`, `EPERM`, `EACCES`) counts as there,
even where Windows then answers that it does not exist; only a path that is not there reads empty. A
drawing that throws shows one `WARN the pane could not draw: …` line under the buttons, never a blank
pane.

One read copies at most 4 MiB (`$.fs.read` rejects a bigger file and has no ranged read). The register
is append-only, about 310 bytes an event in a working register, so `events.jsonl` reaches that near
13,500 events unless it is rotated. A file over it is named with its size (`events.jsonl is 4.12 MiB, over the 4 MiB a pane can
read at once`) from its stamp, never read, and the last good tasks stay drawn; a pane started then has
none to draw. An archive segment over it, needed for the tasks only when the snapshot cannot be used, is named the same way
but fails no poll: it is never rewritten, so it is not stat-ed again until the snapshot or the tail moves, and
the task rows still come from teamrig's documents while the work marks wait. Under it, the whole register is re-read and refolded only when a file moved, and the
snapshot every draw reads keeps only the tasks a view can show (active, or finished in the last 8 days,
the days teamrig's own rotation keeps finished tasks in its working set), so drawing grows with the live
tasks and the last days' finished ones, never with the register's history. Through the engine's test
harness, 20,000 of its shorter events (3.4 MiB, 4,082 tasks, 409 kept) load and draw in 185-200 ms,
a redraw takes 43-48 ms and a switch to `all` 36-40 ms (three runs, 2026-10-15); a poll with nothing
new reads nothing.

Every scroll, focus move, keystroke and poll write draws the pane again, so a docked draw lays out
only the rows its window shows (`hooks/frame.ts`), under a header that stays put. The body's blocks out
of the window are not drawn; each of their presses is a hidden stand-in under its key, a Button in a box
no row tall (`hooks/press-keys.ts`), so the focus ring's stops are the same wherever the window stands:
Tab from the last row and Shift+Tab from the top wrap to the list's true ends, and a landing on a
stand-in moves the window the least that shows it. The wrapped lines of a row that did not change are kept
from the draw before. Measured 2026-10-18 on the window before this one, which laid out the rows within
two screenfuls of the host's scroll window (`mine` view, 56 columns, 40 rows shown, median), the
plugin's own work per draw at 100, 500 and 2,000 tasks fell from 11, 53 and 212 ms to 1.7, 7 and 28 ms.

`$.state` outlives a hot reload, so the snapshot is kept under a shape tag (`SNAPSHOT_SHAPE` in
`hooks/register.tsx`): bump it whenever the `Snapshot` or `TaskRow` type changes, and a reloaded pane
reads what the older code wrote as not yet read, drawing `Reading the register…` until its first read
(at once on the reload), instead of rows with fields missing or a `not tied to a session` line it has not looked for yet. The
drawn changes are kept the same way (`CHANGES_SHAPE`), the open diffs too (`DIFFS_SHAPE`, bumped when
`FileDiff` or `DiffLine` changes), the copies of files written outside git too (`COPIES_SHAPE`, bumped when
`OutsideCopy` changes), and the repos and files found apart from them
under a shape of their own (`KNOWN_SHAPE`, bumped only when `KnownChanges` changes), so a bump of
`CHANGES_SHAPE` never makes a reloaded pane forget the repos the session found.

After teamrig changes those modules, move the pin, sync and commit the copy with the pin:

    node --disable-warning=ExperimentalWarning scripts/sync-core.ts --teamrig <repo> --ref <commit>   # move the pin, write hooks/core
    node --disable-warning=ExperimentalWarning scripts/sync-core.ts --teamrig <repo> --check          # list drift from the pin, exit 1
    node --disable-warning=ExperimentalWarning scripts/sync-core.ts --teamrig <repo> --formats        # list formats behind teamrig main, exit 1

`--teamrig` is a teamrig git checkout; the modules are read from its history (`git cat-file`), never
from its working tree, so a local edit there cannot reach the pane. `--ref` takes a sha, branch or tag
and writes the commit it names to the pin. `--check` also fails on a file under `hooks/core/` that no
copy names; the local gate runs it before each push, and CI, when it runs, as the `hooks/core matches the teamrig pin` job.
`--formats` fetches teamrig's main and fails while a format number in `hooks/core/` (each
`export const <NAME>_VERSION` or `_FORMAT`) is lower than the one main's read modules declare, or missing
(`BEHIND teamrig main <sha>: EVENT_VERSION 2, teamrig main 3. ...`): a pane that copied an older format
skips every line teamrig now writes in the newer one. The local gate and the same CI job run it too, so a
format raise in teamrig fails the next pane push until a sync. The plugin contract (`types/index.d.ts`) cannot import, so it spells the status unions
out; a spec fails when the register adds or drops a status the pane has no glyph for.

Then capture teamrig again at the new pin, and commit the capture with the sync:

    node --disable-warning=ExperimentalWarning scripts/golden.ts --teamrig <repo>   # write tests/golden-register.ts

It copies teamrig's CLI from the same history at the pin into a scratch folder, makes a team and
writes a register there with it (every event kind, a cleared ref, a rename, a priority only the team
config names, an inbox read, trimmed and rewritten, and lines teamrig skips), and keeps the files
with what `teamrig list` and `teamrig inbox status` printed for them, and what `list` printed for
teamrig's own register fixtures. `tests/golden.test.ts` then holds the pane to that output: its rows
print as teamrig's list lines, its unread counts and its `WARN` line equal teamrig's. Never edit the
capture by hand.

Checks: `claude plugin validate .` and `claude plugin test .` run it in the engine. `npm run typecheck:pane`, from the
repository root, typechecks its hooks, tests and scripts under `tsconfig.pane.json`, against `typecheck/`: the
engine ships no declarations for `claude-code` or `claude-code/testing`, so those files declare the subset the
plugin calls. A call it adds that they lack fails the typecheck; declare it there, never as `any`.
