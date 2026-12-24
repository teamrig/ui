// The dedicated UI's team (ui/team-front.ts): its command line, the CLI and Node.js it calls back, and what it draws
// and acts through, read from a team's files through the fake teamrig read (tests/fake-read.ts), and the event stream
// it follows, through scripted children (tests/scripted-child.ts).
import { describe, expect, test } from 'claude-code/testing'
import { POLL_MS as FOLLOW_MS, TICK_MS, type Timer } from '../hooks/live'
import { LOOK_MS } from '../hooks/index-watch'
import { FILE_GAP_MS, GAP_MS, POLL_MS } from '../hooks/refresher'
import { INITIAL_STATE } from '../hooks/pane-state'
import { MemoryStore } from '../hooks/pane-store'
import { registerPaths } from '../hooks/source'
import type { CliRun } from '../hooks/teamrig-cli'
import { formatLastTyped } from '../hooks/core/sessions/last-typed-format'
import { parseLastTyped } from '../ui/last-typed'
import type { RunInit, SpawnInit } from '../ui/processes'
import { NO_TEAM_FRONT } from '../ui/program'
import { NO_TEAM_PROBLEM, TeamFront, uiArgs, uiCli, UI_CONVERSATION, withNode, withTeam, type UiArgs } from '../ui/team-front'
import { HELD_DAYS } from '../hooks/done'
import { fakeRead } from './fake-read'
import { ScriptedChild } from './scripted-child'
import { DOCUMENTS_FOLDER, INDEX_FILE } from '../hooks/published-documents'
import { askedOf, finishedWithinOf, task, tasksDocument } from './served-documents'
import { HOUR, MemoryFiles, NOW, createLine, statusLine } from './fixtures'

const HOME = '/Homes/tester'
const TEAMS = `${HOME}/.teamrig/teams`
const STATE = `${TEAMS}/web/state`
const PATHS = registerPaths({ tasksDir: STATE, inboxDir: `${STATE}/inbox` })
/** Where the team's one `teamrig events --publish` writes its documents (published-documents.ts). */
const PUBLISHED = `${STATE}/${DOCUMENTS_FOLDER}`
const CLI_SCRIPT = '/kit/teamrig/dist/cli/main.js'
const NODE = '/opt/node/bin/node'

const CONFIG = { team: { id: 'web' }, sessions: ['lead', 'po', 'api'], roles: { lead: 'lead' } }

const EVENTS = [
  createLine('T1', { at: NOW - 5 * HOUR, by: 'lead', owner: 'po', title: 'Plan the page' }),
  statusLine('T1', 'po', NOW - 4 * HOUR, 'in-progress'),
  createLine('T2', { at: NOW - 3 * HOUR, by: 'po', owner: 'api', title: 'Add the route', source: 'po', ref: null }),
]

const SHOP_STATE = `${TEAMS}/shop/state`
const SHOP_PATHS = registerPaths({ tasksDir: SHOP_STATE, inboxDir: `${SHOP_STATE}/inbox` })
const SHOP_CONFIG = { team: { id: 'shop' }, sessions: ['boss', 'ops'], roles: { lead: 'boss' } }
const SHOP_EVENTS = [createLine('T9', { at: NOW - 2 * HOUR, by: 'boss', owner: 'ops', title: 'Restock' })]

/** Where teamrig's prompt hook writes the last-typed record, under the default kit home. */
const LAST_TYPED = `${HOME}/.teamrig/last-typed.json`

/** A last-typed record as teamrig writes it, through its own formatter (T5126). */
function typedLine(team: string, session: string, at: string): string {
  return formatLastTyped({ team, session, tab: 'tab-1', at })
}

type Ran = { readonly argv: readonly string[]; readonly init: RunInit }

/** A follower the UI started: a child that writes nothing until a spec writes for it, so the tick keeps reading. */
type Spawned = { readonly child: ScriptedChild; readonly init: SpawnInit }

type RigTimer = { readonly ms: number; isCancelled: boolean; readonly fire: () => void }

type Rig = {
  readonly team: TeamFront
  readonly store: MemoryStore
  /** The team's files, for a spec to change the register or the last-typed record under the UI. */
  readonly files: MemoryFiles
  readonly runs: Ran[]
  readonly spawns: Spawned[]
  /** The timers started, by their period, whether each was cancelled, and its call. */
  readonly timers: RigTimer[]
}

