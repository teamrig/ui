/**
 * The plugin contract stands alone. Claude Code reads a plugin's `types/index.d.ts` by itself and refuses one that
 * takes a type from another file (`claude plugin validate`), so the contract declares every type it names and the
 * hooks import them from it. It also reads the names of a plugin's state keys off the contract's text, so a mapped type
 * there declares none. This reads a contract through TypeScript's own parser and names each place that breaks either
 * rule, by line, so `npm test` fails on one on every OS with no Claude Code installed.
 */

import ts from 'typescript';

/** The contract of each plugin folder this repository ships. */
export const CONTRACTS: readonly string[] = ['plugins/teamrig-ui/types/index.d.ts', 'plugins/teamrig-pane/types/index.d.ts'];

/** Where a contract reaches outside itself: the position in its text, and what it names there. */
interface Reach {
  readonly at: number;
  readonly names: string;
}

/** The module `node` takes something from, as written; null for a node that takes nothing from another file. */
function moduleOf(node: ts.Node, source: ts.SourceFile): string | null {
  if (ts.isImportDeclaration(node)) return node.moduleSpecifier.getText(source);
  if (ts.isExportDeclaration(node)) return node.moduleSpecifier?.getText(source) ?? null;
  if (ts.isImportTypeNode(node)) return node.argument.getText(source);
  if (ts.isExternalModuleReference(node)) return node.expression.getText(source);
  return null;
}

/** Every import, re-export, import type, `import = require()` and `/// <reference>` of `source`, in the file's order. */
function reachesOf(source: ts.SourceFile): Reach[] {
  const references = [...source.referencedFiles, ...source.typeReferenceDirectives, ...source.libReferenceDirectives];
  const found: Reach[] = references.map((reference) => ({ at: reference.pos, names: `'${reference.fileName}'` }));
  const visit = (node: ts.Node): void => {
    const names = moduleOf(node, source);
    if (names !== null) found.push({ at: node.getStart(source), names });
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found.sort((a, b) => a.at - b.at);
}

/** Whether `member`, a plugin's state in `PluginState`, writes each of its keys out: Claude Code reads the names off the text. */
function namesItsKeys(member: ts.TypeElement): boolean {
  if (!ts.isPropertySignature(member) || member.type === undefined || !ts.isTypeLiteralNode(member.type)) return false;
  return member.type.members.every((key) => ts.isPropertySignature(key) && (ts.isIdentifier(key.name) || ts.isStringLiteral(key.name)));
}

/** The positions of the plugins in `source`'s `PluginState` whose state keys are not written out. */
function unnamedStateOf(source: ts.SourceFile): number[] {
  const found: number[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isInterfaceDeclaration(node) && node.name.text === 'PluginState') {
      found.push(...node.members.filter((member) => !namesItsKeys(member)).map((member) => member.getStart(source)));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

/**
 * What Claude Code would refuse in the contract `text`, at `path`, one line each; empty when nothing: each place it
 * reaches outside itself, then each plugin's state whose keys it does not write out.
 */
export function contractFindings(path: string, text: string): string[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.ES2023, true, ts.ScriptKind.TS);
  const where = (at: number): string => `${path}:${source.getLineAndCharacterOfPosition(at).line + 1}`;
  return [
    ...reachesOf(source).map(
      ({ at, names }) => `${where(at)}: takes ${names} from outside the contract, which Claude Code refuses: declare the type here and import it from the contract instead`,
    ),
    ...unnamedStateOf(source).map((at) => `${where(at)}: PluginState holds a state whose keys are not written out, so Claude Code finds none of them: list each key by name`),
  ];
}
