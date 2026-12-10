/** Where ads come from: one list for every page (filters, logos, chart colours). Keep in step with makon-backend api/lib/sources.ts. */
export const SITE_NAME: Record<string, string> = {
  olx: 'OLX.uz', joymee: 'Joymee.uz', johny: 'Johny.uz', uybor: 'Uybor.uz', realt24: 'Realt24.uz', myijara: 'MyIjara.uz', realting: 'Realting.uz', hata: 'Hata.uz', birbir: 'BirBir.uz', uysot: 'Uysot.uz', recheck: 'Проверка',
};
export const SOURCE_NAME: Record<string, string> = { telegram: 'Telegram', ...SITE_NAME };
/** Listing sites only (uysot gives residential complexes, not ads). */
export const LISTING_SITES = ['olx', 'joymee', 'johny', 'uybor', 'realt24', 'myijara', 'realting', 'hata', 'birbir'] as const;
export const SITE_LOGO: Record<string, string> = { olx: 'OLX', joymee: 'JM', johny: 'JT', uybor: 'UB', realt24: 'R24', myijara: 'MI', realting: 'RT', hata: 'HT', birbir: 'BB', uysot: 'UY', recheck: '✓' };
/** Warm beige/black palette, distinct enough for a stacked chart of ten series. */
export const SITE_COLOR = ['#141414', '#8A6F4E', '#C9BBA5', '#5E5A54', '#B5895A', '#3D352C', '#E2D5C0', '#9C8B73', '#6E5B43', '#D8C6A8'];
export const siteName = (s: string) => SOURCE_NAME[s] ?? s;
