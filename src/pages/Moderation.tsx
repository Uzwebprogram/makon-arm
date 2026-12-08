import { useState } from 'react';
import { api, post, qs, type Page } from '../api';
import { Link } from '../router';
import { Empty, Icon, Loaded, OWNER_KIND, PageHead, Pager, Pill, Seg, ago, dt, roomsTitle, useAction, useLoad, usd } from '../ui/kit';
import { REPORT_KIND } from './Listings';

type Report = {
  id: number; listing_id: number; kind: string; comment: string | null; status: string; created_at: string; rooms: number; price_usd: number;
  owner_kind: string; photo: string | null; district_name: string | null; same_kind_count: number;
};

const ACCEPT_EFFECT: Record<string, string> = {
  realtor: 'отметит объявление как риелторское', scam: 'скроет объявление', rented: 'отправит объявление в архив',
  same: 'закроет жалобу (повторы сверяются в разделе «Повторы»)', wrong: 'закроет жалобу, поправьте карточку вручную', other: 'закроет жалобу',
};

export function Moderation() {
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
        <Seg value={status} onChange={v => { setStatus(v); setCursor(null); }} options={[['open', 'Открытые', total], ['accepted', 'Принятые'], ['rejected', 'Отклонённые']]} />
      </PageHead>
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
                {r.photo ? <img className="thumbimg" style={{ width: 96, height: 72 }} src={r.photo} alt="" /> : <span className="thumbimg" style={{ width: 96, height: 72 }} />}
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
            <div className="card p0"><Pager next={data.next_cursor} isFirst={!cursor} onNext={() => setCursor(data.next_cursor)} onFirst={() => setCursor(null)} /></div>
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
            <div className="card p0"><Pager next={data.next_cursor} isFirst={!cursor} onNext={() => setCursor(data.next_cursor)} onFirst={() => setCursor(null)} /></div>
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
        {s.photo ? <img className="thumbimg" src={s.photo} alt="" /> : <span className="thumbimg" />}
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
