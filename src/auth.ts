import Keycloak from 'keycloak-js';

/** Staff roles of the makon-staff realm. ADMIN passes every role check. */
export const ROLES = ['ADMIN', 'MODERATOR', 'ANALYST', 'MARKETER', 'SUPPORT', 'FINANCE'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_TITLE: Record<Role, string> = {
  ADMIN: 'Администратор', MODERATOR: 'Модератор', ANALYST: 'Аналитик', MARKETER: 'Маркетолог', SUPPORT: 'Поддержка', FINANCE: 'Финансы',
};

export type Staff = { id: string; name: string; email: string; roles: Role[] };

const env = import.meta.env;
const DEV_ROLES = (env.VITE_DEV_STAFF_ROLES as string | undefined)?.trim();

let kc: Keycloak | null = null;

/**
 * Signs the staff member in through Keycloak (Authorization Code + PKCE).
 * VITE_DEV_STAFF_ROLES is a local-only escape hatch for UI work without Keycloak; production builds ignore it.
 */
export async function signIn(): Promise<Staff> {
  if (DEV_ROLES && !env.PROD) {
    const roles = DEV_ROLES.split(',').map(s => s.trim()).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
    return { id: '00000000-0000-7000-8000-000000000000', name: 'Dev Staff', email: 'dev@localhost', roles };
  }
  // Without a Keycloak URL keycloak-js builds relative "undefined/..." URLs and redirects in a loop.
  const url = (env.VITE_KEYCLOAK_URL as string | undefined)?.trim();
  if (!url || !/^https?:\/\//.test(url)) throw new Error('Вход не настроен: не задан адрес Keycloak (VITE_KEYCLOAK_URL).');
  kc = new Keycloak({ url, realm: env.VITE_KEYCLOAK_REALM ?? 'makon-staff', clientId: env.VITE_KEYCLOAK_CLIENT_ID ?? 'makon-admin' });
  await kc.init({ onLoad: 'login-required', pkceMethod: 'S256', checkLoginIframe: false, locale: 'ru' } as Parameters<Keycloak['init']>[0]);
  const t = (kc.tokenParsed ?? {}) as Record<string, any>;
  const roles = ((t.realm_access?.roles ?? []) as string[]).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
  return { id: String(t.sub ?? ''), name: String(t.name ?? t.preferred_username ?? ''), email: String(t.email ?? ''), roles };
}

/** A fresh access token (refreshed when it expires within 30 s), or null in dev mode. */
export async function accessToken(): Promise<string | null> {
  if (!kc) return null;
  try {
    await kc.updateToken(30);
  } catch {
    await kc.login();
  }
  return kc.token ?? null;
}

export function signOut(): void {
  if (kc) void kc.logout({ redirectUri: window.location.origin + '/' });
  else window.location.reload();
}

export function accountUrl(): string | null {
  return kc ? kc.createAccountUrl() : null;
}

export const hasRole = (s: Staff, allowed: readonly Role[]) => s.roles.includes('ADMIN') || allowed.some(r => s.roles.includes(r));
