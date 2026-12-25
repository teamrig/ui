/**
 * The plugin's old name, kept installable (T2780). Claude Code keys an install by `plugin@marketplace`, and an existing
 * install keeps its marketplace's old name for good, so dropping the `teamrig-pane` entry would break every install
 * made before the rename. The marketplace lists both names; `teamrig-pane` is a generated copy of the plugin's runtime
 * files with its own name written in, because an install copies only the plugin's own folder. The release branch is
 * main's commit, so the copy is committed, and `--check` fails the gate when it differs from what this writes.
 */

/** The plugin folder the copy is made from, `/`-separated from the repo root. */
export const SOURCE_DIR = 'plugins/teamrig-ui';
/** The folder the old-name copy is written to. */
export const COPY_DIR = 'plugins/teamrig-pane';
/** The name the plugin had, which the copy carries. */
export const OLD_NAME = 'teamrig-pane';
/** The plugin's name now. */
export const NEW_NAME = 'teamrig-ui';

/**
 * What an install runs or reads, as paths in the plugin folder: a folder ends in `/`. Tests, maintainer scripts, the
 * dedicated UI (teamrig ui fetches its own build) and the typecheck stubs stay out.
 */
export const COPIED: readonly string[] = ['.claude-plugin/plugin.json', '.claude-plugin/icon.png', '.gitattributes', 'README.md', 'hooks/', 'skills/', 'types/'];

/** Whether a path in the plugin folder belongs in the copy. */
export function isCopied(path: string): boolean {
  return COPIED.some((entry) => (entry.endsWith('/') ? path.startsWith(entry) : path === entry));
}

/** One place the plugin writes its own name, rewritten in the copy. */
export interface Rewrite {
  /** The file, as a path in the plugin folder. */
  readonly file: string;
  /** The exact text naming the plugin. */
  readonly from: string;
  readonly to: string;
  /** 'one': it occurs exactly once; 'every': at least once, every occurrence is rewritten. */
  readonly count: 'one' | 'every';
}

/**
 * Where the plugin names itself: its manifest, the identity module (dock id, command, lines), the $.state atoms the
 * engine's scan reads as literals, and the typed state those atoms are checked against. An anchor that no longer
 * matches fails the copy, so a moved name is found at the gate, never shipped under the new name.
 */
export const REWRITES: readonly Rewrite[] = [
  { file: '.claude-plugin/plugin.json', from: `"name": "${NEW_NAME}"`, to: `"name": "${OLD_NAME}"`, count: 'one' },
  { file: 'hooks/identity.ts', from: `export const PLUGIN = '${NEW_NAME}'`, to: `export const PLUGIN = '${OLD_NAME}'`, count: 'one' },
  // The copy stands down when teamrig-ui is loaded beside it, so a person with both gets one dock (hooks/successor.ts).
  {
    file: 'hooks/identity.ts',
    from: 'export const SUCCESSOR: string | null = null',
    to: `export const SUCCESSOR: string | null = '${NEW_NAME}'`,
    count: 'one',
  },
  { file: 'hooks/register.tsx', from: `{ plugin: '${NEW_NAME}', key: `, to: `{ plugin: '${OLD_NAME}', key: `, count: 'every' },
  { file: 'types/index.d.ts', from: `'${NEW_NAME}': {`, to: `'${OLD_NAME}': {`, count: 'one' },
];

/** Applies one rewrite to a file's text; throws when its anchor does not occur as the rewrite says. */
export function applyRewrite(text: string, rewrite: Rewrite): string {
  const found = text.split(rewrite.from).length - 1;
  const fits = rewrite.count === 'one' ? found === 1 : found >= 1;
  if (!fits) {
    const wanted = rewrite.count === 'one' ? 'exactly once' : 'at least once';
    throw new Error(`${SOURCE_DIR}/${rewrite.file} holds ${JSON.stringify(rewrite.from)} ${found} time(s), not ${wanted}: update REWRITES in tools/release/old-name.ts`);
  }
  return text.split(rewrite.from).join(rewrite.to);
}

/**
 * The copy's files, by path in the plugin folder, from the plugin's files by the same paths: the copied ones, each
 * with its rewrites applied. Throws when a rewrite's file is missing or its anchor does not match.
 */
export function copyOf(sources: ReadonlyMap<string, string>, rewrites: readonly Rewrite[] = REWRITES): Map<string, string> {
  const copy = new Map<string, string>();
  for (const [path, text] of sources) {
    if (isCopied(path)) copy.set(path, text);
  }
  for (const rewrite of rewrites) {
    const text = copy.get(rewrite.file);
    if (text === undefined) throw new Error(`${SOURCE_DIR}/${rewrite.file} is missing, or not in COPIED: update REWRITES in tools/release/old-name.ts`);
    copy.set(rewrite.file, applyRewrite(text, rewrite));
  }
  return copy;
}

/** How the copy on disk differs from the one `copyOf` makes, one line per file, sorted; empty when they are equal. */
export function copyDrift(expected: ReadonlyMap<string, string>, actual: ReadonlyMap<string, string>): string[] {
  const paths = [...new Set([...expected.keys(), ...actual.keys()])].sort();
  const drift: string[] = [];
  for (const path of paths) {
    const want = expected.get(path);
    const have = actual.get(path);
    if (want === undefined) drift.push(`${COPY_DIR}/${path}: not in ${SOURCE_DIR}'s copy; remove it`);
    else if (have === undefined) drift.push(`${COPY_DIR}/${path}: missing`);
    else if (want !== have) drift.push(`${COPY_DIR}/${path}: differs from ${SOURCE_DIR}/${path}`);
  }
  return drift;
}
