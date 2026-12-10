/**
 * What each staff role may change. Mirrors the role checks of the API (the services check every
 * request; this only hides buttons that would be refused). ADMIN passes every check.
 */
export type Role = 'ADMIN' | 'MODERATOR' | 'ANALYST' | 'MARKETER' | 'SUPPORT' | 'FINANCE';

export const WRITE = {
  /** accounts money.ts: POST/PATCH /v1/admin/plans */
  plans: ['FINANCE'],
  /** listings server.ts: POST/PATCH /v1/admin/districts (the «Вкл.» switch too) */
  districts: ['ANALYST'],
  /** operations: PUT /v1/admin/settings/:key */
  settings: [],
  /** accounts money.ts: subscriptions and payments */
  money: ['FINANCE'],
  /** listings collections.ts: collections and banners */
  collections: ['MARKETER'],
  /** accounts growth.ts: experiments */
  experiments: ['MARKETER', 'ANALYST'],
} as const satisfies Record<string, readonly Role[]>;
export type WriteArea = keyof typeof WRITE;

export function canWrite(roles: readonly string[], area: WriteArea): boolean {
  if (roles.includes('ADMIN')) return true;
  return (WRITE[area] as readonly string[]).some(r => roles.includes(r));
}
