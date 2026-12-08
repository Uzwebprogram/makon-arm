import { useState } from 'react';
import { api, patch, post, qs, type Page } from '../api';
import { hasRole } from '../auth';
import { navigate, setQuery, useLocation } from '../router';
import { Dialog, Empty, Icon, Loaded, PageHead, Pager, Pill, Seg, ago, dt, fullName, initials, useAction, useApp, useLoad } from '../ui/kit';

type Account = {
  id: string; telegram_id: number; first_name: string; last_name: string | null; username: string | null; photo_url: string | null; lang: string; notify_mode: string;
  kind: string; status: string; blocked_reason: string | null; rating: number | null; rating_count: number; created_at: string; last_seen_at: string | null;
};
const KIND: Record<string, string> = { client: 'Клиент', owner: 'Хозяин', realtor: 'Риелтор' };
const NOTIFY: Record<string, string> = { now: 'Сразу', digest: 'Дайджест 2 раза в день', off: 'Выключены' };

export function Clients() {
  const { query } = useLocation();
  const f = { q: query.get('q') ?? '', status: query.get('status') ?? '', kind: query.get('kind') ?? '' };
  const [text, setText] = useState(f.q);
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<Account>>('/v1/admin/clients' + qs({ ...f, cursor })), [query.toString(), cursor]);
  const change = (k: string, v: string) => { setCursor(null); setQuery({ [k]: v || undefined }); };
  const COLS = '1.8fr 1fr .8fr .8fr 1fr 1fr';
  return (
    <>
      <PageHead title="Клиенты" sub={load.data?.total !== undefined ? `Всего: ${load.data.total}` : 'Пользователи мини-приложения'} />
      <div className="card row wrap" style={{ padding: 12 }}>
        <form className="grow" style={{ minWidth: 220 }} onSubmit={e => { e.preventDefault(); change('q', text.trim()); }}>
          <label className="inp s"><Icon n="search" s={15} /><input style={{ border: 0, outline: 0, flex: 1, background: 'none' }} placeholder="Имя, @username или Telegram ID" value={text} onChange={e => setText(e.target.value)} /></label>
        </form>
        <select className="inp s" style={{ width: 150 }} value={f.kind} onChange={e => change('kind', e.target.value)} aria-label="Тип"><option value="">Все типы</option>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <select className="inp s" style={{ width: 160 }} value={f.status} onChange={e => change('status', e.target.value)} aria-label="Статус"><option value="">Все статусы</option><option value="active">Активные</option><option value="blocked">Заблокированные</option></select>
      </div>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="users" title="Никого не нашли" /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>Пользователь</span><span>Telegram ID</span><span>Тип</span><span>Язык</span><span>Был в сети</span><span>Статус</span></div>
            {data.items.map(a => (
              <div key={a.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/clients/' + a.id)}>
                <div className="row" style={{ minWidth: 0 }}><span className="av">{initials(fullName(a))}</span><div style={{ minWidth: 0 }}><b className="sb6 ellipsis">{fullName(a)}</b><div className="xs f3">{a.username ? '@' + a.username : 'без username'}</div></div></div>
                <span className="mono">{a.telegram_id}</span>
                <span className="sm">{KIND[a.kind] ?? a.kind}</span>
                <span className="sm">{a.lang.toUpperCase()}</span>
                <span className="sm muted">{ago(a.last_seen_at)}</span>
                <span><Pill kind={a.status === 'active' ? 'bg' : 'dk'} dot>{a.status === 'active' ? 'Активен' : 'Заблокирован'}</Pill></span>
              </div>
            ))}
            <Pager next={data.next_cursor} isFirst={!cursor} onNext={() => setCursor(data.next_cursor)} onFirst={() => setCursor(null)} />
          </div>
        )}
      </Loaded>
    </>
  );
}

