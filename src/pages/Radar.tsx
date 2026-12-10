import { Fragment, useState } from 'react';
import { api, patch, qs, type Page } from '../api';
import { hasRole } from '../auth';
import { Link, navigate } from '../router';
import { CardHead, Empty, Icon, Kpi, Loaded, PageHead, Pager, Pill, Seg, dt, num, useAction, useApp, useLoad, usd } from '../ui/kit';
import { useDistricts } from './Listings';

type Req = {
  id: string; deal: string; district_ids: number[]; rooms: number[]; price_min: number | null; price_max: number | null; move_in: string | null; household: string | null;
  show_realtors: boolean; raw_text: string | null; status: string; created_at: string; matches_total?: number; matches_today?: number; offers_pending?: number;
  account_id: string; close_reason: string | null; offers_total?: number; offers_open?: number;
};
const STATUS: Record<string, ['dk' | 'bg' | 'mu', string]> = { active: ['dk', 'Активна'], paused: ['bg', 'Пауза'], closed: ['mu', 'Закрыта'] };
const HOUSEHOLD: Record<string, string> = { family: 'Семья', single: 'Один', couple: 'Пара', students: 'Студенты' };
const FROM: Record<string, string> = { owner: 'Хозяин', realtor_paid: 'Риелтор (платный)', realtor_free: 'Риелтор', makon: 'Подбор Makon' };
const OFFER: Record<string, string> = { new: 'Новое', seen: 'Просмотрено', open: 'Контакт открыт', declined: 'Отклонено' };

function useDistrictName() {
  const d = useDistricts();
  return (ids: number[]) => ids.length ? ids.map(i => d.data?.find(x => x.id === i)?.name ?? '#' + i).join(', ') : 'Любой район';
}
const roomsText = (r: number[]) => (r.length ? r.map(x => (x === 0 ? 'студия' : x)).join(', ') + ' комн.' : 'любые');
const priceText = (a: number | null, b: number | null) => (a && b ? `${usd(a)}–${usd(b)}` : b ? `до ${usd(b)}` : a ? `от ${usd(a)}` : 'любая');

export function Requests() {
  const [status, setStatus] = useState<'' | 'active' | 'paused' | 'closed'>('active');
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<Req>>('/v1/admin/requests' + qs({ status, cursor })), [status, cursor]);
  const names = useDistrictName();
  const c = load.data?.counts ?? {};
  const COLS = '1.6fr 1fr 1fr .8fr .8fr .8fr .9fr';
  return (
    <>
      <PageHead title="Заявки · подбор" sub="Что ищут клиенты. Новые объявления сверяются с заявками автоматически.">
        <Seg value={status} onChange={v => { setStatus(v); setCursor(null); }} options={[['active', 'Активные', c.active ?? 0], ['paused', 'Пауза', c.paused ?? 0], ['closed', 'Закрытые', c.closed ?? 0], ['', 'Все']]} />
      </PageHead>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="target" title="Заявок нет" /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>Районы</span><span>Комнаты</span><span>Бюджет</span><span>Совпадений</span><span>Предложений</span><span>Статус</span><span>Создана</span></div>
            {data.items.map(r => (
              <div key={r.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/requests/' + r.id)}>
                <div style={{ minWidth: 0 }}><b className="sb6 ellipsis">{names(r.district_ids)}</b>{r.raw_text && <div className="xs f3 ellipsis">«{r.raw_text}»</div>}</div>
                <span className="sm">{roomsText(r.rooms)}</span>
                <span className="sm">{priceText(r.price_min, r.price_max)}</span>
                <span>{num(r.matches_total)}{r.matches_today ? <span className="xs f3"> (+{r.matches_today})</span> : null}</span>
                <span>{num(r.offers_total)}</span>
                <span><Pill kind={STATUS[r.status]?.[0] ?? 'mu'} dot>{STATUS[r.status]?.[1] ?? r.status}</Pill></span>
                <span className="sm muted">{dt(r.created_at, false)}</span>
              </div>
            ))}
            <Pager data={data} onCursor={setCursor} />
          </div>
        )}
      </Loaded>
    </>
  );
}

