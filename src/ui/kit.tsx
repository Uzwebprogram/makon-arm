import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError } from '../api';
import type { Staff } from '../auth';
import { P } from './paths';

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

/** Runs a mutation, shows the API error as a toast, and returns whether it worked. */
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, done?: string): Promise<boolean> => {
    setBusy(true);
    try {
      await fn();
      if (done) toast(done);
      return true;
    } catch (e) {
      toast(e instanceof ApiError ? e.message : 'Ошибка');
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, run };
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
  if (error.status === 403) return <Empty icon="lock" title="Нет доступа" text="У вашей роли нет прав на этот раздел." />;
  return (
    <div className="alert">
      <Icon n="alert" />
      <div className="grow">
        <b>{error.message}</b>
        {error.requestId && <div className="xs f3 mono">request_id: {error.requestId}</div>}
      </div>
      {retry && <button className="btn s" onClick={retry}>Повторить</button>}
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
        <div className="row between"><b style={{ fontSize: 18 }}>{title}</b><button className="ic sm" onClick={onClose} aria-label="Закрыть"><Icon n="x" s={16} /></button></div>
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

export function Pager({ next, onNext, onFirst, isFirst }: { next: string | null; onNext: () => void; onFirst: () => void; isFirst: boolean }) {
  if (!next && isFirst) return null;
  return (
    <div className="pager">
      <button className="btn s" disabled={isFirst} onClick={onFirst}>В начало</button>
      <button className="btn s" disabled={!next} onClick={onNext}>Дальше <Icon n="right" s={14} /></button>
    </div>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return <button className={'sw' + (on ? ' on' : '')} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

/** A switch with its label shown beside it (form fields). */
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <div className="row" style={{ gap: 10, cursor: 'pointer' }} onClick={() => onChange(!on)}><Switch on={on} onChange={() => {}} label={label} /><span className="sm sb6">{label}</span></div>;
}

// ---- formatting ----------------------------------------------------------------------------------
const nf = new Intl.NumberFormat('ru-RU');
export const num = (n: number | null | undefined) => (n === null || n === undefined ? '—' : nf.format(n));
export const usd = (n: number | null | undefined) => (n === null || n === undefined ? '—' : '$' + nf.format(n));

export function dt(s: string | null | undefined, withTime = true): string {
  if (!s) return '—';
  const d = new Date(s);
  return d.toLocaleString('ru-RU', withTime ? { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' } : { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function ago(s: string | null | undefined): string {
  if (!s) return '—';
  const m = Math.round((Date.now() - new Date(s).getTime()) / 60000);
  if (m < 1) return 'только что';
  if (m < 60) return m + ' мин назад';
  const h = Math.round(m / 60);
  if (h < 24) return h + ' ч назад';
  return Math.round(h / 24) + ' дн назад';
}

export const roomsTitle = (r: number | null | undefined) => (r === null || r === undefined ? '—' : r === 0 ? 'Студия' : r + '-комн.');

export const fullName = (x: { first_name?: string | null; last_name?: string | null; username?: string | null }) =>
  [x.first_name, x.last_name].filter(Boolean).join(' ') || (x.username ? '@' + x.username : 'Без имени');

export const initials = (name: string) => name.split(/\s+/).map(s => s[0]).filter(Boolean).slice(0, 2).join('').toUpperCase() || '?';

export const OWNER_KIND: Record<string, string> = { owner: 'Хозяин', verified: 'Хозяин ✓', realtor: 'Риелтор', unknown: 'Не ясно' };