export function ClientCard({ id }: { id: string }) {
  const { me } = useApp();
  const load = useLoad(() => api<Account & { realtor: { agency: string | null; verification: string; plan: string } | null }>('/v1/admin/clients/' + id), [id]);
  const [blocking, setBlocking] = useState(false);
  const { busy, run } = useAction();
  const canBlock = hasRole(me, ['SUPPORT', 'MODERATOR']);
  return (
    <Loaded load={load}>
      {a => (
        <>
          <PageHead title={fullName(a)} sub={`${a.username ? '@' + a.username + ' · ' : ''}Telegram ID ${a.telegram_id}`}>
            <Pill kind={a.status === 'active' ? 'bg' : 'dk'} dot>{a.status === 'active' ? 'Активен' : 'Заблокирован'}</Pill>
            {canBlock && a.status === 'active' && <button className="btn" onClick={() => setBlocking(true)}><Icon n="ban" s={15} />Заблокировать</button>}
            {canBlock && a.status === 'blocked' && <button className="btn bp" disabled={busy} onClick={() => run(() => patch(`/v1/admin/clients/${a.id}/status`, { status: 'active' }), 'Пользователь разблокирован').then(ok => ok && load.reload())}>Разблокировать</button>}
          </PageHead>
          {a.status === 'blocked' && a.blocked_reason && <div className="alert"><Icon n="ban" />Причина блокировки: {a.blocked_reason}</div>}
          <div className="g2">
            <div className="card">
              <div className="kv2">
                <span>Тип</span><b>{KIND[a.kind] ?? a.kind}</b>
                <span>Язык</span><b>{a.lang.toUpperCase()}</b>
                <span>Уведомления</span><b>{NOTIFY[a.notify_mode] ?? a.notify_mode}</b>
                <span>Рейтинг</span><b>{a.rating === null ? '—' : `${a.rating} (${a.rating_count})`}</b>
                <span>Регистрация</span><b>{dt(a.created_at)}</b>
                <span>Был в сети</span><b>{dt(a.last_seen_at)}</b>
              </div>
            </div>
            <div className="card">
              {a.realtor ? (
                <div className="kv2">
                  <span>Агентство</span><b>{a.realtor.agency ?? 'частный риелтор'}</b>
                  <span>Проверка</span><b>{VERIF[a.realtor.verification]?.[1] ?? a.realtor.verification}</b>
                  <span>Тариф</span><b>{a.realtor.plan === 'paid' ? 'Платный' : 'Бесплатный'}</b>
                </div>
              ) : <Empty icon="brief" title="Не риелтор" text="Заявку на статус риелтора не подавал." />}
            </div>
          </div>
          {blocking && <BlockDialog id={a.id} onClose={() => setBlocking(false)} onDone={() => { setBlocking(false); load.reload(); }} />}
        </>
      )}
    </Loaded>
  );
}

function BlockDialog({ id, onClose, onDone }: { id: string; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  return (
    <Dialog title="Заблокировать пользователя" onClose={onClose}>
      <span className="muted sm">Пользователь не сможет войти в мини-приложение, его заявки перестанут получать подборки.</span>
      <label className="fl">Причина (видна сотрудникам)<textarea className="inp" rows={3} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !reason.trim()} onClick={() => run(() => patch(`/v1/admin/clients/${id}/status`, { status: 'blocked', reason: reason.trim() }), 'Пользователь заблокирован').then(ok => ok && onDone())}>Заблокировать</button>
      </div>
    </Dialog>
  );
}

const VERIF: Record<string, ['dk' | 'bg' | 'mu' | 'out', string]> = { pending: ['out', 'Ждёт проверки'], verified: ['dk', 'Проверен'], rejected: ['mu', 'Отклонён'] };
type Realtor = { id: string; first_name: string; last_name: string | null; username: string | null; rating: number | null; rating_count: number; status: string; agency: string | null; phone: string; verification: string; plan: string; note: string | null; created_at: string; decided_at: string | null };