/** Lets the reads a timer started finish: each step of a read waits a turn of the queue. */
async function drain(): Promise<void> {
  for (let turn = 0; turn < 50; turn += 1) await Promise.resolve()
}

/** The live timer that reads the last-typed record (team-front.ts, live.ts POLL_MS), null when none runs. */
function followTimer(rigged: Rig): RigTimer | null {
  return rigged.timers.filter(timer => timer.ms === FOLLOW_MS && !timer.isCancelled).at(-1) ?? null
}

type RigOptions = {
  readonly args?: UiArgs
  readonly env?: Readonly<Record<string, string>>
  readonly cwd?: string
  /** Thrown by every read of the environment, as a process that denies it would. */
  readonly envError?: Error
  readonly store?: MemoryStore
  /** The last-typed file's text at the start; none when not given. */
  readonly lastTyped?: string
  /** The interface the fake teamrig's `tasks` document says it serves; its default (1.6) when not given. */
  readonly tasksInterface?: string
}

/** A store whose every write fails, as one past its quota would. */
class FailingStore extends MemoryStore {
  override update(): Promise<never> {
    return Promise.reject(new Error('store full'))
  }
}

/** Team web's files, its project at /work, read through the fake teamrig as the CLI teamrig named. */
function rig(options: RigOptions = {}): Rig {
  const files = new MemoryFiles()
  files.write('/work/.teamrig.json', JSON.stringify({ team: 'web' }))
  files.write(`${TEAMS}/web/config.json`, JSON.stringify(CONFIG))
  files.write(PATHS.events, EVENTS.join('\n'))
  files.write(`${TEAMS}/shop/config.json`, JSON.stringify(SHOP_CONFIG))
  files.write(SHOP_PATHS.events, SHOP_EVENTS.join('\n'))
  if (options.lastTyped !== undefined) files.write(LAST_TYPED, options.lastTyped)
  const cwd = options.cwd ?? '/work'
  const folders = async (path: string): Promise<string[]> => (path === TEAMS ? ['shop', 'web'] : [])
  const env: Readonly<Record<string, string>> = { TEAMRIG_CLI: CLI_SCRIPT, TEAMRIG_NODE: NODE, ...options.env }
  const read = fakeRead({ env: {}, files, folders, home: HOME, cwd, machineZone: 'UTC' }, () => NOW, options.tasksInterface)
  const store = options.store ?? new MemoryStore(INITIAL_STATE)
  const { envError } = options
  const runs: Ran[] = []
  const spawns: Spawned[] = []
  const timers: RigTimer[] = []
  const team = new TeamFront({
    args: options.args ?? { team: null, session: null },
    env: name => {
      if (envError !== undefined) throw envError
      return env[name]
    },
    files,
    cliFiles: { exists: () => Promise.resolve(false), read: () => Promise.reject(new Error('no file')) },
    run: (argv, init): Promise<CliRun> => {
      runs.push({ argv, init })
      return read(argv)
    },
    spawn: (argv, init) => {
      const child = new ScriptedChild(argv)
      spawns.push({ child, init })
      return child.stream
    },
    store,
    now: () => NOW,
    every: (ms, fn): Timer => {
      const timer = { ms, isCancelled: false, fire: fn }
      timers.push(timer)
      return {
        cancel: () => {
          timer.isCancelled = true
        },
      }
    },
    cwd,
    home: HOME,
    machineZone: 'UTC',
  })
  return { team, store, files, runs, spawns, timers }
}

const settled = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0))

/**
 * Runs the timer that reads the last-typed record, then lets its reads and runs settle until `done` holds, failing
 * after a bounded number of turns.
 */
async function follow(rigged: Rig, done: () => Promise<boolean>): Promise<void> {
  const timer = followTimer(rigged)
  if (timer === null) throw new Error('no follow timer started')
  timer.fire()
  for (let turn = 0; turn < 50; turn += 1) {
    await settled()
    if (await done()) return
  }
  throw new Error('the follow never settled')
}

