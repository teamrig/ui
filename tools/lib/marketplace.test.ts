import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isRecord } from './guards.ts';
import { MARKETPLACE, readCatalog } from './marketplace.ts';
import { PLUGIN } from '../../plugins/teamrig-ui/hooks/identity.ts';
import { COPY_DIR, NEW_NAME, OLD_NAME, SOURCE_DIR } from '../release/old-name.ts';

/** The names of the plugins a parsed catalog lists. */
function readCatalogNames(catalog: unknown): string[] {
  const list: unknown = isRecord(catalog) ? catalog['plugins'] : undefined;
  const entries: readonly unknown[] = Array.isArray(list) ? list : [];
  return entries.filter(isRecord).flatMap((entry) => (typeof entry['name'] === 'string' ? [entry['name']] : []));
}

describe('the marketplace catalog this repo ships', () => {
  const text = readFileSync(new URL(`../../${MARKETPLACE}`, import.meta.url), 'utf8');

  it('gives no version in an entry, which Claude Code would ignore for the one in plugin.json', () => {
    assert.deepEqual(readCatalog(text).problems, []);
  });

  /** The source of the catalog's entry named `name`. */
  function sourceOf(name: string): unknown {
    const catalog: unknown = JSON.parse(text);
    const list: unknown = isRecord(catalog) ? catalog['plugins'] : undefined;
    const entries: readonly unknown[] = Array.isArray(list) ? list : [];
    return entries.filter(isRecord).find((entry) => entry['name'] === name)?.['source'];
  }

  it('installs the pane from the release branch, so unreleased commits on main never reach a user (T4363)', () => {
    assert.deepEqual(sourceOf(NEW_NAME), {
      source: 'git-subdir',
      url: 'https://github.com/teamrig/ui.git',
      path: SOURCE_DIR,
      ref: 'release',
    });
  });

  it('keeps the old name installable from its generated copy, so an install made before the rename keeps loading (T2780)', () => {
    assert.deepEqual(sourceOf(OLD_NAME), {
      source: 'git-subdir',
      url: 'https://github.com/teamrig/ui.git',
      path: COPY_DIR,
      ref: 'release',
    });
  });

  // Claude Code keys a marketplace by the catalog's name when it is added, and keeps that key for good. Renamed with
  // the plugin (T2780), a fresh `marketplace add` was keyed teamrig-ui, and every published `@teamrig-pane` line,
  // teamrig's README among them, failed. The catalog keeps the old name even once the repo was renamed teamrig/ui
  // (T6212): renaming the key means migrating every install, which T6494 plans.
  it('keeps the old name as the install key, and every install line in the docs names that marketplace and a plugin it lists', () => {
    const catalog: unknown = JSON.parse(text);
    const name = isRecord(catalog) ? catalog['name'] : undefined;
    const listed = readCatalogNames(catalog);
    const read = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    assert.equal(name, OLD_NAME);
    const docs = ['README.md', 'llms.txt', 'plugins/teamrig-ui/README.md', 'plugins/teamrig-ui/skills/teamrig-ui-guide/SKILL.md'];
    // The pane's lines only, under either name: the docs also quote teamrig's own (`teamrig@teamrig`).
    const pane = new Set<string>([OLD_NAME, NEW_NAME]);
    const installs = docs
      .flatMap((path) => [...read(path).matchAll(/claude plugin (?:install|update|uninstall) ([\w-]+)@([\w-]+)/g)].map(([line = '', plugin = '', market = '']) => ({ path, line, plugin, market })))
      .filter(({ plugin, market }) => pane.has(plugin) || pane.has(market));
    assert.ok(installs.some(({ path }) => path === 'README.md'), 'README.md gives an install line');
    for (const { path, line, plugin, market } of installs) {
      assert.equal(market, name, `${path}: ${line}`);
      assert.ok(listed.includes(plugin), `${path}: ${line} names a plugin the catalog does not list`);
    }
    for (const path of docs) {
      for (const [line = '', market = ''] of read(path).matchAll(/claude plugin marketplace (?:update|remove) ([\w-]+)/g)) {
        if (pane.has(market)) assert.equal(market, name, `${path}: ${line}`);
      }
    }
  });

  it('names the plugin as its hooks name themselves: the dock, the command and its lines', () => {
    const manifest: unknown = JSON.parse(readFileSync(new URL('../../plugins/teamrig-ui/.claude-plugin/plugin.json', import.meta.url), 'utf8'));
    assert.equal(isRecord(manifest) ? manifest['name'] : undefined, PLUGIN);
  });
});

describe('readCatalog', () => {
  it('lists the plugins whose source is a folder in the repo', () => {
    const text = JSON.stringify({
      plugins: [
        { name: 'local', source: './plugins/local/' },
        { name: 'remote', source: { source: 'github', repo: 'someone/else' } },
        { name: 'root', source: './' },
        'not an entry',
      ],
    });
    assert.deepEqual(readCatalog(text), {
      plugins: [
        { name: 'local', folder: 'plugins/local' },
        { name: 'root', folder: '' },
      ],
      problems: [],
    });
  });

  it('flags an entry that gives a version, which Claude Code ignores', () => {
    const { problems } = readCatalog(JSON.stringify({ plugins: [{ name: 'demo', source: './p', version: '0.1.0' }, { version: '1.0.0' }] }));
    assert.deepEqual(problems, [
      `demo: drop "version" from its ${MARKETPLACE} entry; Claude Code installs the version in plugin.json and ignores this one`,
      `(unnamed): drop "version" from its ${MARKETPLACE} entry; Claude Code installs the version in plugin.json and ignores this one`,
    ]);
  });

  it('refuses a catalog without a plugins list', () => {
    assert.throws(() => readCatalog('{"name":"demo"}'), /has no "plugins" list/);
    assert.throws(() => readCatalog('[]'), /has no "plugins" list/);
  });
});
