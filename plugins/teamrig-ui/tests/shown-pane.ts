// The pane without the engine, for a spec that asks what a view says of a register's files: the pane's own read
// (LiveRegister over the documents a teamrig prints), presses (runPress) and layout (screenOf, headOf), drawn by the
// dedicated UI's painter. A test that mounts the plugin pays for loading all of its hooks; one over this pays for none.
// What only the engine shows (theme colors, focus, scroll, the hooks' own wiring) stays in pane.test.ts.
import { settle, type Settled } from '../hooks/body-scroll'
import { EMPTY_CHANGES, knownOf, LiveChanges } from '../hooks/changes'
import { TIE_HINT } from '../hooks/command'
import { TaskDetails, type RefPlaces } from '../hooks/details'
import { LiveDiffs, NO_DIFFS } from '../hooks/diff'
import { DocumentSource } from '../hooks/document-source'
import { FIRST_MEMO, type KeysMemo } from '../hooks/find-field'
import { headOf, type FindRow, type Head } from '../hooks/head'
import { WrapCache } from '../hooks/layout'
import { LiveRegister, TICK_MS } from '../hooks/live'
import { currentPlace } from '../hooks/nav'
import { NoteHold } from '../hooks/note-hold'
import { LiveCopies, NO_COPIES } from '../hooks/outside-copies'
import { INITIAL_STATE } from '../hooks/pane-state'
import { MemoryStore } from '../hooks/pane-store'
import { findPlaces } from '../hooks/places'
import { runPress, submitFind, typeFind, type PressDeps } from '../hooks/press'
import { RefFileReader } from '../hooks/ref-file'
import { screenOf, type Screen } from '../hooks/screen'
import { PaneSizer } from '../hooks/size'
import { registerPaths, TaskRegisterSource } from '../hooks/source'
import { LiveStats } from '../hooks/stats-source'
import type { ViewLives } from '../hooks/steps'
import { LiveTeam } from '../hooks/team-source'
import { TeamWeeks } from '../hooks/team-weeks'
import { LiveLog, TurnLogReader } from '../hooks/turn-log'
import { fixedCli } from '../hooks/teamrig-cli'
import type { JsonRecord } from '../hooks/read-document'
import type { PaneSize, Snapshot } from '../types'
import { bodyColumns, paint, type Frame } from '../ui/paint'
import { findRowOf, hitOf, ringOrder, stopText } from '../ui/ring'
import type { Run } from '../ui/run'
import { FakeGit } from './fake-git'
import { fakeRead, type FakeDisk } from './fake-read'
import { HOUR, MemoryFiles, NOW, S1, createLine, markLine, statusLine } from './fixtures'
import { askedOf, printed, servedStats, statsAskedOf, type StatsAsked } from './served-documents'

const HOME = '/Homes/tester'
/** The kit home's team folders. */
export const TEAMS = `${HOME}/.teamrig/teams`
const TEAM = `${TEAMS}/web`
/** The register of team `web`, where teamrig keeps it under the kit home. */
export const EVENTS = `${TEAM}/state/events.jsonl`
export const CONFIG = `${TEAM}/config.json`
export const MARKS = `${TEAM}/state/inbox-marks.jsonl`
export const INBOX = `${TEAM}/state/inbox/po.md`
/** The file that names the team of the project at /work. */
export const POINTER = '/work/.teamrig.json'
const WEB_TEAM = { team: { id: 'web' }, sessions: ['lead', 'po', 'security'], roles: { lead: 'lead' } }
/** The readers no spec here needs yet: those of every view that reads on its own but Changes, Log, Teams and Stats. */
const NO_READERS: Omit<ViewLives, 'logging' | 'teaming' | 'tallying' | 'tracked' | 'sizer'> = { scheduling: null, replying: null, overviewing: null }