/** One follow turn that should change nothing: the timer runs and its reads settle. */
async function followIdle(rigged: Rig): Promise<void> {
  const timer = followTimer(rigged)
  if (timer === null) throw new Error('no follow timer started')
  timer.fire()
  for (let turn = 0; turn < 10; turn += 1) await settled()
}

const FOCUS = (): Promise<void> => Promise.resolve()

describe("the UI's command line", () => {
  test('takes the team and the session teamrig starts it with, each null when not named', () => {
    expect(uiArgs(['--team', 'web', '--session', 'api'])).toEqual({ team: 'web', session: 'api' })
    expect(uiArgs(['--team', 'web'])).toEqual({ team: 'web', session: null })
    expect(uiArgs([])).toEqual({ team: null, session: null })
  })

  test('refuses an unknown word, a flag with no value and a session id teamrig would refuse', () => {
    expect(uiArgs(['--teams', 'web'])).toEqual({ problem: 'unknown word "--teams": the UI takes --team <team> and --session <id>' })
    expect(uiArgs(['--team'])).toEqual({ problem: '--team needs a value' })
    expect(uiArgs(['--team', '--session', 'api'])).toEqual({ problem: '--team needs a value' })
    expect(uiArgs(['--session', 'Not A Session'])).toEqual({ problem: '--session "Not A Session" is not a session id' })
  })
})

describe('the teamrig the UI calls back', () => {
  test('is the CLI script teamrig named, else the one the dock finds, else why there is none', async () => {
    const cliFiles = { exists: () => Promise.resolve(false), read: () => Promise.reject(new Error('no file')) }
    expect(await uiCli({ env: name => (name === 'TEAMRIG_CLI' ? CLI_SCRIPT : undefined), cliFiles, home: HOME })).toEqual({ kind: 'found', main: CLI_SCRIPT })
    const missing = await uiCli({ env: () => undefined, cliFiles, home: HOME })
    expect(missing.kind).toBe('missing')
  })

  test('with no CLAUDE_CONFIG_DIR and no Claude Code plugin list, is the teamrig command on the PATH (T5046)', async () => {
    const exists = new Set(['/opt/teamrig/bin/teamrig', '/opt/teamrig/dist/cli/main.js'])
    const cliFiles = { exists: (path: string) => Promise.resolve(exists.has(path)), read: () => Promise.reject(new Error('no file')) }
    const env = (name: string): string | undefined => (name === 'PATH' ? '/usr/bin:/opt/teamrig/bin' : undefined)
    expect(await uiCli({ env, cliFiles, home: HOME })).toEqual({ kind: 'found', main: '/opt/teamrig/dist/cli/main.js' })
  })

  test("takes the PATH's teamrig over the one in Claude Code's plugin list (T5046)", async () => {
    const list = `${HOME}/.claude/plugins/installed_plugins.json`
    const exists = new Set([list, '/cc/teamrig/dist/cli/main.js', '/opt/teamrig/bin/teamrig', '/opt/teamrig/dist/cli/main.js'])
    const cliFiles = {
      exists: (path: string) => Promise.resolve(exists.has(path)),
      read: (path: string) => (path === list ? Promise.resolve(JSON.stringify({ plugins: { 'teamrig@teamrig': [{ installPath: '/cc/teamrig' }] } })) : Promise.reject(new Error('no file'))),
    }
    const env = (name: string): string | undefined => (name === 'PATH' ? '/opt/teamrig/bin' : undefined)
    expect(await uiCli({ env, cliFiles, home: HOME })).toEqual({ kind: 'found', main: '/opt/teamrig/dist/cli/main.js' })
    expect(await uiCli({ env: () => undefined, cliFiles, home: HOME })).toEqual({ kind: 'found', main: '/cc/teamrig/dist/cli/main.js' })
  })

  test("runs the CLI's command line on the Node.js teamrig ran, and any other program as named", () => {
    expect(withNode(['node', CLI_SCRIPT, 'read'], NODE)).toEqual([NODE, CLI_SCRIPT, 'read'])
    expect(withNode(['node', CLI_SCRIPT], undefined)).toEqual(['node', CLI_SCRIPT])
    expect(withNode(['git', 'status'], NODE)).toEqual(['git', 'status'])
  })

  test('names the team on every run of the CLI, and leaves another program and a run with no team as they are', () => {
    expect(withTeam(['node', CLI_SCRIPT, 'read', 'tasks', '--json'], CLI_SCRIPT, 'web')).toEqual(['node', CLI_SCRIPT, 'read', 'tasks', '--json', '--team', 'web'])
    expect(withTeam(['git', 'status'], CLI_SCRIPT, 'web')).toEqual(['git', 'status'])
    expect(withTeam(['node', '/other/script.js'], CLI_SCRIPT, 'web')).toEqual(['node', '/other/script.js'])
    expect(withTeam(['node', CLI_SCRIPT, 'read'], CLI_SCRIPT, null)).toEqual(['node', CLI_SCRIPT, 'read'])
    expect(withTeam(['node', CLI_SCRIPT, 'read'], null, 'web')).toEqual(['node', CLI_SCRIPT, 'read'])
  })
})

