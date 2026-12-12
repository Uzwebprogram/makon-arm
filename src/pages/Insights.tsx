import { Fragment, useState } from 'react';
import { api, download, post } from '../api';
import { hasRole } from '../auth';
import { Bars, C, Lines } from '../ui/charts';
import { ago, CardHead, Empty, Icon, Kpi, Loaded, num, OWNER_KIND, PageHead, Pill, roomsTitle, Seg, useApp, useLoad, usd } from '../ui/kit';
import { tr } from '../i18n';

type Period = '7' | '30' | '90';
const PERIODS: [Period, string][] = [['7', tr('7 дней')], ['30', tr('30 дней')], ['90', tr('90 дней')]];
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
const LANG: Record<string, string> = { ru: tr('Русский'), uz: 'Oʻzbekcha', en: 'English' };
const KIND: Record<string, string> = { client: tr('Клиенты'), owner: tr('Хозяева'), realtor: tr('Риелторы') };
const CLOSE: Record<string, string> = { found_here: tr('Нашли у нас'), found_elsewhere: tr('Нашли в другом месте'), not_needed: tr('Уже не нужно'), other: tr('Другое') };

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
      <PageHead title={tr('Аналитика')} sub={tr('Каталог, пользователи и Радар за выбранный период')}>
        <Seg value={period} onChange={setPeriod} options={PERIODS} />
      </PageHead>
      <Loaded load={load} rows={8}>{d => <AnalyticsBody {...d} />}</Loaded>
    </>
  );
}

