import { tr } from '../i18n';
/** Parses «9, 19» into hours of the day: whole numbers 0–23, no repeats. Returns an error text otherwise. */
export function parseHours(raw: string): { hours: number[] } | { error: string } {
  const parts = raw.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);
  if (!parts.length) return { error: tr('Укажите хотя бы один час') };
  const hours: number[] = [];
  for (const p of parts) {
    if (!/^\d{1,2}$/.test(p)) return { error: tr('«{p}» не час: нужны целые числа 0–23', { p }) };
    const n = Number(p);
    if (n > 23) return { error: tr('{n}: час должен быть от 0 до 23', { n }) };
    if (hours.includes(n)) return { error: tr('{n} указан дважды', { n }) };
    hours.push(n);
  }
  return { hours: hours.sort((a, b) => a - b) };
}

/** A/B test shares: each 1–100, all together exactly 100. */
export function sharesError(weights: number[]): string | null {
  if (weights.some(w => !Number.isInteger(w) || w < 1 || w > 100)) return tr('Доля каждого варианта: целое число от 1 до 100');
  const sum = weights.reduce((s, w) => s + w, 0);
  return sum === 100 ? null : tr('Сумма долей {sum}%, а должна быть 100%', { sum });
}

/** Banner and other outbound links must be https. */
export const isHttps = (s: string) => /^https:\/\/[^\s/]+\.[^\s]+$/i.test(s.trim());
