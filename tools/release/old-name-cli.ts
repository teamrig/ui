import { existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { EXIT_CLEAN, EXIT_FINDINGS } from '../lib/exit.ts';
import { createGit } from '../lib/git.ts';
import { runMain } from '../lib/run-main.ts';
import { COPY_DIR, copyDrift, copyOf, OLD_NAME, SOURCE_DIR } from './old-name.ts';

/**
 * One character per byte, so a file that is not text (the icon) is copied whole; the rewrites' anchors are ASCII, which
 * reads the same in it.
 */
const BYTES = 'latin1';

/**
 * Writes plugins/teamrig-pane, the old name's copy of plugins/teamrig-ui (old-name.ts), or with `--check` fails when
 * the committed copy differs. Reads the files git tracks or would add under each folder (ignored ones, such as the
 * types the engine writes into .claude-plugin/types, never count), by their paths in the folder.
 */
async function main(): Promise<number> {
  const { values } = parseArgs({ options: { check: { type: 'boolean', default: false } }, strict: true, allowPositionals: false });
  const root = realpathSync(process.cwd());
  const git = createGit(root);
  const onDisk = (relative: string): string => join(root, ...relative.split('/'));

  /** The files under `dir`, by their `/`-separated path in it. */
  async function filesIn(dir: string): Promise<Map<string, string>> {
    const listed = await git.text(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', dir]);
    const paths = [...new Set(listed.split('\0'))].filter((path) => path.startsWith(`${dir}/`) && existsSync(onDisk(path)));
    return new Map(paths.map((path) => [path.slice(dir.length + 1), readFileSync(onDisk(path), BYTES)]));
  }

  const expected = copyOf(await filesIn(SOURCE_DIR));
  const actual = await filesIn(COPY_DIR);
  const drift = copyDrift(expected, actual);
  if (values.check) {
    if (drift.length === 0) {
      console.log(`old-name: ${COPY_DIR} matches ${SOURCE_DIR} (${expected.size} file(s))`);
      return EXIT_CLEAN;
    }
    console.log(`old-name: ${COPY_DIR}, the ${OLD_NAME} entry, differs from what ${SOURCE_DIR} makes; run npm run old-name and commit it:`);
    drift.forEach((line) => console.log(`  ${line}`));
    return EXIT_FINDINGS;
  }
  for (const path of actual.keys()) {
    if (!expected.has(path)) rmSync(onDisk(`${COPY_DIR}/${path}`));
  }
  for (const [path, text] of expected) {
    const target = onDisk(`${COPY_DIR}/${path}`);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text, BYTES);
  }
  console.log(`old-name: wrote ${COPY_DIR} (${expected.size} file(s), ${drift.length} changed)`);
  return EXIT_CLEAN;
}

process.exitCode = await runMain('old-name', main, (line) => console.error(line));