/** The docked pane's columns and rows, and the machine's zone: UTC, so every time prints the same on each host. */
type ShownOptions = {
  /** The team the session is in, `web` when absent; `teams` names every team folder of the kit home, that one alone when absent. */
  readonly team?: string
  readonly teams?: readonly string[]
  /** Whether the project's pointer file alone names the team, the session in a folder under it: the spec writes POINTER. */
  readonly isPointed?: boolean
  /** The `stats` document teamrig serves for what a run asked; servedStats' own when absent. */
  readonly stats?: (asked: StatsAsked) => JsonRecord
  /** The git the Changes view runs; one that knows no repo when absent. */
  readonly git?: FakeGit
  readonly columns?: number
  readonly rows?: number
  readonly machineZone?: string
  /** Whether the last session left the pane minimized to its strip; open when absent. */
  readonly paneSize?: PaneSize
}

export type ShownPane = {
  /** The drawing as text: each line without the padding cell at its left and the blanks at its right. */
  lines(): Promise<string[]>
  /** Each run of words drawn, with its style. */
  runs(): Promise<Run[]>
  /** The words of the stop keyed `key`; empty when none is drawn. */
  stop(key: string): Promise<string>
  /** The key that presses the stop keyed `key` from anywhere; null for none, or when none is drawn. */
  hotkey(key: string): Promise<string | null>
  /** Presses the stop drawn under `key`; throws when none is, so a test cannot pass on a press that did nothing. */
  press(key: string): Promise<void>
  /** The key of each stop in the order Tab walks: the head's, then the body's, those the window leaves out too. */
  keys(): Promise<string[]>
  /** The Find row the head holds: the field's key, the words its round started with, what Enter does; null for none. */
  field(): Promise<FindRow | null>
  /** Types `words` in the Find field, in place of what it held. */
  type(words: string): Promise<void>
  /** Enter in the Find field over `words`; nothing in a view whose search opens nothing, as in the pane. */
  enter(words: string): Promise<void>
  /** Draws the pane `columns` wide from now on, and `rows` tall when given, as a dock the person drags. */
  resize(columns: number, rows?: number): void
  /** Writes `text` to the file at `path` as the session's Write tool does, the pane told ahead of the write and after it. */
  write(path: string, text: string): Promise<void>
  /**
   * Moves the clock on by `ms` and reads the register again, then what the Log view shows, then the changes, as the
   * pane's polls do: the changes only when something may have moved them, or once a TICK_MS has passed.
   */
  poll(ms: number): Promise<void>
}

/** The register pane.test.ts starts from: a task of po's, a waiting one of security's, two unread lines in po's inbox. */
export function webFiles(): MemoryFiles {
  const files = new MemoryFiles()
  files.write(CONFIG, JSON.stringify(WEB_TEAM))
  files.write(
    EVENTS,
    [
      createLine('T1', { owner: 'po', by: 'lead', at: NOW - HOUR, priority: 2, due: '2026-10-14', title: 'Ship the task pane' }),
      createLine('T2', { owner: 'security', by: 'lead', at: NOW - HOUR, priority: 1, title: 'Rotate the local URI' }),
      statusLine('T2', 'security', NOW, 'waiting', 'needs owner paste'),
    ].join('\n'),
  )
  files.write(MARKS, markLine('po', 1, S1, NOW, 'line one'))
  files.write(INBOX, ['line one', 'line two', 'line three'].join('\n'))
  return files
}

