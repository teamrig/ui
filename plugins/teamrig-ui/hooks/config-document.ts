// The team's settings from teamrig's `config` document (T4742): the config keys the pane's views read, each taken
// from the row teamrig serves for it, into the settings the views already take (types/index.d.ts TeamSettings), so
// nothing downstream changes with where a setting came from. The document serves every key of the team config as a
// row under its dotted path; the pane asks for the few it draws with and never looks at the rest, so a key a later
// teamrig adds passes through unseen. A row teamrig marks with a `problem` holds a value its config check refused,
// which teamrig itself reads as the default: the pane takes the row's `default` there, so both rank and count alike.
// Every setting asked for here is one some drawing needs, so one that is missing or of another type makes the
// document unreadable, naming its path, rather than a view drawn from a guess. The zone is the document's own
// `timeZone`, which teamrig already settled (the config's, else the machine's). With no team the document names the
// machine's teams to join, which the not-set-up view lists. An `unchanged` answer holds no settings, so it is never
// handed here. Pure.
import type { LevelName, LevelNames, TeamSettings } from '../types'
import { DEFAULT_LEVEL_NAMES } from './core/register/level-names'
import { Fields, isList, type BodyRead } from './document-fields'
import { isRecord, type InterfaceVersion, type ReadDocument } from './read-document'

/** What the `config` document says: a team's settings, or with no team the machine's teams to join one of. */
export type SettingsRead =
  | { readonly kind: 'team'; readonly team: string; readonly settings: TeamSettings }
  | { readonly kind: 'no-team'; readonly teams: readonly string[]; readonly timeZone: string }

/**
 * What teamrig reads each served key as, by its path: the row's `value`, or its `default` on a row marked with a
 * `problem`. An entry that is no row, or names no path, is passed over; of two rows with one path the later holds.
 */
function servedValues(rows: readonly unknown[]): ReadonlyMap<string, unknown> {
  const values = new Map<string, unknown>()
  for (const row of rows) {
    if (!isRecord(row)) continue
    const path = row['path']
    if (typeof path !== 'string') continue
    values.set(path, typeof row['problem'] === 'string' ? row['default'] : row['value'])
  }
  return values
}

/**
 * The served settings, read one path at a time with the type its drawing takes, the paths that could not be read
 * noted as `setting <path>`. A value is read through a record of its one field, keyed by the path asked: that path
 * is the pane's own word, so no served path is ever made a key of an object.
 */
class Settings {
  private readonly values: ReadonlyMap<string, unknown>
  private readonly noted: string[]

  constructor(values: ReadonlyMap<string, unknown>) {
    this.values = values
    this.noted = []
  }

  /** The settings that could not be read, in the order they were asked. */
  get bad(): readonly string[] {
    return [...this.noted]
  }

  text(path: string): string {
    return this.at(path).text(path)
  }

  number(path: string): number {
    return this.at(path).number(path)
  }

  flag(path: string): boolean {
    return this.at(path).flag(path)
  }

  numbers(path: string): readonly number[] {
    return this.at(path).numbers(path)
  }

  private at(path: string): Fields {
    return new Fields({ [path]: this.values.get(path) }, 'setting ', this.noted)
  }
}

/**
 * The config section that ranks tasks: `priorities`, which a teamrig from before config version 11 serves as `focus`
 * with the same keys inside (T7637). Settled once for the whole document, so no setting is ever taken from the other.
 */
type RankingSection = 'priorities' | 'focus'

function rankingSectionOf(values: ReadonlyMap<string, unknown>): RankingSection {
  const paths = [...values.keys()]
  const isServed = (section: RankingSection): boolean => paths.some(path => path.startsWith(`${section}.`))
  return !isServed('priorities') && isServed('focus') ? 'focus' : 'priorities'
}

