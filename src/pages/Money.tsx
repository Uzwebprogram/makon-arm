import { useEffect, useState } from 'react';
import { api, ApiError, download, patch, post, qs } from '../api';
import { canWrite } from '../lib/perm';
import { setQuery, useLocation } from '../router';
import { Bars, Lines } from '../ui/charts';
import { CardHead, Confirm, Dialog, dt, Empty, FieldErr, fullName, Icon, Kpi, Loaded, num, PageHead, Pager, Pill, Seg, Skeleton, Toggle, useAction, useApp, useLoad } from '../ui/kit';

/** Сумы: 1 250 000 сум. */
const sum = (n: number | null | undefined) => (n === null || n === undefined ? '—' : num(Math.round(n)) + ' сум');
const short = (n: number) => (n >= 1e6 ? (Math.round(n / 1e5) / 10).toString().replace('.', ',') + ' млн' : n >= 1e3 ? Math.round(n / 1e3) + ' тыс' : String(n));
const METHOD: Record<string, string> = { cash: 'Наличные', transfer: 'Перевод', card: 'Карта', click: 'Click', payme: 'Payme', other: 'Другое' };
const SUB_STATUS: Record<string, [string, 'dk' | 'bg' | 'mu' | 'out']> = { active: ['Активна', 'dk'], expired: ['Истекла', 'mu'], cancelled: ['Отменена', 'out'] };
const SUB_SOURCE: Record<string, string> = { manual: 'Оплата', promo: 'Промокод', trial: 'Пробный' };
/** Status pill of a subscription; an unknown status is shown as it is instead of breaking the page. */
const subStatus = (s: string): [string, 'dk' | 'bg' | 'mu' | 'out'] => SUB_STATUS[s] ?? [s, 'mu'];

type Plan = { code: string; name: string; audience: string; price_uzs: number; period_days: number; offers_per_day: number | null; features: string[]; sort: number; active: boolean; active_subs: number; realtors: number };
type Sub = { id: string; account_id: string; plan: string; plan_name: string; price_uzs: number; period_days: number; starts_at: string; ends_at: string; status: string; source: string; promo_code: string | null;
  note: string | null; created_by_name: string | null; created_at: string; first_name: string; last_name: string; username: string | null; agency: string | null; paid_uzs: number };
type Overview = { days: number; mrr_uzs: number; active_subs: number; paying: number; revenue_period: number; refunds_period: number; expiring_7d: number; churned_period: number; realtors: number; arpu_uzs: number;
  daily: { day: string; revenue: number; new_subs: number }[]; monthly: { month: string; revenue: number }[]; by_plan: { code: string; name: string; accounts: number }[];
  by_method: { method: string; amount: number; payments: number }[]; expiring: Sub[] };

// ---- Монетизация -----------------------------------------------------------------------------------

