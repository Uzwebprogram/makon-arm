import { useState, type ReactNode } from 'react';
import { api, img, post, qs, type Page } from '../api';
import { Link } from '../router';
import { Dialog, Empty, Icon, Loaded, OWNER_KIND, PageHead, Pager, Pill, Seg, ago, dt, roomsTitle, useAction, useLoad, usd } from '../ui/kit';
import { REPORT_KIND } from './Listings';

type Report = {
  id: number; listing_id: number; kind: string; comment: string | null; status: string; created_at: string; rooms: number; price_usd: number;
  owner_kind: string; photo: string | null; district_name: string | null; same_kind_count: number;
};

const ACCEPT_EFFECT: Record<string, string> = {
  realtor: 'отметит объявление как риелторское', scam: 'скроет объявление', rented: 'отправит объявление в архив',
  same: 'закроет жалобу (повторы сверяются в разделе «Повторы»)', wrong: 'закроет жалобу, поправьте карточку вручную', other: 'закроет жалобу',
};

type OwnListing = {
  id: number; rooms: number; area: number | null; floor: number | null; floors: number | null; price_usd: number; deal: string;
  district: { name: string } | null; landmark: string | null; owner_kind: string; commission_pct: number | null; photos: string[];
  status: string; description: string | null; author_id: string; contact_phone: string | null; contact_tg: string | null;
  moderation: 'pending' | 'approved' | 'rejected'; moderation_note: string | null; created_at: string; updated_at: string;
};
const MOD_STATE: Record<string, [string, 'dk' | 'tn' | 'mu']> = { pending: ['На проверке', 'tn'], approved: ['Одобрено', 'dk'], rejected: ['Отклонено', 'mu'] };
const REJECT_REASONS = ['Нет фото квартиры', 'Цена указана неверно', 'Нет контакта', 'Похоже на риелтора, а указан хозяин', 'Квартира уже сдана', 'Запрещённый контент'];

/** Модерация: listings that owners and realtors post in the mini-app, and complaints about listings. */
export function Moderation() {
  const [tab, setTab] = useState<'listings' | 'reports'>('listings');
  return tab === 'listings' ? <ListingQueue tab={<TabSwitch value={tab} onChange={setTab} />} /> : <Reports tab={<TabSwitch value={tab} onChange={setTab} />} />;
}
function TabSwitch({ value, onChange }: { value: 'listings' | 'reports'; onChange: (v: 'listings' | 'reports') => void }) {
  return <Seg value={value} onChange={onChange} options={[['listings', 'Новые объявления'], ['reports', 'Жалобы']]} />;
}

