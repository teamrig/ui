import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CONTRACTS, contractFindings } from './plugin-contract.ts';

const PATH = 'plugins/p/types/index.d.ts';
const finding = (line: number, names: string): string =>
  `${PATH}:${line}: takes ${names} from outside the contract, which Claude Code refuses: declare the type here and import it from the contract instead`;

describe('plugin contract (T6532)', () => {
  it('passes a contract that declares every type it names, whatever its comments and strings say', () => {
    const text = [
      "/** As import('../hooks/plan').Plan was, and `from './plan'`. */",
      "export type Plan = { readonly via: 'import' | 'require' }",
      'type Held = readonly Plan[]',
      'export type { Held }',
      '',
    ].join('\n');
    assert.deepEqual(contractFindings(PATH, text), []);
  });

  const forms: readonly (readonly [string, string, string])[] = [
    ['an import type in a member', "export type S = { plan: import('../hooks/plan').Plan | null }", "'../hooks/plan'"],
    ['a typeof import', "export type R = (typeof import('../hooks/terms').RANGES)[number]", "'../hooks/terms'"],
    ['an import', "import type { Plan } from '../hooks/plan'", "'../hooks/plan'"],
    ['a bare import', "import '../hooks/plan'", "'../hooks/plan'"],
    ['a re-export', "export type { Plan } from '../hooks/plan'", "'../hooks/plan'"],
    ['a star re-export', "export * from '../hooks/plan'", "'../hooks/plan'"],
    ['an import by require', "import plan = require('../hooks/plan')", "'../hooks/plan'"],
    ['a path reference', '/// <reference path="../hooks/plan.d.ts" />', "'../hooks/plan.d.ts'"],
    ['a types reference', '/// <reference types="node" />', "'node'"],
    ['a lib reference', '/// <reference lib="dom" />', "'dom'"],
  ];
  for (const [form, line, names] of forms) {
    it(`names ${form} by its line`, () => {
      assert.deepEqual(contractFindings(PATH, `// The contract.\n${line}\n`), [finding(2, names)]);
    });
  }

  it("names every place in the file's order", () => {
    const text = "/// <reference types=\"node\" />\nimport { A } from './a'\nexport type B = {\n  b: import('./b').B\n}\n";
    assert.deepEqual(contractFindings(PATH, text), [finding(1, "'node'"), finding(2, "'./a'"), finding(4, "'./b'")]);
  });

  const state = (type: string): string => `type S = { a: number }\ndeclare module 'claude-code' {\n  interface PluginState {\n    p: ${type}\n  }\n}\n`;

  it('passes a plugin state that writes each key out', () => {
    assert.deepEqual(contractFindings(PATH, state("{ a: S['a']; 'b-c': string }")), []);
  });

  const unnamed: readonly (readonly [string, string])[] = [
    ['a mapped type', '{ [K in keyof S]: S[K] }'],
    ['a type taken by name', 'S'],
    ['an index signature', '{ [key: string]: number }'],
    ['a computed key', '{ a: number; [KEY]: number }'],
  ];
  for (const [form, type] of unnamed) {
    it(`names a plugin state given as ${form}`, () => {
      assert.deepEqual(contractFindings(PATH, state(type)), [
        `${PATH}:4: PluginState holds a state whose keys are not written out, so Claude Code finds none of them: list each key by name`,
      ]);
    });
  }

  for (const path of CONTRACTS) {
    it(`${path} breaks neither rule`, () => {
      assert.deepEqual(contractFindings(path, readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')), []);
    });
  }
});
