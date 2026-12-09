import { Fragment, useState } from 'react';
import { api, download, post } from '../api';
import { hasRole } from '../auth';
import { Bars, Lines } from '../ui/charts';
import { ago, CardHead, Empty, Icon, Kpi, Loaded, num, OWNER_KIND, PageHead, Pill, roomsTitle, Seg, useApp, useLoad, usd } from '../ui/kit';

type Period = '7' | '30' | '90';
const PERIODS: [Period, string][] = [['7', '7 дней'], ['30', '30 дней'], ['90', '90 дней']];
const settle = <T,>(p: Promise<T>) => p.then(v => v, () => undefined);
const sum = <T,>(rows: T[], k: keyof T) => rows.reduce((a, r) => a + Number(r[k] ?? 0), 0);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) + '%' : '—');

type LA = {
  daily: { day: string; listings: number; posts: number; contacts: number; favorites: number; reports: number; median_price: number | null }[];
  by_rooms: { rooms: number; listings: number; median_price: number | null; avg_area: number | null }[];
  by_owner: { owner_kind: string; listings: number }[];
  by_district: { district: string; listings: number; median_price: number | null; contacts: number }[];
  top: { id: number; rooms: number; price_usd: number; district: string | null; views: number; contacts: number; favorites: number }[];
};
type AA = { daily: { day: string; signups: number; active: number; mau: number }[]; by_lang: { lang: string; accounts: number }[]; by_kind: { kind: string; accounts: number }[]; cohorts: { week: string; signups: number; returned: number }[] };
type RA = { daily: { day: string; requests: number; matches: number; offers: number; notifications: number; found_here: number }[]; funnel: { requests: number; with_matches: number; with_offers: number; contact_opened: number; found_here: number }; close_reasons: { reason: string; requests: number }[] };

const short = (d: string) => d.slice(5);
const LANG: Record<string, string> = { ru: 'Русский', uz: 'Oʻzbekcha', en: 'English' };
const KIND: Record<string, string> = { client: 'Клиенты', owner: 'Хозяева', realtor: 'Риелторы' };
const CLOSE: Record<string, string> = { found_here: 'Нашли у нас', found_elsewhere: 'Нашли в другом месте', not_needed: 'Уже не нужно', other: 'Другое' };

// ---- Аналитика ---------------------------------------------------------------------------------
export function Analytics() {
  const [period, setPeriod] = useState<Period>('30');
  const load = useLoad(async () => {
    const q = '?days=' + period;
    const [l, a, r] = await Promise.all([
      settle(api<LA>('/v1/admin/analytics/listings' + q)), settle(api<AA>('/v1/admin/analytics/accounts' + q)), settle(api<RA>('/v1/admin/analytics/radar' + q)),
    ]);
    return { l, a, r };
  }, [period]);
  return (
    <>
      <PageHead title="Аналитика" sub="Каталог, пользователи и Радар за выбранный период">
        <Seg value={period} onChange={setPeriod} options={PERIODS} />
      </PageHead>
      <Loaded load={load} rows={8}>{d => <AnalyticsBody {...d} />}</Loaded>
    </>
  );
}