export function Money() {
  const [days, setDays] = useState<'30' | '90' | '365'>('30');
  const [grant, setGrant] = useState(false);
  const load = useLoad(() => api<Overview>('/v1/admin/money?days=' + days), [days]);
  return (
    <>
      <PageHead title="Монетизация" sub="Подписки риелторов и выручка. Онлайн-оплаты пока нет: оплату принимают вручную и вносят в «Платежи»">
        <Seg value={days} onChange={setDays} options={[['30', '30 дней'], ['90', '90 дней'], ['365', 'Год']]} />
        <button className="btn bp" onClick={() => setGrant(true)}><Icon n="plus" s={15} />Оформить подписку</button>
      </PageHead>
      <Loaded load={load} rows={8}>{d => (
        <>
          <div className="g4">
            <Kpi dark icon="wallet" label="MRR" value={sum(d.mrr_uzs)} note="оплаченные подписки в пересчёте на месяц" />
            <Kpi icon="coins" label={`Выручка за ${d.days} дн.`} value={sum(d.revenue_period)} note={d.refunds_period ? `возвраты ${sum(d.refunds_period)}` : 'без возвратов'} />
            <Kpi icon="users" label="Платящих" value={num(d.paying)} note={`${num(d.active_subs)} с платным тарифом, из ${num(d.realtors)} риелторов`} />
            <Kpi icon="clock" label="Истекают за 7 дн." value={num(d.expiring_7d)} note={`ушли за период: ${num(d.churned_period)} · ARPU ${sum(d.arpu_uzs)}`} />
          </div>
          <div className="g21">
            <div className="card">
              <CardHead title="Выручка по месяцам" sub="сумы, 12 месяцев" />
              <Bars data={d.monthly.map(m => ({ ...m, label: m.month.slice(5) + '.' + m.month.slice(2, 4) }))} x="label" series={[{ key: 'revenue', name: 'Выручка, сум' }]} legend={false} />
            </div>
            <div className="card">
              <CardHead title="Подписчики по тарифам" />
              <Bars data={d.by_plan} x="name" series={[{ key: 'accounts', name: 'Аккаунтов' }]} legend={false} />
            </div>
          </div>
          <div className="g21">
            <div className="card">
              <CardHead title="Выручка и новые подписки" sub="по дням" />
              <Lines data={d.daily} x="day" series={[{ key: 'revenue', name: 'Выручка, сум' }]} />
            </div>
            <div className="card">
              <CardHead title="Способы оплаты" sub={`за ${d.days} дн.`} />
              {d.by_method.length ? d.by_method.map(m => (
                <div key={m.method} className="row between" style={{ padding: '7px 0' }}><span className="sm sb6">{METHOD[m.method] ?? m.method}</span><span className="sm"><b>{short(m.amount)}</b> <span className="f3">· {m.payments} опл.</span></span></div>
              )) : <span className="muted sm">Платежей за период нет.</span>}
            </div>
          </div>
          <div className="card p0">
            <div style={{ padding: '14px 18px' }}><CardHead title="Скоро заканчиваются" sub="14 дней: напомните риелтору о продлении" /></div>
            <SubRows items={d.expiring} onChange={load.reload} />
            {!d.expiring.length && <Empty icon="clock" title="Ближайшие 14 дней подписки не заканчиваются" />}
          </div>
          {grant && <GrantDialog onClose={() => setGrant(false)} onDone={() => { setGrant(false); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function SubRows({ items, onChange }: { items: Sub[]; onChange: () => void }) {
  const { busy, run } = useAction();
  const [cancel, setCancel] = useState<Sub | null>(null);
  const cols = '1.8fr 1fr .9fr 1.4fr 1fr 1fr .8fr';
  if (!items.length) return null;
  return (
    <>
      <div className="th" style={{ gridTemplateColumns: cols }}><span>Риелтор</span><span>Тариф</span><span>Основание</span><span>Период</span><span>Оплачено</span><span>Статус</span><span></span></div>
      {items.map(s => (
        <div key={s.id} className="tr" style={{ gridTemplateColumns: cols }}>
          <span><b className="sb6">{fullName(s)}</b><div className="xs f3">{s.agency ?? (s.username ? '@' + s.username : '')}</div></span>
          <span className="sm">{s.plan_name}</span>
          <span className="sm muted">{SUB_SOURCE[s.source] ?? s.source}{s.promo_code ? ' ' + s.promo_code : ''}</span>
          <span className="sm">{dt(s.starts_at, false)} – {dt(s.ends_at, false)}</span>
          <span className="sm">{s.paid_uzs ? sum(s.paid_uzs) : '—'}</span>
          <span><Pill kind={subStatus(s.status)[1]}>{subStatus(s.status)[0]}</Pill></span>
          <span>{s.status === 'active' && <button className="btn s" disabled={busy} onClick={() => setCancel(s)}>Отменить</button>}</span>
        </div>
      ))}
      {cancel && <Confirm title="Отменить подписку?" ok="Отменить подписку" busy={busy} onClose={() => setCancel(null)}
        text={<>Подписка <b>{cancel.plan_name}</b> риелтора <b>{fullName(cancel)}</b> ({dt(cancel.starts_at, false)} – {dt(cancel.ends_at, false)}) перестанет действовать сразу, тариф вернётся к бесплатному. Платежи не возвращаются автоматически: при необходимости отметьте возврат в «Платежах».</>}
        onOk={() => void run(() => post(`/v1/admin/subscriptions/${cancel.id}/cancel`), 'Подписка отменена').then(ok => { setCancel(null); if (ok) onChange(); })} />}
    </>
  );
}

type Acc = { id: string; first_name: string; last_name: string; username: string | null; kind: string; telegram_id: number };

/** Search accounts by name, @username or Telegram id. */
function AccountPicker({ value, onPick }: { value: Acc | null; onPick: (a: Acc | null) => void }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Acc[]>([]);
  const [state, setState] = useState<{ loading?: boolean; error?: string }>({});
  useEffect(() => {
    if (q.trim().length < 2) { setItems([]); setState({}); return; }
    let alive = true;
    const t = setTimeout(() => {
      setState({ loading: true });
      api<{ items: Acc[] }>('/v1/admin/clients' + qs({ q: q.trim().replace(/^@/, ''), limit: 8 })).then(
        r => { if (alive) { setItems(r.items); setState({}); } },
        (e: unknown) => { if (alive) { setItems([]); setState({ error: e instanceof ApiError && e.status === 403 ? 'Нет прав на поиск аккаунтов. Обратитесь к администратору.' : e instanceof ApiError ? e.message : 'Не удалось найти аккаунты' }); } });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [q]);
  if (value) return <div className="note" style={{ justifyContent: 'space-between' }}><span><b>{fullName(value)}</b> <span className="xs f3">{value.username ? '@' + value.username : value.telegram_id}</span></span><button className="btn s" onClick={() => onPick(null)}>Изменить</button></div>;
  return (
    <div className="fl">Аккаунт
      <input className={'inp' + (state.error ? ' bad' : '')} autoFocus value={q} onChange={e => setQ(e.target.value)} placeholder="Имя, @username или Telegram ID" />
      <FieldErr text={state.error} />
      {!state.error && !state.loading && q.trim().length >= 2 && !items.length && <span className="xs f3">Никого не нашли</span>}
      {items.map(a => <button key={a.id} className="tr" style={{ gridTemplateColumns: '1fr auto', width: '100%', textAlign: 'left' }} onClick={() => onPick(a)}><span className="sm sb6">{fullName(a)}</span><span className="xs f3">{a.username ? '@' + a.username : a.telegram_id} · {KIND[a.kind] ?? a.kind}</span></button>)}
    </div>
  );
}
const KIND: Record<string, string> = { client: 'клиент', owner: 'хозяин', realtor: 'риелтор' };

function GrantDialog({ onClose, onDone, account }: { onClose: () => void; onDone: () => void; account?: Acc }) {
  const plans = useLoad(() => api<{ items: Plan[] }>('/v1/admin/plans'), []);
  const [acc, setAcc] = useState<Acc | null>(account ?? null);
  const [f, setF] = useState({ plan: '', days: '', source: 'manual', paid: true, amount: '', method: 'transfer', reference: '', paid_at: new Date().toISOString().slice(0, 10), note: '' });
  const { busy, run } = useAction();
  const list = plans.data?.items.filter(p => p.active && p.code !== 'free') ?? [];
  const plan = list.find(p => p.code === f.plan) ?? list[0];
  const days = f.days || String(plan?.period_days ?? 30);
  const amount = f.amount || String(plan?.price_uzs ?? '');
  const save = () => run(() => post('/v1/admin/subscriptions', {
    account_id: acc!.id, plan: plan!.code, days: Number(days), source: f.source, ...(f.note.trim() ? { note: f.note.trim() } : {}),
    ...(f.source === 'manual' && f.paid && Number(amount) > 0 ? { payment: { amount_uzs: Number(amount), method: f.method, paid_at: f.paid_at, ...(f.reference.trim() ? { reference: f.reference.trim() } : {}) } } : {}),
  }), 'Подписка оформлена').then(ok => ok && onDone());
  return (
    <Dialog title="Оформить подписку" onClose={onClose} side>
      <AccountPicker value={acc} onPick={setAcc} />
      <div className="g2">
        <label className="fl">Тариф<select className="inp" value={plan?.code ?? ''} onChange={e => setF({ ...f, plan: e.target.value, days: '', amount: '' })}>{list.map(p => <option key={p.code} value={p.code}>{p.name} · {sum(p.price_uzs)}</option>)}</select></label>
        <label className="fl">Дней<input className="inp" inputMode="numeric" value={days} onChange={e => setF({ ...f, days: e.target.value })} /></label>
      </div>
      <Seg value={f.source} onChange={v => setF({ ...f, source: v })} options={[['manual', 'Оплата'], ['trial', 'Пробный период']]} />
      {f.source === 'manual' && <>
        <Toggle on={f.paid} onChange={v => setF({ ...f, paid: v })} label="Сразу внести платёж" />
        {f.paid && <>
          <div className="g2">
            <label className="fl">Сумма, сум<input className="inp" inputMode="numeric" value={amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></label>
            <label className="fl">Способ<select className="inp" value={f.method} onChange={e => setF({ ...f, method: e.target.value })}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
          </div>
          <div className="g2">
            <label className="fl">Дата оплаты<input className="inp" type="date" value={f.paid_at} onChange={e => setF({ ...f, paid_at: e.target.value })} /></label>
            <label className="fl">Номер чека / перевода<input className="inp" value={f.reference} onChange={e => setF({ ...f, reference: e.target.value })} /></label>
          </div>
        </>}
      </>}
      <label className="fl">Комментарий<input className="inp" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      <p className="xs f3">Если у риелтора уже идёт этот тариф, новый период начнётся после окончания текущего. Лимит предложений тарифа сразу действует в Радаре.</p>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !acc || !plan || !(Number(days) >= 1) || (f.source === 'manual' && f.paid && !(Number(amount) > 0))} onClick={() => void save()}>Оформить</button>
      </div>
    </Dialog>
  );
}

// ---- Тарифы ----------------------------------------------------------------------------------------

export function Plans() {
  const { me } = useApp();
  const writable = canWrite(me.roles, 'plans');
  const [edit, setEdit] = useState<Plan | 'new' | null>(null);
  const load = useLoad(() => api<{ items: Plan[] }>('/v1/admin/plans'), []);
  return (
    <>
      <PageHead title="Тарифы" sub={'Что видит риелтор в мини-приложении и сколько предложений в день на один запрос клиента ему доступно' + (writable ? '' : '. Только просмотр: тарифы меняет роль «Финансы»')}>
        {writable && <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />Тариф</button>}
      </PageHead>
      <Loaded load={load} rows={4}>{d => (
        <>
          <div className="g3">
            {d.items.map(p => (
              <div key={p.code} className="card" style={{ opacity: p.active ? 1 : 0.55 }}>
                <CardHead title={p.name} sub={<span className="mono">{p.code}</span>}>{writable && <button className="btn s" onClick={() => setEdit(p)} aria-label="Изменить тариф"><Icon n="edit" s={14} /></button>}</CardHead>
                <div style={{ fontSize: 26, fontWeight: 700 }}>{p.price_uzs ? sum(p.price_uzs) : p.code === 'free' ? 'Бесплатно' : 'Цена не задана'}</div>
                <div className="xs f3">{p.price_uzs ? `за ${p.period_days} дн.` : ''}</div>
                <ul className="sm" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
                  <li>{p.offers_per_day === null ? 'Предложения по умолчанию' : `${p.offers_per_day} предложений в день на запрос`}</li>
                  {p.features.map(x => <li key={x}>{x}</li>)}
                </ul>
                <div className="row between xs f3"><span>Активных подписок: <b>{num(p.active_subs)}</b></span><span>Риелторов на тарифе: <b>{num(p.realtors)}</b></span></div>
              </div>
            ))}
          </div>
          {edit && writable && <PlanForm p={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function PlanForm({ p, onClose, onDone }: { p: Plan | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ code: p?.code ?? '', name: p?.name ?? '', price: String(p?.price_uzs ?? ''), period: String(p?.period_days ?? 30), offers: p?.offers_per_day === null || p?.offers_per_day === undefined ? '' : String(p.offers_per_day),
    features: (p?.features ?? []).join('\n'), sort: String(p?.sort ?? 0), active: p?.active ?? true });
  const { busy, run } = useAction();
  const body = { name: f.name.trim(), price_uzs: Number(f.price) || 0, period_days: Number(f.period) || 30, offers_per_day: f.offers.trim() ? Number(f.offers) : null,
    features: f.features.split('\n').map(s => s.trim()).filter(Boolean), sort: Number(f.sort) || 0 };
  const save = () => run(() => (p ? patch('/v1/admin/plans/' + p.code, { ...body, active: f.active })
    : post('/v1/admin/plans', { ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null)), code: f.code.trim() })), 'Тариф сохранён').then(ok => ok && onDone());
  return (
    <Dialog title={p ? p.name : 'Новый тариф'} onClose={onClose}>
      {!p && <label className="fl">Код (латиница)<input className="inp mono" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toLowerCase() })} placeholder="agency" /></label>}
      <label className="fl">Название<input className="inp" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label>
      <div className="g3">
        <label className="fl">Цена, сум<input className="inp" inputMode="numeric" value={f.price} onChange={e => setF({ ...f, price: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="fl">Период, дн.<input className="inp" inputMode="numeric" value={f.period} onChange={e => setF({ ...f, period: e.target.value })} /></label>
        <label className="fl">Предложений/день<input className="inp" inputMode="numeric" value={f.offers} onChange={e => setF({ ...f, offers: e.target.value })} placeholder="по умолч." /></label>
      </div>
      <label className="fl">Что входит (по строке)<textarea className="inp" rows={4} value={f.features} onChange={e => setF({ ...f, features: e.target.value })} /></label>
      <label className="fl">Порядок<input className="inp" inputMode="numeric" value={f.sort} onChange={e => setF({ ...f, sort: e.target.value })} /></label>
      {p && p.code !== 'free' && <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label="Доступен для оформления" />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !f.name.trim() || (!p && !/^[a-z0-9_]{2,30}$/.test(f.code))} onClick={() => void save()}>Сохранить</button>
      </div>
    </Dialog>
  );
}

// ---- Платежи ---------------------------------------------------------------------------------------

type PayList = { tab: 'payments'; items: Payment[]; next_cursor: string | null; totals?: { paid: number; refunded: number; count: number } };
type SubList = { tab: 'subs'; items: Sub[]; next_cursor: string | null; totals?: undefined };
type Payment = { id: string; account_id: string; subscription_id: string | null; amount_uzs: number; method: string; status: string; paid_at: string; reference: string | null; note: string | null;
  created_by_name: string | null; first_name: string; last_name: string; username: string | null; agency: string | null; plan: string | null };

export function Payments() {
  const { query } = useLocation();
  const tab: 'payments' | 'subs' = query.get('tab') === 'subs' ? 'subs' : 'payments';
  const setTab = (v: 'payments' | 'subs') => { setQuery({ tab: v === 'payments' ? undefined : v }); setCursor(null); };
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [adding, setAdding] = useState<'payment' | 'sub' | null>(null);
  const [refund, setRefund] = useState<Payment | null>(null);
  const { toast } = useApp();
  const { busy, run } = useAction();
  // Each answer carries the tab it was asked for: while the other tab loads, old rows are never drawn as the new kind.
  const load = useLoad<PayList | SubList>(() => (tab === 'payments'
    ? api<Omit<PayList, 'tab'>>('/v1/admin/payments' + qs({ q: q.trim() || undefined, cursor })).then(r => ({ ...r, tab: 'payments' as const }))
    : api<Omit<SubList, 'tab'>>('/v1/admin/subscriptions' + qs({ q: q.trim() || undefined, cursor })).then(r => ({ ...r, tab: 'subs' as const }))), [tab, q, cursor]);
  const cols = '1fr 1.8fr 1fr 1.1fr 1fr 1.2fr .9fr .8fr';
  return (
    <>
      <PageHead title="Платежи" sub="Оплаты, принятые вручную (наличные, перевод, карта), и подписки, оформленные на них">
        <Seg value={tab} onChange={setTab} options={[['payments', 'Платежи'], ['subs', 'Подписки']]} />
        <button className="btn" onClick={() => download('/v1/admin/export/payments.csv', 'makon-payments.csv').catch(e => toast(e.message))}><Icon n="download" s={15} />CSV</button>
        <button className="btn bp" onClick={() => setAdding(tab === 'payments' ? 'payment' : 'sub')}><Icon n="plus" s={15} />{tab === 'payments' ? 'Внести платёж' : 'Оформить подписку'}</button>
      </PageHead>
      <div className="card p0">
        <div style={{ padding: '14px 18px' }} className="row between">
          <input className="inp" style={{ maxWidth: 320 }} placeholder="Поиск: имя, @username, номер чека" value={q} onChange={e => { setQ(e.target.value); setCursor(null); }} />
          {tab === 'payments' && load.data?.tab === 'payments' && load.data.totals && <span className="sm">Получено <b>{sum(load.data.totals.paid)}</b>{load.data.totals.refunded ? <span className="f3"> · возвраты {sum(load.data.totals.refunded)}</span> : null}</span>}
        </div>
        <Loaded load={load} rows={8}>{d => (d.tab !== tab ? <Skeleton rows={8} /> : d.tab === 'payments' ? (
          <>
            <div className="th" style={{ gridTemplateColumns: cols }}><span>Дата</span><span>Плательщик</span><span>Тариф</span><span>Сумма</span><span>Способ</span><span>Чек / ссылка</span><span>Статус</span><span></span></div>
            {d.items.map(x => (
              <div key={x.id} className="tr" style={{ gridTemplateColumns: cols, opacity: x.status === 'refunded' ? 0.55 : 1 }}>
                <span className="sm">{dt(x.paid_at, false)}</span>
                <span><b className="sb6">{fullName(x)}</b><div className="xs f3">{x.agency ?? ''}{x.created_by_name ? ` · внёс ${x.created_by_name}` : ''}</div></span>
                <span className="sm muted">{x.plan ?? '—'}</span><b>{sum(x.amount_uzs)}</b><span className="sm">{METHOD[x.method] ?? x.method}</span>
                <span className="sm muted">{x.reference ?? '—'}</span>
                <span><Pill kind={x.status === 'paid' ? 'dk' : 'mu'}>{x.status === 'paid' ? 'Оплачен' : x.status === 'refunded' ? 'Возврат' : x.status}</Pill></span>
                <span>{x.status === 'paid' && <button className="btn s" disabled={busy} onClick={() => setRefund(x)}>Возврат</button>}</span>
              </div>
            ))}
            {!d.items.length && <Empty icon="coins" title="Платежей нет" text="Когда риелтор оплатит тариф, оформите подписку с платежом или внесите платёж отдельно." />}
            <Pager data={d} onCursor={setCursor} />
          </>
        ) : (
          <>
            <SubRows items={d.items} onChange={load.reload} />
            {!d.items.length && <Empty icon="tag" title="Подписок нет" />}
            <Pager data={d} onCursor={setCursor} />
          </>
        ))}</Loaded>
      </div>
      {refund && <Confirm title="Отметить возврат?" ok="Отметить возврат" busy={busy} onClose={() => setRefund(null)}
        text={<>Платёж <b>{sum(refund.amount_uzs)}</b> от <b>{fullName(refund)}</b> ({dt(refund.paid_at, false)}) будет отмечен как возвращённый и перестанет учитываться в выручке. Деньги нужно вернуть отдельно: панель их не переводит. Отменить отметку нельзя.</>}
        onOk={() => void run(() => post(`/v1/admin/payments/${refund.id}/refund`), 'Отмечен возврат').then(ok => { setRefund(null); if (ok) load.reload(); })} />}
      {adding === 'sub' && <GrantDialog onClose={() => setAdding(null)} onDone={() => { setAdding(null); load.reload(); }} />}
      {adding === 'payment' && <PaymentDialog onClose={() => setAdding(null)} onDone={() => { setAdding(null); load.reload(); }} />}
    </>
  );
}

function PaymentDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [acc, setAcc] = useState<Acc | null>(null);
  const [f, setF] = useState({ amount: '', method: 'transfer', reference: '', paid_at: new Date().toISOString().slice(0, 10), note: '', sub: '' });
  const subs = useLoad(() => (acc ? api<{ items: Sub[] }>('/v1/admin/subscriptions' + qs({ account_id: acc.id })) : Promise.resolve({ items: [] as Sub[] })), [acc?.id]);
  const { busy, run } = useAction();
  const save = () => run(() => post('/v1/admin/payments', { account_id: acc!.id, amount_uzs: Number(f.amount), method: f.method, paid_at: f.paid_at,
    ...(f.reference.trim() ? { reference: f.reference.trim() } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}), ...(f.sub ? { subscription_id: f.sub } : {}) }), 'Платёж внесён').then(ok => ok && onDone());
  return (
    <Dialog title="Внести платёж" onClose={onClose}>
      <AccountPicker value={acc} onPick={setAcc} />
      {acc && (subs.data?.items.length ?? 0) > 0 && <label className="fl">За подписку<select className="inp" value={f.sub} onChange={e => setF({ ...f, sub: e.target.value })}><option value="">Без привязки</option>{subs.data!.items.map(s => <option key={s.id} value={s.id}>{s.plan_name} · {dt(s.starts_at, false)} – {dt(s.ends_at, false)}</option>)}</select></label>}
      <div className="g2">
        <label className="fl">Сумма, сум<input className="inp" inputMode="numeric" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value.replace(/\D/g, '') })} /></label>
        <label className="fl">Способ<select className="inp" value={f.method} onChange={e => setF({ ...f, method: e.target.value })}>{Object.entries(METHOD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <div className="g2">
        <label className="fl">Дата<input className="inp" type="date" value={f.paid_at} onChange={e => setF({ ...f, paid_at: e.target.value })} /></label>
        <label className="fl">Номер чека / перевода<input className="inp" value={f.reference} onChange={e => setF({ ...f, reference: e.target.value })} /></label>
      </div>
      <label className="fl">Комментарий<input className="inp" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !acc || !(Number(f.amount) > 0)} onClick={() => void save()}>Внести</button>
      </div>
    </Dialog>
  );
}
