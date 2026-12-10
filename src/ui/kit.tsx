import { Component, createContext, useCallback, useContext, useEffect, useRef, useState, type ErrorInfo, type ReactNode } from 'react';
import { ApiError } from '../api';
import type { Staff } from '../auth';
import { errorField } from '../lib/errors';
import { P } from './paths';
import { getLang, LANGS, locale, setLang, tr, type Lang } from '../i18n';

export function Icon({ n, s = 18, w = 2 }: { n: string; s?: number; w?: number }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      <path d={P[n] ?? P.info} />
    </svg>
  );
}

// ---- app context: current staff member and toast ----------------------------------------------
export type AppCtx = { me: Staff; toast: (text: string) => void };
export const App = createContext<AppCtx>(null as unknown as AppCtx);
export const useApp = () => useContext(App);

export function useToast(): [string | null, (t: string) => void] {
  const [text, setText] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((t: string) => {
    setText(t);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setText(null), 3200);
  }, []);
  return [text, show];
}

// ---- data loading --------------------------------------------------------------------------------
export type Load<T> = { data?: T; error?: ApiError; loading: boolean; reload: () => void };

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]): Load<T> {
  const [state, setState] = useState<{ data?: T; error?: ApiError; loading: boolean }>({ loading: true });
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    setState(s => ({ ...s, loading: true }));
    fn().then(
      data => alive && setState({ data, loading: false }),
      (error: unknown) => alive && setState({ error: error instanceof ApiError ? error : new ApiError(0, 'UNKNOWN', String(error)), loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, n]);
  return { ...state, reload: () => setN(x => x + 1) };
}

/** Russian names of request fields, so a 400 says which input is wrong. Unknown fields are shown as sent. */
const FIELD: Record<string, string> = {
  price_usd: tr('цена'), price: tr('цена'), area: tr('площадь'), floor: tr('этаж'), floors: tr('этажность'), rooms: tr('комнаты'), district_id: tr('район'), commission_pct: tr('комиссия'),
  phone: tr('телефон'), photo: tr('фото'), photo_url: tr('фото'), url: tr('ссылка'), site: tr('сайт'), cover: tr('обложка'), target: tr('ссылка'), title: tr('название'), name: tr('название'),
  slug: tr('код (латиница)'), handle: tr('канал'), poll_minutes: tr('интервал опроса'), min_score: tr('минимальный балл'), max_over_pct: tr('дороже рынка'), max_under_pct: tr('дешевле рынка'),
  min_photos: tr('минимум фото'), interval_minutes: tr('интервал'), max_pages: tr('страниц'), delay_ms: tr('пауза'), at: tr('время отправки'), text: tr('текст'), body: tr('текст'),
  starts_at: tr('начало'), ends_at: tr('конец'), amount_uzs: tr('сумма'), period_days: tr('период'), limit: tr('лимит'), cost: tr('стоимость'), weight: tr('доля'), value: tr('значение'),
  flats_total: tr('квартир'), floors_total: tr('этажность'), price_from: tr('цена от'), price_to: tr('цена до'),
};
const REASON: Record<string, string> = { past: tr('это время уже прошло'), before_start: tr('конец раньше начала'), uz_mobile: tr('нужен узбекский номер +998 и 9 цифр'), https: tr('нужна ссылка https://'), taken: tr('уже занят'), required: tr('обязательное поле'), above_floors: tr('этаж выше этажности дома'), range: tr('вне допустимого диапазона'), empty: tr('ничего не изменено') };

/** Server message plus the field (and why) when the server names it. */
export function errorText(e: ApiError): string {
  const field = typeof e.details?.field === 'string' ? e.details.field : null;
  if (!field || e.status >= 500 || field === 'body') return e.message;
  const reason = typeof e.details.reason === 'string' ? REASON[e.details.reason] ?? null : null;
  return `${e.message}: ${FIELD[field] ?? field}${reason ? ` — ${reason}` : ''}`;
}

/** Text of a number input: '' is "not given"; a comma works as the decimal point; anything else is sent as typed so the server names the bad field. */
export const toNum = (s: string): number | null | string => {
  const t = s.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return null;
  const v = Number(t);
  return Number.isFinite(v) ? v : s;
};

/**
 * Runs a mutation, shows the API error as a toast, and returns whether it worked. A validation error
 * that names a field is also kept, so a form can show it under that field: fieldError('target').
 */
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const run = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(0, 'UNKNOWN', tr('Ошибка'));
      setError(err);
      const f = errorField(err);
      toast(f ? `${err.message}: ${f.text.toLowerCase()}` : err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const fieldError = (...names: string[]): string | null => {
    const f = errorField(error);
    return f && names.includes(f.field) ? f.text : null;
  };
  return { busy, run, error, fieldError, clearError: () => setError(null) };
}

/** The red line under a form field. */
export function FieldErr({ text }: { text: string | null | undefined }) {
  if (!text) return null;
  return <span className="err" role="alert"><Icon n="alert" s={14} />{text}</span>;
}

/** «Вы уверены?» before an action that is hard to undo. */
export function Confirm({ title, text, ok, onOk, onClose, busy }: { title: string; text: ReactNode; ok: string; onOk: () => void; onClose: () => void; busy?: boolean }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="sm muted" style={{ lineHeight: 1.5 }}>{text}</div>
      <div className="row dlg-acts">
        <button className="btn" onClick={onClose}>{tr('Не сейчас')}</button>
        <button className="btn bp" disabled={busy} onClick={onOk} autoFocus>{ok}</button>
      </div>
    </Dialog>
  );
}