describe("the UI's team", () => {
  test("draws the team's tasks from teamrig read, for the session named, and keeps reading them", async () => {
    const { team, store, runs, timers } = rig({ args: { team: null, session: 'api' } })
    await team.start()
    const snapshot = await store.read('snapshot')
    expect(snapshot.problem).toBe(null)
    expect(snapshot.area).toBe('api')
    expect(snapshot.tasks.map(task => task.id)).toEqual(['T1', 'T2'])
    const [first] = runs
    expect(first?.argv.slice(0, 3)).toEqual([NODE, CLI_SCRIPT, 'read'])
    expect(first?.argv).toContain(UI_CONVERSATION)
    expect(first?.argv.slice(-2)).toEqual(['--team', 'web'])
    expect(first?.init.cwd).toBe('/work')
    expect(timers.map(timer => timer.ms).slice(0, 2)).toEqual([TICK_MS, POLL_MS])
  })

  test("draws a task added to the register at the refresher's tick, while the event stream says nothing", async () => {
    const { team, store, runs, files, timers } = rig({ args: { team: null, session: 'api' } })
    await team.start()
    await drain()
    // A register no file of which moved is not read again; the new event moves it.
    const added = createLine('T3', { at: NOW - HOUR, by: 'po', owner: 'api', title: 'Test the route' })
    files.write(PATHS.events, [...EVENTS, added].join('\n'))
    const before = runs.length
    const poll = timers.find(timer => timer.ms === POLL_MS)
    expect(poll?.isCancelled).toBe(false)
    poll?.fire()
    // The tick's read waits out the gap from the refresher's first read.
    for (const gap of timers.filter(timer => timer.ms === GAP_MS && !timer.isCancelled)) gap.fire()
    const taskIds = async (): Promise<string[]> => (await store.read('snapshot')).tasks.map(task => task.id)
    // A read the tick starts runs more turns than one drain gives: wait for its drawing, within a bound.
    for (let round = 0; round < 40 && (await taskIds()).length < 3; round += 1) await drain()
    expect(runs.length).toBeGreaterThan(before)
    expect(runs.at(-1)?.argv.slice(0, 3)).toEqual([NODE, CLI_SCRIPT, 'read'])
    expect(runs.some(ran => ran.argv.includes('events'))).toBe(false)
    expect(await taskIds()).toEqual(['T1', 'T2', 'T3'])
    team.stop()
  })

  /** Starts the UI, moves the register and runs the refresher's tick: the argv of every run, and the runs at start. */
  async function tickedRuns(tasksInterface: string): Promise<{ argvs: readonly (readonly string[])[]; atStart: number }> {
    const { team, store, runs, files, timers } = rig({ args: { team: null, session: 'api' }, tasksInterface })
    await team.start()
    await drain()
    const atStart = runs.length
    files.write(PATHS.events, [...EVENTS, createLine('T3', { at: NOW - HOUR, by: 'po', owner: 'api', title: 'Test the route' })].join('\n'))
    timers.find(timer => timer.ms === POLL_MS)?.fire()
    for (const gap of timers.filter(timer => timer.ms === GAP_MS && !timer.isCancelled)) gap.fire()
    for (let round = 0; round < 40 && (await store.read('snapshot')).tasks.length < 3; round += 1) await drain()
    team.stop()
    return { argvs: runs.map(ran => ran.argv), atStart }
  }

  test('once teamrig says it takes the flag, reads finished tasks only within the days it holds them (T5838)', async () => {
    const { argvs, atStart } = await tickedRuns('1.12')
    // A run of the steps alone asks no tasks, so it names no days: teamrig refuses the flag there.
    const later = argvs.slice(atStart).map(argv => ({ asksTasks: askedOf(argv).documents.includes('tasks'), within: finishedWithinOf(argv) }))
    expect(later.some(run => run.asksTasks)).toBe(true)
    expect(later.filter(run => run.asksTasks).every(run => run.within === String(HELD_DAYS))).toBe(true)
    expect(later.filter(run => !run.asksTasks).every(run => run.within === null)).toBe(true)
  })

  test('never asks a teamrig serving tasks below interface 1.12 for the finished tasks window (T5838)', async () => {
    const { argvs } = await tickedRuns('1.6')
    expect(argvs.length).toBeGreaterThan(1)
    expect(argvs.some(argv => argv.includes('--finished-within'))).toBe(false)
  })

  test("takes the tasks a live publisher wrote from its file, with no run of teamrig read for them (T5837)", async () => {
    const { team, store, runs, files, timers } = rig({ args: { team: null, session: 'api' } })
    await team.start()
    await drain()
    const atStart = runs.length
    // One `teamrig events --publish` of the team (a pane tab's) writes the documents and its live index beside them.
    files.write(`${PUBLISHED}/tasks.json`, JSON.stringify(tasksDocument('published-1', [task('T1'), task('T2'), task('T3')])))
    files.write(`${PUBLISHED}/${INDEX_FILE}`, JSON.stringify({ interface: '1.0', at: new Date(NOW).toISOString(), documents: [{ document: 'tasks', revision: 'published-1' }], inbox: [] }))
    timers.find(timer => timer.ms === POLL_MS)?.fire()
    for (const gap of timers.filter(timer => timer.ms === GAP_MS && !timer.isCancelled)) gap.fire()
    const taskIds = async (): Promise<string[]> => (await store.read('snapshot')).tasks.map(row => row.id)
    for (let round = 0; round < 40 && (await taskIds()).length < 3; round += 1) await drain()
    team.stop()
    expect(await taskIds()).toEqual(['T1', 'T2', 'T3'])
    expect(runs.slice(atStart).some(ran => askedOf(ran.argv).documents.includes('tasks'))).toBe(false)
  })

  test('a move of the published index is drawn by the look alone, with no tick and no run, until a stop (T7917)', async () => {
    const { team, store, runs, files, timers } = rig({ args: { team: null, session: 'api' } })
    await team.start()
    await drain()
    const atStart = runs.length
    files.write(`${PUBLISHED}/tasks.json`, JSON.stringify(tasksDocument('published-1', [task('T1'), task('T2'), task('T3')])))
    files.write(`${PUBLISHED}/${INDEX_FILE}`, JSON.stringify({ interface: '1.0', at: new Date(NOW).toISOString(), documents: [{ document: 'tasks', revision: 'published-1' }], inbox: [] }))
    const looks = timers.filter(timer => timer.ms === LOOK_MS)
    expect(looks).toHaveLength(1)
    looks[0]?.fire()
    await drain()
    for (const gap of timers.filter(timer => timer.ms === FILE_GAP_MS && !timer.isCancelled)) gap.fire()
    const count = async (): Promise<number> => (await store.read('snapshot')).tasks.length
    for (let round = 0; round < 40 && (await count()) < 3; round += 1) await drain()
    expect(await count()).toBe(3)
    expect(runs.slice(atStart).some(ran => askedOf(ran.argv).documents.includes('tasks'))).toBe(false)
    team.stop()
    expect(looks[0]?.isCancelled).toBe(true)
  })

  test("draws the session the environment's TEAMRIG_SESSION names when the command line names none", async () => {
    const { team, store } = rig({ env: { TEAMRIG_SESSION: 'po' } })
    await team.start()
    expect((await store.read('snapshot')).area).toBe('po')
  })

  test("reads the team --team names, from a folder that is no team's project", async () => {
    const { team, store, runs } = rig({ args: { team: 'web', session: null }, cwd: '/elsewhere' })
    await team.start()
    expect((await store.read('snapshot')).tasks.map(task => task.id)).toEqual(['T1', 'T2'])
    expect(runs[0]?.argv.slice(-2)).toEqual(['--team', 'web'])
  })

  test("serves no front of its own before the team is read, and the team's acts after", async () => {
    const { team } = rig()
    expect(team.front(FOCUS)).toBe(NO_TEAM_FRONT)
    await team.start()
    const front = team.front(FOCUS)
    expect(front.ports.acting).not.toBe(null)
    expect(front.ports.pressing).not.toBe(null)
    expect(front.noting).not.toBe(null)
    expect(await front.ports.readFile('notes/missing.md')).toMatchObject({ kind: 'missing' })
  })

  test('with no team here or named, says how to name one, offers no acts and follows nothing', async () => {
    const { team, store, runs, spawns } = rig({ cwd: '/elsewhere' })
    await team.start()
    for (let turn = 0; turn < 10; turn += 1) await settled()
    expect((await store.read('snapshot')).problem).toBe(NO_TEAM_PROBLEM)
    expect(team.front(FOCUS)).toBe(NO_TEAM_FRONT)
    expect(runs).toEqual([])
    expect(spawns).toEqual([])
  })

  test('a start that fails draws why, and still resolves', async () => {
    const { team, store, runs } = rig({ envError: new Error('env denied') })
    await team.start()
    expect((await store.read('snapshot')).problem).toBe('env denied')
    expect(runs).toEqual([])
  })

  test('a start that fails with a store it cannot write still resolves', async () => {
    const { team, runs } = rig({ envError: new Error('env denied'), store: new FailingStore(INITIAL_STATE) })
    await team.start()
    expect(runs).toEqual([])
  })

  test('a stop before the first read is done starts no timer; a stop after cancels them', async () => {
    const early = rig()
    const started = early.team.start()
    early.team.stop()
    await started
    expect(early.timers).toEqual([])

    const late = rig()
    await late.team.start()
    late.team.stop()
    // The register's tick, the refresher's poll, and the follow of the last-typed record (no session was named).
    expect(late.timers.some(timer => timer.ms === FOLLOW_MS)).toBe(true)
    expect(late.timers.every(timer => timer.isCancelled)).toBe(true)
  })
})

