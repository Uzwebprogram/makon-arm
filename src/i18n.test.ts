import { afterEach, describe, expect, it } from 'vitest';
import { _setLangForTest, plural, tr } from './i18n';

afterEach(() => _setLangForTest('ru'));

describe('tr', () => {
  it('returns Russian as is and fills placeholders', () => {
    expect(tr('Сумма долей {sum}%, а должна быть 100%', { sum: 90 })).toBe('Сумма долей 90%, а должна быть 100%');
  });
  it('translates to uz and en, falls back to Russian when missing', () => {
    _setLangForTest('en');
    expect(tr('Объявления')).toBe('Listings');
    expect(tr('Сумма долей {sum}%, а должна быть 100%', { sum: 90 })).toBe('Shares add up to 90%, they must make 100%');
    expect(tr('Нет такого текста')).toBe('Нет такого текста');
    _setLangForTest('uz');
    expect(tr('Объявления')).toBe('E’lonlar');
  });
});

describe('plural', () => {
  it('follows each language', () => {
    expect([1, 2, 5, 21].map(n => plural(n, 'раздел', 'раздела', 'разделов'))).toEqual(['раздел', 'раздела', 'разделов', 'раздел']);
    _setLangForTest('en');
    expect([1, 2, 21].map(n => plural(n, 'section', 'sections', 'sections'))).toEqual(['section', 'sections', 'sections']);
    _setLangForTest('uz');
    expect(plural(5, 'bo‘lim', 'bo‘lim', 'bo‘lim')).toBe('bo‘lim');
  });
});
