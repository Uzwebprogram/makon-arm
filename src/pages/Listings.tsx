import { useState, type MouseEvent } from 'react';
import { api, img, patch, post, qs, type Page } from '../api';
import { hasRole } from '../auth';
import { Link, navigate, setQuery, useLocation } from '../router';
import { LISTING_SITES, siteName } from '../sources';
import {
  CardHead, Dialog, Empty, Icon, Loaded, OWNER_KIND, PageHead, Pager, Pill, dt, num, roomsTitle, useAction, useApp, useLoad, usd, toNum } from '../ui/kit';

export type District = { id: number; name: string };
export const useDistricts = () => useLoad(() => api<{ items: District[] }>('/v1/districts').then(r => r.items), []);

type Row = {
  id: number; status: string; rooms: number; area: number | null; floor: number | null; floors: number | null; price_usd: number; district_name: string | null;
  landmark: string | null; owner_kind: string; photos: string[]; market_delta_pct: number | null; suspicious: boolean; first_seen_at: string; channels: number;
  views: number; open_reports: number; hidden_reason: string | null; shared?: boolean; price_check?: 'pending' | 'approved' | 'rejected' | null; text_preview?: string;
  review_reasons?: string[];
};

/** «Опубликовать» / «Не публиковать» for a listing held by the price check. */
function PriceCheckButtons({ id, done }: { id: number; done: () => void }) {
  const { busy, run } = useAction();
  const act = (decision: 'publish' | 'reject') => (e: MouseEvent) => {
    e.stopPropagation();
    run(() => post(`/v1/admin/listings/${id}/price-check`, { decision }), decision === 'publish' ? 'Опубликовано: клиенты видят объявление' : 'Не опубликовано').then(ok => ok && done());
  };
  return (
    <span className="row" style={{ gap: 6 }}>
      <button className="btn s bp" disabled={busy} onClick={act('publish')}><Icon n="eye" s={14} />Опубликовать</button>
      <button className="btn s" disabled={busy} onClick={act('reject')}><Icon n="eyeoff" s={14} />Не публиковать</button>
    </span>
  );
}

const HIDDEN_REASON: Record<string, string> = { price_rejected: 'не опубликовано после проверки', price_check: 'ждёт проверки', no_photo: 'нет фото' };
/** Why a collected listing waits in «Не опубликованы для клиентов». */
const REVIEW_REASON: Record<string, string> = { cheap: 'Слишком дешёво', no_photo: 'Нет фото', no_area: 'Нет площади', no_floor: 'Нет этажа' };
const reviewText = (r?: string[]) => (r?.length ? r : ['cheap']).map(x => (REVIEW_REASON[x] ?? x).toLowerCase()).join(', ');
function ReviewReasons({ r }: { r?: string[] }) {
  return <span className="row wrap" style={{ gap: 4, marginTop: 4 }}>{(r?.length ? r : ['cheap']).map(x => <Pill key={x} kind="out">{REVIEW_REASON[x] ?? x}</Pill>)}</span>;
}
const STATUS: Record<string, [string, 'dk' | 'bg' | 'mu']> = { active: ['Активно', 'dk'], hidden: ['Скрыто', 'bg'], archived: ['В архиве', 'mu'] };
const COLS = '64px 1.7fr 1fr .9fr .9fr .8fr .8fr .9fr';

export function Delta({ pct }: { pct: number | null }) {
  if (pct === null || pct === undefined) return <span className="f3">—</span>;
  const v = Math.round(pct);
  return <Pill kind={v <= -30 ? 'out' : v <= -10 ? 'dk' : 'mu'}>{v > 0 ? '+' : ''}{v}%</Pill>;
}

