// How teamrig names a session, as the pane checks and draws it (pane#192 slice 6): the rule for its id and the words a
// person reads it by. Each is the interface's own, never taken from the core copy; tests/session-names.test.ts holds
// them equal to the copy's while the copy ships. Pure.

/** teamrig's rule for a session id, which becomes part of a path. */
export const SESSION_NAME = /^[a-z][a-z0-9-]{0,31}$/

/** `name` without its team's prefix; a name that is only the prefix, or another team's, stays whole. */
function bareName(team: string, name: string): string {
  const prefix = `${team}-`
  return name.startsWith(prefix) && name.length > prefix.length ? name.slice(prefix.length) : name
}

/** A session as people read it, its team once, in brackets: `[app] lead` for `app-lead` of team app. */
export function sessionDisplay(team: string, name: string): string {
  return `[${team}] ${bareName(team, name)}`
}
