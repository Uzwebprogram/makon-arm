import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { collectKeys } from './i18n-keys.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function dict() {
  const src = fs.readFileSync(path.join(ROOT, 'src/i18n.dict.ts'), 'utf8');
  const sf = ts.createSourceFile('d.ts', src, ts.ScriptTarget.Latest, true);
  const out = new Map();
  const v = n => {
    if (ts.isPropertyAssignment(n) && ts.isStringLiteral(n.name) && ts.isArrayLiteralExpression(n.initializer)) {
      out.set(n.name.text, n.initializer.elements.map(e => e.text));
    }
    n.forEachChild(v);
  };
  v(sf);
  return out;
}

describe('translations', () => {
  const keys = collectKeys();
  const d = dict();

  it('every Russian text in src/ has uz and en', () => {
    const missing = [...keys].filter(([k]) => !d.has(k)).map(([k, where]) => `${where}  ${k}`);
    expect(missing).toEqual([]);
  });

  it('keeps placeholders, and uz/en are filled in', () => {
    const ph = s => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
    const bad = [];
    for (const [k, [uz, en]] of d) {
      if (!uz || !en) bad.push(`empty: ${k}`);
      else if (ph(uz) !== ph(k) || ph(en) !== ph(k)) bad.push(`placeholders: ${k}`);
      if (/[А-Яа-яЁё]/.test(en) && !/[«(]/.test(en)) bad.push(`Cyrillic in en: ${k}`);
    }
    expect(bad).toEqual([]);
  });
});
