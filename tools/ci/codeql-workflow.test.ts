import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const codeql = readFileSync(new URL('../../.github/workflows/codeql.yml', import.meta.url), 'utf8');

describe('codeql.yml', () => {
  it('scans each pull request that changes code, each push to main, weekly and by hand', () => {
    const trigger = /^on:\n {2}push:\n {4}branches: \[main\]\n(?: {2}#.*\n)* {2}pull_request:\n {4}paths-ignore:\n {6}- '\*\*\/\*\.md'\n {6}- 'docs\/\*\*'\n {2}schedule:\n {4}- cron: '[\d* ]+'\n {2}workflow_dispatch:\n/m;
    assert.match(codeql, trigger);
    assert.doesNotMatch(codeql, /pull_request_target/, 'a fork pull request must never run with secrets or a write token');
  });

  it('filters only the pull request trigger, so every push to main is still scanned', () => {
    const push = /^ {2}push:\n((?: {4}.*\n)+)/m.exec(codeql)?.[1] ?? '';
    assert.doesNotMatch(push, /paths/);
    assert.equal(codeql.match(/paths-ignore:/g)?.length, 2, 'one for the pull request trigger, one for the hooks/core copies');
  });

  it('reads with a read-only token and uploads with a job-scoped write token', () => {
    assert.match(codeql, /^permissions:\n {2}contents: read\n/m);
    assert.match(codeql, /^ {4}permissions:\n {6}contents: read\n {6}security-events: write\n/m);
    assert.match(codeql, /^ {10}persist-credentials: false$/m);
  });

  it('scans the TypeScript and the workflow files, each in its own job and category, without stopping the other', () => {
    assert.match(codeql, /^ {4}strategy:\n {6}fail-fast: false\n {6}matrix:\n {8}language: \[javascript-typescript, actions\]\n/m);
    assert.match(codeql, /^ {4}name: codeql \(\$\{\{ matrix\.language \}\}\)$/m);
    assert.match(codeql, /^ {10}languages: \$\{\{ matrix\.language \}\}$/m);
    assert.match(codeql, /^ {10}category: \/language:\$\{\{ matrix\.language \}\}$/m);
  });

  it('runs the security-extended queries with no build, init and analyze at one pinned release', () => {
    assert.match(codeql, /^ {10}build-mode: none$/m);
    assert.match(codeql, /^ {10}queries: security-extended$/m);
    const init = /github\/codeql-action\/init@([0-9a-f]{40})/.exec(codeql)?.[1];
    assert.ok(init !== undefined && codeql.includes(`github/codeql-action/analyze@${init}`), 'init and analyze run the same release');
    for (const uses of codeql.match(/^ {6}- uses: .+$/gm) ?? []) {
      assert.match(uses, /@[0-9a-f]{40} # v\d+\.\d+\.\d+$/, `an action pinned to a full commit: ${uses.trim()}`);
    }
  });

  it("skips only each plugin's hooks/core, teamrig's modules scanned in teamrig, which would report each finding twice", () => {
    assert.match(codeql, /^ {12}paths-ignore:\n {14}- plugins\/teamrig-ui\/hooks\/core\n {14}- plugins\/teamrig-pane\/hooks\/core\n {6}- uses:/m);
  });

  it('cancels only an older pull request scan, never a scan of main', () => {
    assert.match(codeql, /^concurrency:\n {2}group: codeql-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}\n/m);
  });

  it('stops after at most 20 minutes', () => {
    const minutes = /^ {4}timeout-minutes: (\d+)$/m.exec(codeql)?.[1];
    assert.ok(minutes !== undefined && Number(minutes) <= 20, `timeout-minutes: ${minutes}`);
  });
});