function ListingQueue({ tab }: { tab: ReactNode }) {
  const [state, setState] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const [rejecting, setRejecting] = useState<OwnListing | null>(null);
  const load = useLoad(() => api<{ items: OwnListing[]; pending: number }>('/v1/admin/moderation' + qs({ state })), [state]);
  const { busy, run } = useAction();
  const approve = (l: OwnListing) => run(() => post(`/v1/admin/listings/${l.id}/moderate`, { decision: 'approve' }), `#${l.id} опубликовано`).then(ok => ok && load.reload());
  return (
    <>
      <PageHead title="Модерация" sub="Объявления, которые хозяева и риелторы разместили в мини-приложении. До одобрения их видит только автор">
        {tab}
      </PageHead>
      <Seg value={state} onChange={setState} options={[['pending', 'На проверке', load.data?.pending], ['approved', 'Одобренные'], ['rejected', 'Отклонённые']]} />
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="check" title="Очередь пуста" text={state === 'pending' ? 'Новых объявлений на проверке нет.' : 'Здесь пока ничего нет.'} /></div> : (
          <div className="col" style={{ gap: 12 }}>
            {data.items.map(l => (
              <div key={l.id} className="card row" style={{ alignItems: 'flex-start', gap: 16 }}>
                <div className="col" style={{ gap: 6, flex: 'none' }}>
                  {l.photos[0] ? <img className="thumbimg" style={{ width: 140, height: 104 }} src={img(l.photos[0])} alt="" /> : <span className="thumbimg" style={{ width: 140, height: 104 }} />}
                  {l.photos.length > 1 && <div className="row" style={{ gap: 4 }}>{l.photos.slice(1, 4).map(p => <img key={p} className="thumbimg" style={{ width: 44, height: 34 }} src={img(p)} alt="" />)}{l.photos.length > 4 && <span className="xs f3">+{l.photos.length - 4}</span>}</div>}
                </div>
                <div className="grow col" style={{ gap: 6 }}>
                  <div className="row wrap">
                    <Pill kind={MOD_STATE[l.moderation][1]}>{MOD_STATE[l.moderation][0]}</Pill>
                    <Pill kind="out">{OWNER_KIND[l.owner_kind] ?? l.owner_kind}</Pill>
                    {l.created_at !== l.updated_at && l.moderation === 'pending' && <Pill kind="bg">изменено автором</Pill>}
                    <span className="xs f3">{ago(l.updated_at)} · {dt(l.updated_at)}</span>
                  </div>
                  <div><Link to={'/listings/' + l.id} className="link b">#{l.id}</Link> · {roomsTitle(l.rooms)}{l.area ? ` · ${l.area} м²` : ''}{l.floor ? ` · ${l.floor}/${l.floors ?? '—'} эт.` : ''} · {l.district?.name ?? '—'}{l.landmark ? `, ${l.landmark}` : ''} · <b>{usd(l.price_usd)}</b>{l.owner_kind === 'realtor' && l.commission_pct ? ` · комиссия ${l.commission_pct}%` : ''}</div>
                  {l.description && <div className="post" style={{ maxHeight: 140, overflow: 'auto' }}>{l.description}</div>}
                  <div className="xs f3">Контакт: {[l.contact_phone, l.contact_tg && (l.contact_tg.startsWith('@') ? l.contact_tg : '@' + l.contact_tg)].filter(Boolean).join(' · ') || '—'} · <Link to={'/clients/' + l.author_id} className="link">автор</Link></div>
                  {l.moderation === 'rejected' && l.moderation_note && <div className="note"><Icon n="info" s={16} /><span>Причина: {l.moderation_note}</span></div>}
                </div>
                <div className="col" style={{ gap: 8 }}>
                  {l.moderation !== 'approved' && <button className="btn bp s" disabled={busy} onClick={() => void approve(l)}><Icon n="check" s={14} />Опубликовать</button>}
                  {l.moderation !== 'rejected' && <button className="btn s" disabled={busy} onClick={() => setRejecting(l)}><Icon n="x" s={14} />Отклонить</button>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Loaded>
      {rejecting && <RejectDialog l={rejecting} onClose={() => setRejecting(null)} onDone={() => { setRejecting(null); load.reload(); }} />}
    </>
  );
}

function RejectDialog({ l, onClose, onDone }: { l: OwnListing; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const { busy, run } = useAction();
  return (
    <Dialog title={`Отклонить #${l.id}`} onClose={onClose}>
      <p className="sm muted" style={{ margin: 0 }}>Автор увидит причину в мини-приложении и сможет исправить объявление: тогда оно снова придёт на проверку.</p>
      <div className="row wrap" style={{ gap: 6 }}>{REJECT_REASONS.map(r => <button key={r} className={'chip' + (note === r ? ' on' : '')} onClick={() => setNote(r)}>{r}</button>)}</div>
      <label className="fl">Причина<textarea className="inp" rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !note.trim()} onClick={() => void run(() => post(`/v1/admin/listings/${l.id}/moderate`, { decision: 'reject', note: note.trim() }), 'Объявление отклонено').then(ok => ok && onDone())}>Отклонить</button>
      </div>
    </Dialog>
  );
}

function Reports({ tab }: { tab: ReactNode }) {
  const [status, setStatus] = useState<'open' | 'accepted' | 'rejected'>('open');
  const [kind, setKind] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<Report>>('/v1/admin/reports' + qs({ status, kind, cursor })), [status, kind, cursor]);
  const { busy, run } = useAction();
  const counts = load.data?.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const decide = (r: Report, decision: 'accept' | 'reject') =>
    run(() => post(`/v1/admin/reports/${r.id}/resolve`, { decision }), decision === 'accept' ? 'Жалоба принята' : 'Жалоба отклонена').then(ok => ok && load.reload());

  return (
    <>
      <PageHead title="Модерация" sub="Жалобы пользователей на объявления">
        {tab}
      </PageHead>
      <div className="row wrap">
        <Seg value={status} onChange={v => { setStatus(v); setCursor(null); }} options={[['open', 'Открытые', total], ['accepted', 'Принятые'], ['rejected', 'Отклонённые']]} />
      </div>
      <div className="row wrap">
        <button className={'chip' + (!kind ? ' on' : '')} onClick={() => { setKind(''); setCursor(null); }}>Все</button>
        {Object.entries(REPORT_KIND).map(([k, v]) => (
          <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setCursor(null); }}>{v}{counts[k] ? ` · ${counts[k]}` : ''}</button>
        ))}
      </div>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="check" title="Очередь пуста" text="Новых жалоб нет." /></div> : (
          <div className="col" style={{ gap: 12 }}>
            {data.items.map(r => (
              <div key={r.id} className="card row" style={{ alignItems: 'flex-start', gap: 16 }}>
                {r.photo ? <img className="thumbimg" style={{ width: 96, height: 72 }} src={img(r.photo)} alt="" /> : <span className="thumbimg" style={{ width: 96, height: 72 }} />}
                <div className="grow col" style={{ gap: 6 }}>
                  <div className="row wrap">
                    <Pill kind="dk">{REPORT_KIND[r.kind] ?? r.kind}</Pill>
                    {r.same_kind_count > 1 && <Pill kind="tn">таких жалоб: {r.same_kind_count}</Pill>}
                    <span className="xs f3">{ago(r.created_at)} · {dt(r.created_at)}</span>
                  </div>
                  <div><Link to={'/listings/' + r.listing_id} className="link b">#{r.listing_id}</Link> · {roomsTitle(r.rooms)} · {r.district_name ?? '—'} · <b>{usd(r.price_usd)}</b> · {OWNER_KIND[r.owner_kind] ?? r.owner_kind}</div>
                  {r.comment && <div className="note">«{r.comment}»</div>}
                  {r.status === 'open' && <div className="xs f3">Принять: {ACCEPT_EFFECT[r.kind] ?? 'закроет жалобу'}.</div>}
                </div>
                {r.status === 'open' ? (
                  <div className="col" style={{ gap: 8 }}>
                    <button className="btn bp s" disabled={busy} onClick={() => decide(r, 'accept')}><Icon n="check" s={14} />Принять</button>
                    <button className="btn s" disabled={busy} onClick={() => decide(r, 'reject')}><Icon n="x" s={14} />Отклонить</button>
                  </div>
                ) : <Pill kind="mu">{r.status === 'accepted' ? 'Принята' : 'Отклонена'}</Pill>}
              </div>
            ))}
            <div className="card p0"><Pager data={data} onCursor={setCursor} /></div>
          </div>
        )}
      </Loaded>
    </>
  );
}

type Side = {
  id: number; rooms: number; area: number | null; floor: number | null; floors: number | null; price_usd: number; landmark: string | null; owner_kind: string;
  photo: string | null; first_seen_at: string; description: string; district_name: string | null; channel: string | null;
};
type Pair = { id: number; score: number; reason: string; status: string; created_at: string; a: Side; b: Side };

export function Duplicates() {
  const [status, setStatus] = useState<'open' | 'merged' | 'distinct'>('open');
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<Pair> & { open: number }>('/v1/admin/duplicates' + qs({ status, cursor })), [status, cursor]);
  const { busy, run } = useAction();
  const decide = (p: Pair, decision: 'merge' | 'distinct') =>
    run(() => post(`/v1/admin/duplicates/${p.id}/resolve`, { decision }), decision === 'merge' ? `Склеено в #${p.a.id}` : 'Отмечено как разные').then(ok => ok && load.reload());

  return (
    <>
      <PageHead title="Повторы" sub="Похожие объявления с разных телефонов или каналов. Совпадение по телефону склеивается автоматически.">
        <Seg value={status} onChange={v => { setStatus(v); setCursor(null); }} options={[['open', 'На сверку', load.data?.open], ['merged', 'Склеенные'], ['distinct', 'Разные']]} />
      </PageHead>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="copy" title="Пар нет" text="Похожих объявлений на сверку нет." /></div> : (
          <div className="col" style={{ gap: 14 }}>
            {data.items.map(p => (
              <div key={p.id} className="card col">
                <div className="row wrap">
                  <Pill kind="dk">Сходство {Math.round(p.score * 100)}%</Pill>
                  <span className="sm muted">{p.reason}</span>
                  <span className="grow" />
                  {p.status === 'open' ? (
                    <>
                      <button className="btn s" disabled={busy} onClick={() => decide(p, 'distinct')}>Это разные</button>
                      <button className="btn bp s" disabled={busy} onClick={() => decide(p, 'merge')}><Icon n="link" s={14} />Склеить в #{p.a.id}</button>
                    </>
                  ) : <Pill kind="mu">{p.status === 'merged' ? 'Склеено' : 'Разные'}</Pill>}
                </div>
                <div className="g2">{[p.a, p.b].map((s, i) => <SideCard key={s.id} s={s} older={i === 0} />)}</div>
              </div>
            ))}
            <div className="card p0"><Pager data={data} onCursor={setCursor} /></div>
          </div>
        )}
      </Loaded>
    </>
  );
}