/** The settings the views take, each from its config key, the ranking ones from `section`, in the team's zone. */
function teamSettings(served: Settings, section: RankingSection, timeZone: string, levelNames: LevelNames): TeamSettings {
  return {
    notPickedUpAfterHours: served.number('register.check.notPickedUpAfterHours'),
    timeZone,
    levelNames,
    ownerSource: served.text('register.ownerSource'),
    requireDecisionCard: served.flag('register.requireDecisionCard'),
    focus: {
      defaultClass: served.text(`${section}.defaultClass`),
      roadmapClass: served.text(`${section}.roadmapClass`),
      maintenanceClass: served.text(`${section}.maintenanceClass`),
      parkAfterDays: served.number(`${section}.parkAfterDays`),
      score: {
        rankValues: served.numbers(`${section}.score.rankValues`),
        roadmapUnranked: served.number(`${section}.score.roadmapUnranked`),
        maintenanceValue: served.number(`${section}.score.maintenanceValue`),
        maintenanceBug: served.number(`${section}.score.maintenanceBug`),
        maintenanceCritical: served.number(`${section}.score.maintenanceCritical`),
        improvementsValue: served.number(`${section}.score.improvementsValue`),
        overdueValue: served.number(`${section}.score.overdueValue`),
        dueSoonValue: served.number(`${section}.score.dueSoonValue`),
        dueSoonDays: served.number(`${section}.score.dueSoonDays`),
        unblocksShare: served.number(`${section}.score.unblocksShare`),
        ownerOrderValues: served.numbers(`${section}.score.ownerOrderValues`),
        defaultSizePct: served.number(`${section}.score.defaultSizePct`),
        minSizePct: served.number(`${section}.score.minSizePct`),
      },
      expedite: { critical: served.flag(`${section}.expedite.critical`), ownerP1: served.flag(`${section}.expedite.ownerP1`) },
    },
  }
}

/**
 * The level names the document serves since interface 1.26; teamrig's own words from an older one, and when a label
 * cannot be read: a label is no reason to draw no tasks.
 */
function levelNamesOf(document: ReadDocument): LevelNames {
  const head = new Fields(document.fields)
  const names = head.partOrNull('levelNames')
  if (names === null) return DEFAULT_LEVEL_NAMES
  const label = (level: keyof LevelNames): LevelName => {
    const name = names.part(level)
    return { singular: name.text('singular'), plural: name.text('plural') }
  }
  const read: LevelNames = { goal: label('goal'), feature: label('feature'), task: label('task'), subtask: label('subtask') }
  return head.bad.length === 0 ? read : DEFAULT_LEVEL_NAMES
}

function unreadable(why: string): BodyRead<SettingsRead> {
  return { kind: 'unreadable', reason: `teamrig's config document ${why}` }
}

/** The interface minor whose setting keys the pane was last checked against, and the first teamrig that serves it. */
const CHECKED_MINOR = 22
const CHECKED_TEAMRIG = '0.579.0'

/**
 * The one side to update when a setting cannot be read, with the version it needs: a teamrig from before the keys the
 * pane was checked against is the older side, and one that serves them or later ones has moved past this pane.
 */
function updateFor({ major, minor }: InterfaceVersion): string {
  return minor < CHECKED_MINOR
    ? `update teamrig to ${CHECKED_TEAMRIG} or later`
    : `update teamrig-ui to a version that reads teamrig interface ${major}.${minor}`
}

/**
 * What `document` says of the team's settings; unreadable with no team field, team list, zone or setting list, which
 * every `config` document of this major holds, and with a setting the pane draws with missing or of another type.
 * An empty setting list is a teamrig that could not read its own config schema, which no update of the pane mends.
 */
export function configOf(document: ReadDocument): BodyRead<SettingsRead> {
  const head = new Fields(document.fields)
  const team = head.textOrNull('team')
  const teams = head.texts('teams')
  const timeZone = head.text('timeZone')
  const [missing] = head.bad
  if (missing !== undefined) return unreadable(`cannot be read (${missing}): update teamrig`)
  const rows = document.fields['settings']
  if (!isList(rows)) return unreadable('holds no setting list: update teamrig')
  if (team === null) return { kind: 'read', value: { kind: 'no-team', teams, timeZone }, problems: [] }
  if (rows.length === 0) return unreadable('holds no setting: reinstall teamrig')
  const values = servedValues(rows)
  const served = new Settings(values)
  const settings = teamSettings(served, rankingSectionOf(values), timeZone, levelNamesOf(document))
  const [unread] = served.bad
  if (unread !== undefined) return unreadable(`cannot be read (${unread}): ${updateFor(document.interface)}`)
  return { kind: 'read', value: { kind: 'team', team, settings }, problems: [] }
}
