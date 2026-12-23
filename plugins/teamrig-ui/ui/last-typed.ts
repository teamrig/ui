// Where the person last typed a prompt, in any team on this host: teamrig's prompt hook writes it for each prompt a
// person sent, never for one teamrig submitted to wake a tab (teamrig's src/sessions/last-typed.ts, T5101), in
// `<kit home>/last-typed.json`, replaced whole. The UI reads it to follow the person from session to session; a
// missing, damaged or other-format file reads as no record. The format is teamrig's own, copied into hooks/core, so a
// format change reaches the pane with the next core sync instead of a parser of its own falling behind (T5126).
import { LAST_TYPED_FILE, parseLastTyped as parseRecord, type LastTyped } from '../hooks/core/sessions/last-typed-format'
import { TEAM_ID } from '../hooks/places'
import type { Files } from '../hooks/source'
import { SESSION_NAME } from '../hooks/session-names'

export type { LastTyped }

/** The file's record, or null when it is damaged, from another format, or names an id teamrig would refuse. */
export function parseLastTyped(text: string): LastTyped | null {
  const record = parseRecord(text)
  // Both become part of a path or a pin, so an id teamrig would refuse is no record.
  return record !== undefined && TEAM_ID.test(record.team) && SESSION_NAME.test(record.session) ? record : null
}

/** The record in `<kitHome>/last-typed.json`; null when there is no kit home, no file or no readable record. */
export async function readLastTyped(files: Pick<Files, 'read'>, kitHome: string | null): Promise<LastTyped | null> {
  if (kitHome === null) return null
  const text = await files.read(`${kitHome}/${LAST_TYPED_FILE}`).catch(() => null)
  return text === null ? null : parseLastTyped(text)
}
