// The Teams tab's source (T780, T4742). LiveTeam puts teamrig's `sessions` document, as the pane last read it
// (document-source.ts), into the tree (team.ts teamTree, at the pane's clock's now) and writes it only when it
// changed, looking every POLL_MS (live.ts) and only while the tab shows, as the Log view's LiveLog does. Before a
// document is held the tab says it is reading; no team file stands in for one. The pane's own team's register tasks,
// its sessions' cards on the owner and their tasks counted (task-counts.ts) go with it, and each team's week from
// its week file (team-weeks.ts, T1713); a peer team's register is not the pane's, so its sessions show none of them.
// A team folder teamrig could not serve is left out and named with teamrig's reason (T1234); the others draw on.
import type { TeamView } from '../types'
import type { TeamWeekSummary } from './core/read/index'
import { POLL_MS, type Timer } from './live'
import type { SessionsRead } from './sessions-document'
import { teamTree, type TeamRegister } from './team'

export type TeamPorts = {
  /** teamrig's `sessions` document as the pane last read it; null before the first one. */
  sessions: () => SessionsRead | null
  /** Each of the teams' own week, by team id, a team with none absent (team-weeks.ts). */
  weeks: (teams: readonly string[]) => Promise<ReadonlyMap<string, TeamWeekSummary>>
  /** The pane's own team's register tasks, its sessions' cards on the owner and their tasks counted, as the pane last read them. */
  register: () => Promise<TeamRegister>
  /** True while the pane shows the Teams tab, open (not minimized). */
  isShown: () => Promise<boolean>
  publish: (view: TeamView) => Promise<void>
  /** The time now, epoch ms: which week files are for the week still running, and how far it is. */
  now: () => Promise<number>
}

/** Why a read failed, as one line. */
function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Reads the team tree again while the Teams tab shows, and writes it when it changed. */
export class LiveTeam {
  /** The pane's own team. */
  private readonly team: string
  private readonly ports: TeamPorts
  private timers: Timer[] = []
  private isPolling = false
  /** The view last written, as JSON: a read that finds the same tree writes nothing. */
  private shown: string | null = null

  constructor(team: string, ports: TeamPorts) {
    this.team = team
    this.ports = ports
  }

  startTimers(every: (ms: number, fn: () => void) => Timer): void {
    this.stop()
    this.timers = [every(POLL_MS, () => void this.poll())]
  }

  stop(): void {
    for (const timer of this.timers) timer.cancel()
    this.timers = []
  }

  /** Reads the tree again, when the tab shows. */
  async poll(): Promise<void> {
    try {
      if (await this.ports.isShown()) await this.refresh()
    } catch {
      // The next poll asks again.
    }
  }

  /** Reads the tree again and writes it when it changed. */
  async refresh(): Promise<void> {
    if (this.isPolling) return
    this.isPolling = true
    try {
      const view = await this.read()
      const json = JSON.stringify(view)
      if (json !== this.shown) {
        await this.ports.publish(view)
        this.shown = json
      }
    } catch {
      // A failed write is written by the next poll, which finds the view still unwritten.
    } finally {
      this.isPolling = false
    }
  }

  /**
   * The tree of the `sessions` document held now, each team teamrig could not serve left out and named with
   * teamrig's reason; that it is not read yet, before a document; or why the register or the weeks could not be read.
   */
  private async read(): Promise<TeamView> {
    try {
      const read = this.ports.sessions()
      if (read === null) return { kind: 'reading' }
      const registers = new Map([[this.team, await this.ports.register()]])
      const weeks = await this.ports.weeks(read.teams.map(team => team.id))
      const root = teamTree({ read, own: this.team, registers, weeks, now: await this.ports.now() })
      // teamrig serves no last read of a folder it cannot read, so a failed team is never drawn.
      return { kind: 'tree', root, failures: read.failures.map(failure => ({ ...failure, isLastRead: false })) }
    } catch (error) {
      return { kind: 'failed', reason: reasonOf(error) }
    }
  }
}
