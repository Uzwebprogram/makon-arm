import { accessToken } from './auth';
import { mediaUrl } from './lib/media';
import { getLang, tr } from './i18n';

export const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? 'http://localhost:8000';

/** Photo address usable in <img src>: API-relative paths (/v1/img/…) get the API base. */
export const img = (src: string | null | undefined) => mediaUrl(src, BASE);

export class ApiError extends Error {
  status: number;
  code: string;
  details: Record<string, unknown>;
  requestId?: string;
  constructor(status: number, code: string, message: string, details: Record<string, unknown> = {}, requestId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId;
  }
}

export type Page<T> = { items: T[]; next_cursor: string | null; total?: number; counts?: Record<string, number> } & Record<string, unknown>;

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '' && v !== false) u.set(k, String(v));
  const s = u.toString();
  return s ? '?' + s : '';
}

/** Identical GETs already on the way share one request (React StrictMode mounts pages twice in development). */
const inflight = new Map<string, Promise<unknown>>();

export function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  if ((init.method ?? 'GET') !== 'GET') return request<T>(path, init);
  const hit = inflight.get(path);
  if (hit) return hit as Promise<T>;
  const p = request<T>(path, init).finally(() => inflight.delete(path));
  inflight.set(path, p);
  return p;
}

async function request<T>(path: string, init: { method?: string; body?: unknown }): Promise<T> {
  const token = await accessToken();
  const headers: Record<string, string> = { Accept: 'application/json', 'Accept-Language': getLang() };
  if (token) headers.Authorization = 'Bearer ' + token;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(BASE + path, { method: init.method ?? 'GET', headers, body: init.body === undefined ? undefined : JSON.stringify(init.body) });
  } catch {
    throw new ApiError(0, 'NETWORK', tr('Нет связи с сервером. Проверьте подключение.'));
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const e = data?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'HTTP_' + res.status, e.message ?? tr('Ошибка ') + res.status, e.details ?? {}, e.request_id);
  }
  return data as T;
}

export const post = <T = any>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body });
export const patch = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body });
export const put = <T = any>(path: string, body: unknown) => api<T>(path, { method: 'PUT', body });

/** Downloads a file from the API (CSV reports) with the staff token and saves it in the browser. */
export async function download(path: string, fallbackName: string): Promise<void> {
  const token = await accessToken();
  const res = await fetch(BASE + path, { headers: token ? { Authorization: 'Bearer ' + token } : {} }).catch(() => null);
  if (!res) throw new ApiError(0, 'NETWORK', tr('Нет связи с сервером. Проверьте подключение.'));
  if (!res.ok) {
    const e = (await res.json().catch(() => null))?.error ?? {};
    throw new ApiError(res.status, e.code ?? 'HTTP_' + res.status, e.message ?? tr('Ошибка ') + res.status, e.details ?? {}, e.request_id);
  }
  const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
