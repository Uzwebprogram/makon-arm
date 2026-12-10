import { DICT } from './i18n.dict';

/**
 * Panel languages. Russian is the source text: tr('Объявления') returns it as is in Russian
 * and looks it up in DICT for Uzbek (Latin) and English. A missing entry falls back to Russian.
 * The choice is kept per browser; switching reloads the page so every text, including
 * module-level tables, is built again in the new language.
 */
export type Lang = 'ru' | 'uz' | 'en';
export const LANGS: [Lang, string][] = [['ru', 'Русский'], ['uz', 'O‘zbekcha'], ['en', 'English']];

const KEY = 'makon.admin.lang';
const isLang = (v: unknown): v is Lang => v === 'ru' || v === 'uz' || v === 'en';

function read(): Lang {
  try {
    const v = typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) : null;
    return isLang(v) ? v : 'ru';
  } catch {
    return 'ru';
  }
}

let lang: Lang = read();
if (typeof document !== 'undefined') document.documentElement.lang = lang;

export const getLang = (): Lang => lang;

export function setLang(next: Lang) {
  if (!isLang(next) || next === lang) return;
  try { localStorage.setItem(KEY, next); } catch { /* private mode */ }
  lang = next;
  location.reload();
}

/** For tests: switch without reload. */
export function _setLangForTest(next: Lang) { lang = next; }

export function tr(ru: string, vars?: Record<string, unknown>): string {
  let s = ru;
  if (lang !== 'ru') {
    const hit = DICT[ru];
    if (hit) s = hit[lang === 'uz' ? 0 : 1];
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  return s;
}

/** Locale for Intl number and date formatting. */
export const locale = (): string => ({ ru: 'ru-RU', uz: 'uz-Latn-UZ', en: 'en-GB' })[lang];

/**
 * Plural form of already translated words: Russian one/few/many; English one or the "many" text;
 * Uzbek keeps the singular after numbers. plural(5, tr('раздел'), tr('раздела'), tr('разделов')).
 */
export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n);
  if (lang === 'uz') return one;
  if (lang === 'en') return a === 1 ? one : many;
  const m10 = a % 10, m100 = a % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
}