type ReqDetail = Req & {
  client_name: string | null; quota: Record<string, { used: number; limit: number }>;
  offers: { id: string; from_kind: string; from_name: string | null; listing_id: number | null; message: string | null; status: string; created_at: string }[];
  matches: { listing_id: number; snapshot: { price_usd?: number; rooms?: number } | null; created_at: string; notified_at: string | null; seen_at: string | null }[];
};

export function RequestCard({ id }: { id: string }) {
  const { me } = useApp();
  const load = useLoad(() => api<ReqDetail>('/v1/admin/requests/' + id), [id]);
  const names = useDistrictName();
  const { busy, run } = useAction();
  const canEdit = hasRole(me, ['MODERATOR', 'SUPPORT']);
  const setStatus = (status: string, done: string) => run(() => patch('/v1/admin/requests/' + id, { status }), done).then(ok => ok && load.reload());
  return (
    <Loaded load={load}>
      {r => (
        <>
          <PageHead title={names(r.district_ids)} sub={`${roomsText(r.rooms)} · ${priceText(r.price_min, r.price_max)} · клиент: ${r.client_name ?? r.account_id}`}>
            <Pill kind={STATUS[r.status]?.[0] ?? 'mu'} dot>{STATUS[r.status]?.[1] ?? r.status}</Pill>
            {canEdit && r.status === 'active' && <button className="btn" disabled={busy} onClick={() => setStatus('paused', 'Заявка на паузе')}><Icon n="pause" s={15} />Пауза</button>}
            {canEdit && r.status === 'paused' && <button className="btn bp" disabled={busy} onClick={() => setStatus('active', 'Заявка снова активна')}><Icon n="play" s={15} />Включить</button>}
            {canEdit && r.status !== 'closed' && <button className="btn" disabled={busy} onClick={() => setStatus('closed', 'Заявка закрыта')}><Icon n="x" s={15} />Закрыть</button>}
            <Link to={'/clients/' + r.account_id} className="btn"><Icon n="user" s={15} />Клиент</Link>
          </PageHead>
          <div className="g31">
            <div className="col" style={{ gap: 14 }}>
              <div className="card p0 tbl">
                <div style={{ padding: '18px 20px 0' }}><CardHead title="Предложения хозяев и риелторов" sub={`${r.offers.length} шт.`} /></div>
                {r.offers.length === 0 ? <Empty icon="send" title="Предложений нет" /> : r.offers.map(o => (
                  <div key={o.id} className="tr" style={{ gridTemplateColumns: '1.3fr 1fr .8fr 2fr 1fr' }}>
                    <b className="sb6">{o.from_name ?? '—'}</b><span className="sm">{FROM[o.from_kind] ?? o.from_kind}</span>
                    <span>{o.listing_id ? <Link to={'/listings/' + o.listing_id} className="link">#{o.listing_id}</Link> : '—'}</span>
                    <span className="sm muted ellipsis">{o.message ?? ''}</span>
                    <span><Pill kind={o.status === 'open' ? 'dk' : 'mu'}>{OFFER[o.status] ?? o.status}</Pill></span>
                  </div>
                ))}
              </div>
              <div className="card p0 tbl">
                <div style={{ padding: '18px 20px 0' }}><CardHead title="Совпадения радара" sub="последние 50" /></div>
                {r.matches.length === 0 ? <Empty icon="radar" title="Совпадений пока нет" /> : r.matches.map(m => (
                  <div key={m.listing_id} className="tr" style={{ gridTemplateColumns: '1fr 1fr 1fr 1fr' }}>
                    <Link to={'/listings/' + m.listing_id} className="link">#{m.listing_id}</Link>
                    <span>{usd(m.snapshot?.price_usd)}</span>
                    <span className="sm muted">{dt(m.created_at)}</span>
                    <span className="sm">{m.seen_at ? 'просмотрено' : m.notified_at ? 'отправлено' : 'в очереди'}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="col" style={{ gap: 14 }}>
              <div className="card">
                <div className="kv2">
                  <span>Заезд</span><b>{r.move_in ?? 'не важно'}</b>
                  <span>Кто будет жить</span><b>{r.household ? HOUSEHOLD[r.household] ?? r.household : '—'}</b>
                  <span>Риелторы</span><b>{r.show_realtors ? 'показывать' : 'только хозяева'}</b>
                  <span>Создана</span><b>{dt(r.created_at)}</b>
                  {r.close_reason && <><span>Причина закрытия</span><b>{r.close_reason}</b></>}
                </div>
                {r.raw_text && <div className="note" style={{ marginTop: 12 }}>«{r.raw_text}»</div>}
              </div>
              <div className="card">
                <CardHead title="Квота на сегодня" sub="предложений в день на заявку" />
                <div className="col">
                  {Object.entries(r.quota).map(([k, q]) => (
                    <div key={k} className="col" style={{ gap: 6 }}>
                      <div className="row between sm"><span>{FROM[k] ?? k}</span><b>{q.used} / {q.limit}</b></div>
                      <div className="prog"><i style={{ width: Math.min(100, (q.used / q.limit) * 100) + '%' }} /></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </Loaded>
  );
}

type RadarStats = {
  active_requests: number; subscribers: number; matches_24h: number; offers_24h: number; contacts_opened_7d: number; found_here: number; sent_24h: number; pending: number; failing: number;
  offers_by_status: Record<string, number>;
  offers_by_source?: Record<'makon' | 'people', { total: number; total_24h: number; by_status: Record<string, number> }>;
  auto?: { perDay: number; minScore: number; next_run_at: string };
  demand_by_district: { district_id: number; requests: number }[]; quota: Record<string, number>;
};

export function Radar() {
  const load = useLoad(() => api<RadarStats>('/v1/admin/radar/stats'), []);
  const names = useDistrictName();
  return (
    <>
      <PageHead title="Радар" sub="Автоподбор: новые объявления → совпадения с заявками → уведомления в Telegram">
        <button className="btn" onClick={load.reload}><Icon n="refresh" s={15} />Обновить</button>
      </PageHead>
      <Loaded load={load}>
        {s => {
          const maxDemand = Math.max(1, ...s.demand_by_district.map(d => d.requests));
          const offersTotal = Object.values(s.offers_by_status).reduce((a, b) => a + b, 0);
          const src = s.offers_by_source;
          return (
            <>
              <div className="g4">
                <Kpi dark icon="target" label="Активные заявки" value={num(s.active_requests)} note={`подписчиков: ${num(s.subscribers)}`} />
                <Kpi icon="radar" label="Совпадений за сутки" value={num(s.matches_24h)} />
                <Kpi icon="send" label="Подбор Makon за сутки" value={num(src?.makon.total_24h ?? 0)} note={s.auto ? `робот · следующий подбор в ${new Date(s.auto.next_run_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'робот'} />
                <Kpi icon="user" label="От риелторов и хозяев за сутки" value={num(src?.people.total_24h ?? 0)} note={`контактов открыто за 7 дней: ${num(s.contacts_opened_7d)}`} />
              </div>
              <div className="g2">
                <div className="card">
                  <CardHead title="Спрос по районам" sub="активные заявки" />
                  {s.demand_by_district.length === 0 ? <span className="muted sm">Пока пусто</span> : (
                    <div className="col">
                      {s.demand_by_district.map(d => (
                        <div key={d.district_id} className="row sm"><span style={{ width: 140 }} className="ellipsis">{names([d.district_id])}</span><div className="prog"><i style={{ width: (d.requests / maxDemand) * 100 + '%' }} /></div><b style={{ width: 30, textAlign: 'right' }}>{d.requests}</b></div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="col" style={{ gap: 14 }}>
                  <div className="card">
                    <CardHead title="Уведомления в Telegram" sub="очередь отправки" />
                    <div className="kv2">
                      <span>Отправлено за сутки</span><b>{num(s.sent_24h)}</b>
                      <span>Ждут отправки</span><b>{num(s.pending)}</b>
                      <span>С ошибками (3+ попытки)</span><b>{num(s.failing)}</b>
                    </div>
                    {s.failing > 0 && <div className="alert" style={{ marginTop: 12 }}><Icon n="alert" />Часть уведомлений не уходит. Проверьте токен бота и логи telegram-bot.</div>}
                  </div>
                  <div className="card">
                    <CardHead title="Предложения по статусам" sub={`всего ${num(offersTotal)} · нашли у нас: ${num(s.found_here)}`} />
                    <div className="kv3"><span /><span className="xs f3">Робот</span><span className="xs f3">Люди</span>{Object.entries(OFFER).map(([k, v]) => <Fragment key={k}><span>{v}</span><b>{num(src?.makon.by_status[k] ?? 0)}</b><b>{num(src?.people.by_status[k] ?? 0)}</b></Fragment>)}</div>
                    {s.auto && <div className="xs f3" style={{ marginTop: 10 }}>Робот предлагает только собранные объявления (парсеры, каналы) с оценкой от {s.auto.minScore}/100, не больше {s.auto.perDay} в день на заявку.</div>}
                  </div>
                  <div className="card beige">
                    <CardHead title="Квоты на заявку в день" sub="меняются в «Настройках»" />
                    <div className="kv2">{Object.entries(s.quota).map(([k, v]) => <Fragment key={k}><span>{FROM[k] ?? k}</span><b>{v}</b></Fragment>)}</div>
                  </div>
                </div>
              </div>
              <RecentOffers />
            </>
          );
        }}
      </Loaded>
    </>
  );
}

type AdminOffer = {
  id: string; request_id: string; from_kind: string; from_name: string | null; client_name: string | null; listing_id: number | null;
  listing: { price_usd: number; rooms: number; area: number | null; district?: { name: string | null } | null; photo?: string | null } | null;
  message: string | null; status: string; score: number | null; created_at: string;
  request: { district_ids: number[]; rooms: number[]; price_min: number | null; price_max: number | null; raw_text: string | null };
};
const OFFER_PILL: Record<string, 'dk' | 'bg' | 'mu' | 'out'> = { new: 'bg', seen: 'mu', open: 'dk', declined: 'out' };

/** Последние предложения: what the robot sent apart from what realtors, agents and owners sent by hand. */
function RecentOffers() {
  const [source, setSource] = useState<'makon' | 'people'>('makon');
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<AdminOffer>>('/v1/admin/radar/offers' + qs({ source, cursor })), [source, cursor]);
  const names = useDistrictName();
  const COLS = '.8fr 1.2fr 1.5fr 1.3fr .6fr .9fr';
  return (
    <div className="card p0" style={{ marginTop: 14 }}>
      <div className="row" style={{ padding: '14px 16px' }}>
        <CardHead title="Последние предложения" sub={source === 'makon' ? 'Робот сам отправил клиентам по их Радару' : 'Отправили риелторы, агенты и хозяева'} />
        <span className="grow" />
        <Seg value={source} onChange={v => { setSource(v); setCursor(null); }} options={[['makon', 'Робот (Подбор Makon)'], ['people', 'Риелторы и хозяева']]} />
      </div>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <Empty icon="send" title="Пока нет предложений" text={source === 'makon' ? 'Робот подбирает раз в час (днём), для «Утром и вечером» — в 09:00 и 19:00.' : 'Риелторы и хозяева ещё ничего не отправили.'} /> : (
          <div className="tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>Когда</span><span>Клиент</span><span>Заявка</span><span>Объявление</span><span>{source === 'makon' ? 'Оценка' : 'От кого'}</span><span>Статус</span></div>
            {data.items.map(o => (
              <div key={o.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/requests/' + o.request_id)}>
                <span className="sm muted">{dt(o.created_at)}</span>
                <span className="sm ellipsis">{o.client_name ?? '—'}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="sm ellipsis">{names(o.request.district_ids)} · {roomsText(o.request.rooms)} · {priceText(o.request.price_min, o.request.price_max)}</div>
                  {o.message && <div className="xs f3 ellipsis" title={o.message}>{o.message}</div>}
                </div>
                <span className="sm" onClick={e => e.stopPropagation()}>{o.listing ? <Link to={'/listings/' + o.listing_id}>#{o.listing_id} · {usd(o.listing.price_usd)} · {o.listing.rooms === 0 ? 'студия' : o.listing.rooms + '-комн.'}{o.listing.district?.name ? ', ' + o.listing.district.name : ''}</Link> : '—'}</span>
                <span className="sm">{source === 'makon' ? (o.score ?? '—') : (o.from_name ?? FROM[o.from_kind] ?? '—')}</span>
                <span><Pill kind={OFFER_PILL[o.status] ?? 'mu'} dot>{OFFER[o.status] ?? o.status}</Pill></span>
              </div>
            ))}
            <Pager data={data} onCursor={setCursor} />
          </div>
        )}
      </Loaded>
    </div>
  );
}
