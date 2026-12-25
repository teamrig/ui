import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { applyRewrite, COPY_DIR, copyDrift, copyOf, isCopied, REWRITES, SOURCE_DIR, type Rewrite } from './old-name.ts';

/** The plugin's files where the real REWRITES find their anchors, plus ones the copy leaves out. */
function pluginFiles(): Map<string, string> {
  return new Map([
    ['.claude-plugin/plugin.json', '{\n  "name": "teamrig-ui",\n  "version": "1.2.3"\n}\n'],
    ['.claude-plugin/icon.png', 'the icon'],
    ['.gitattributes', 'hooks/core/*.ts text eol=lf\n'],
    ['README.md', '# teamrig-ui\n'],
    ['hooks/identity.ts', "export const PLUGIN = 'teamrig-ui'\nexport const SUCCESSOR: string | null = null\n"],
    ['hooks/register.tsx', "atom({ plugin: 'teamrig-ui', key: 'a' })\natom({ plugin: 'teamrig-ui', key: 'b' })\nupdate teamrig-ui\n"],
    ['hooks/core/read.ts', 'export const x = 1\n'],
    ['skills/teamrig-ui-guide/SKILL.md', 'the teamrig-ui guide\n'],
    ['types/index.d.ts', "interface PluginState {\n  'teamrig-ui': { size: number }\n}\n"],
    ['tests/pane.test.ts', 'test\n'],
    ['scripts/golden.ts', 'script\n'],
    ['ui/main.ts', 'ui\n'],
    ['typecheck/claude-code.d.ts', 'stub\n'],
    ['hooks.json', 'a file named like a folder\n'],
  ]);
}

describe('isCopied', () => {
  it('takes the runtime files and leaves out tests, scripts, the dedicated UI and typecheck stubs', () => {
    const copied = [...pluginFiles().keys()].filter(isCopied);
    assert.deepEqual(copied, [
      '.claude-plugin/plugin.json',
      '.claude-plugin/icon.png',
      '.gitattributes',
      'README.md',
      'hooks/identity.ts',
      'hooks/register.tsx',
      'hooks/core/read.ts',
      'skills/teamrig-ui-guide/SKILL.md',
      'types/index.d.ts',
    ]);
  });

  it('matches a folder entry by its prefix only, never a file that starts with its name', () => {
    assert.equal(isCopied('hooks.json'), false);
    assert.equal(isCopied('.claude-plugin/types/engine.d.ts'), false);
  });
});

describe('applyRewrite', () => {
  const one: Rewrite = { file: 'f.ts', from: 'old', to: 'new', count: 'one' };
  const every: Rewrite = { ...one, count: 'every' };

  it('rewrites a single anchor, and every anchor when asked', () => {
    assert.equal(applyRewrite('a old b', one), 'a new b');
    assert.equal(applyRewrite('old old', every), 'new new');
  });

  it('refuses an anchor that is missing, or found twice where it must be once', () => {
    assert.throws(() => applyRewrite('nothing', one), new RegExp(`^Error: ${SOURCE_DIR}/f\\.ts holds "old" 0 time\\(s\\), not exactly once: update REWRITES`));
    assert.throws(() => applyRewrite('old old', one), /holds "old" 2 time\(s\), not exactly once/);
    assert.throws(() => applyRewrite('nothing', every), /holds "old" 0 time\(s\), not at least once/);
  });
});

describe('copyOf', () => {
  it('writes the old name where the plugin names itself, and copies every other runtime file as is', () => {
    const copy = copyOf(pluginFiles());
    assert.equal(copy.get('.claude-plugin/plugin.json'), '{\n  "name": "teamrig-pane",\n  "version": "1.2.3"\n}\n');
    assert.equal(copy.get('hooks/identity.ts'), "export const PLUGIN = 'teamrig-pane'\nexport const SUCCESSOR: string | null = 'teamrig-ui'\n");
    assert.equal(copy.get('hooks/register.tsx'), "atom({ plugin: 'teamrig-pane', key: 'a' })\natom({ plugin: 'teamrig-pane', key: 'b' })\nupdate teamrig-ui\n");
    assert.equal(copy.get('types/index.d.ts'), "interface PluginState {\n  'teamrig-pane': { size: number }\n}\n");
    assert.equal(copy.get('skills/teamrig-ui-guide/SKILL.md'), 'the teamrig-ui guide\n');
    assert.equal(copy.get('hooks/core/read.ts'), 'export const x = 1\n');
    assert.equal(copy.has('tests/pane.test.ts'), false);
  });

  it('refuses when a file a rewrite names is gone', () => {
    const files = pluginFiles();
    files.delete('hooks/identity.ts');
    assert.throws(() => copyOf(files), new RegExp(`${SOURCE_DIR}/hooks/identity\\.ts is missing, or not in COPIED`));
  });

  it('rewrites the manifest, identity name and successor, atoms and typed state, one rule each', () => {
    assert.deepEqual(REWRITES.map((rewrite) => rewrite.file), [
      '.claude-plugin/plugin.json',
      'hooks/identity.ts',
      'hooks/identity.ts',
      'hooks/register.tsx',
      'types/index.d.ts',
    ]);
  });
});

describe('copyDrift', () => {
  it('is empty when the copy on disk equals the one made', () => {
    assert.deepEqual(copyDrift(new Map([['a', '1']]), new Map([['a', '1']])), []);
  });

  it('names each missing, changed and extra file, sorted', () => {
    const expected = new Map([['b', '1'], ['a', '1']]);
    const actual = new Map([['b', '2'], ['c', '1']]);
    assert.deepEqual(copyDrift(expected, actual), [
      `${COPY_DIR}/a: missing`,
      `${COPY_DIR}/b: differs from ${SOURCE_DIR}/b`,
      `${COPY_DIR}/c: not in ${SOURCE_DIR}'s copy; remove it`,
    ]);
  });
});