function AnalyticsBody({ l, a, r }: { l?: LA; a?: AA; r?: RA }) {
  if (!l && !a && !r) return <Empty icon="lock" title="Нет данных" text="Для аналитики нужна роль аналитика, маркетолога или финансиста." />;
  const last = a?.daily[a.daily.length - 1];
  return (
    <>
      <div className="g4">
        <Kpi dark icon="home" label="Новые объявления" value={num(l ? sum(l.daily, 'listings') : null)} note={l ? `${num(sum(l.daily, 'posts'))} постов из каналов` : undefined} />
        <Kpi icon="users" label="Новые пользователи" value={num(a ? sum(a.daily, 'signups') : null)} note={last ? `сегодня активны ${num(last.active)} · MAU ${num(last.mau)}` : undefined} />
        <Kpi icon="phone" label="Открытия контактов" value={num(l ? sum(l.daily, 'contacts') : null)} note={l ? `${num(sum(l.daily, 'favorites'))} добавлений в избранное` : undefined} />
        <Kpi icon="radar" label="Заявки в Радар" value={num(r?.funnel.requests)} note={r ? `${num(r.funnel.found_here)} нашли квартиру у нас` : undefined} />
      </div>

      {l && (
        <div className="g21">
          <div className="card">
            <CardHead title="Поток объявлений" sub="новые карточки и посты из каналов по дням" />
            <Bars data={l.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'listings', name: 'Карточки' }, { key: 'posts', name: 'Посты' }]} />
          </div>
          <div className="card">
            <CardHead title="Кто сдаёт" sub="активные объявления" />
            <Bars data={l.by_owner.map(o => ({ who: OWNER_KIND[o.owner_kind] ?? o.owner_kind, listings: o.listings }))} x="who" series={[{ key: 'listings', name: 'Объявления' }]} legend={false} />
          </div>
        </div>
      )}

      {(l || a) && (
        <div className="g2">
          {l && (
            <div className="card">
              <CardHead title="Интерес к объявлениям" sub="открытия контактов, избранное и жалобы" />
              <Lines data={l.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'contacts', name: 'Контакты' }, { key: 'favorites', name: 'Избранное' }, { key: 'reports', name: 'Жалобы', color: '#8A8378' }]} />
            </div>
          )}
          {a && (
            <div className="card">
              <CardHead title="Пользователи" sub="регистрации и активные за день" />
              <Lines data={a.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'active', name: 'Активные' }, { key: 'signups', name: 'Регистрации' }]} />
            </div>
          )}
        </div>
      )}

      {l && (
        <div className="g2">
          <div className="card">
            <CardHead title="Медианная цена новых объявлений" sub="аренда, USD в месяц" />
            <Lines data={l.daily.filter(d => d.median_price !== null).map(d => ({ day: short(d.day), median: d.median_price }))} x="day" series={[{ key: 'median', name: 'Медиана, $' }]} />
          </div>
          <div className="card p0">
            <div style={{ padding: '18px 20px 0' }}><CardHead title="По числу комнат" sub="активные объявления" /></div>
            <div className="th" style={{ gridTemplateColumns: '1.2fr 1fr 1fr 1fr' }}><span>Комнат</span><span>Объявл.</span><span>Медиана</span><span>Ср. площадь</span></div>
            {l.by_rooms.map(x => (
              <div key={x.rooms} className="tr" style={{ gridTemplateColumns: '1.2fr 1fr 1fr 1fr' }}><b className="sb6">{roomsTitle(x.rooms)}</b><span>{num(x.listings)}</span><span>{usd(x.median_price)}</span><span>{x.avg_area ? x.avg_area + ' м²' : '—'}</span></div>
            ))}
            {!l.by_rooms.length && <div style={{ padding: 20 }} className="muted sm">Пока нет объявлений.</div>}
          </div>
        </div>
      )}

      {r && (
        <div className="g21">
          <div className="card">
            <CardHead title="Радар по дням" sub="заявки, совпадения, предложения и уведомления" />
            <Bars data={r.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'requests', name: 'Заявки' }, { key: 'matches', name: 'Совпадения' }, { key: 'offers', name: 'Предложения', color: '#8A8378' }]} />
          </div>
          <div className="card">
            <CardHead title="Воронка Радара" sub="заявки за период" />
            <div className="col" style={{ gap: 10 }}>
              {([['Создали заявку', r.funnel.requests], ['Получили совпадения', r.funnel.with_matches], ['Получили предложения', r.funnel.with_offers], ['Открыли контакт', r.funnel.contact_opened], ['Нашли квартиру у нас', r.funnel.found_here]] as [string, number][]).map(([t, n]) => (
                <div key={t} className="col" style={{ gap: 6 }}>
                  <div className="row between sm"><span>{t}</span><b>{num(n)} · {pct(n, r.funnel.requests)}</b></div>
                  <div className="prog"><i style={{ width: (r.funnel.requests ? (n / r.funnel.requests) * 100 : 0) + '%' }} /></div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="g2">
        {l && (
          <div className="card p0">
            <div style={{ padding: '18px 20px 0' }}><CardHead title="Районы" sub="активные объявления и открытия контактов за период" /></div>
            <div className="th" style={{ gridTemplateColumns: '1.6fr .8fr .9fr .9fr' }}><span>Район</span><span>Объявл.</span><span>Медиана</span><span>Контакты</span></div>
            {l.by_district.map(d => (
              <div key={d.district} className="tr" style={{ gridTemplateColumns: '1.6fr .8fr .9fr .9fr' }}><b className="sb6">{d.district}</b><span>{num(d.listings)}</span><span>{usd(d.median_price)}</span><span>{num(d.contacts)}</span></div>
            ))}
          </div>
        )}
        <div className="col" style={{ gap: 14 }}>
          {a && (
            <div className="card">
              <CardHead title="Возврат пользователей" sub="доля недельной когорты, вернувшейся через 7+ дней" />
              {a.cohorts.length ? (
                <Bars data={a.cohorts.map(c => ({ week: short(c.week), signups: c.signups, returned: c.returned }))} x="week" series={[{ key: 'signups', name: 'Регистрации' }, { key: 'returned', name: 'Вернулись' }]} height={180} />
              ) : <span className="muted sm">Пока нет регистраций за период.</span>}
              <div className="row wrap sm" style={{ gap: 8, marginTop: 10 }}>
                {a.by_lang.map(x => <Pill key={x.lang}>{LANG[x.lang] ?? x.lang}: {num(x.accounts)}</Pill>)}
                {a.by_kind.map(x => <Pill key={x.kind} kind="tn">{KIND[x.kind] ?? x.kind}: {num(x.accounts)}</Pill>)}
              </div>
            </div>
          )}
          {l && (
            <div className="card p0">
              <div style={{ padding: '18px 20px 0' }}><CardHead title="Самые востребованные" sub="по открытиям контакта и избранному" /></div>
              <div className="th" style={{ gridTemplateColumns: '.7fr 1.4fr .8fr .8fr .8fr' }}><span>№</span><span>Квартира</span><span>Цена</span><span>Контакты</span><span>Избр.</span></div>
              {l.top.map(t => (
                <div key={t.id} className="tr" style={{ gridTemplateColumns: '.7fr 1.4fr .8fr .8fr .8fr' }}><span className="mono">{t.id}</span><span>{roomsTitle(t.rooms)} · {t.district ?? '—'}</span><span>{usd(t.price_usd)}</span><span>{num(t.contacts)}</span><span>{num(t.favorites)}</span></div>
              ))}
              {!l.top.length && <div style={{ padding: 20 }} className="muted sm">Пока нет данных.</div>}
            </div>
          )}
          {r && r.close_reasons.length > 0 && (
            <div className="card">
              <CardHead title="Почему закрывают заявки" sub="за период" />
              <div className="kv2">{r.close_reasons.map(c => <Fragment key={c.reason}><span>{CLOSE[c.reason] ?? c.reason}</span><b>{num(c.requests)}</b></Fragment>)}</div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// ---- Отчёты ------------------------------------------------------------------------------------
const REPORTS: { id: string; title: string; text: string; path: string; periods: boolean; roles: Parameters<typeof hasRole>[1] }[] = [
  { id: 'listings', title: 'Объявления', text: 'Все карточки за период: цена, район, кто сдаёт, отклонение от рынка, каналы, открытия контакта и избранное.', path: '/v1/admin/export/listings.csv', periods: true, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'MODERATOR'] },
  { id: 'clients', title: 'Пользователи', text: 'Аккаунты мини-приложения: язык, тип, статус, проверка риелтора, дата регистрации и число активных дней.', path: '/v1/admin/export/clients.csv', periods: false, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'SUPPORT'] },
  { id: 'requests', title: 'Заявки Радара', text: 'Сохранённые поиски клиентов: районы, комнаты, бюджет, статус, причина закрытия, совпадения и предложения.', path: '/v1/admin/export/requests.csv', periods: true, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'SUPPORT', 'MODERATOR'] },
  { id: 'runs', title: 'Запуски конвейера', text: 'Каждый опрос канала: сколько постов пришло, сколько стало карточками и повторами, ошибки.', path: '/v1/admin/export/pipeline-runs.csv', periods: true, roles: ['ANALYST'] },
];

export function Reports() {
  const { me, toast } = useApp();
  const [period, setPeriod] = useState<Period>('30');
  const [busy, setBusy] = useState<string | null>(null);
  const get = async (r: (typeof REPORTS)[number]) => {
    setBusy(r.id);
    try {
      await download(r.path + (r.periods ? '?days=' + period : ''), `makon-${r.id}.csv`);
      toast('Отчёт скачан');
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Не удалось скачать отчёт');
    } finally {
      setBusy(null);
    }
  };
  const list = REPORTS.filter(r => hasRole(me, r.roles));
  return (
    <>
      <PageHead title="Отчёты" sub="Выгрузки в CSV: открываются в Excel и Google Таблицах">
        <Seg value={period} onChange={setPeriod} options={PERIODS} />
      </PageHead>
      {!list.length ? <Empty icon="lock" title="Нет доступных отчётов" text="Отчёты доступны аналитикам, маркетологам и финансистам." /> : (
        <div className="g2">
          {list.map(r => (
            <div key={r.id} className="card col" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 12 }}><span className="av dk"><Icon n="file" s={16} /></span><div className="grow"><b>{r.title}</b><div className="xs f3">{r.periods ? `за ${period} дней` : 'все записи'}</div></div></div>
              <p className="sm muted" style={{ lineHeight: 1.5 }}>{r.text}</p>
              <div><button className="btn bp" disabled={busy !== null} onClick={() => void get(r)}><Icon n="download" s={15} />{busy === r.id ? 'Готовим…' : 'Скачать CSV'}</button></div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

// ---- Мониторинг --------------------------------------------------------------------------------
type Monitor = { checked_at: string; services: { name: string; ok: boolean; status: number; ms: number; error?: string }[]; gateway: { uptime_s: number; rss_mb: number; node: string } };
type PA = { daily: { day: string; posts_in: number; skipped: number; created: number; reposts: number; errors: number }[]; by_source: { id: number; handle: string; title: string; status: string; last_polled_at: string | null; posts_in: number; skipped: number; created: number; reposts: number; errors: number; failed_runs: number; last_error: string | null }[] };
const SERVICE: Record<string, string> = { accounts: 'Аккаунты', listings: 'Объявления', radar: 'Радар', operations: 'Операции', bot: 'Telegram-бот', pipeline: 'Конвейер (разбор)', keycloak: 'Keycloak (вход)' };

export function Monitoring() {
  const load = useLoad(async () => {
    const [m, p] = await Promise.all([api<Monitor>('/v1/admin/monitor'), settle(api<PA>('/v1/admin/analytics/pipeline?days=7'))]);
    return { m, p };
  }, []);
  return (
    <>
      <PageHead title="Мониторинг" sub="Состояние сервисов и сбора объявлений">
        <button className="btn" onClick={load.reload}><Icon n="refresh" s={15} />Проверить</button>
      </PageHead>
      <Loaded load={load} rows={6}>{({ m, p }) => {
        const down = m.services.filter(s => !s.ok);
        const stale = p?.by_source.filter(s => s.status === 'active' && (!s.last_polled_at || Date.now() - Date.parse(s.last_polled_at) > 3600_000)) ?? [];
        return (
          <>
            <div className="g4">
              <Kpi dark icon="server" label="Сервисы" value={`${m.services.length - down.length} / ${m.services.length}`} note={down.length ? 'есть недоступные' : 'все отвечают'} />
              <Kpi icon="clock" label="Время работы" value={Math.floor(m.gateway.uptime_s / 3600) + ' ч'} note={`память шлюза ${m.gateway.rss_mb} МБ`} />
              <Kpi icon="rss" label="Каналы без опроса > 1 ч" value={num(stale.length)} note={p ? `из ${num(p.by_source.filter(s => s.status === 'active').length)} активных` : undefined} />
              <Kpi icon="alert" label="Ошибки сбора за 7 дней" value={num(p ? sum(p.daily, 'errors') : null)} note={p ? `${num(sum(p.by_source, 'failed_runs'))} неудачных запусков` : undefined} />
            </div>
            <div className="g2">
              <div className="card p0">
                <div style={{ padding: '18px 20px 0' }}><CardHead title="Сервисы" sub={`проверено ${ago(m.checked_at)}`} /></div>
                <div className="th" style={{ gridTemplateColumns: '1.6fr 1fr .8fr' }}><span>Сервис</span><span>Состояние</span><span>Отклик</span></div>
                {m.services.map(s => (
                  <div key={s.name} className="tr" style={{ gridTemplateColumns: '1.6fr 1fr .8fr' }} title={s.error}>
                    <b className="sb6">{SERVICE[s.name] ?? s.name}</b>
                    <span>{s.ok ? <Pill kind="dk" dot>Работает</Pill> : <Pill kind="out" dot>Недоступен{s.status ? ' · ' + s.status : ''}</Pill>}</span>
                    <span className="mono">{s.ms} мс</span>
                  </div>
                ))}
              </div>
              <div className="card">
                <CardHead title="Сбор за 7 дней" sub="посты из каналов и что из них получилось" />
                {p ? <Bars data={p.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'posts_in', name: 'Посты' }, { key: 'created', name: 'Новые карточки' }, { key: 'errors', name: 'Ошибки', color: '#8A8378' }]} /> : <span className="muted sm">Нет доступа к данным конвейера.</span>}
              </div>
            </div>
            {p && (
              <div className="card p0">
                <div style={{ padding: '18px 20px 0' }}><CardHead title="Каналы" sub="последний опрос и ошибки" /></div>
                <div className="th" style={{ gridTemplateColumns: '1.4fr 1fr .7fr .7fr .7fr 2fr' }}><span>Канал</span><span>Опрошен</span><span>Посты</span><span>Карточки</span><span>Ошибки</span><span>Последняя ошибка</span></div>
                {p.by_source.map(s => (
                  <div key={s.id} className="tr" style={{ gridTemplateColumns: '1.4fr 1fr .7fr .7fr .7fr 2fr' }}>
                    <span className="mono">{s.handle}</span><span>{s.last_polled_at ? ago(s.last_polled_at) : 'ещё не опрашивался'}</span>
                    <span>{num(s.posts_in)}</span><span>{num(s.created)}</span><span>{num(s.errors)}</span><span className="xs f3 ellipsis" title={s.last_error ?? ''}>{s.last_error ?? '—'}</span>
                  </div>
                ))}
                {!p.by_source.length && <div style={{ padding: 20 }} className="muted sm">Каналы не добавлены. Добавьте их в разделе «Источники».</div>}
              </div>
            )}
          </>
        );
      }}</Loaded>
    </>
  );
}

// ---- ИИ-разбор ---------------------------------------------------------------------------------
type Extract = { ok: boolean; result: Record<string, unknown> & { skipped?: string } };
const FIELD: [string, string, (v: unknown) => string][] = [
  ['rooms', 'Комнат', v => roomsTitle(v as number)], ['price_usd', 'Цена', v => usd(v as number)], ['area', 'Площадь', v => (v ? v + ' м²' : '—')],
  ['floor', 'Этаж', v => (v ?? '—') as string], ['floors', 'Этажность', v => (v ?? '—') as string], ['district_id', 'Район (id)', v => (v ?? 'не найден') as string],
  ['landmark', 'Ориентир', v => (v ?? '—') as string], ['owner_kind', 'Кто сдаёт', v => OWNER_KIND[v as string] ?? String(v)],
  ['commission_pct', 'Комиссия', v => (v === null || v === undefined ? '—' : v + '%')], ['phone', 'Телефон', v => (v ?? '—') as string], ['telegram', 'Telegram', v => (v ?? '—') as string],
];
const SKIP: Record<string, string> = { not_a_rental: 'не похоже на аренду квартиры', no_price: 'не найдена цена', no_rooms: 'не найдено число комнат', too_short: 'слишком короткий текст', sale_not_in_mvp: 'это продажа, а не аренда' };

export function AiParse() {
  const { toast } = useApp();
  const [text, setText] = useState('');
  const [res, setRes] = useState<Extract | null>(null);
  const [busy, setBusy] = useState(false);
  const stats = useLoad(() => api<PA>('/v1/admin/analytics/pipeline?days=30'), []);
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { setRes(await post<Extract>('/v1/admin/ai/extract', { text })); } catch (e) { toast(e instanceof Error ? e.message : 'Ошибка разбора'); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title="ИИ-разбор" sub="Как конвейер понимает посты из каналов: проверка на любом тексте и качество разбора" />
      <div className="g2">
        <div className="card col" style={{ gap: 12 }}>
          <CardHead title="Проверить пост" sub="вставьте текст объявления из Telegram" />
          <textarea className="inp" rows={9} value={text} onChange={e => setText(e.target.value)} placeholder={'Сдаётся 2-комн. квартира, Юнусабад 4 кв.\n5/9 этаж, 62 м², евроремонт\nЦена: 550$\n+998 90 123 45 67'} />
          <div><button className="btn bp" disabled={busy || !text.trim()} onClick={() => void run()}><Icon n="cpu" s={15} />{busy ? 'Разбираем…' : 'Разобрать'}</button></div>
        </div>
        <div className="card">
          <CardHead title="Результат" sub={res ? (res.ok ? 'пост станет карточкой объявления' : 'пост будет пропущен') : 'появится после разбора'} />
          {!res ? <span className="muted sm">Здесь будут поля, которые конвейер извлечёт из текста.</span> : !res.ok ? (
            <div className="alert"><Icon n="alert" s={18} /><span>Пропущен: {SKIP[String(res.result.skipped)] ?? String(res.result.skipped)}</span></div>
          ) : (
            <div className="kv2">{FIELD.map(([k, t, f]) => <Fragment key={k}><span>{t}</span><b>{f(res.result[k])}</b></Fragment>)}</div>
          )}
          {res?.ok && Array.isArray(res.result.signals) && (res.result.signals as string[]).length > 0 && (
            <div className="row wrap" style={{ gap: 6, marginTop: 12 }}>{(res.result.signals as string[]).map(s => <Pill key={s} kind="tn">{s}</Pill>)}</div>
          )}
        </div>
      </div>
      <Loaded load={stats} rows={4}>{p => {
        const inn = sum(p.daily, 'posts_in'), skipped = sum(p.daily, 'skipped'), errors = sum(p.daily, 'errors');
        return (
          <>
            <div className="g4">
              <Kpi dark icon="inbox" label="Постов за 30 дней" value={num(inn)} />
              <Kpi icon="check" label="Разобрано" value={pct(inn - skipped - errors, inn)} note={`${num(inn - skipped - errors)} постов`} />
              <Kpi icon="eyeoff" label="Пропущено" value={pct(skipped, inn)} note="не аренда или без цены/комнат" />
              <Kpi icon="alert" label="Ошибки записи" value={num(errors)} />
            </div>
            <div className="card p0">
              <div style={{ padding: '18px 20px 0' }}><CardHead title="Качество по каналам" sub="доля пропущенных постов показывает, где правила разбора не справляются" /></div>
              <div className="th" style={{ gridTemplateColumns: '1.6fr .8fr .8fr .8fr .9fr' }}><span>Канал</span><span>Посты</span><span>Карточки</span><span>Повторы</span><span>Пропущено</span></div>
              {p.by_source.map(s => (
                <div key={s.id} className="tr" style={{ gridTemplateColumns: '1.6fr .8fr .8fr .8fr .9fr' }}>
                  <span className="mono">{s.handle}</span><span>{num(s.posts_in)}</span><span>{num(s.created)}</span><span>{num(s.reposts)}</span><span>{pct(s.skipped, s.posts_in)}</span>
                </div>
              ))}
              {!p.by_source.length && <div style={{ padding: 20 }} className="muted sm">Каналы не добавлены.</div>}
            </div>
          </>
        );
      }}</Loaded>
    </>
  );
}
