import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

/**
 * Every label the app prints, read from its source: the words on buttons,
 * tabs, menu items and switches, and the words a control is given as its `label`.
 * What is only known at run time (a name, a number) reads as "…".
 */

const SOURCE = join(__dirname, '..');
/** Not the app's own screens, or the very texts that are to be checked. */
const LEFT_OUT = /[\\/](__tests__|gallery|netprobe|tutorials|guide)([\\/]|$)/;
const PRESSED = new Set(['Button', 'SettledButton', 'BarButton', 'Tab', 'MenuItem', 'button', 'a', 'label']);
const LABELS = new Set(['label', 'yes', 'no', 'later', 'linkFolder']);
const UNKNOWN = '…';

const clean = (text: string) => text.replace(/\s+/g, ' ').replace(/…( ?…)+/g, '…').trim();
const files = (folder: string): string[] =>
  readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (LEFT_OUT.test(path)) return [];
    if (entry.isDirectory()) return files(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });

/** What JSX makes of the text between tags: lines are trimmed and joined, spaces within a line stay. */
function jsxText(text: string): string {
  const lines = text.split(/\r?\n/);
  return lines
    .map((line, index) => (index > 0 ? line.trimStart() : line))
    .map((line, index) => (index < lines.length - 1 ? line.trimEnd() : line))
    .filter(Boolean)
    .join(' ');
}

function printedLabels(): Set<string> {
  const sources = files(SOURCE).map((path) => ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS));

  // `RULE.everyone`: constants that hold words, wherever they are used.
  const held = new Map<string, string>();
  const visit = (node: ts.Node, see: (node: ts.Node) => void) => {
    see(node);
    ts.forEachChild(node, (child) => visit(child, see));
  };
  for (const source of sources)
    visit(source, (node) => {
      if (!ts.isVariableDeclaration(node) || !ts.isIdentifier(node.name) || !node.initializer) return;
      const value = ts.isAsExpression(node.initializer) ? node.initializer.expression : node.initializer;
      if (!ts.isObjectLiteralExpression(value)) return;
      for (const part of value.properties)
        if (ts.isPropertyAssignment(part) && ts.isStringLiteralLike(part.initializer)) held.set(`${node.name.text}.${part.name.getText()}`, part.initializer.text);
    });

  const labels = new Set<string>();
  for (const source of sources) {
    const words = new Map<string, ts.Expression>();
    visit(source, (node) => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) words.set(node.name.text, node.initializer);
    });
    const joined = (parts: string[][]) => parts.reduce<string[]>((all, some) => all.flatMap((start) => some.map((end) => start + end)).slice(0, 64), ['']);

    /** Everything an expression may print. */
    const texts = (node: ts.Node, deep = 0): string[] => {
      if (deep > 6) return [UNKNOWN];
      const on = (next: ts.Node) => texts(next, deep + 1);
      if (ts.isStringLiteralLike(node)) return [node.text];
      if (node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === 'undefined')) return [''];
      if (ts.isJsxText(node)) return [jsxText(node.text)];
      if (ts.isTemplateExpression(node)) return [node.head.text + node.templateSpans.map((span) => UNKNOWN + span.literal.text).join('')];
      if (ts.isConditionalExpression(node)) return [...on(node.whenTrue), ...on(node.whenFalse)];
      if (ts.isParenthesizedExpression(node) || ts.isAsExpression(node)) return on(node.expression);
      if (ts.isJsxExpression(node)) return node.expression ? on(node.expression) : [''];
      if (ts.isBinaryExpression(node)) {
        const kind = node.operatorToken.kind;
        if (kind === ts.SyntaxKind.AmpersandAmpersandToken) return ['', ...on(node.right)];
        if (kind === ts.SyntaxKind.QuestionQuestionToken || kind === ts.SyntaxKind.BarBarToken) return [...on(node.left), ...on(node.right)];
        return [UNKNOWN];
      }
      if (ts.isJsxElement(node) || ts.isJsxFragment(node)) return joined(node.children.map(on));
      if (ts.isJsxSelfClosingElement(node)) return [''];
      if (ts.isPropertyAccessExpression(node)) return [held.get(node.getText()) ?? UNKNOWN];
      if (ts.isIdentifier(node)) {
        const value = words.get(node.text);
        return value && value !== node.parent ? on(value) : [UNKNOWN];
      }
      return [UNKNOWN];
    };
    const add = (node: ts.Node) => texts(node).forEach((text) => labels.add(clean(text)));

    visit(source, (node) => {
      if (ts.isJsxElement(node) && PRESSED.has(node.openingElement.tagName.getText())) add(node);
      else if (ts.isJsxAttribute(node) && node.initializer && LABELS.has(node.name.getText())) add(node.initializer);
      else if (ts.isPropertyAssignment(node) && LABELS.has(node.name.getText())) add(node.initializer);
    });
  }
  labels.delete('');
  labels.delete(UNKNOWN);
  return labels;
}

/** Whether a name is on some button, as it is written there or in the capitals that some are printed in. */
function isPrinted(name: string, labels: ReadonlySet<string>): boolean {
  if (labels.has(name)) return true;
  return name === name.toUpperCase() && [...labels].some((label) => label.toUpperCase() === name);
}

export { isPrinted, printedLabels };