export function Listings() {
  const { query } = useLocation();
  const districts = useDistricts();
  const f = { q: query.get('q') ?? '', status: query.get('status') ?? '', district_id: query.get('district_id') ?? '', owner_kind: query.get('owner_kind') ?? '', rooms: query.get('rooms') ?? '', suspicious: query.get('suspicious') ?? '', source: query.get('source') ?? '', moderation: query.get('moderation') ?? '', own: query.get('own') ?? '', price_check: query.get('price_check') ?? '' };
  const held = f.price_check === 'pending';
  const [cursor, setCursor] = useState<string | null>(null);
  const [text, setText] = useState(f.q);
  const load = useLoad(() => api<Page<Row> & { price_pending?: number }>('/v1/admin/listings' + qs({ ...f, cursor })), [query.toString(), cursor]);
  const change = (k: string, v: string) => { setCursor(null); setQuery({ [k]: v || undefined }); };

  return (
    <>
      <PageHead title="Объявления" sub={load.data?.total !== undefined ? `Всего в базе: ${num(load.data.total)}` : 'Все карточки, собранные из каналов'} />
      <div className="tabs" style={{ marginBottom: 12 }}>
        <button className={held ? '' : 'on'} onClick={() => change('price_check', '')}>Все объявления</button>
        <button className={held ? 'on' : ''} onClick={() => change('price_check', 'pending')}>Не опубликованы для клиентов{load.data?.price_pending ? ` (${num(load.data.price_pending)})` : ''}</button>
      </div>
      {held && <div className="alert" style={{ marginBottom: 12 }}><Icon n="info" />Цена намного ниже обычной, поэтому клиенты эти объявления не видят. Проверьте текст: если всё в порядке, нажмите «Опубликовать». Объявления о подселении («1 ta qiz olinadi», «ищем соседку») публикуются сами, с пометкой «цена за место».</div>}
      <div className="card row wrap" style={{ padding: 12 }}>
        <form className="grow" style={{ minWidth: 220 }} onSubmit={e => { e.preventDefault(); change('q', text.trim()); }}>
          <label className="inp s"><Icon n="search" s={15} /><input style={{ border: 0, outline: 0, flex: 1, background: 'none' }} placeholder="ID или текст объявления" value={text} onChange={e => setText(e.target.value)} /></label>
        </form>
        <select className="inp s" style={{ width: 150 }} value={f.status} onChange={e => change('status', e.target.value)} aria-label="Статус">
          <option value="">Все статусы</option><option value="active">Активные</option><option value="hidden">Скрытые</option><option value="archived">Архив</option>
        </select>
        <select className="inp s" style={{ width: 170 }} value={f.district_id} onChange={e => change('district_id', e.target.value)} aria-label="Район">
          <option value="">Все районы</option>{districts.data?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
        <select className="inp s" style={{ width: 130 }} value={f.rooms} onChange={e => change('rooms', e.target.value)} aria-label="Комнаты">
          <option value="">Комнаты</option><option value="0">Студия</option>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}-комн.</option>)}
        </select>
        <select className="inp s" style={{ width: 140 }} value={f.owner_kind} onChange={e => change('owner_kind', e.target.value)} aria-label="Кто сдаёт">
          <option value="">Кто сдаёт</option>{Object.entries(OWNER_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select className="inp s" style={{ width: 140 }} value={f.source} onChange={e => change('source', e.target.value)} aria-label="Источник">
          <option value="">Все источники</option>{['telegram', ...LISTING_SITES].map(k => <option key={k} value={k}>{siteName(k)}</option>)}
        </select>
        <select className="inp s" style={{ width: 150 }} value={f.moderation} onChange={e => change('moderation', e.target.value)} aria-label="Модерация">
          <option value="">Модерация</option><option value="pending">На проверке</option><option value="approved">Одобренные</option><option value="rejected">Отклонённые</option>
        </select>
        <button className={'chip' + (f.own ? ' on' : '')} onClick={() => change('own', f.own ? '' : '1')}><Icon n="user" s={14} />Из мини-приложения</button>
        <button className={'chip' + (f.suspicious ? ' on' : '')} onClick={() => change('suspicious', f.suspicious ? '' : '1')}><Icon n="alert" s={14} />Подозрительные</button>
      </div>
      <Loaded load={load}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="home" title="Ничего не найдено" text="Измените фильтры." /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>Фото</span><span>Объявление</span><span>Район</span><span>Цена</span><span>К рынку</span><span>Кто</span><span>Статус</span><span>Добавлено</span></div>
            {data.items.map(x => (
              <div key={x.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/listings/' + x.id)}>
                {x.photos[0] ? <img className="thumbimg" src={img(x.photos[0])} alt="" /> : <span className="thumbimg" />}
                <div style={{ minWidth: 0 }}>
                  <b className="sb6">#{x.id} · {roomsTitle(x.rooms)}{x.area ? `, ${x.area} м²` : ''}{x.floor ? `, ${x.floor}/${x.floors ?? '?'} эт.` : ''}</b>
                  <div className="xs f3 ellipsis">{x.shared ? 'Подселение, цена за место · ' : ''}{x.landmark ?? 'ориентир не указан'} · {x.channels} канал(а){x.open_reports ? ` · жалоб: ${x.open_reports}` : ''}</div>
                  {held && <ReviewReasons r={x.review_reasons} />}
                  {held && x.text_preview && <div className="xs ellipsis" style={{ marginTop: 2 }}>{x.text_preview}</div>}
                </div>
                <span>{x.district_name ?? '—'}</span>
                <b>{usd(x.price_usd)}</b>
                <span className="row" style={{ gap: 6 }}><Delta pct={x.market_delta_pct} />{x.suspicious && <span title="Подозрительно"><Icon n="alert" s={14} /></span>}</span>
                <span className="sm">{OWNER_KIND[x.owner_kind] ?? x.owner_kind}</span>
                <span>{held ? <PriceCheckButtons id={x.id} done={load.reload} /> : <Pill kind={STATUS[x.status]?.[1] ?? 'mu'} dot>{STATUS[x.status]?.[0] ?? x.status}</Pill>}</span>
                <span className="sm muted">{dt(x.first_seen_at)}</span>
              </div>
            ))}
            <Pager data={data} onCursor={setCursor} />
          </div>
        )}
      </Loaded>
    </>
  );
}

