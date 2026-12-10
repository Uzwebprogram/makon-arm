// Lists every Russian UI text in src/ that needs uz/en translations (all Cyrillic string
// literals, templates turned into tr() keys, JSX text), and reports the ones missing in DICT.
// Usage: node scripts/i18n-keys.mjs [--missing] [--json]
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CY = /[А-Яа-яЁё]/;
/** Texts that stay Russian on purpose (sent to clients or matched against server data). */
export const KEEP_RU = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, 'scripts/i18n-keep-ru.json'), 'utf8')));

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return files(p);
    if (!/\.tsx?$/.test(e.name) || /\.test\.tsx?$|i18n\.dict\.ts$/.test(e.name)) return [];
    return [p];
  });
}

export function collectKeys() {
  const keys = new Map();
  for (const f of files(path.join(ROOT, 'src'))) {
    const src = fs.readFileSync(f, 'utf8');
    const sf = ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = n => {
      let text = null;
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) text = n.text;
      else if (ts.isJsxText(n)) text = n.text.trim() || null;
      if (text && CY.test(text) && !KEEP_RU.has(text) && !(ts.isImportDeclaration(n.parent))) {
        if (!keys.has(text)) keys.set(text, `${path.relative(ROOT, f)}:${sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1}`);
      }
      n.forEachChild(visit);
    };
    visit(sf);
  }
  return keys;
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const keys = collectKeys();
  const dictSrc = fs.readFileSync(path.join(ROOT, 'src/i18n.dict.ts'), 'utf8');
  const sf = ts.createSourceFile('d.ts', dictSrc, ts.ScriptTarget.Latest, true);
  const have = new Set();
  const v = n => { if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name))) have.add(n.name.text); n.forEachChild(v); };
  v(sf);
  const list = [...keys].filter(([k]) => !process.argv.includes('--missing') || !have.has(k));
  if (process.argv.includes('--json')) console.log(JSON.stringify(list.map(([k]) => k), null, 1));
  else list.forEach(([k, where]) => console.log(where + '\t' + k));
  console.error(`${keys.size} texts, ${list.length} listed`);
}