/** Instead of a white screen: a friendly message and «Обновить». */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string; top?: boolean }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('UI error', error, info.componentStack); }
  componentDidUpdate(prev: { resetKey?: string }) { if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null }); }
  render() {
    if (!this.state.error) return this.props.children;
    const box = (
      <div className="card" style={this.props.top ? { maxWidth: 560, width: '100%', color: 'var(--fg)' } : undefined}><div className="empty">
        <div className="ei"><Icon n="alert" s={28} /></div>
        <b>{tr('Что-то пошло не так')}</b>
        <span className="muted sm">{tr('Страница не смогла отобразиться. Обновите её; если ошибка повторится, напишите администратору.')}</span>
        <span className="xs f3 mono" style={{ maxWidth: 520, wordBreak: 'break-word' }}>{this.state.error.message}</span>
        <button className="btn bp" onClick={() => window.location.reload()}><Icon n="refresh" s={15} />{tr('Обновить')}</button>
      </div></div>
    );
    return this.props.top ? <div className="center" style={{ padding: 16 }}>{box}</div> : box;
  }
}

// ---- layout pieces -------------------------------------------------------------------------------
export function PageHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ph">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {children && <div className="acts">{children}</div>}
    </div>
  );
}

export function CardHead({ title, sub, children }: { title: string; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="ch">
      <div><b>{title}</b>{sub && <small>{sub}</small>}</div>
      {children}
    </div>
  );
}

export function Kpi({ icon, label, value, note, dark }: { icon: string; label: string; value: ReactNode; note?: ReactNode; dark?: boolean }) {
  return (
    <div className={'card' + (dark ? ' dark' : '')}>
      <div className="kpi">
        <div className="kl"><span className="ki"><Icon n={icon} s={16} /></span>{label}</div>
        <div className="kv">{value}</div>
        {note !== undefined && <div className="kd"><span>{note}</span></div>}
      </div>
    </div>
  );
}

export function Pill({ kind = 'bg', dot, children }: { kind?: 'dk' | 'bg' | 'tn' | 'out' | 'mu'; dot?: boolean; children: ReactNode }) {
  return <span className={`pill p-${kind}${dot ? ' p-dot' : ''}`}>{children}</span>;
}

export function Empty({ icon = 'inbox', title, text }: { icon?: string; title: string; text?: string }) {
  return (
    <div className="empty">
      <div className="ei"><Icon n={icon} s={28} /></div>
      <b>{title}</b>
      {text && <span className="muted sm">{text}</span>}
    </div>
  );
}

export function ErrorBox({ error, retry }: { error: ApiError; retry?: () => void }) {
  if (error.status === 403) return <Empty icon="lock" title={tr('Нет доступа')} text={tr('У вашей роли нет прав на этот раздел.')} />;
  return (
    <div className="alert">
      <Icon n="alert" />
      <div className="grow">
        <b>{error.message}</b>
        {error.requestId && <div className="xs f3 mono">request_id: {error.requestId}</div>}
      </div>
      {retry && <button className="btn s" onClick={retry}>{tr('Повторить')}</button>}
    </div>
  );
}

export function Skeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="card col">
      {Array.from({ length: rows }, (_, i) => <div key={i} className="sk" style={{ height: 22, width: `${90 - (i % 3) * 15}%` }} />)}
    </div>
  );
}

/** Wraps the usual loading / error / data switch. */
export function Loaded<T>({ load, children, rows }: { load: Load<T>; children: (data: T) => ReactNode; rows?: number }) {
  if (load.error && !load.data) return <ErrorBox error={load.error} retry={load.reload} />;
  if (!load.data) return <Skeleton rows={rows} />;
  return <>{children(load.data)}</>;
}

export function Dialog({ title, onClose, children, side }: { title: string; onClose: () => void; children: ReactNode; side?: boolean }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [onClose]);
  return (
    <div className={'ov' + (side ? ' side' : '')} onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className={'card ' + (side ? 'drawer' : 'dlg')} role="dialog" aria-label={title}>
        <div className="row between"><b style={{ fontSize: 18 }}>{title}</b><button className="ic sm" onClick={onClose} aria-label={tr('Закрыть')}><Icon n="x" s={16} /></button></div>
        {children}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string, number?][]; onChange: (v: T) => void }) {
  return (
    <div className="seg">
      {options.map(([v, label, n]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}{n !== undefined && <span className="n">{n}</span>}
        </button>
      ))}
    </div>
  );
}