type Detail = Row & { moderation?: "pending" | "approved" | "rejected" | null;
  description: string; deal: string; district_id: number; commission_pct: number | null; contact_phone: string | null; agent_id: number | null; agent_name: string | null; agent_phone: string | null; market_price_usd: number | null; market_sample: number | null;
  market_label: string | null; last_seen_at: string; favorites: number; contacts: number;
  posts: { id: number; channel: string; message_id: number; posted_at: string; price_usd: number | null; text: string; url?: string | null; source?: string }[];
  reports: { id: number; kind: string; comment: string | null; status: string; created_at: string }[];
  duplicates: { id: number; listing_a: number; listing_b: number; score: number; reason: string; status: string }[];
};

export const REPORT_KIND: Record<string, string> = { realtor: 'Это риелтор', same: 'Повтор', scam: 'Мошенничество', rented: 'Уже сдана', wrong: 'Неверные данные', other: 'Другое' };

export function ListingCard({ id }: { id: string }) {
  const { me } = useApp();
  const load = useLoad(() => api<Detail>('/v1/admin/listings/' + id), [id]);
  const [edit, setEdit] = useState(false);
  const [hide, setHide] = useState(false);
  const { busy, run } = useAction();
  const mod = hasRole(me, ['MODERATOR']);

  return (
    <Loaded load={load} rows={10}>
      {x => (
        <>
          <PageHead title={`#${x.id} · ${roomsTitle(x.rooms)}${x.area ? `, ${x.area} м²` : ''}`} sub={`${x.district_name ?? 'Район не определён'} · ${x.landmark ?? 'без ориентира'}`}>
            <Pill kind={STATUS[x.status]?.[1] ?? 'mu'} dot>{STATUS[x.status]?.[0] ?? x.status}</Pill>
            {mod && <button className="btn" onClick={() => setEdit(true)}><Icon n="edit" s={15} />Править</button>}
            {mod && x.status === 'active' && <button className="btn" onClick={() => setHide(true)}><Icon n="eyeoff" s={15} />Скрыть</button>}
            {mod && x.status === 'hidden' && (!x.moderation || x.moderation === 'approved') && <button className="btn bp" disabled={busy} onClick={() => run(() => post(`/v1/admin/listings/${x.id}/unhide`), 'Объявление снова в ленте').then(ok => ok && load.reload())}><Icon n="eye" s={15} />Вернуть в ленту</button>}
          </PageHead>
          {x.price_check === 'pending' && mod && (
            <div className="alert row wrap" style={{ gap: 10 }}><Icon n="alert" />Не опубликовано для клиентов: {reviewText(x.review_reasons)}. Проверьте объявление и решите.<span className="grow" /><PriceCheckButtons id={x.id} done={load.reload} /></div>
          )}
          {x.hidden_reason && x.hidden_reason !== 'price_check' && <div className="alert"><Icon n="info" />Причина: {HIDDEN_REASON[x.hidden_reason] ?? x.hidden_reason}</div>}
          <div className="g31">
            <div className="col" style={{ gap: 14 }}>
              {x.photos.length > 0 && <div className="card"><div className="photos">{x.photos.slice(0, 8).map(p => <img key={p} src={img(p)} alt="" />)}</div></div>}
              <div className="card">
                <CardHead title="Описание" sub="текст после разбора" />
                <p style={{ lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{x.description || '—'}</p>
              </div>
              <div className="card">
                <CardHead title="Исходные посты" sub={`${x.posts.length} шт. · повторные публикации склеены в одну карточку`} />
                <div className="col">
                  {x.posts.map(p => (
                    <div key={p.id} className="col" style={{ gap: 6 }}>
                      <div className="row sm"><b className="mono">{p.channel}</b><span className="f3">#{p.message_id} · {dt(p.posted_at)}</span>{p.url && <a className="link sm" href={p.url} target="_blank" rel="noreferrer noopener"><Icon n="link" s={13} /> открыть на сайте</a>}<span className="grow" /><b>{usd(p.price_usd)}</b></div>
                      <div className="post">{p.text}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="col" style={{ gap: 14 }}>
              <div className="card dark">
                <div className="kpi">
                  <div className="kl">Цена в месяц</div>
                  <div className="kv">{usd(x.price_usd)}</div>
                  <div className="row wrap"><Delta pct={x.market_delta_pct} /><span className="xs f3">рынок {usd(x.market_price_usd)} · выборка {x.market_sample ?? 0}</span></div>
                </div>
              </div>
              <div className="card">
                <div className="kv2">
                  <span>Кто сдаёт</span><b>{OWNER_KIND[x.owner_kind] ?? x.owner_kind}</b>
                  <span>Комиссия</span><b>{x.commission_pct === null ? '—' : x.commission_pct + '%'}</b>
                  <span>Этаж</span><b>{x.floor ?? '—'} / {x.floors ?? '—'}</b>
                  <span>Телефон в объявлении</span><b className="mono">{x.contact_phone ?? 'скрыт'}</b>
                  {x.owner_kind === 'realtor' && <><span>Наш риелтор</span><b>{x.agent_name ? <Link to="/agents">{x.agent_name} · <span className="mono">{x.agent_phone}</span></Link> : 'не назначен'}</b></>}
                  <span>Впервые</span><b>{dt(x.first_seen_at)}</b>
                  <span>Последний пост</span><b>{dt(x.last_seen_at)}</b>
                  <span>Просмотры</span><b>{num(x.views)}</b>
                  <span>В избранном</span><b>{num(x.favorites)}</b>
                  <span>Открыли контакт</span><b>{num(x.contacts)}</b>
                </div>
              </div>
              <div className="card">
                <CardHead title="Жалобы" sub={x.reports.length ? undefined : 'жалоб нет'} />
                <div className="feed">
                  {x.reports.map(r => <div key={r.id}><span className="fi"><Icon n="flag" s={14} /></span><div className="grow"><b>{REPORT_KIND[r.kind] ?? r.kind}</b><div className="xs f3">{r.comment ?? ''} {dt(r.created_at)}</div></div><Pill kind={r.status === 'open' ? 'dk' : 'mu'}>{r.status}</Pill></div>)}
                </div>
              </div>
              {x.duplicates.length > 0 && (
                <div className="card">
                  <CardHead title="Возможные повторы" />
                  <div className="feed">
                    {x.duplicates.map(d => {
                      const other = d.listing_a === x.id ? d.listing_b : d.listing_a;
                      return <div key={d.id}><span className="fi"><Icon n="copy" s={14} /></span><div className="grow"><Link to={'/listings/' + other} className="link">#{other}</Link><div className="xs f3">{d.reason} · {Math.round(d.score * 100)}%</div></div><Pill kind="mu">{d.status}</Pill></div>;
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
          {edit && <EditListing x={x} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); load.reload(); }} />}
          {hide && <HideListing id={x.id} onClose={() => setHide(false)} onDone={() => { setHide(false); load.reload(); }} />}
        </>
      )}
    </Loaded>
  );
}

function EditListing({ x, onClose, onSaved }: { x: Detail; onClose: () => void; onSaved: () => void }) {
  const districts = useDistricts();
  const [f, setF] = useState({
    rooms: String(x.rooms), area: x.area === null ? '' : String(x.area), floor: x.floor === null ? '' : String(x.floor), floors: x.floors === null ? '' : String(x.floors),
    price_usd: String(x.price_usd), district_id: String(x.district_id ?? ''), landmark: x.landmark ?? '', owner_kind: x.owner_kind,
    commission_pct: x.commission_pct === null ? '' : String(x.commission_pct), description: x.description ?? '',
  });
  const { busy, run } = useAction();
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const n = toNum;
  const save = () => run(() => patch('/v1/admin/listings/' + x.id, {
    rooms: Number(f.rooms), area: n(f.area), floor: n(f.floor), floors: n(f.floors), price_usd: n(f.price_usd),
    ...(f.district_id ? { district_id: Number(f.district_id) } : {}), landmark: f.landmark.trim() || null, owner_kind: f.owner_kind,
    commission_pct: n(f.commission_pct), description: f.description,
  }), 'Изменения сохранены').then(ok => ok && onSaved());

  return (
    <Dialog title={`Правка #${x.id}`} onClose={onClose} side>
      <div className="note"><Icon n="info" s={16} />Правка сохраняется в аудит, рыночная оценка пересчитывается сразу.</div>
      <div className="g2">
        <label className="fl">Комнаты<select className="inp" value={f.rooms} onChange={set('rooms')}><option value="0">Студия</option>{[1, 2, 3, 4, 5, 6].map(i => <option key={i} value={i}>{i}</option>)}</select></label>
        <label className="fl">Цена, USD<input className="inp" inputMode="numeric" value={f.price_usd} onChange={set('price_usd')} /></label>
        <label className="fl">Площадь, м²<input className="inp" inputMode="decimal" value={f.area} onChange={set('area')} /></label>
        <label className="fl">Комиссия, %<input className="inp" inputMode="numeric" value={f.commission_pct} onChange={set('commission_pct')} /></label>
        <label className="fl">Этаж<input className="inp" inputMode="numeric" value={f.floor} onChange={set('floor')} /></label>
        <label className="fl">Этажность<input className="inp" inputMode="numeric" value={f.floors} onChange={set('floors')} /></label>
        <label className="fl">Район<select className="inp" value={f.district_id} onChange={set('district_id')}><option value="">—</option>{districts.data?.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="fl">Кто сдаёт<select className="inp" value={f.owner_kind} onChange={set('owner_kind')}>{Object.entries(OWNER_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <label className="fl">Ориентир<input className="inp" value={f.landmark} onChange={set('landmark')} /></label>
      <label className="fl">Описание<textarea className="inp" rows={7} value={f.description} onChange={set('description')} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>Отмена</button><button className="btn bp" disabled={busy} onClick={save}>Сохранить</button></div>
    </Dialog>
  );
}

function HideListing({ id, onClose, onDone }: { id: number; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState('');
  const { busy, run } = useAction();
  const presets = ['Мошенничество', 'Уже сдана', 'Не квартира / не аренда', 'Оскорбительный текст'];
  return (
    <Dialog title="Скрыть объявление" onClose={onClose}>
      <span className="muted sm">Объявление пропадёт из ленты и подборок радара. Его можно вернуть.</span>
      <div className="tg">{presets.map(p => <button key={p} className={'chip' + (reason === p ? ' on' : '')} onClick={() => setReason(p)}>{p}</button>)}</div>
      <label className="fl">Причина<textarea className="inp" rows={3} value={reason} onChange={e => setReason(e.target.value)} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !reason.trim()} onClick={() => run(() => post(`/v1/admin/listings/${id}/hide`, { reason: reason.trim() }), 'Объявление скрыто').then(ok => ok && onDone())}>Скрыть</button>
      </div>
    </Dialog>
  );
}
