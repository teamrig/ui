// The plugin contract (types/index.d.ts) cannot import, so it spells out unions another file owns. A constant typed
// `Same<TheContracts, TheOwners>` and set to `true` fails a typecheck (an editor, tsc) the day the two part.

/** True only when A and B are the same union. */
export type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