type Paged = { items: unknown[]; next_cursor: string | null; prev_cursor?: string | null; offset?: number; limit?: number; total?: number };
const cursorAt = (offset: number) => offset <= 0 ? null : btoa(JSON.stringify({ o: offset })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Page numbers, "21–40 из 143" and back/forward for any admin list that the API pages. */
export function Pager({ data, onCursor }: { data: Paged; onCursor: (cursor: string | null) => void }) {
  const offset = data.offset ?? 0;
  const limit = data.limit ?? (data.items.length || 1);
  const total = data.total;
  const pages = total !== undefined ? Math.max(1, Math.ceil(total / limit)) : null;
  const cur = Math.floor(offset / limit) + 1;
  if (!data.items.length && offset === 0) return null;
  const go = (p: number) => { onCursor(cursorAt((p - 1) * limit)); document.querySelector('.main')?.scrollTo?.({ top: 0 }); window.scrollTo({ top: 0 }); };
  const nums: (number | '…')[] = [];
  if (pages) {
    for (let p = 1; p <= pages; p++) {
      if (p === 1 || p === pages || Math.abs(p - cur) <= 2) nums.push(p);
      else if (nums[nums.length - 1] !== '…') nums.push('…');
    }
  }
  const from = data.items.length ? offset + 1 : 0;
  const to = offset + data.items.length;
  return (
    <div className="pager">
      <span className="sm muted grow">{from}–{to}{total !== undefined ? tr(' из {0}', { '0': total.toLocaleString(locale()) }) : ''}</span>
      <button className="btn s" disabled={offset === 0} onClick={() => go(cur - 1)} aria-label={tr('Предыдущая страница')}><Icon n="left" s={14} />{tr('Назад')}</button>
      {pages && pages > 1 && nums.map((p, i) => p === '…'
        ? <span key={'e' + i} className="sm muted" style={{ padding: '0 4px' }}>…</span>
        : <button key={p} className={'btn s' + (p === cur ? ' bp' : '')} aria-current={p === cur ? 'page' : undefined} onClick={() => p !== cur && go(p)}>{p}</button>)}
      {!pages && <span className="sm" style={{ padding: '0 6px' }}>{tr('Стр. {cur}', { cur })}</span>}
      <button className="btn s" disabled={!data.next_cursor} onClick={() => go(cur + 1)} aria-label={tr('Следующая страница')}>{tr('Вперёд')} <Icon n="right" s={14} /></button>
    </div>
  );
}

export function Switch({ on, onChange, label, disabled, title }: { on: boolean; onChange: (v: boolean) => void; label?: string; disabled?: boolean; title?: string }) {
  return <button className={'sw' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={label} disabled={disabled} title={title} onClick={() => !disabled && onChange(!on)} />;
}

/** A switch with its label shown beside it (form fields). */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <div className="row" style={{ gap: 10, cursor: 'pointer' }} onClick={() => onChange(!on)}><Switch on={on} onChange={() => {}} label={label} /><span className="sm sb6">{label}</span></div>;
}

// ---- formatting ----------------------------------------------------------------------------------
const nf = new Intl.NumberFormat(locale());
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nf.format(n));
export const usd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : '$' + nf.format(n));

export function dt(s: string | null | undefined, withTime = true): string {
  if (!s) return '—';
  const d = new Date(s);
  return d.toLocaleString(locale(), withTime ? { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function ago(s: string | null | undefined): string {
  if (!s) return '—';
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return tr('только что');
  if (m < 60) return m + tr(' мин назад');
  const h = Math.round(m / 60);
  if (h < 24) return h + tr(' ч назад');
  return Math.round(h / 24) + tr(' дн назад');
}

export const roomsTitle = (r: number | null | undefined) => (r === null || r === undefined ? '—' : r === 0 ? tr('Студия') : r + tr('-комн.'));

export const fullName = (x: { first_name?: string | null; last_name?: string | null; username?: string | null }) =>
  [x.first_name, x.last_name].filter(Boolean).join(' ') || (x.username ? '@' + x.username : tr('Без имени'));

export const initials = (name: string) => name.split(/\s+/).map(s => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';

export const OWNER_KIND: Record<string, string> = { owner: tr('Хозяин'), verified: tr('Хозяин ✓'), realtor: tr('Риелтор'), unknown: tr('Не ясно') };

/** Language of the panel: ru / uz / en. Changing it reloads the page. */
export function LangSelect({ className = '' }: { className?: string }) {
  return (
    <select className={'inp s lang-sel ' + className} value={getLang()} onChange={e => setLang(e.target.value as Lang)} aria-label={tr('Язык панели')} title={tr('Язык панели')}>
      {LANGS.map(([l]) => <option key={l} value={l}>{l.toUpperCase()}</option>)}
    </select>
  );
}