/** The pane of session `S1` over `files`, read once. */
export async function showPane(files: MemoryFiles, options: ShownOptions = {}): Promise<ShownPane> {
  let size = { columns: options.columns ?? 50, rows: options.rows ?? 40 }
  let columns = bodyColumns(size)
  let now = NOW
  const team = options.team ?? 'web'
  const teams = options.teams ?? [team]
  const cwd = options.isPointed === true ? '/work/app' : '/work'
  const disk: FakeDisk = {
    env: { ...(options.isPointed === true ? {} : { TEAMRIG_TEAM: team }), TEAMRIG_PANE_GOALS_DOC: 'docs/ROADMAP.md' },
    files,
    folders: path => Promise.resolve(path === TEAMS ? [...teams] : []),
    home: HOME,
    cwd,
    machineZone: options.machineZone ?? 'UTC',
  }
  const places = await findPlaces(disk)
  if (places.kind !== 'found') throw new Error(`the fixture's team was not found: ${places.kind}`)
  const refPlaces: RefPlaces = {
    inboxDir: registerPaths(places.dirs).inboxDir,
    home: disk.home,
    cwd: disk.cwd,
    teamDir: places.team.dir,
    goalsDoc: places.goalsDoc,
  }
  const details = new TaskDetails(files, refPlaces)
  const refFiles = new RefFileReader(files, refPlaces)
  const store = new MemoryStore({ ...INITIAL_STATE, size: options.paneSize ?? INITIAL_STATE.size })
  const register = new TaskRegisterSource(files, registerPaths(places.dirs), places.settings, places.team)
  const cli = fixedCli({ kind: 'found', main: 'K/teamrig/dist/cli/main.js' })
  const readDisk = fakeRead(disk, () => now)
  const documents = new DocumentSource(register, cli, { run: readDisk })
  let pinned: string | null = null
  const live = new LiveRegister({
    source: documents,
    sessionId: () => Promise.resolve(S1),
    now: () => Promise.resolve(now),
    publish: async change => {
      await store.update('snapshot', change)
    },
    loadPin: () => Promise.resolve(pinned),
    savePin: async (_session, area) => {
      pinned = area
    },
  })
  await live.refresh()
  let savedSize: unknown = options.paneSize
  const sizer = new PaneSizer({
    load: () => Promise.resolve(savedSize),
    save: async value => {
      savedSize = value
    },
    show: async value => {
      await store.update('size', () => value)
    },
  })
  await sizer.restore()
  const turnLog = places.team.turnLog
  const logging =
    turnLog === null
      ? null
      : new LiveLog({
          reader: new TurnLogReader(files, turnLog),
          now: () => Promise.resolve(now),
          isShown: async () => (await store.read('view')) === 'log' && (await store.read('size')) !== 'minimized',
          shownPage: async () => {
            const page = await store.read('logPage')
            return page === null ? null : { session: page.session, claude: page.claude }
          },
          publishList: async list => {
            await store.update('logList', () => list)
          },
          publishPage: async page => {
            await store.update('logPage', () => page)
          },
        })
  const weeks = new TeamWeeks(files, places.team.teamsDir, disk.folders, places.team.personHome)
  const teaming = new LiveTeam(places.team.team, {
    sessions: () => documents.sessionsRead,
    weeks: ids => weeks.read(ids),
    register: async () => {
      const { tasks, ownerCards } = await store.read('snapshot')
      return { tasks, ownerCards }
    },
    isShown: async () => (await store.read('view')) === 'team' && (await store.read('size')) !== 'minimized',
    publish: async tree => {
      await store.update('teamTree', () => tree)
    },
    now: () => Promise.resolve(now),
  })
  const stats = options.stats ?? servedStats()
  const tallying = new LiveStats(cli, places.team.team, {
    run: argv => (askedOf(argv).documents.join() === 'stats' ? Promise.resolve(printed(stats(statsAskedOf(argv)))) : readDisk(argv)),
    conversation: () => Promise.resolve(S1),
    sessions: () => documents.sessionsRead,
    isShown: async () => (await store.read('view')) === 'stats' && (await store.read('size')) !== 'minimized',
    choice: async () => ({ scope: await store.read('statsScope'), range: await store.read('statsRange'), list: await store.read('statsList') }),
    publish: async shown => {
      await store.update('stats', () => shown)
    },
    now: () => Promise.resolve(now),
  })
  const git = options.git ?? new FakeGit({ roots: {}, statuses: {} })
  const runGit = async (args: readonly string[], cwd: string) => git.run(args, cwd)
  const copying = new LiveCopies(
    {
      files,
      isOutsideGit: path => tracked.isOutsideGit(path),
      publish: async kept => {
        await store.update('copies', () => kept)
      },
    },
    { copies: NO_COPIES, outside: [] },
  )
  const diffing = new LiveDiffs(
    {
      git: runGit,
      outside: path => copying.diff(path),
      publish: async opened => {
        await store.update('diffs', () => opened)
      },
    },
    { diffs: NO_DIFFS, changes: EMPTY_CHANGES },
  )
  const tracked = new LiveChanges({
    git: runGit,
    exists: async path => (await files.stamp(path)) !== null || (await files.list(path)) !== null,
    publish: async fresh => {
      await store.update('changes', () => fresh)
      await store.update('known', () => knownOf(fresh))
    },
    onRead: async fresh => {
      await copying.keep(fresh.outside)
      await diffing.refresh(fresh)
    },
  })
  await tracked.addFolder(cwd)
  await tracked.refresh()

  const keys = { leave: { search: 'Esc: out', result: null, pane: 'x: quit' }, away: 'Keys are elsewhere', page: [] }
  const look = { noteHold: new NoteHold<Snapshot>(), wraps: new WrapCache(), hostOld: () => 'host too old', tieHint: TIE_HINT, keys, ownTab: null }
  let memo: KeysMemo = FIRST_MEMO
  let settled: Settled | null = null
  const draw = async (): Promise<{ readonly screen: Screen; readonly head: Head; readonly frame: Frame }> => {
    const screen = await screenOf(store, { ...look, inline: false, columns, bodyRows: size.rows, canAct: true, isHeld: false, memo })
    memo = screen.memo
    const head = headOf(screen, { inline: false, columns, isHeld: false, keys })
    const at = (offset: number): Frame => paint(head, screen.body, { size, offset, ring: null, hover: null, typing: null })
    const top = at(0)
    if (top.view === null) return { screen, head, frame: top }
    // The window stands where the last press moved it, as the dedicated UI's does (ui/app.ts).
    const landed = settle(screen.scroll, settled, top.places, top.view)
    settled = landed.settled
    return { screen, head, frame: at(landed.offset) }
  }
  const depsOf = (screen: Screen): PressDeps => ({
    store,
    snap: screen.snap,
    shown: screen.current,
    place: currentPlace(screen.at),
    focus: () => Promise.resolve(),
    detailOf: task => details.load(task),
    readFile: file => refFiles.read(file),
    lives: { ...NO_READERS, logging, teaming, tallying, tracked, sizer },
    logging,
    diffing,
    pinning: live,
    scheduling: null,
    pressing: null,
    acting: null,
    resuming: null,
  })
  return {
    lines: async () => (await draw()).frame.lines.map(line => line.map(run => run.text).join('').replace(/^ /, '').trimEnd()),
    runs: async () => (await draw()).frame.lines.flat(),
    stop: async key => stopText((await draw()).frame, key),
    hotkey: async key => hitOf((await draw()).frame, key)?.hotkey ?? null,
    press: async key => {
      const { screen, frame } = await draw()
      const hit = hitOf(frame, key)
      if (hit === null || hit.target.kind !== 'press') throw new Error(`no press drawn under ${key}`)
      await runPress(hit.target.press, depsOf(screen))
    },
    keys: async () => ringOrder((await draw()).frame),
    field: async () => findRowOf((await draw()).head),
    type: async words => {
      if (findRowOf((await draw()).head) === null) throw new Error('no Find field drawn')
      await typeFind(store, words)
    },
    enter: async words => {
      const { screen, head } = await draw()
      const find = findRowOf(head)
      if (find === null) throw new Error('no Find field drawn')
      if (find.submits !== null) await submitFind(find.submits, words, depsOf(screen))
    },
    resize: (wide, rows = size.rows) => {
      size = { columns: wide, rows }
      columns = bodyColumns(size)
    },
    write: async (path, text) => {
      await copying.before(path)
      files.write(path, text)
      await copying.after(path, true)
      await tracked.noteWrite(path)
    },
    poll: async ms => {
      now += ms
      await live.refresh()
      await logging?.poll()
      await tracked.refresh(ms >= TICK_MS)
    },
  }
}