function SideCard({ s, older }: { s: Side; older: boolean }) {
  return (
    <div className="card beige col" style={{ gap: 8 }}>
      <div className="row">
        {s.photo ? <img className="thumbimg" src={img(s.photo)} alt="" /> : <span className="thumbimg" />}
        <div className="grow">
          <Link to={'/listings/' + s.id} className="link b">#{s.id}</Link> {older && <Pill kind="out">останется</Pill>}
          <div className="xs f3 mono">{s.channel ?? '—'} · {dt(s.first_seen_at)}</div>
        </div>
        <b>{usd(s.price_usd)}</b>
      </div>
      <div className="kv2">
        <span>Комнаты</span><b>{roomsTitle(s.rooms)}</b>
        <span>Площадь</span><b>{s.area ? s.area + ' м²' : '—'}</b>
        <span>Этаж</span><b>{s.floor ?? '—'} / {s.floors ?? '—'}</b>
        <span>Район</span><b>{s.district_name ?? '—'}</b>
        <span>Ориентир</span><b>{s.landmark ?? '—'}</b>
        <span>Кто</span><b>{OWNER_KIND[s.owner_kind] ?? s.owner_kind}</b>
      </div>
      <div className="post" style={{ maxHeight: 120, overflow: 'auto' }}>{s.description}</div>
    </div>
  );
}