/** Lets the UI's reads, runs and follows settle until `done` holds, failing after a bounded number of turns. */
async function until(done: () => Promise<boolean>): Promise<void> {
  for (let turn = 0; turn < 50; turn += 1) {
    if (await done()) return
    await settled()
  }
  throw new Error('the UI never settled')
}

/** The hello frame of teamrig's event stream, one line as `teamrig events --json` writes it. */
function hello(marks: readonly (readonly [string, string])[]): string {
  return `${JSON.stringify({ interface: '1.0', event: 'hello', documents: marks.map(([document, revision]) => ({ document, revision })) })}\n`
}

describe("the UI follows teamrig's event stream (T5066)", () => {
  /** The UI started for session api, once its follower runs: the rig and that follower. */
  async function following(): Promise<{ readonly rigged: Rig; readonly child: ScriptedChild }> {
    const rigged = rig({ args: { team: null, session: 'api' } })
    await rigged.team.start()
    await until(() => Promise.resolve(rigged.spawns.length > 0))
    const [first] = rigged.spawns
    if (first === undefined) throw new Error('no follower started')
    return { rigged, child: first.child }
  }

  test("publishes the team's documents on the Node.js teamrig ran, as the team it reads, in the UI's folder", async () => {
    const { rigged, child } = await following()
    expect(child.argv).toEqual([NODE, CLI_SCRIPT, 'events', '--json', '--publish', '--team', 'web'])
    expect(rigged.spawns[0]?.init).toEqual({ cwd: '/work', env: { TEAMRIG_TEAM: 'web' } })
    rigged.team.stop()
  })

  test('reads the register when a frame marks a document it draws, with no tick of the refresher', async () => {
    const { rigged, child } = await following()
    const added = createLine('T3', { at: NOW - HOUR, by: 'po', owner: 'api', title: 'Test the route' })
    rigged.files.write(PATHS.events, [...EVENTS, added].join('\n'))
    child.write(hello([['tasks', 'moved-1']]))
    const taskIds = async (): Promise<string[]> => (await rigged.store.read('snapshot')).tasks.map(row => row.id)
    await until(async () => {
      // A mark's read waits out the gap from the refresher's first read; the poll is never fired.
      for (const gap of rigged.timers.filter(timer => timer.ms === GAP_MS && !timer.isCancelled)) gap.fire()
      return (await taskIds()).length === 3
    })
    expect(await taskIds()).toEqual(['T1', 'T2', 'T3'])
    rigged.team.stop()
  })

  test("starts no follower while a pane tab's publisher of the team is live", async () => {
    const rigged = rig({ args: { team: null, session: 'api' } })
    rigged.files.write(`${PUBLISHED}/tasks.json`, JSON.stringify(tasksDocument('published-1', [task('T1'), task('T2')])))
    rigged.files.write(`${PUBLISHED}/${INDEX_FILE}`, JSON.stringify({ interface: '1.0', at: new Date(NOW).toISOString(), documents: [{ document: 'tasks', revision: 'published-1' }], inbox: [] }))
    await rigged.team.start()
    for (let turn = 0; turn < 10; turn += 1) await settled()
    expect(rigged.spawns).toEqual([])
    rigged.team.stop()
  })

  test('a stop returns the stream, which ends the follower', async () => {
    const { rigged, child } = await following()
    rigged.team.stop()
    expect(child.returns).toBe(1)
  })
})