function AnalyticsBody({ l, a, r }: { l?: LA; a?: AA; r?: RA }) {
  if (!l && !a && !r) return <Empty icon="lock" title={tr('Нет данных')} text={tr('Для аналитики нужна роль аналитика, маркетолога или финансиста.')} />;
  const last = a?.daily[a.daily.length - 1];
  return (
    <>
      <div className="g4">
        <Kpi dark icon="home" label={tr('Новые объявления')} value={num(l ? sum(l.daily, 'listings') : null)} note={l ? tr('{0} постов из каналов', { '0': num(sum(l.daily, 'posts')) }) : undefined} />
        <Kpi icon="users" label={tr('Новые пользователи')} value={num(a ? sum(a.daily, 'signups') : null)} note={last ? tr('сегодня активны {0} · MAU {1}', { '0': num(last.active), '1': num(last.mau) }) : undefined} />
        <Kpi icon="phone" label={tr('Открытия контактов')} value={num(l ? sum(l.daily, 'contacts') : null)} note={l ? tr('{0} добавлений в избранное', { '0': num(sum(l.daily, 'favorites')) }) : undefined} />
        <Kpi icon="radar" label={tr('Заявки в Радар')} value={num(r?.funnel.requests)} note={r ? tr('{0} нашли квартиру у нас', { '0': num(r.funnel.found_here) }) : undefined} />
      </div>

      {l && (
        <div className="g21">
          <div className="card">
            <CardHead title={tr('Поток объявлений')} sub={tr('новые карточки и посты из каналов по дням')} />
            <Bars data={l.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'listings', name: tr('Карточки') }, { key: 'posts', name: tr('Посты') }]} />
          </div>
          <div className="card">
            <CardHead title={tr('Кто сдаёт')} sub={tr('активные объявления')} />
            <Bars data={l.by_owner.map(o => ({ who: OWNER_KIND[o.owner_kind] ?? o.owner_kind, listings: o.listings }))} x="who" series={[{ key: 'listings', name: tr('Объявления') }]} legend={false} />
          </div>
        </div>
      )}

      {(l || a) && (
        <div className="g2">
          {l && (
            <div className="card">
              <CardHead title={tr('Интерес к объявлениям')} sub={tr('открытия контактов, избранное и жалобы')} />
              <Lines data={l.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'contacts', name: tr('Контакты') }, { key: 'favorites', name: tr('Избранное') }, { key: 'reports', name: tr('Жалобы'), color: '#8A8378' }]} />
            </div>
          )}
          {a && (
            <div className="card">
              <CardHead title={tr('Пользователи')} sub={tr('регистрации и активные за день')} />
              <Lines data={a.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'active', name: tr('Активные') }, { key: 'signups', name: tr('Регистрации') }]} />
            </div>
          )}
        </div>
      )}

      {l && (
        <div className="g2">
          <div className="card">
            <CardHead title={tr('Медианная цена новых объявлений')} sub={tr('аренда, USD в месяц')} />
            <Lines data={l.daily.filter(d => d.median_price !== null).map(d => ({ day: short(d.day), median: d.median_price }))} x="day" series={[{ key: 'median', name: tr('Медиана, $') }]} />
          </div>
          <div className="card p0">
            <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('По числу комнат')} sub={tr('активные объявления')} /></div>
            <div className="th" style={{ gridTemplateColumns: '1.2fr 1fr 1fr 1fr' }}><span>{tr('Комнат')}</span><span>{tr('Объявл.')}</span><span>{tr('Медиана')}</span><span>{tr('Ср. площадь')}</span></div>
            {l.by_rooms.map(x => (
              <div key={x.rooms} className="tr" style={{ gridTemplateColumns: '1.2fr 1fr 1fr 1fr' }}><b className="sb6">{roomsTitle(x.rooms)}</b><span>{num(x.listings)}</span><span>{usd(x.median_price)}</span><span>{x.avg_area ? x.avg_area + tr(' м²') : '—'}</span></div>
            ))}
            {!l.by_rooms.length && <div style={{ padding: 20 }} className="muted sm">{tr('Пока нет объявлений.')}</div>}
          </div>
        </div>
      )}

      {r && (
        <div className="g21">
          <div className="card">
            <CardHead title={tr('Радар по дням')} sub={tr('заявки, совпадения, предложения и уведомления')} />
            <Bars data={r.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'requests', name: tr('Заявки') }, { key: 'matches', name: tr('Совпадения') }, { key: 'offers', name: tr('Предложения'), color: '#8A8378' }]} />
          </div>
          <div className="card">
            <CardHead title={tr('Воронка Радара')} sub={tr('заявки за период')} />
            <div className="col" style={{ gap: 10 }}>
              {([[tr('Создали заявку'), r.funnel.requests], [tr('Получили совпадения'), r.funnel.with_matches], [tr('Получили предложения'), r.funnel.with_offers], [tr('Открыли контакт'), r.funnel.contact_opened], [tr('Нашли квартиру у нас'), r.funnel.found_here]] as [string, number][]).map(([t, n]) => (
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
            <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('Районы')} sub={tr('активные объявления и открытия контактов за период')} /></div>
            <div className="th" style={{ gridTemplateColumns: '1.6fr .8fr .9fr .9fr' }}><span>{tr('Район')}</span><span>{tr('Объявл.')}</span><span>{tr('Медиана')}</span><span>{tr('Контакты')}</span></div>
            {l.by_district.map(d => (
              <div key={d.district} className="tr" style={{ gridTemplateColumns: '1.6fr .8fr .9fr .9fr' }}><b className="sb6">{d.district}</b><span>{num(d.listings)}</span><span>{usd(d.median_price)}</span><span>{num(d.contacts)}</span></div>
            ))}
          </div>
        )}
        <div className="col" style={{ gap: 14 }}>
          {a && (
            <div className="card">
              <CardHead title={tr('Возврат пользователей')} sub={tr('доля недельной когорты, вернувшейся через 7+ дней')} />
              {a.cohorts.length ? (
                <Bars data={a.cohorts.map(c => ({ week: short(c.week), signups: c.signups, returned: c.returned }))} x="week" series={[{ key: 'signups', name: tr('Регистрации') }, { key: 'returned', name: tr('Вернулись') }]} height={180} />
              ) : <span className="muted sm">{tr('Пока нет регистраций за период.')}</span>}
              <div className="row wrap sm" style={{ gap: 8, marginTop: 10 }}>
                {a.by_lang.map(x => <Pill key={x.lang}>{LANG[x.lang] ?? x.lang}: {num(x.accounts)}</Pill>)}
                {a.by_kind.map(x => <Pill key={x.kind} kind="tn">{KIND[x.kind] ?? x.kind}: {num(x.accounts)}</Pill>)}
              </div>
            </div>
          )}
          {l && (
            <div className="card p0">
              <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('Самые востребованные')} sub={tr('по открытиям контакта и избранному')} /></div>
              <div className="th" style={{ gridTemplateColumns: '.7fr 1.4fr .8fr .8fr .8fr' }}><span>№</span><span>{tr('Квартира')}</span><span>{tr('Цена')}</span><span>{tr('Контакты')}</span><span>{tr('Избр.')}</span></div>
              {l.top.map(t => (
                <div key={t.id} className="tr" style={{ gridTemplateColumns: '.7fr 1.4fr .8fr .8fr .8fr' }}><span className="mono">{t.id}</span><span>{roomsTitle(t.rooms)} · {t.district ?? '—'}</span><span>{usd(t.price_usd)}</span><span>{num(t.contacts)}</span><span>{num(t.favorites)}</span></div>
              ))}
              {!l.top.length && <div style={{ padding: 20 }} className="muted sm">{tr('Пока нет данных.')}</div>}
            </div>
          )}
          {r && r.close_reasons.length > 0 && (
            <div className="card">
              <CardHead title={tr('Почему закрывают заявки')} sub={tr('за период')} />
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
  { id: 'listings', title: tr('Объявления'), text: tr('Все карточки за период: цена, район, кто сдаёт, отклонение от рынка, каналы, открытия контакта и избранное.'), path: '/v1/admin/export/listings.csv', periods: true, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'MODERATOR'] },
  { id: 'clients', title: tr('Пользователи'), text: tr('Аккаунты мини-приложения: язык, тип, статус, проверка риелтора, дата регистрации и число активных дней.'), path: '/v1/admin/export/clients.csv', periods: false, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'SUPPORT'] },
  { id: 'requests', title: tr('Заявки Радара'), text: tr('Сохранённые поиски клиентов: районы, комнаты, бюджет, статус, причина закрытия, совпадения и предложения.'), path: '/v1/admin/export/requests.csv', periods: true, roles: ['ANALYST', 'MARKETER', 'FINANCE', 'SUPPORT', 'MODERATOR'] },
  { id: 'runs', title: tr('Запуски конвейера'), text: tr('Каждый опрос канала: сколько постов пришло, сколько стало карточками и повторами, ошибки.'), path: '/v1/admin/export/pipeline-runs.csv', periods: true, roles: ['ANALYST'] },
];

