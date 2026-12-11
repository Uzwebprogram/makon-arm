import { tr } from './i18n';
/** Staff roles of the makon-staff realm. ADMIN passes every role check. */
export const ROLES = ['ADMIN', 'MODERATOR', 'ANALYST', 'MARKETER', 'SUPPORT', 'FINANCE'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_TITLE: Record<Role, string> = {
  ADMIN: tr('Администратор'), MODERATOR: tr('Модератор'), ANALYST: tr('Аналитик'), MARKETER: tr('Маркетолог'), SUPPORT: tr('Поддержка'), FINANCE: tr('Финансы'),
};

export type Staff = { id: string; name: string; email: string; roles: Role[] };

/**
 * Sign-in happens on our own login page: the form sends the credentials straight to the
 * Keycloak token endpoint (direct access grant of the public client makon-admin), so the
 * user never leaves the admin panel. Keycloak still owns passwords, roles, brute-force
 * lockout. A second factor (TOTP) is switched off for now.
 */
const env = import.meta.env;
const DEV_ROLES = (env.VITE_DEV_STAFF_ROLES as string | undefined)?.trim();
const KC_URL = (env.VITE_KEYCLOAK_URL as string | undefined)?.trim().replace(/\/+$/, '');
const REALM = (env.VITE_KEYCLOAK_REALM as string | undefined) ?? 'makon-staff';
const CLIENT_ID = (env.VITE_KEYCLOAK_CLIENT_ID as string | undefined) ?? 'makon-admin';
const OIDC = `${KC_URL}/realms/${REALM}/protocol/openid-connect`;
const STORE = 'makon.staff.rt';

type Tokens = { access: string; refresh: string; accessExp: number };
let tokens: Tokens | null = null;
let refreshing: Promise<string | null> | null = null;
let onExpired: (() => void) | null = null;
let remember = false;
const store = () => (remember ? localStorage : sessionStorage);

export class LoginError extends Error {
  constructor(message: string, readonly kind: 'credentials' | 'setup' | 'locked' | 'network' | 'config' | 'scope' = 'credentials') { super(message); }
}

function configured(): void {
  if (!KC_URL || !/^https?:\/\//.test(KC_URL)) throw new LoginError(tr('Вход не настроен: не задан адрес Keycloak (VITE_KEYCLOAK_URL).'), 'config');
}

function decode(jwt: string): Record<string, any> {
  const part = jwt.split('.')[1] ?? '';
  const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
  return JSON.parse(decodeURIComponent(escape(json)));
}

function staffOf(access: string): Staff {
  const t = decode(access);
  const roles = ((t.realm_access?.roles ?? []) as string[]).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
  const name = [t.given_name, t.family_name].filter(Boolean).join(' ') || t.name || t.preferred_username || '';
  return { id: String(t.sub ?? ''), name: String(name), email: String(t.email ?? ''), roles };
}

async function tokenRequest(body: Record<string, string>): Promise<Tokens> {
  configured();
  let res: Response;
  try {
    res = await fetch(`${OIDC}/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
    });
  } catch {
    throw new LoginError(tr('Сервер входа недоступен. Проверьте интернет и попробуйте ещё раз.'), 'network');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) {
    const d = String(data.error_description ?? '');
    if (data.error === 'invalid_scope') throw new LoginError(tr('Неверный email или пароль.'), 'scope');
    if (/not fully set up/i.test(d)) throw new LoginError(tr('Учётная запись ещё не настроена. Обратитесь к администратору.'), 'setup');
    if (/disabled|temporarily/i.test(d)) throw new LoginError(tr('Вход временно заблокирован после неудачных попыток. Подождите несколько минут.'), 'locked');
    if (res.status >= 500) throw new LoginError(tr('Сервер входа недоступен. Попробуйте позже.'), 'network');
    throw new LoginError(tr('Неверный email или пароль.'), 'credentials');
  }
  const t: Tokens = { access: data.access_token, refresh: data.refresh_token, accessExp: Date.now() + Number(data.expires_in ?? 60) * 1000 };
  tokens = t;
  try { store().setItem(STORE, JSON.stringify(t)); } catch { /* private mode: keep in memory */ }
  return t;
}

/**
 * Refresh tokens are single-use (realm revokeRefreshToken), and Keycloak ends the whole session when a spent one is
 * sent again. With "remember device" all tabs of the panel share the tokens in localStorage, so refreshing is done
 * under a cross-tab lock: a tab first takes the tokens another tab already refreshed, and only refreshes itself
 * when they are about to expire.
 */
function readSaved(): Tokens | null {
  let raw: string | null = null;
  try { raw = store().getItem(STORE); } catch { /* private mode */ }
  if (!raw) return null;
  if (!raw.startsWith('{')) return { access: '', refresh: raw, accessExp: 0 }; // saved by an older version
  try {
    const t = JSON.parse(raw) as Partial<Tokens>;
    return t.refresh ? { access: String(t.access ?? ''), refresh: t.refresh, accessExp: Number(t.accessExp ?? 0) } : null;
  } catch { return null; }
}

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  const locks = (typeof navigator !== 'undefined' ? (navigator as any).locks : undefined) as { request?: Function } | undefined;
  return locks?.request ? (locks.request as any).call(locks, 'makon.staff.refresh', fn) : fn();
}

function refreshNow(): Promise<Tokens> {
  return withLock(async () => {
    const saved = readSaved() ?? tokens;
    if (!saved) throw new LoginError('no session', 'credentials');
    if (saved.access && saved.accessExp - Date.now() > 30_000) return (tokens = saved);
    return tokenRequest({ grant_type: 'refresh_token', refresh_token: saved.refresh });
  });
}

function devStaff(): Staff | null {
  if (!DEV_ROLES || env.PROD) return null;
  const roles = DEV_ROLES.split(',').map(s => s.trim()).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
  return { id: '00000000-0000-7000-8000-000000000000', name: 'Dev Staff', email: 'dev@localhost', roles };
}

/**
 * Restores the session after a page reload. "Remember device" keeps the refresh token of a Keycloak offline session
 * (scope offline_access, lives 30 days) in localStorage; otherwise the token of an ordinary session is kept for this
 * browser tab only (sessionStorage) and dies with it.
 */
export async function restore(): Promise<Staff | null> {
  const dev = devStaff();
  if (dev) return dev;
  try { remember = localStorage.getItem(STORE) !== null; } catch { remember = false; }
  if (!readSaved()) return null;
  try {
    const staff = staffOf((await refreshNow()).access);
    keepAlive();
    return staff;
  } catch (e) {
    if (e instanceof LoginError && e.kind === 'network') throw e;
    clearSession();
    return null;
  }
}

/** Signs in with e-mail and password; "remember" keeps the session across browser restarts. */
export async function signIn(username: string, password: string, rememberDevice = false): Promise<Staff> {
  clearSession();
  remember = rememberDevice;
  // offline_access gives a session that survives browser restarts and idle time (Keycloak offline session, 30 days)
  const login = (scope: string) => tokenRequest({ grant_type: 'password', username: username.trim(), password, scope });
  let t: Tokens;
  try {
    t = await login(rememberDevice ? 'openid offline_access' : 'openid');
  } catch (e) {
    // a Keycloak that does not offer offline_access to the client yet: sign in with an ordinary session
    if (!(rememberDevice && e instanceof LoginError && e.kind === 'scope')) throw e;
    t = await login('openid');
  }
  const staff = staffOf(t.access);
  keepAlive();
  return staff;
}

/**
 * While the panel is open the session is refreshed in the background, so reading a page for a long time without
 * clicking anything does not let the Keycloak session go idle.
 */
let alive: ReturnType<typeof setInterval> | null = null;
function keepAlive(): void {
  if (alive || typeof window === 'undefined') return;
  alive = setInterval(() => { if (tokens) void accessToken(); }, 60_000);
  // a tab woken from sleep refreshes at once instead of waiting for the next tick
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && tokens) void accessToken(); });
}

/** Called when the session can no longer be refreshed (the UI goes back to the login page). */
export function onSessionExpired(fn: () => void): void { onExpired = fn; }

/** A fresh access token (refreshed when it expires within 30 s), or null in dev mode / signed out. */
export async function accessToken(): Promise<string | null> {
  if (!tokens) return null;
  if (tokens.accessExp - Date.now() > 30_000) return tokens.access;
  refreshing ??= refreshNow()
    .then(t => t.access)
    .catch((e: unknown) => {
      // no internet for a moment is not the end of the session: keep it and try again on the next request
      if (e instanceof LoginError && e.kind === 'network') return tokens && tokens.accessExp > Date.now() ? tokens.access : null;
      clearSession(); onExpired?.(); return null;
    })
    .finally(() => { refreshing = null; });
  return refreshing;
}

function clearSession(): void {
  tokens = null;
  try { sessionStorage.removeItem(STORE); localStorage.removeItem(STORE); } catch { /* private mode */ }
}

export function signOut(): void {
  const rt = (readSaved() ?? tokens)?.refresh;
  clearSession();
  if (rt && KC_URL) {
    void fetch(`${OIDC}/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: CLIENT_ID, refresh_token: rt }),
    }).catch(() => undefined).finally(() => window.location.assign('/'));
  } else window.location.assign('/');
}

export const hasRole = (s: Staff, allowed: readonly Role[]) => s.roles.includes('ADMIN') || allowed.some(r => s.roles.includes(r));