describe('the last-typed record (T5101)', () => {
  test('reads the record teamrig writes, and none from a damaged, other-format or unsafe one', () => {
    expect(parseLastTyped(`${typedLine('web', 'po', '2026-11-22T19:00:00.000Z')}\n`)).toEqual({ team: 'web', session: 'po', tab: 'tab-1', at: '2026-11-22T19:00:00.000Z' })
    expect(parseLastTyped('{"v":1,"team":"web"')).toBe(null)
    expect(parseLastTyped(JSON.stringify({ v: 2, team: 'web', session: 'po', tab: 't', at: 'a' }))).toBe(null)
    expect(parseLastTyped(JSON.stringify({ v: 1, team: 'web', session: 'po', tab: 't' }))).toBe(null)
    expect(parseLastTyped(typedLine('../x', 'po', 'a'))).toBe(null)
    expect(parseLastTyped(typedLine('web', 'Not A Session', 'a'))).toBe(null)
    expect(parseLastTyped('[]')).toBe(null)
  })

  test("reads every record teamrig's own formatter writes, so a format change reaches it with the core sync (T5126)", () => {
    const typed = { team: 'web', session: 'po', tab: 'tab-2', at: '2026-12-03T04:00:00.000Z' }
    expect(parseLastTyped(formatLastTyped(typed))).toEqual(typed)
  })
})