export function Realtors() {
  const [tab, setTab] = useState<'pending' | 'verified' | 'rejected'>('pending');
  const [cursor, setCursor] = useState<string | null>(null);
  const [decide, setDecide] = useState<Realtor | null>(null);
  const load = useLoad(() => api<Page<Realtor>>('/v1/admin/realtors' + qs({ verification: tab, cursor })), [tab, cursor]);
  const c = load.data?.counts ?? {};
  const COLS = '1.6fr 1.2fr 1fr .8fr 1fr .9fr';
  return (
    <>
      <PageHead title="Риелторы и агентства" sub="Проверка заявок на статус риелтора">
        <Seg value={tab} onChange={v => { setTab(v); setCursor(null); }} options={[['pending', 'На проверке', c.pending ?? 0], ['verified', 'Проверенные', c.verified ?? 0], ['rejected', 'Отклонённые', c.rejected ?? 0]]} />
      </PageHead>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="brief" title="Заявок нет" /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>Риелтор</span><span>Агентство</span><span>Телефон</span><span>Тариф</span><span>Подана</span><span /></div>
            {data.items.map(r => (
              <div key={r.id} className="tr" style={{ gridTemplateColumns: COLS }}>
                <div className="row click" style={{ minWidth: 0, cursor: 'pointer' }} onClick={() => navigate('/clients/' + r.id)}><span className="av">{initials(fullName(r))}</span><div style={{ minWidth: 0 }}><b className="sb6 ellipsis">{fullName(r)}</b><div className="xs f3">{r.username ? '@' + r.username : ''}</div></div></div>
                <span className="sm">{r.agency ?? 'частный'}</span>
                <span className="mono">{r.phone}</span>
                <span className="sm">{r.plan === 'paid' ? 'Платный' : 'Бесплатный'}</span>
                <span className="sm muted">{dt(r.created_at)}</span>
                <span>{r.verification === 'pending' ? <button className="btn s bp" onClick={() => setDecide(r)}>Решить</button> : <Pill kind={VERIF[r.verification]?.[0] ?? 'mu'}>{VERIF[r.verification]?.[1]}</Pill>}</span>
              </div>
            ))}
            <Pager next={data.next_cursor} isFirst={!cursor} onNext={() => setCursor(data.next_cursor)} onFirst={() => setCursor(null)} />
          </div>
        )}
      </Loaded>
      {decide && <VerifyDialog r={decide} onClose={() => setDecide(null)} onDone={() => { setDecide(null); load.reload(); }} />}
    </>
  );
}

function VerifyDialog({ r, onClose, onDone }: { r: Realtor; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [plan, setPlan] = useState<'free' | 'paid'>('free');
  const { busy, run } = useAction();
  const go = (decision: 'verified' | 'rejected') =>
    run(() => post(`/v1/admin/realtors/${r.id}/verify`, { decision, note: note.trim() || undefined, plan: decision === 'verified' ? plan : undefined }), decision === 'verified' ? 'Риелтор подтверждён' : 'Заявка отклонена').then(ok => ok && onDone());
  return (
    <Dialog title={`Заявка: ${fullName(r)}`} onClose={onClose}>
      <div className="kv2"><span>Агентство</span><b>{r.agency ?? 'частный'}</b><span>Телефон</span><b className="mono">{r.phone}</b></div>
      <div className="note"><Icon n="info" s={16} />Проверьте телефон: позвоните или найдите объявления с этого номера в каталоге.</div>
      <div className="fl">Квота предложений в день<Seg value={plan} onChange={setPlan} options={[['free', 'Бесплатный · 5'], ['paid', 'Платный · 10']]} /></div>
      <label className="fl">Комментарий<textarea className="inp" rows={3} value={note} onChange={e => setNote(e.target.value)} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" disabled={busy} onClick={() => go('rejected')}>Отклонить</button>
        <button className="btn bp" disabled={busy} onClick={() => go('verified')}><Icon n="check" s={15} />Подтвердить</button>
      </div>
    </Dialog>
  );
}
