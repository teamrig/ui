// The documents one `teamrig events --json --publish` keeps written for its whole team (T5655): every open tab read
// the register through its own `teamrig read` runs, a `node` start each, so a host with many tabs spent its CPU on
// starts that built the same documents. The publisher writes each team-wide document to
// `<team state>/documents/<document>.json`, the one line `read --json` prints, and `index.json` beside them naming
// when it last wrote (its heartbeat), the revision of each document and of each session's inbox. An index older than
// PUBLISHER_STALE_MS is a publisher that ended without removing it, so it is not read at all. Reads files only; runs
// nothing.
import { messageOf } from './errors'
import { isRecord, parseDocument, parseInterface, SERVED_MAJOR, type DocumentName, type ReadDocument } from './read-document'
import { shownText } from './shown-text'
import { slashed, type Files } from './source'

/** The folder under the team's state the publisher writes. */
export const DOCUMENTS_FOLDER = 'documents'

/** The publisher's index of what it wrote. */
export const INDEX_FILE = 'index.json'

/**
 * How old an index may be and still be a live publisher's: it rewrites it each 30 s, so past 75 s it missed two
 * beats and has ended (core's PUBLISHER_STALE_MS). A clock this far ahead is no live one's either.
 */
export const PUBLISHER_STALE_MS = 75_000

/** What a live publisher's index says. */
export type PublishedIndex = {
  /** When it last wrote the index, in ms since the epoch. */
  readonly at: number
  /** The revision of each document it publishes, by document name. */
  readonly revisions: ReadonlyMap<string, string>
  /** When each document's file was built, in ms, by document name; none for an entry that gives no time. */
  readonly builtAt: ReadonlyMap<string, number>
  /** The revision of each session's inbox, by session id; null for one it could not build. */
  readonly inbox: ReadonlyMap<string, string | null>
  /** When each session's inbox file was built, in ms, by session id; none for an inbox no file holds. */
  readonly inboxBuiltAt: ReadonlyMap<string, number>
}

/** One published document read: the document, or why it cannot be. */
export type PublishedRead = { readonly kind: 'document'; readonly document: ReadDocument } | { readonly kind: 'unreadable'; readonly reason: string }

function unreadable(reason: string): PublishedRead {
  return { kind: 'unreadable', reason: shownText(reason) }
}

/** The revisions an index's `documents` list names; an entry with no name or no revision is passed over. */
function revisionsOf(value: unknown): Map<string, string> {
  const revisions = new Map<string, string>()
  if (!Array.isArray(value)) return revisions
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const { document, revision } = entry
    if (typeof document === 'string' && typeof revision === 'string') revisions.set(document, revision)
  }
  return revisions
}

/** The build times `value`'s entries give, by the name each has under `key`; an entry with no name or no time is passed over. */
function builtAtOf(value: unknown, key: 'document' | 'session'): Map<string, number> {
  const built = new Map<string, number>()
  if (!Array.isArray(value)) return built
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const name = entry[key]
    const stamp = entry['at']
    const at = typeof stamp === 'string' ? Date.parse(stamp) : Number.NaN
    if (typeof name === 'string' && name !== '' && !Number.isNaN(at)) built.set(name, at)
  }
  return built
}

/** The inbox revisions an index's `inbox` list names, by session; a revision that is no text is none. */
function inboxOf(value: unknown): Map<string, string | null> {
  const inbox = new Map<string, string | null>()
  if (!Array.isArray(value)) return inbox
  for (const entry of value) {
    if (!isRecord(entry)) continue
    const { session, revision } = entry
    if (typeof session === 'string' && session !== '') inbox.set(session, typeof revision === 'string' ? revision : null)
  }
  return inbox
}

/**
 * The index `value` is, when it is a live publisher's at `now`: of the served major, with a time no further than
 * PUBLISHER_STALE_MS from `now` either way. Null for anything else.
 */
export function parseIndex(value: unknown, now: number): PublishedIndex | null {
  if (!isRecord(value)) return null
  const version = parseInterface(value['interface'])
  if (version === null || version.major !== SERVED_MAJOR) return null
  const stamp = value['at']
  const at = typeof stamp === 'string' ? Date.parse(stamp) : Number.NaN
  if (Number.isNaN(at) || Math.abs(now - at) >= PUBLISHER_STALE_MS) return null
  const { documents, inbox } = value
  return {
    at,
    revisions: revisionsOf(documents),
    builtAt: builtAtOf(documents, 'document'),
    inbox: inboxOf(inbox),
    inboxBuiltAt: builtAtOf(inbox, 'session'),
  }
}

/** The document `text` holds when it is the one line of `name` a publisher writes. */
export function parsePublished(text: string, name: DocumentName): PublishedRead {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return unreadable(`teamrig's published ${name} is no JSON`)
  }
  const read = parseDocument(value)
  if (read.kind === 'unreadable') return unreadable(`teamrig's published ${name}: ${read.reason}`)
  if (read.kind === 'passed-over' || read.document.name !== name) return unreadable(`teamrig's published ${name} holds another document`)
  if (read.document.isUnchanged) return unreadable(`teamrig's published ${name} holds no document`)
  return read
}

/** What a reader of the published documents serves: the live index, and each document's file. */
export type PublishedPort = {
  look(now: number): Promise<PublishedIndex | null>
  document(name: DocumentName): Promise<PublishedRead>
}

/** Reads what the publisher of one team wrote under its state folder. */
export class PublishedReader implements PublishedPort {
  private readonly files: Pick<Files, 'read'>
  private readonly folder: string

  /** `stateDir` is the team's state folder: the one holding events.jsonl (RegisterDirs.tasksDir). */
  constructor(files: Pick<Files, 'read'>, stateDir: string) {
    this.files = files
    this.folder = `${slashed(stateDir)}/${DOCUMENTS_FOLDER}`
  }

  /** The live publisher's index at `now`; null when none is there, it cannot be read, or it is stale. */
  async look(now: number): Promise<PublishedIndex | null> {
    try {
      const value: unknown = JSON.parse(await this.files.read(`${this.folder}/${INDEX_FILE}`))
      return parseIndex(value, now)
    } catch {
      return null
    }
  }

  /** The published document `name`, or why it cannot be read. */
  async document(name: DocumentName): Promise<PublishedRead> {
    let text: string
    try {
      text = await this.files.read(`${this.folder}/${name}.json`)
    } catch (error) {
      return unreadable(`cannot read teamrig's published ${name}: ${messageOf(error)}`)
    }
    return parsePublished(text, name)
  }
}