describe("the UI follows the session the person last typed in (T5101)", () => {
  const area = async (rigged: Rig): Promise<string | null> => (await rigged.store.read('snapshot')).area

  test("draws the record's session at the start when it is in the UI's team", async () => {
    const rigged = rig({ lastTyped: typedLine('web', 'po', 'at-1') })
    await rigged.team.start()
    expect(await area(rigged)).toBe('po')
  })

  test('a new prompt in another session of its team moves the UI there', async () => {
    const rigged = rig({ lastTyped: typedLine('web', 'po', 'at-1') })
    await rigged.team.start()
    rigged.files.write(LAST_TYPED, typedLine('web', 'api', 'at-2'))
    await follow(rigged, async () => (await area(rigged)) === 'api')
    expect(await area(rigged)).toBe('api')
  })

  test('a session named on the command line or in TEAMRIG_SESSION stays pinned, and nothing is followed', async () => {
    const named = rig({ args: { team: null, session: 'api' }, lastTyped: typedLine('web', 'po', 'at-1') })
    await named.team.start()
    expect(await area(named)).toBe('api')
    expect(followTimer(named)).toBe(null)

    const fromEnv = rig({ env: { TEAMRIG_SESSION: 'lead' }, lastTyped: typedLine('web', 'po', 'at-1') })
    await fromEnv.team.start()
    expect(await area(fromEnv)).toBe('lead')
    expect(followTimer(fromEnv)).toBe(null)
  })

  test("with no --team, starts on the team of the record already there, over the folder's (T5256)", async () => {
    const rigged = rig({ lastTyped: typedLine('shop', 'ops', 'at-1') })
    await rigged.team.start()
    const snapshot = await rigged.store.read('snapshot')
    expect(snapshot.area).toBe('ops')
    expect(snapshot.tasks.map(task => task.id)).toEqual(['T9'])
    expect(rigged.runs.at(-1)?.argv.slice(-2)).toEqual(['--team', 'shop'])
  })

  test('a --team named pins the UI there: a record of another team, at the start or after, is passed over (T5256)', async () => {
    const rigged = rig({ args: { team: 'web', session: null }, lastTyped: typedLine('shop', 'ops', 'at-1') })
    await rigged.team.start()
    expect(rigged.runs.at(-1)?.argv.slice(-2)).toEqual(['--team', 'web'])
    rigged.files.write(LAST_TYPED, typedLine('shop', 'boss', 'at-2'))
    await followIdle(rigged)
    expect(rigged.runs.every(ran => ran.argv.at(-1) === 'web')).toBe(true)
    expect((await rigged.store.read('snapshot')).tasks.map(task => task.id)).toEqual(['T1', 'T2'])
    // A prompt in its own team still moves the session drawn.
    rigged.files.write(LAST_TYPED, typedLine('web', 'api', 'at-3'))
    await follow(rigged, async () => (await area(rigged)) === 'api')
  })

  test('runs the CLI as the team it reads, in TEAMRIG_TEAM, before and after a rebind (T5256)', async () => {
    const rigged = rig({ env: { TEAMRIG_TEAM: 'shop' }, lastTyped: typedLine('web', 'po', 'at-1') })
    await rigged.team.start()
    expect(rigged.runs.length).toBeGreaterThan(0)
    expect(rigged.runs.every(ran => ran.init.env?.['TEAMRIG_TEAM'] === 'web')).toBe(true)
    const before = rigged.runs.length
    rigged.files.write(LAST_TYPED, typedLine('shop', 'ops', 'at-2'))
    await follow(rigged, async () => (await rigged.store.read('snapshot')).tasks.some(task => task.id === 'T9'))
    expect(rigged.runs.slice(before).every(ran => ran.init.env?.['TEAMRIG_TEAM'] === 'shop')).toBe(true)
  })

  test("a new prompt in another team's session rebinds the UI to that team and session", async () => {
    const rigged = rig({ lastTyped: typedLine('web', 'po', 'at-1') })
    await rigged.team.start()
    rigged.files.write(LAST_TYPED, typedLine('shop', 'ops', 'at-2'))
    await follow(rigged, async () => (await rigged.store.read('snapshot')).tasks.some(task => task.id === 'T9'))
    const snapshot = await rigged.store.read('snapshot')
    expect(snapshot.area).toBe('ops')
    expect(snapshot.tasks.map(task => task.id)).toEqual(['T9'])
    expect(rigged.runs.at(-1)?.argv.slice(-2)).toEqual(['--team', 'shop'])
    // The old team's tick, refresher poll and index look are stopped; the new team's run beside the follow.
    const periods = (cancelled: boolean): number[] =>
      rigged.timers.filter(timer => timer.isCancelled === cancelled && timer.ms !== GAP_MS && timer.ms !== FILE_GAP_MS).map(timer => timer.ms).sort((a, b) => a - b)
    expect(periods(true)).toEqual([LOOK_MS, POLL_MS, TICK_MS])
    expect(periods(false)).toEqual([LOOK_MS, FOLLOW_MS, POLL_MS, TICK_MS])
  })

  test('a damaged record, no record and the same prompt again change nothing', async () => {
    const rigged = rig({ lastTyped: typedLine('web', 'po', 'at-1') })
    await rigged.team.start()
    rigged.files.write(LAST_TYPED, '{"v":1,')
    await followIdle(rigged)
    expect(await area(rigged)).toBe('po')
    rigged.files.remove(LAST_TYPED)
    await followIdle(rigged)
    expect(await area(rigged)).toBe('po')
    const runs = rigged.runs.length
    rigged.files.write(LAST_TYPED, typedLine('web', 'po', 'at-1'))
    await followIdle(rigged)
    expect(rigged.runs.length).toBe(runs)
  })
})
