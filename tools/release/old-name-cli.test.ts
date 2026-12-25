import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TempRepo } from '../lib/temp-repo.ts';

const CLI = fileURLToPath(new URL('./old-name-cli.ts', import.meta.url));
/** identity.ts holds each line the copy rewrites once. */
const IDENTITY = "export const PLUGIN = 'teamrig-ui'\nexport const SUCCESSOR: string | null = null\n";

describe('old-name cli', () => {
  let repo: TempRepo;
  const read = (path: string): string => readFileSync(join(repo.dir, ...path.split('/')), 'utf8');

  beforeEach(() => {
    repo = new TempRepo('old-name').init();
    repo.write('.gitignore', 'plugins/*/.claude-plugin/types/\n');
    repo.write('plugins/teamrig-ui/.claude-plugin/plugin.json', '{\n  "name": "teamrig-ui"\n}\n');
    repo.write('plugins/teamrig-ui/.claude-plugin/types/engine.d.ts', 'written by the engine, ignored\n');
    repo.write('plugins/teamrig-ui/hooks/identity.ts', IDENTITY);
    repo.write('plugins/teamrig-ui/hooks/register.tsx', "atom({ plugin: 'teamrig-ui', key: 'a' })\n");
    repo.write('plugins/teamrig-ui/types/index.d.ts', "'teamrig-ui': {}\n");
    repo.write('plugins/teamrig-ui/tests/pane.test.ts', 'left out\n');
  });
  afterEach(() => repo.remove());

  it('writes the copy, which --check then passes', () => {
    const written = repo.run(CLI);
    assert.equal(written.status, 0, written.stderr);
    assert.match(written.stdout, /^old-name: wrote plugins\/teamrig-pane \(4 file\(s\), 4 changed\)/);
    assert.equal(read('plugins/teamrig-pane/.claude-plugin/plugin.json'), '{\n  "name": "teamrig-pane"\n}\n');
    assert.equal(read('plugins/teamrig-pane/hooks/identity.ts'), "export const PLUGIN = 'teamrig-pane'\nexport const SUCCESSOR: string | null = 'teamrig-ui'\n");
    assert.equal(repo.has('plugins/teamrig-pane/tests/pane.test.ts'), false);
    assert.equal(repo.has('plugins/teamrig-pane/.claude-plugin/types/engine.d.ts'), false);
    const checked = repo.run(CLI, ['--check']);
    assert.equal(checked.status, 0, checked.stderr);
    assert.match(checked.stdout, /^old-name: plugins\/teamrig-pane matches plugins\/teamrig-ui \(4 file\(s\)\)/);
  });

  it('copies a file that is not text byte for byte, beside text past ASCII', () => {
    const icon = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe, 0xc3]);
    writeFileSync(join(repo.dir, 'plugins', 'teamrig-ui', '.claude-plugin', 'icon.png'), icon);
    repo.write('plugins/teamrig-ui/README.md', 'a fold is marked \u25b8\n');
    const written = repo.run(CLI);
    assert.equal(written.status, 0, written.stderr);
    assert.deepEqual(readFileSync(join(repo.dir, 'plugins', 'teamrig-pane', '.claude-plugin', 'icon.png')), icon);
    assert.equal(read('plugins/teamrig-pane/README.md'), 'a fold is marked \u25b8\n');
    assert.equal(repo.run(CLI, ['--check']).status, 0);
  });

  it('fails --check on a stale or extra file, and a write brings the copy back', () => {
    repo.run(CLI);
    repo.write('plugins/teamrig-ui/hooks/identity.ts', `${IDENTITY}// changed\n`);
    repo.write('plugins/teamrig-pane/hooks/stray.ts', 'stray\n');
    const checked = repo.run(CLI, ['--check']);
    assert.equal(checked.status, 1, checked.stderr);
    assert.match(checked.stdout, /run npm run old-name and commit it:\n {2}plugins\/teamrig-pane\/hooks\/identity\.ts: differs from plugins\/teamrig-ui\/hooks\/identity\.ts\n {2}plugins\/teamrig-pane\/hooks\/stray\.ts: not in plugins\/teamrig-ui's copy; remove it\n$/);
    assert.equal(repo.run(CLI).status, 0);
    assert.equal(repo.has('plugins/teamrig-pane/hooks/stray.ts'), false);
    assert.equal(repo.run(CLI, ['--check']).status, 0);
  });

  it('exits 2 with the reason when a rewrite anchor is gone', () => {
    repo.write('plugins/teamrig-ui/hooks/identity.ts', "export const NAME = 'teamrig-ui'\n");
    const result = repo.run(CLI, ['--check']);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^old-name: plugins\/teamrig-ui\/hooks\/identity\.ts holds .* 0 time\(s\), not exactly once/);
  });
});
