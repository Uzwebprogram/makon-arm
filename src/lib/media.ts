/**
 * Photo addresses from the API are either absolute (https://…, data:) or relative to the API
 * (/v1/img/…). The admin panel runs on its own origin, so relative ones need the API base.
 */
export function mediaUrl(src: string | null | undefined, base: string): string | undefined {
  if (!src) return undefined;
  const s = src.trim();
  if (!s) return undefined;
  if (/^(https?:|data:|blob:)/i.test(s) || s.startsWith('//')) return s;
  const b = base.replace(/\/+$/, '');
  return b + (s.startsWith('/') ? s : '/' + s);
}
