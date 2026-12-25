/**
 * The plugin contract stands alone. Claude Code reads a plugin's `types/index.d.ts` by itself and refuses one that
 * takes a type from another file (`claude plugin validate`), so the contract declares every type it names and the
 * hooks import them from it. This reads a contract through TypeScript's own parser and names each place that reaches
 * outside the file, by line, so `npm test` fails on one on every OS with no Claude Code installed.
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

/** What keeps the contract `text`, at `path`, from standing alone, one line each; empty when it does. */
export function contractFindings(path: string, text: string): string[] {
  const source = ts.createSourceFile(path, text, ts.ScriptTarget.ES2023, true, ts.ScriptKind.TS);
  return reachesOf(source).map(({ at, names }) => {
    const line = source.getLineAndCharacterOfPosition(at).line + 1;
    return `${path}:${line}: takes ${names} from outside the contract, which Claude Code refuses: declare the type here and import it from the contract instead`;
  });
}