export function Reports() {
  const { me, toast } = useApp();
  const [period, setPeriod] = useState<Period>('30');
  const [busy, setBusy] = useState<string | null>(null);
  const get = async (r: (typeof REPORTS)[number]) => {
    setBusy(r.id);
    try {
      await download(r.path + (r.periods ? '?days=' + period : ''), `kalito-${r.id}.csv`);
      toast(tr('Отчёт скачан'));
    } catch (e) {
      toast(e instanceof Error ? e.message : tr('Не удалось скачать отчёт'));
    } finally {
      setBusy(null);
    }
  };
  const list = REPORTS.filter(r => hasRole(me, r.roles));
  return (
    <>
      <PageHead title={tr('Отчёты')} sub={tr('Выгрузки в CSV: открываются в Excel и Google Таблицах')}>
        <Seg value={period} onChange={setPeriod} options={PERIODS} />
      </PageHead>
      {!list.length ? <Empty icon="lock" title={tr('Нет доступных отчётов')} text={tr('Отчёты доступны аналитикам, маркетологам и финансистам.')} /> : (
        <div className="g2">
          {list.map(r => (
            <div key={r.id} className="card col" style={{ gap: 12 }}>
              <div className="row" style={{ gap: 12 }}><span className="av dk"><Icon n="file" s={16} /></span><div className="grow"><b>{r.title}</b><div className="xs f3">{r.periods ? tr('за {period} дней', { period }) : tr('все записи')}</div></div></div>
              <p className="sm muted" style={{ lineHeight: 1.5 }}>{r.text}</p>
              <div><button className="btn bp" disabled={busy !== null} onClick={() => void get(r)}><Icon n="download" s={15} />{busy === r.id ? tr('Готовим…') : tr('Скачать CSV')}</button></div>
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
const SERVICE: Record<string, string> = { accounts: tr('Аккаунты'), listings: tr('Объявления'), radar: tr('Радар'), operations: tr('Операции'), bot: tr('Telegram-бот'), pipeline: tr('Конвейер (разбор)'), keycloak: tr('Keycloak (вход)') };

export function Monitoring() {
  const load = useLoad(async () => {
    const [m, p] = await Promise.all([api<Monitor>('/v1/admin/monitor'), settle(api<PA>('/v1/admin/analytics/pipeline?days=7'))]);
    return { m, p };
  }, []);
  return (
    <>
      <PageHead title={tr('Мониторинг')} sub={tr('Состояние сервисов и сбора объявлений')}>
        <button className="btn" onClick={load.reload}><Icon n="refresh" s={15} />{tr('Проверить')}</button>
      </PageHead>
      <Loaded load={load} rows={6}>{({ m, p }) => {
        const down = m.services.filter(s => !s.ok);
        const stale = p?.by_source.filter(s => s.status === 'active' && (!s.last_polled_at || Date.now() - Date.parse(s.last_polled_at) > 3600_000)) ?? [];
        return (
          <>
            <div className="g4">
              <Kpi dark icon="server" label={tr('Сервисы')} value={`${m.services.length - down.length} / ${m.services.length}`} note={down.length ? tr('есть недоступные') : tr('все отвечают')} />
              <Kpi icon="clock" label={tr('Время работы')} value={Math.floor(m.gateway.uptime_s / 3600) + tr(' ч')} note={tr('память шлюза {rss_mb} МБ', { rss_mb: m.gateway.rss_mb })} />
              <Kpi icon="rss" label={tr('Каналы без опроса > 1 ч')} value={num(stale.length)} note={p ? tr('из {0} активных', { '0': num(p.by_source.filter(s => s.status === 'active').length) }) : undefined} />
              <Kpi icon="alert" label={tr('Ошибки сбора за 7 дней')} value={num(p ? sum(p.daily, 'errors') : null)} note={p ? tr('{0} неудачных запусков', { '0': num(sum(p.by_source, 'failed_runs')) }) : undefined} />
            </div>
            <div className="g2">
              <div className="card p0">
                <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('Сервисы')} sub={tr('проверено {0}', { '0': ago(m.checked_at) })} /></div>
                <div className="th" style={{ gridTemplateColumns: '1.6fr 1fr .8fr' }}><span>{tr('Сервис')}</span><span>{tr('Состояние')}</span><span>{tr('Отклик')}</span></div>
                {m.services.map(s => (
                  <div key={s.name} className="tr" style={{ gridTemplateColumns: '1.6fr 1fr .8fr' }} title={s.error}>
                    <b className="sb6">{SERVICE[s.name] ?? s.name}</b>
                    <span>{s.ok ? <Pill kind="dk" dot>{tr('Работает')}</Pill> : <Pill kind="out" dot>{tr('Недоступен{0}', { '0': s.status ? ' · ' + s.status : '' })}</Pill>}</span>
                    <span className="mono">{tr('{ms} мс', { ms: s.ms })}</span>
                  </div>
                ))}
              </div>
              <div className="card">
                <CardHead title={tr('Сбор за 7 дней')} sub={tr('посты из каналов и что из них получилось')} />
                {p ? <Bars data={p.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'posts_in', name: tr('Посты') }, { key: 'created', name: tr('Новые карточки') }, { key: 'errors', name: tr('Ошибки'), color: '#8A8378' }]} /> : <span className="muted sm">{tr('Нет доступа к данным конвейера.')}</span>}
              </div>
            </div>
            {p && (
              <div className="card p0">
                <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('Каналы')} sub={tr('последний опрос и ошибки')} /></div>
                <div className="th" style={{ gridTemplateColumns: '1.4fr 1fr .7fr .7fr .7fr 2fr' }}><span>{tr('Канал')}</span><span>{tr('Опрошен')}</span><span>{tr('Посты')}</span><span>{tr('Карточки')}</span><span>{tr('Ошибки')}</span><span>{tr('Последняя ошибка')}</span></div>
                {p.by_source.map(s => (
                  <div key={s.id} className="tr" style={{ gridTemplateColumns: '1.4fr 1fr .7fr .7fr .7fr 2fr' }}>
                    <span className="mono">{s.handle}</span><span>{s.last_polled_at ? ago(s.last_polled_at) : tr('ещё не опрашивался')}</span>
                    <span>{num(s.posts_in)}</span><span>{num(s.created)}</span><span>{num(s.errors)}</span><span className="xs f3 ellipsis" title={s.last_error ?? ''}>{s.last_error ?? '—'}</span>
                  </div>
                ))}
                {!p.by_source.length && <div style={{ padding: 20 }} className="muted sm">{tr('Каналы не добавлены. Добавьте их в разделе «Источники».')}</div>}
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
  ['rooms', tr('Комнат'), v => roomsTitle(v as number)], ['price_usd', tr('Цена'), v => usd(v as number)], ['area', tr('Площадь'), v => (v ? v + tr(' м²') : '—')],
  ['floor', tr('Этаж'), v => (v ?? '—') as string], ['floors', tr('Этажность'), v => (v ?? '—') as string], ['district_id', tr('Район (id)'), v => (v ?? tr('не найден')) as string],
  ['landmark', tr('Ориентир'), v => (v ?? '—') as string], ['owner_kind', tr('Кто сдаёт'), v => OWNER_KIND[v as string] ?? String(v)],
  ['commission_pct', tr('Комиссия'), v => (v === null || v === undefined ? '—' : v + '%')], ['phone', tr('Телефон'), v => (v ?? '—') as string], ['telegram', 'Telegram', v => (v ?? '—') as string],
];
const SKIP: Record<string, string> = { not_a_rental: tr('не похоже на аренду квартиры'), no_price: tr('не найдена цена'), no_rooms: tr('не найдено число комнат'), too_short: tr('слишком короткий текст'), sale_not_in_mvp: tr('это продажа, а не аренда') };

type AiDay = { day: string; feature: string; model: string; calls: number; cache_hits: number; input_tokens: number; output_tokens: number; cache_read_tokens: number; cache_write_tokens: number; cost_usd: number };
type AiUsage = {
  days: AiDay[]; month: { feature: string; calls: number; cache_hits: number; cost_usd: number }[];
  advisor_today: { people: number; messages: number };
  settings: { advisor_on: number; parse_on: number; per_user_daily: number; daily_budget_usd: number };
  budget: { daily_usd: number; spent_today_usd: number; month_usd: number };
  status: { key: boolean; available: boolean; disabled_reason: string | null; advisor_model: string; parse_model: string };
  /** Azure voice of the robot (older backends omit it). */
  tts?: { configured: boolean; region: string | null; voices: Record<'uz' | 'ru' | 'en', string>; pitch: string; rate: string; month_chars: number; free_chars: number; free_left: number; month_usd: number; month_calls: number; month_cache_hits: number; cached_sentences: number; failing: boolean };
};
const FEATURE: Record<string, string> = { advisor: tr('Консультант'), search_parse: tr('Разбор запросов'), extract: tr('Разбор постов') };
const money = (v: number) => '$' + (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(2) : v.toFixed(3));

/** Claude spend: per day and feature (tokens and $), today's budget, the month, advisor use. */
function AiSpend() {
  const [range, setRange] = useState<'30' | '90'>('30');
  const load = useLoad(() => api<AiUsage>('/v1/admin/ai/usage?days=' + range), [range]);
  return (
    <Loaded load={load} rows={4}>{u => {
      const byDay = new Map<string, Record<string, number | string>>();
      for (const d of u.days) {
        const row = byDay.get(d.day) ?? { day: d.day.slice(8) + '.' + d.day.slice(5, 7), advisor: 0, search_parse: 0, extract: 0 };
        row[d.feature] = Number(row[d.feature] ?? 0) + d.cost_usd;
        byDay.set(d.day, row);
      }
      const feats = Object.keys(FEATURE);
      const totals = feats.map(f => {
        const rows = u.days.filter(d => d.feature === f);
        const t = (k: keyof AiDay) => rows.reduce((a, x) => a + Number(x[k]), 0);
        return { f, calls: t('calls'), hits: t('cache_hits'), inp: t('input_tokens'), cached: t('cache_read_tokens'), out: t('output_tokens'), usd: t('cost_usd') };
      });
      const calls = totals.reduce((a, x) => a + x.calls, 0), hits = totals.reduce((a, x) => a + x.hits, 0);
      const off = !u.status.key ? tr('нет ключа ANTHROPIC_API_KEY') : u.status.disabled_reason ? tr('выключен после ошибки: {0}', { '0': u.status.disabled_reason }) : null;
      return (
        <>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <CardHead title={tr('Расходы на ИИ')} sub={tr('Claude: консультант в боте и роботе, разбор запросов Радара, разбор постов. Модель {0}', { '0': u.status.advisor_model })} />
            <Seg value={range} options={[['30', tr('30 дней')], ['90', tr('90 дней')]]} onChange={setRange} />
          </div>
          {off && <div className="alert"><Icon n="alert" s={18} /><span>{tr('ИИ не работает: {0}', { '0': off })}</span></div>}
          <div className="g4">
            <Kpi dark icon="cpu" label={tr('Сегодня')} value={money(u.budget.spent_today_usd)} note={tr('бюджет {0} в день', { '0': money(u.budget.daily_usd) })} />
            <Kpi icon="chart" label={tr('С начала месяца')} value={money(u.budget.month_usd)} note={tr('пополнение $100 в месяц')} />
            <Kpi icon="users" label={tr('Консультант сегодня')} value={num(u.advisor_today.messages)} note={tr('{0} чел., лимит {1} вопросов', { '0': num(u.advisor_today.people), '1': num(u.settings.per_user_daily) })} />
            <Kpi icon="check" label={tr('Ответов из кэша')} value={pct(hits, calls + hits)} note={tr('повторы бесплатны')} />
          </div>
          {u.tts && <TtsCard t={u.tts} />}
          <div className="card">
            <CardHead title={tr('Расход по дням, $')} sub={tr('по функциям')} />
            <Bars data={[...byDay.values()]} x="day" stacked yFmt={money} series={feats.map((f, i) => ({ key: f, name: FEATURE[f], color: [C.ink, C.tan, '#8A8378'][i] }))} />
          </div>
          <div className="card p0">
            <div className="th" style={{ gridTemplateColumns: '1.4fr .8fr .8fr 1fr 1fr .9fr .8fr' }}><span>{tr('Функция')}</span><span>{tr('Вызовы')}</span><span>{tr('Из кэша')}</span><span>{tr('Токены на входе')}</span><span>{tr('из них кэш промпта')}</span><span>{tr('Токены на выходе')}</span><span>$</span></div>
            {totals.map(x => (
              <div key={x.f} className="tr" style={{ gridTemplateColumns: '1.4fr .8fr .8fr 1fr 1fr .9fr .8fr' }}>
                <span>{FEATURE[x.f]}</span><span>{num(x.calls)}</span><span>{num(x.hits)}</span><span>{num(x.inp + x.cached)}</span><span>{num(x.cached)}</span><span>{num(x.out)}</span><b>{money(x.usd)}</b>
              </div>
            ))}
          </div>
          <span className="muted sm">{tr('Лимиты и бюджет меняются в «Настройках» → ИИ (Claude).')}</span>
        </>
      );
    }}</Loaded>
  );
}

/** Azure voice of Makonchik: characters this month against the free allowance, what is paid, cache. */
function TtsCard({ t }: { t: NonNullable<AiUsage['tts']> }) {
  const used = t.free_chars ? Math.min(1, t.month_chars / t.free_chars) : 1;
  const state = !t.configured ? tr('не подключён: нет AZURE_SPEECH_KEY / AZURE_SPEECH_REGION') : t.failing ? tr('Azure отвечает ошибкой (ключ или регион), повтор через 10 минут') : null;
  return (
    <div className="card">
      <CardHead title={tr('Голос робота (Azure)')} sub={tr('Голоса {0}, регион {1}', { '0': [t.voices.uz, t.voices.ru].join(', '), '1': t.region ?? '—' })} />
      {state && <div className="alert"><Icon n="alert" s={18} /><span>{state}</span></div>}
      <div className="g4">
        <Kpi dark icon="cpu" label={tr('Символов за месяц')} value={num(t.month_chars)} note={tr('из {0} бесплатных', { '0': num(t.free_chars) })} />
        <Kpi icon="check" label={tr('Бесплатно осталось')} value={num(t.free_left)} note={tr('{0} использовано', { '0': Math.round(used * 100) + '%' })} />
        <Kpi icon="chart" label={tr('Оплачено за месяц')} value={money(t.month_usd)} note={tr('$15 за 1 млн символов сверх бесплатных')} />
        <Kpi icon="refresh" label={tr('Фраз из кэша')} value={num(t.month_cache_hits)} note={tr('{0} новых озвучено, {1} фраз в кэше', { '0': num(t.month_calls), '1': num(t.cached_sentences) })} />
      </div>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--line, #E7DED0)', overflow: 'hidden', marginTop: 12 }}>
        <div style={{ width: `${used * 100}%`, height: '100%', background: used > 0.9 ? '#B4532A' : '#2E2823' }} />
      </div>
    </div>
  );
}

export function AiParse() {
  const { toast } = useApp();
  const [text, setText] = useState('');
  const [res, setRes] = useState<Extract | null>(null);
  const [busy, setBusy] = useState(false);
  const stats = useLoad(() => api<PA>('/v1/admin/analytics/pipeline?days=30'), []);
  const run = async () => {
    if (!text.trim()) return;
    setBusy(true);
    try { setRes(await post<Extract>('/v1/admin/ai/extract', { text })); } catch (e) { toast(e instanceof Error ? e.message : tr('Ошибка разбора')); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHead title={tr('ИИ: разбор и расходы')} sub={tr('Сколько стоит ИИ, и как конвейер понимает посты из каналов')} />
      <AiSpend />
      <div className="g2">
        <div className="card col" style={{ gap: 12 }}>
          <CardHead title={tr('Проверить пост')} sub={tr('вставьте текст объявления из Telegram')} />
          <textarea className="inp" rows={9} value={text} onChange={e => setText(e.target.value)} placeholder={tr('Сдаётся 2-комн. квартира, Юнусабад 4 кв.\n5/9 этаж, 62 м², евроремонт\nЦена: 550$\n+998 90 123 45 67')} />
          <div><button className="btn bp" disabled={busy || !text.trim()} onClick={() => void run()}><Icon n="cpu" s={15} />{busy ? tr('Разбираем…') : tr('Разобрать')}</button></div>
        </div>
        <div className="card">
          <CardHead title={tr('Результат')} sub={res ? (res.ok ? tr('пост станет карточкой объявления') : tr('пост будет пропущен')) : tr('появится после разбора')} />
          {!res ? <span className="muted sm">{tr('Здесь будут поля, которые конвейер извлечёт из текста.')}</span> : !res.ok ? (
            <div className="alert"><Icon n="alert" s={18} /><span>{tr('Пропущен: {0}', { '0': SKIP[String(res.result.skipped)] ?? String(res.result.skipped) })}</span></div>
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
              <Kpi dark icon="inbox" label={tr('Постов за 30 дней')} value={num(inn)} />
              <Kpi icon="check" label={tr('Разобрано')} value={pct(inn - skipped - errors, inn)} note={tr('{0} постов', { '0': num(inn - skipped - errors) })} />
              <Kpi icon="eyeoff" label={tr('Пропущено')} value={pct(skipped, inn)} note={tr('не аренда или без цены/комнат')} />
              <Kpi icon="alert" label={tr('Ошибки записи')} value={num(errors)} />
            </div>
            <div className="card p0">
              <div style={{ padding: '18px 20px 0' }}><CardHead title={tr('Качество по каналам')} sub={tr('доля пропущенных постов показывает, где правила разбора не справляются')} /></div>
              <div className="th" style={{ gridTemplateColumns: '1.6fr .8fr .8fr .8fr .9fr' }}><span>{tr('Канал')}</span><span>{tr('Посты')}</span><span>{tr('Карточки')}</span><span>{tr('Повторы')}</span><span>{tr('Пропущено')}</span></div>
              {p.by_source.map(s => (
                <div key={s.id} className="tr" style={{ gridTemplateColumns: '1.6fr .8fr .8fr .8fr .9fr' }}>
                  <span className="mono">{s.handle}</span><span>{num(s.posts_in)}</span><span>{num(s.created)}</span><span>{num(s.reposts)}</span><span>{pct(s.skipped, s.posts_in)}</span>
                </div>
              ))}
              {!p.by_source.length && <div style={{ padding: 20 }} className="muted sm">{tr('Каналы не добавлены.')}</div>}
            </div>
          </>
        );
      }}</Loaded>
    </>
  );
}
