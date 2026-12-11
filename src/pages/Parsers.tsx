import { useEffect, useState } from 'react';
import { api, img, patch, post, qs, type Page } from '../api';
import { hasRole } from '../auth';
import { Link, navigate, setQuery, useLocation } from '../router';
import { LISTING_SITES, SITE_COLOR, SITE_LOGO, siteName } from '../sources';
import { Bars } from '../ui/charts';
import { CardHead, Dialog, Empty, Icon, Kpi, Loaded, PageHead, Pager, Pill, Seg, Toggle, ago, dt, num, roomsTitle, useAction, useApp, useLoad, usd, type Load } from '../ui/kit';
import { tr } from '../i18n';

/**
 * «Парсеры»: сайты (OLX, Joymee, Johny, Uybor, Realt24, MyIjara, Realting, Uysot), их состояние, расписание, запуски,
 * что стало с каждым объявлением, ошибки, отбор лучших и дубли (одна квартира на нескольких сайтах).
 */

type Sel = { queued: number; published: number; duplicates: number; rejected: number; removed?: number };
type Counts = Sel & { found: number; created: number; reposts: number; updated: number; skipped: number; failed: number; runs: number; failed_runs: number };
type Run = {
  id: number; parser_id: number; site?: string; title?: string; trigger: 'schedule' | 'manual'; started_by: string | null; status: string;
  started_at: string; finished_at: string | null; heartbeat_at: string; pages: number; requests: number; found: number; created: number; reposts: number;
  updated: number; skipped: number; failed: number; error_sample: string | null; errors: string[];
} & Partial<Sel>;
type Parser = {
  id: number; site: string; title: string; base_url: string; config: Record<string, unknown> & { label?: string }; status: 'active' | 'paused';
  interval_minutes: number; max_pages: number; delay_ms: number; run_requested_at: string | null; stop_requested_at: string | null;
  state: { newest?: string; uzs_per_usd?: number }; last_run_at: string | null; next_run_at: string | null; last_run: Run | null;
  day: Counts; week: Counts; created_total: number;
};
type Item = { id: number; external_id: string; url: string | null; title: string | null; outcome: string; reason: string | null; listing_id: number | null; price_usd: number | null; rooms: number | null; created_at: string };

const RUN_STATUS: Record<string, ['dk' | 'bg' | 'out' | 'mu' | 'tn', string]> = {
  running: ['tn', tr('Идёт')], ok: ['dk', tr('Успешно')], partial: ['bg', tr('С ошибками')], failed: ['out', tr('Ошибка')], stopped: ['mu', tr('Остановлен')],
};
const OUTCOME: Record<string, ['dk' | 'bg' | 'out' | 'mu' | 'tn', string]> = {
  created: ['dk', tr('Новое')], updated: ['bg', tr('Обновлено')], repost: ['tn', tr('Повтор')], skipped: ['mu', tr('Пропущено')], failed: ['out', tr('Ошибка')], queued: ['tn', tr('На отбор')], removed: ['out', tr('Снято с источника')],
};
const isComplexes = (p: Parser) => p.config.kind === 'complexes';
/** The nightly check of collected listings: it removes, it does not add. */
const isRecheck = (p: Parser) => p.site === 'recheck';
const nightly = (p: Parser) => tr('каждую ночь в {0}:00', { '0': String(Number(p.config.hour ?? 3)).padStart(2, '0') });
/** New catalogue cards: straight from ingest, or published by the selection pass. */
const fresh = (x: { created: number; published?: number }) => x.created + (x.published ?? 0);
const selLine = (r: Partial<Sel>) => r.queued ? tr('на отбор {queued}: опубликовано {1}, дублей {2}, отклонено {3}', { queued: r.queued, '1': r.published ?? 0, '2': r.duplicates ?? 0, '3': r.rejected ?? 0 }) : null;

const RunPill = ({ s }: { s: string }) => <Pill kind={RUN_STATUS[s]?.[0] ?? 'mu'} dot={s === 'running'}>{RUN_STATUS[s]?.[1] ?? s}</Pill>;
const short = (d: string) => d.slice(8, 10) + '.' + d.slice(5, 7);
const every = (m: number) => (m % 60 === 0 ? tr('каждые {0} ч', { '0': m / 60 }) : tr('каждые {m} мин', { m }));
const took = (r: Run) => {
  const ms = new Date(r.finished_at ?? r.heartbeat_at).getTime() - new Date(r.started_at).getTime();
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? tr('{s} с', { s }) : tr('{0} мин {1} с', { '0': Math.floor(s / 60), '1': s % 60 });
};

/** Reloads every few seconds while something is running, so progress is visible live. */
function useLive(load: Load<unknown>, live: boolean) {
  useEffect(() => {
    if (!live) return;
    const t = window.setInterval(load.reload, 4000);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);
}

function useParserActions(reload: () => void) {
  const { busy, run } = useAction();
  return {
    busy,
    start: (p: Parser) => run(() => post(`/v1/admin/parsers/${p.id}/run`), tr('{title}: запуск поставлен в очередь', { title: p.title })).then(ok => ok && reload()),
    stop: (p: Parser) => run(() => post(`/v1/admin/parsers/${p.id}/stop`), tr('{title}: остановка запрошена', { title: p.title })).then(ok => ok && reload()),
    toggle: (p: Parser) => run(() => patch(`/v1/admin/parsers/${p.id}`, { status: p.status === 'active' ? 'paused' : 'active' }), p.status === 'active' ? tr('Парсер на паузе') : tr('Парсер включён')).then(ok => ok && reload()),
  };
}

function Buttons({ p, reload, onSettings }: { p: Parser; reload: () => void; onSettings: () => void }) {
  const { me } = useApp();
  const a = useParserActions(reload);
  if (!hasRole(me, ['ANALYST'])) return null;
  const running = p.last_run?.status === 'running';
  return (
    <div className="row wrap" style={{ gap: 8 }} onClick={e => e.stopPropagation()}>
      {running
        ? <button className="btn" disabled={a.busy || !!p.stop_requested_at} onClick={() => a.stop(p)}><Icon n="x" s={15} />{p.stop_requested_at ? tr('Останавливается…') : tr('Остановить')}</button>
        : <button className="btn bp" disabled={a.busy || !!p.run_requested_at} onClick={() => a.start(p)}><Icon n="play" s={15} />{p.run_requested_at ? tr('В очереди…') : tr('Запустить сейчас')}</button>}
      <button className="btn" disabled={a.busy} onClick={() => a.toggle(p)}><Icon n={p.status === 'active' ? 'pause' : 'refresh'} s={15} />{p.status === 'active' ? tr('Пауза') : tr('Включить')}</button>
      <button className="btn" onClick={onSettings}><Icon n="sliders" s={15} />{tr('Расписание')}</button>
    </div>
  );
}

/** Failed runs in 24 h that flag a parser whose last run was fine. */
const FLAKY_RUNS = 3;

type Tone = 'dk' | 'bg' | 'out' | 'mu' | 'tn';
/** One word on how a site is doing, with the reason on hover. */
export function health(p: Parser, now = Date.now()): [Tone, string, string] {
  const r = p.last_run;
  if (p.status === 'paused') return ['mu', tr('Пауза'), tr('По расписанию не запускается')];
  if (!r) return ['tn', tr('Ждёт запуска'), tr('Первый запуск ещё не прошёл')];
  if (r.status === 'running') return ['tn', tr('Идёт сбор'), tr('Идёт {0}', { '0': took(r) })];
  if (r.status === 'failed') return ['out', tr('Не работает'), r.error_sample ?? tr('Последний запуск упал')];
  if (p.last_run_at && now - new Date(p.last_run_at).getTime() > (p.interval_minutes * 3 + 15) * 60_000) return ['bg', tr('Давно не запускался'), tr('Проверьте, работает ли сервер парсеров')];
  if (r.status === 'partial') return ['bg', tr('С ошибками'), r.error_sample ?? tr('Ошибок за сутки: {failed}', { failed: p.day.failed })];
  // The last run went fine: one old failure (a site hiccup) must not keep the badge yellow all day.
  // Only a site that keeps failing between good runs is flagged.
  if (p.day.failed_runs >= FLAKY_RUNS) return ['bg', tr('С ошибками'), tr('Упавших запусков за сутки: {0}', { '0': p.day.failed_runs })];
  if (!isComplexes(p) && p.week.runs >= 3 && p.week.found === 0) return ['bg', tr('Ничего не находит'), tr('За 7 дней не найдено ни одного объявления: возможно, сайт поменял разметку')];
  return ['dk', tr('Работает'), tr('Последний запуск {0}', { '0': ago(r.started_at) })];
}

const Logo = ({ site }: { site: string }) => (
  <span style={{ width: 38, height: 38, borderRadius: 11, background: 'var(--ink)', color: 'var(--on-ink)', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 12, flex: 'none' }}>{SITE_LOGO[site] ?? site.slice(0, 2).toUpperCase()}</span>
);

function RowActions({ p, reload }: { p: Parser; reload: () => void }) {
  const { me } = useApp();
  const a = useParserActions(reload);
  if (!hasRole(me, ['ANALYST'])) return null;
  const running = p.last_run?.status === 'running';
  return (
    <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }} onClick={e => e.stopPropagation()}>
      {running
        ? <button className="ic sm" disabled={a.busy || !!p.stop_requested_at} onClick={() => a.stop(p)} title={tr('Остановить')} aria-label={tr('Остановить {title}', { title: p.title })}><Icon n="x" s={15} /></button>
        : <button className="ic sm" disabled={a.busy || !!p.run_requested_at} onClick={() => a.start(p)} title={p.run_requested_at ? tr('В очереди') : tr('Запустить сейчас')} aria-label={tr('Запустить {title}', { title: p.title })}><Icon n="play" s={15} /></button>}
      <button className="ic sm" disabled={a.busy} onClick={() => a.toggle(p)} title={p.status === 'active' ? tr('Пауза') : tr('Включить')} aria-label={`${p.status === 'active' ? tr('Пауза') : tr('Включить')} ${p.title}`}><Icon n={p.status === 'active' ? 'pause' : 'refresh'} s={15} /></button>
    </div>
  );
}

/** All sites on one screen: state, last and next run, what the last day gave. */
function HealthTable({ items, reload }: { items: Parser[]; reload: () => void }) {
  const COLS = '2.2fr 1.1fr 1.3fr .8fr 1fr .7fr 1.1fr 84px';
  return (
    <div className="card p0 tbl">
      <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Сайт')}</span><span>{tr('Состояние')}</span><span>{tr('Последний запуск')}</span><span title={tr('новые карточки за сутки')}>{tr('Новые')}</span><span title={tr('дубли / отклонено отбором за сутки')}>{tr('Дубли / откл.')}</span><span>{tr('Ошибки')}</span><span>{tr('Следующий')}</span><span /></div>
      {items.map(p => {
        const [tone, label, hint] = health(p);
        const r = p.last_run;
        return (
          <div key={p.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/parsers/' + p.id)}>
            <div className="row" style={{ gap: 10, minWidth: 0 }}>
              <Logo site={p.site} />
              <div style={{ minWidth: 0 }}><b className="sm">{p.title}</b><div className="xs f3 ellipsis">{p.config.label ?? p.base_url}</div></div>
            </div>
            <span title={hint}><Pill kind={tone} dot={tone === 'tn' || tone === 'dk'}>{label}</Pill></span>
            <span className="sm">{r ? <>{ago(r.started_at)}<div className="xs f3">{r.status === 'running' ? tr('стр. {pages}, найдено {found}', { pages: r.pages, found: r.found }) : tr('найдено {0} · {1}', { '0': num(r.found), '1': took(r) })}</div></> : '—'}</span>
            {isRecheck(p)
              ? <b title={tr('снято с источника за сутки')}>−{num(p.day.removed ?? 0)}</b>
              : <b>{num(fresh(p.day))}{p.day.queued ? <span className="xs f3"> / {num(p.day.queued)}</span> : null}</b>}
            <span className="sm">{isComplexes(p) || isRecheck(p) ? '—' : `${num(p.day.duplicates)} / ${num(p.day.rejected)}`}</span>
            <span className="sm" style={p.day.failed ? { color: 'var(--bad)', fontWeight: 700 } : undefined}>{num(p.day.failed)}</span>
            <span className="xs f3">{p.status === 'paused' ? tr('на паузе') : p.run_requested_at ? tr('в очереди') : isRecheck(p) ? nightly(p) : p.next_run_at && new Date(p.next_run_at) > new Date() ? dt(p.next_run_at) : tr('сейчас')}{!isRecheck(p) && <div>{every(p.interval_minutes)}</div>}</span>
            <RowActions p={p} reload={reload} />
          </div>
        );
      })}
    </div>
  );
}

function RunProgress({ r }: { r: Run }) {
  return (
    <div className="note sm" style={{ alignItems: 'center' }}>
      <Icon n="refresh" s={16} />
      <span>{tr('Идёт {0}: страниц {pages}, запросов {requests}, найдено {found} · {4} · обновлено {5} · пропущено {skipped} · ошибок {failed}', { '0': took(r), pages: r.pages, requests: r.requests, found: r.found, '4': r.queued ? tr('на отбор {queued}', { queued: r.queued }) : tr('новых {created}', { created: r.created }), '5': r.updated + r.reposts, skipped: r.skipped, failed: r.failed })}</span>
    </div>
  );
}

function Settings({ p, onClose, onDone }: { p: Parser; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ interval: String(p.interval_minutes), pages: String(p.max_pages), delay: String(p.delay_ms / 1000) });
  const { busy, run } = useAction();
  const interval = Number(f.interval), pages = Number(f.pages), delay = Number(f.delay);
  const valid = Number.isInteger(interval) && interval >= 10 && interval <= 1440 && Number.isInteger(pages) && pages >= 1 && pages <= 20 && delay >= 1 && delay <= 30;
  return (
    <Dialog title={tr('Расписание · {title}', { title: p.title })} onClose={onClose}>
      <div className="g3">
        <label className="fl">{tr('Интервал, мин')}<input className="inp" inputMode="numeric" value={f.interval} onChange={e => setF({ ...f, interval: e.target.value })} /></label>
        <label className="fl">{tr('Страниц за запуск')}<input className="inp" inputMode="numeric" value={f.pages} onChange={e => setF({ ...f, pages: e.target.value })} /></label>
        <label className="fl">{tr('Пауза между запросами, с')}<input className="inp" inputMode="decimal" value={f.delay} onChange={e => setF({ ...f, delay: e.target.value })} /></label>
      </div>
      <div className="note"><Icon n="info" s={16} />{tr('Интервал 10–1440 мин, страниц 1–20, пауза 1–30 с. Не ставьте паузу меньше 2 с: сайт может закрыть доступ серверу.')}</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !valid} onClick={() => run(() => patch('/v1/admin/parsers/' + p.id, { interval_minutes: interval, max_pages: pages, delay_ms: Math.round(delay * 1000) }), tr('Расписание сохранено')).then(ok => ok && onDone())}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

function RunsTable({ runs, withSite }: { runs: Run[]; withSite?: boolean }) {
  const COLS = (withSite ? '1fr ' : '') + '1.2fr .8fr .55fr .55fr .55fr .6fr .55fr .55fr .7fr 1fr';
  if (!runs.length) return <div className="card"><Empty icon="layers" title={tr('Запусков ещё не было')} text={tr('Нажмите «Запустить сейчас» или дождитесь расписания.')} /></div>;
  return (
    <div className="card p0 tbl">
      <div className="th" style={{ gridTemplateColumns: COLS }}>{withSite && <span>{tr('Сайт')}</span>}<span>{tr('Начало')}</span><span>{tr('Запуск')}</span><span>{tr('Стр.')}</span><span>{tr('Найдено')}</span><span title={tr('новые карточки / отправлено на отбор')}>{tr('Новые')}</span><span>{tr('Обновл.')}</span><span title={tr('пропущено + дубли + отклонено отбором')}>{tr('Пропуск')}</span><span>{tr('Ошибки')}</span><span>{tr('Длилось')}</span><span>{tr('Статус')}</span></div>
      {runs.map(r => (
        <div key={r.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/parsers/runs/' + r.id)} title={r.error_sample ?? undefined}>
          {withSite && <b className="sm">{r.title ?? r.site}</b>}
          <span className="sm">{dt(r.started_at)}</span>
          <span className="xs f3 ellipsis">{r.trigger === 'manual' ? tr('вручную{0}', { '0': r.started_by ? ' · ' + r.started_by : '' }) : tr('расписание')}</span>
          <span>{r.pages}</span><span>{num(r.found)}</span>{r.removed ? <b title={tr('снято с источника')}>−{num(r.removed)}</b> : <b title={selLine(r) ?? undefined}>{num(fresh(r))}{r.queued ? <span className="xs f3"> / {r.queued}</span> : null}</b>}<span>{num(r.updated + r.reposts)}</span><span>{num(r.skipped + (r.duplicates ?? 0) + (r.rejected ?? 0))}</span>
          <span style={r.failed ? { color: 'var(--bad)', fontWeight: 700 } : undefined}>{num(r.failed)}</span>
          <span className="sm f3">{took(r)}</span>
          <span><RunPill s={r.status} /></span>
        </div>
      ))}
    </div>
  );
}

// ---- pages -----------------------------------------------------------------------------------------

type Tab = 'sites' | 'selection' | 'dups';
const Tabs = ({ tab }: { tab: Tab }) => (
  <Seg value={tab} onChange={v => setQuery({ tab: v === 'sites' ? undefined : v, parser_id: undefined, status: undefined, cstatus: undefined, source: undefined })}
    options={[['sites', tr('Сайты')], ['selection', tr('Отбор')], ['dups', tr('Дубли')]]} />
);

export function Parsers() {
  const { query } = useLocation();
  const tab = query.get('tab');
  return tab === 'selection' ? <Selection /> : tab === 'dups' ? <Dups /> : <Sites />;
}

function Sites() {
  const { query } = useLocation();
  const f = { parser_id: query.get('parser_id') ?? '', status: query.get('status') ?? '' };
  const load = useLoad(() => api<{ items: Parser[]; daily: { day: string; site: string; created: number; updated: number; skipped: number; failed: number }[] }>('/v1/admin/parsers'), []);
  const [cursor, setCursor] = useState<string | null>(null);
  const runs = useLoad(() => api<Page<Run>>('/v1/admin/parsers/runs' + qs({ ...f, cursor })), [query.toString(), cursor]);
  const live = !!load.data?.items.some(p => p.last_run?.status === 'running' || p.run_requested_at);
  useLive(load, live);
  useLive(runs, live);
  const reload = () => { load.reload(); runs.reload(); };
  return (
    <>
      <PageHead title={tr('Парсеры')} sub={tr('Сбор объявлений с сайтов: что, откуда и когда собрано, с какими ошибками')}>
        <Tabs tab="sites" />
        <button className="btn" onClick={reload}><Icon n="refresh" s={15} />{tr('Обновить')}</button>
      </PageHead>
      <Loaded load={load}>
        {({ items, daily }) => {
          const sum = (k: keyof Counts) => items.filter(p => !isRecheck(p)).reduce((a, p) => a + (p.day[k] ?? 0), 0);
          const removedDay = items.filter(isRecheck).reduce((a, p) => a + (p.day.removed ?? 0), 0);
          const problems = items.filter(p => health(p)[0] === 'out' || health(p)[0] === 'bg').length;
          const chart = Object.values(daily.reduce<Record<string, Record<string, number | string>>>((acc, d) => {
            const row = acc[d.day] ?? (acc[d.day] = { day: short(d.day) });
            row[d.site] = d.created;
            return acc;
          }, {}));
          return (
            <>
              <div className="g4">
                <Kpi dark icon="globe" label={tr('Сайтов работает')} value={tr('{length} из {length1}', { length: items.filter(p => health(p)[0] === 'dk' || health(p)[0] === 'tn').length, length1: items.length })} note={problems ? tr('требуют внимания: {problems}', { problems }) : live ? tr('сейчас идёт сбор') : tr('проблем нет')} />
                <Kpi icon="home" label={tr('Новых карточек за сутки')} value={num(sum('created') + sum('published'))} note={tr('найдено: {0} · дублей не сохранено: {1} · снято с источника: {2}', { '0': num(sum('found')), '1': num(sum('duplicates')), '2': num(removedDay) })} />
                <Kpi icon="refresh" label={tr('Обновлено за сутки')} value={num(sum('updated') + sum('reposts'))} note={tr('цена и «ещё на сайте»')} />
                <Kpi icon="alert" label={tr('Ошибок за сутки')} value={num(sum('failed'))} note={tr('упавших запусков: {0}', { '0': sum('failed_runs') })} />
              </div>
              <HealthTable items={items} reload={reload} />
              <div className="card">
                <CardHead title={tr('Новые карточки по дням')} sub={tr('за 14 дней, по сайтам')} />
                <Bars data={chart} x="day" stacked series={items.map((p, i) => ({ key: p.site, name: p.title, color: SITE_COLOR[i % SITE_COLOR.length] }))} />
              </div>
              <div className="row between wrap">
                <b style={{ fontSize: 17 }}>{tr('Журнал запусков')}</b>
                <div className="row wrap" style={{ gap: 8 }}>
                  <select className="inp s" style={{ width: 150 }} value={f.parser_id} onChange={e => { setCursor(null); setQuery({ parser_id: e.target.value || undefined }); }} aria-label={tr('Сайт')}>
                    <option value="">{tr('Все сайты')}</option>{items.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                  <select className="inp s" style={{ width: 150 }} value={f.status} onChange={e => { setCursor(null); setQuery({ status: e.target.value || undefined }); }} aria-label={tr('Статус')}>
                    <option value="">{tr('Все статусы')}</option>{Object.entries(RUN_STATUS).map(([k, v]) => <option key={k} value={k}>{v[1]}</option>)}
                  </select>
                </div>
              </div>
            </>
          );
        }}
      </Loaded>
      <Loaded load={runs}>
        {data => (
          <>
            <RunsTable runs={data.items} withSite />
            <div className="card p0"><Pager data={data} onCursor={setCursor} /></div>
          </>
        )}
      </Loaded>
    </>
  );
}

export function ParserCard({ id }: { id: string }) {
  const load = useLoad(() => api<Parser & { daily: { day: string; found: number; created: number; updated: number; skipped: number; failed: number }[]; reasons: { reason: string; n: number }[] }>('/v1/admin/parsers/' + id), [id]);
  const runs = useLoad(() => api<Page<Run>>('/v1/admin/parsers/runs' + qs({ parser_id: id, limit: 30 })), [id]);
  const [settings, setSettings] = useState(false);
  const live = load.data?.last_run?.status === 'running' || !!load.data?.run_requested_at;
  useLive(load, live);
  useLive(runs, live);
  const reload = () => { load.reload(); runs.reload(); };
  return (
    <Loaded load={load}>
      {p => (
        <>
          <PageHead title={p.title} sub={p.config.label ?? p.base_url}>
            <span title={health(p)[2]}><Pill kind={health(p)[0]} dot>{health(p)[1]}</Pill></span>
            <Buttons p={p} reload={reload} onSettings={() => setSettings(true)} />
          </PageHead>
          {p.last_run?.status === 'running' && <RunProgress r={p.last_run} />}
          {isRecheck(p) ? <div className="g4">
            <Kpi dark icon="ban" label={tr('Снято за 7 дней')} value={num(p.week.removed ?? 0)} note={tr('за сутки: {0} · удалены на сайте или в канале', { '0': num(p.day.removed ?? 0) })} />
            <Kpi icon="check" label={tr('На месте')} value={num(p.week.updated)} note={tr('за 7 дней')} />
            <Kpi icon="filter" label={tr('Не проверить')} value={num(p.week.skipped)} note={tr('сайт закрыт для сервера или robots.txt')} />
            <Kpi icon="alert" label={tr('Ошибок')} value={num(p.week.failed)} note={tr('запусков: {runs}, упало: {failed_runs}', { runs: p.week.runs, failed_runs: p.week.failed_runs })} />
          </div> : <div className="g4">
            <Kpi dark icon="home" label={isComplexes(p) ? tr('ЖК добавлено за 7 дней') : tr('Новых за 7 дней')} value={num(fresh(p.week))} note={tr('за сутки: {0}{1}', { '0': num(fresh(p.day)), '1': p.week.queued ? tr(' · дублей {0}, отклонено {1}', { '0': num(p.week.duplicates), '1': num(p.week.rejected) }) : "" })} />
            <Kpi icon="refresh" label={tr('Обновлено')} value={num(p.week.updated + p.week.reposts)} note={tr('за 7 дней')} />
            <Kpi icon="filter" label={tr('Пропущено')} value={num(p.week.skipped)} note={tr('не подходит под фильтр')} />
            <Kpi icon="alert" label={tr('Ошибок')} value={num(p.week.failed)} note={tr('запусков: {runs}, упало: {failed_runs}', { runs: p.week.runs, failed_runs: p.week.failed_runs })} />
          </div>}
          <div className="g31">
            <div className="card">
              <CardHead title={tr('По дням')} sub={tr('найдено, новые, обновлённые и ошибки')} />
              <Bars data={p.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'created', name: tr('Новые') }, { key: 'updated', name: tr('Обновлены'), color: '#C9BBA5' }, { key: 'failed', name: tr('Ошибки'), color: '#9A3B1E' }]} />
            </div>
            <div className="card">
              <CardHead title={tr('Настройки')} />
              <div className="kv2">
                <span>{tr('Сайт')}</span><b><a className="link" href={p.base_url} target="_blank" rel="noreferrer noopener">{new URL(p.base_url).host.replace(/^www\./, '')}</a></b>
                <span>{tr('Расписание')}</span><b>{every(p.interval_minutes)}</b>
                <span>{tr('Страниц')}</span><b>{tr('до {max_pages}', { max_pages: p.max_pages })}</b>
                <span>{tr('Пауза')}</span><b>{tr('{0} с между запросами', { '0': p.delay_ms / 1000 })}</b>
                <span>{tr('Следующий')}</span><b>{p.status === 'paused' ? tr('на паузе') : dt(p.next_run_at)}</b>
                <span>{tr('Видели до')}</span><b>{dt(p.state.newest)}</b>
                {p.state.uzs_per_usd && <><span>{tr('Курс сайта')}</span><b>{tr('{0} сум за $', { '0': num(Math.round(p.state.uzs_per_usd)) })}</b></>}
              </div>
              {p.reasons.length > 0 && (
                <>
                  <div className="sb6 sm" style={{ marginTop: 14 }}>{tr('Почему пропускаем (7 дней)')}</div>
                  <div className="col" style={{ gap: 6, marginTop: 6 }}>{p.reasons.map(r => <div key={r.reason} className="row sm"><span className="grow ellipsis">{r.reason}</span><b>{num(r.n)}</b></div>)}</div>
                </>
              )}
            </div>
          </div>
          <Loaded load={runs}>{data => <RunsTable runs={data.items} />}</Loaded>
          {settings && <Settings p={p} onClose={() => setSettings(false)} onDone={() => { setSettings(false); reload(); }} />}
        </>
      )}
    </Loaded>
  );
}

export function ParserRun({ id }: { id: string }) {
  const [outcome, setOutcome] = useState<string>('');
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Run & { items: Page<Item>; counts: Record<string, number>; reasons: { reason: string; n: number }[] }>(`/v1/admin/parsers/runs/${id}` + qs({ outcome, cursor })), [id, outcome, cursor]);
  useLive(load, load.data?.status === 'running');
  const COLS = '.9fr 2.4fr .7fr .7fr .9fr 1.6fr .8fr';
  return (
    <Loaded load={load}>
      {r => {
        const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
        return (
          <>
            <PageHead title={tr('Запуск #{id} · {1}', { id: r.id, '1': r.title ?? r.site })} sub={tr('{0} · {1} · длился {2}', { '0': dt(r.started_at), '1': r.trigger === 'manual' ? tr('вручную') + (r.started_by ? ' · ' + r.started_by : '') : tr('по расписанию'), '2': took(r) })}>
              <RunPill s={r.status} />
              <Link to={'/parsers/' + r.parser_id} className="btn"><Icon n="left" s={15} />{tr('К парсеру')}</Link>
            </PageHead>
            <div className="g5">
              <Kpi dark icon="search" label={tr('Найдено')} value={num(r.found)} note={tr('страниц {pages}, запросов {requests}', { pages: r.pages, requests: r.requests })} />
              <Kpi icon="home" label={tr('Новые карточки')} value={num(fresh(r))} note={selLine(r) ?? undefined} />
              <Kpi icon="refresh" label={tr('Обновлено')} value={num(r.updated + r.reposts)} note={tr('из них повторов: {reposts}', { reposts: r.reposts })} />
              <Kpi icon="filter" label={tr('Пропущено')} value={num(r.skipped)} />
              <Kpi icon="alert" label={tr('Ошибки')} value={num(r.failed)} />
            </div>
            {r.errors.length > 0 && (
              <div className="card">
                <CardHead title={tr('Ошибки')} sub={tr('{length} шт. · запуск не прерывается из-за одного объявления', { length: r.errors.length })} />
                <div className="col" style={{ gap: 6 }}>{r.errors.map((e, i) => <div key={i} className="mono xs" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{e}</div>)}</div>
              </div>
            )}
            {r.reasons.length > 0 && (
              <div className="card row wrap" style={{ gap: 8 }}>
                <span className="sm sb6">{tr('Причины:')}</span>{r.reasons.map(x => <span key={x.reason} className="chip">{x.reason} · {x.n}</span>)}
              </div>
            )}
            <div className="row between wrap">
              <b style={{ fontSize: 17 }}>{tr('Объявления')}</b>
              <Seg value={outcome} onChange={v => { setCursor(null); setOutcome(v); }} options={[['', tr('Все'), total], ...Object.entries(OUTCOME).map(([k, v]) => [k, v[1], r.counts[k] ?? 0] as [string, string, number])]} />
            </div>
            {r.items.items.length === 0 ? <div className="card"><Empty icon="inbox" title={tr('Пусто')} text={r.status === 'running' ? tr('Объявления появятся по ходу запуска.') : tr('В этом запуске таких объявлений нет.')} /></div> : (
              <div className="card p0 tbl">
                <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('ID на сайте')}</span><span>{tr('Заголовок')}</span><span>{tr('Комнат')}</span><span>{tr('Цена')}</span><span>{tr('Итог')}</span><span>{tr('Причина / карточка')}</span><span>{tr('Оригинал')}</span></div>
                {r.items.items.map(x => (
                  <div key={x.id} className="tr" style={{ gridTemplateColumns: COLS }}>
                    <span className="mono xs">{x.external_id}</span>
                    <span className="sm ellipsis" title={x.title ?? undefined}>{x.title ?? '—'}</span>
                    <span className="sm">{x.rooms === null ? '—' : roomsTitle(x.rooms)}</span>
                    <span className="sm">{usd(x.price_usd)}</span>
                    <span><Pill kind={OUTCOME[x.outcome]?.[0] ?? 'mu'}>{OUTCOME[x.outcome]?.[1] ?? x.outcome}</Pill></span>
                    <span className="xs ellipsis" title={x.reason ?? undefined}>{x.listing_id ? <Link to={'/listings/' + x.listing_id} className="link">{tr('карточка #{listing_id}', { listing_id: x.listing_id })}</Link>
                      : x.outcome === 'queued' ? <Link to={`/parsers?tab=selection&source=${r.site ?? ''}`} className="link">{tr('итог — во вкладке «Отбор»')}</Link>
                      : <span className="f3">{x.reason ?? '—'}</span>}</span>
                    <span className="xs">{x.url ? <a className="link" href={x.url} target="_blank" rel="noreferrer noopener">{tr('открыть')} <Icon n="link" s={12} /></a> : '—'}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="card p0"><Pager data={r.items} onCursor={setCursor} /></div>
          </>
        );
      }}
    </Loaded>
  );
}

// ---- отбор лучших ----------------------------------------------------------------------------------

type SelSettings = { enabled: boolean; min_score: number; max_over_pct: number; max_under_pct: number; min_photos: number };
type Cand = {
  id: number; source: string; message_id: number; url: string | null; status: 'pending' | 'published' | 'duplicate' | 'rejected' | 'suspect'; score: number | null;
  delta_pct: number | null; market_usd: number | null; reason: string | null; price_usd: number | null; rooms: number | null; district_name: string | null;
  area: number | null; floor: number | null; floors: number | null; photos: number; views: number | null; owner_kind: string | null; dup_count: number; dup_sources: string[];
  dup_of: number | null; dup_score: number | null; dup_reasons: string[]; listing_id: number | null; posted_at: string | null; decided_at: string | null; created_at: string; photo: string | null; snippet: string | null;
};
type SelData = {
  settings: SelSettings; counts: { source: string; status: string; n: number }[];
  compare: { source: string; rooms: number; median: number; n: number; avg_views: number | null }[];
  best: Cand[]; reasons: { reason: string; n: number }[];
};

const CAND: Record<Cand['status'], ['dk' | 'bg' | 'out' | 'mu' | 'tn', string]> = {
  published: ['dk', tr('В каталоге')], pending: ['tn', tr('Ждёт отбора')], rejected: ['out', tr('Отклонено')], duplicate: ['mu', tr('Дубль')], suspect: ['bg', tr('Похоже на дубль')],
};

function Selection() {
  const { query } = useLocation();
  const { me } = useApp();
  const mod = hasRole(me, ['ANALYST', 'MODERATOR']);
  const f = { status: query.get('cstatus') ?? '', source: query.get('source') ?? '' };
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<SelData>('/v1/admin/selection'), []);
  const list = useLoad(() => api<Page<Cand>>('/v1/admin/selection/candidates' + qs({ status: f.status, source: f.source, cursor })), [query.toString(), cursor]);
  const { busy, run } = useAction();
  const { toast } = useApp();
  const reload = () => { load.reload(); list.reload(); };
  const pass = (recheck: boolean) => run(async () => {
    const r = await post<{ published: number; duplicates: number; rejected: number; suspects?: number }>('/v1/admin/selection/run', { recheck });
    toast(tr('Отбор: опубликовано {published}, дублей {duplicates}, на проверку {2}, отклонено {rejected}', { published: r.published, duplicates: r.duplicates, '2': r.suspects ?? 0, rejected: r.rejected }));
    reload();
  });
  const publish = (c: Cand) => run(() => post(`/v1/admin/selection/candidates/${c.id}/publish`), tr('Опубликовано в каталог')).then(ok => ok && reload());

  return (
    <>
      <PageHead title={tr('Парсеры')} sub={tr('Отбор лучших: объявления со всех сайтов сравниваются по цене и качеству, в базу попадают только лучшие, дубли не сохраняются')}>
        <Tabs tab="selection" />
        <button className="btn" disabled={busy} onClick={() => void pass(false)}><Icon n="play" s={15} />{tr('Провести отбор')}</button>
      </PageHead>
      <Loaded load={load}>
        {d => {
          const by = (st: string) => d.counts.filter(c => c.status === st).reduce((a, c) => a + c.n, 0);
          const sources = [...new Set(d.compare.map(c => c.source))];
          const rooms = [...new Set(d.compare.map(c => c.rooms))].sort((a, b) => a - b);
          const cell = (s: string, r: number) => d.compare.find(c => c.source === s && c.rooms === r);
          return (
            <>
              <div className="g4">
                <Kpi dark icon="check" label={tr('В каталог за 30 дней')} value={num(by('published'))} note={tr('лучшие объявления')} />
                <Kpi icon="copy" label={tr('Дубли (не сохранены)')} value={num(by('duplicate'))} note={by('suspect') ? <Link to="/parsers?tab=dups" className="link">{tr('ещё {0} ждут проверки', { '0': num(by('suspect')) })}</Link> : tr('та же квартира на другом сайте')} />
                <Kpi icon="ban" label={tr('Отклонено')} value={num(by('rejected'))} note={tr('дорого, подозрительно дёшево, без фото, низкий балл')} />
                <Kpi icon="clock" label={tr('Ждут отбора')} value={num(by('pending'))} note={d.settings.enabled ? tr('отбор после каждого запуска') : tr('отбор выключен')} />
              </div>
              <div className="g21">
                <div className="card">
                  <CardHead title={tr('Цены по сайтам')} sub={tr('медиана аренды за 30 дней, $ в месяц · в скобках — сколько объявлений')} />
                  {rooms.length === 0 ? <Empty icon="chart" title={tr('Пока нет данных')} text={tr('Появятся после первых запусков.')} /> : (
                    <div className="tbl">
                      <div className="th" style={{ gridTemplateColumns: `1fr repeat(${sources.length}, 1fr)` }}><span>{tr('Комнат')}</span>{sources.map(s => <span key={s}>{siteName(s)}</span>)}</div>
                      {rooms.map(r => {
                        const vals = sources.map(s => cell(s, r)?.median ?? null).filter((v): v is number => v !== null);
                        const min = vals.length > 1 ? Math.min(...vals) : null;
                        return (
                          <div key={r} className="tr" style={{ gridTemplateColumns: `1fr repeat(${sources.length}, 1fr)` }}>
                            <b className="sm">{r >= 5 ? '5+' : roomsTitle(r)}</b>
                            {sources.map(s => {
                              const c = cell(s, r);
                              return <span key={s} className="sm">{c ? <><b style={c.median === min ? { textDecoration: 'underline' } : undefined}>{usd(c.median)}</b> <span className="xs f3">({c.n}{c.avg_views !== null ? tr(' · {avg_views} просм.', { avg_views: c.avg_views }) : ''})</span></> : '—'}</span>;
                            })}
                          </div>
                        );
                      })}
                      <div className="xs f3" style={{ padding: '10px 2px 0' }}>{tr('Подчёркнута самая низкая цена. Просмотры отдают Johny, Uybor и Realt24.')}</div>
                    </div>
                  )}
                </div>
                <SelectionSettings s={d.settings} onSaved={reload} onRecheck={() => void pass(true)} busy={busy} />
              </div>
              {d.reasons.length > 0 && (
                <div className="card row wrap" style={{ gap: 8 }}>
                  <span className="sm sb6">{tr('Почему отклонены:')}</span>{d.reasons.map(x => <span key={x.reason} className="chip">{x.reason} · {x.n}</span>)}
                </div>
              )}
              {d.best.length > 0 && (
                <div className="card">
                  <CardHead title={tr('Лучшие за неделю')} sub={tr('по баллу отбора')} />
                  <div className="g4" style={{ gap: 12 }}>
                    {d.best.slice(0, 8).map(c => (
                      <Link key={c.id} to={c.listing_id ? '/listings/' + c.listing_id : '/parsers?tab=selection'} className="link"><div className="col" style={{ gap: 6 }}>
                        {c.photo ? <img src={img(c.photo)} alt="" style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 12, background: 'var(--b1)' }} /> : <span style={{ aspectRatio: '4/3', borderRadius: 12, background: 'var(--b1)' }} />}
                        <div className="row between"><b>{usd(c.price_usd)}</b><Pill kind="dk">{c.score}</Pill></div>
                        <span className="xs f3 ellipsis">{c.rooms !== null ? roomsTitle(c.rooms) : '—'}{c.area ? tr(', {area} м²', { area: c.area }) : ''} · {c.district_name ?? tr('район?')}</span>
                        <span className="xs f3">{siteName(c.source)}{c.delta_pct !== null ? tr(' · {0}{delta_pct}% к рынку', { '0': c.delta_pct > 0 ? '+' : '', delta_pct: c.delta_pct }) : ''}{c.dup_count ? tr(' · ещё на {0}', { '0': c.dup_sources.map(s => siteName(s)).join(', ') }) : ''}</span>
                      </div></Link>
                    ))}
                  </div>
                </div>
              )}
            </>
          );
        }}
      </Loaded>
      <div className="row between wrap">
        <b style={{ fontSize: 17 }}>{tr('Все объявления отбора')}</b>
        <div className="row wrap" style={{ gap: 8 }}>
          <Seg value={f.status} onChange={v => { setCursor(null); setQuery({ cstatus: v || undefined }); }}
            options={[['', tr('Все')], ['published', tr('В каталоге')], ['rejected', tr('Отклонено')], ['duplicate', tr('Дубли')], ['suspect', tr('Похожие')], ['pending', tr('Ждут')]]} />
          <select className="inp s" style={{ width: 150 }} value={f.source} onChange={e => { setCursor(null); setQuery({ source: e.target.value || undefined }); }} aria-label={tr('Сайт')}>
            <option value="">{tr('Все сайты')}</option>{LISTING_SITES.map(k => <option key={k} value={k}>{siteName(k)}</option>)}
          </select>
        </div>
      </div>
      <Loaded load={list}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="inbox" title={tr('Пусто')} text={tr('Объявления появятся после запуска парсеров.')} /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: CAND_COLS }}><span>{tr('Фото')}</span><span>{tr('Объявление')}</span><span>{tr('Сайт')}</span><span>{tr('Цена')}</span><span>{tr('К рынку')}</span><span>{tr('Балл')}</span><span>{tr('Итог')}</span><span>{tr('Причина / карточка')}</span><span /></div>
            {data.items.map(c => (
              <div key={c.id} className="tr" style={{ gridTemplateColumns: CAND_COLS }}>
                {c.photo ? <img className="thumbimg" src={img(c.photo)} alt="" /> : <span className="thumbimg" />}
                <div style={{ minWidth: 0 }}>
                  <b className="sm">{c.rooms !== null ? roomsTitle(c.rooms) : '—'}{c.area ? tr(', {area} м²', { area: c.area }) : ''}{c.floor !== null ? tr(', {floor} эт.', { floor: c.floor }) : ''}</b>
                  <div className="xs f3 ellipsis">{tr('{0} · фото {photos}{2}{3}', { '0': c.district_name ?? tr('район не определён'), photos: c.photos, '2': c.views !== null ? tr(' · {views} просм.', { views: c.views }) : '', '3': c.owner_kind === 'owner' ? tr(' · собственник') : c.owner_kind === 'realtor' ? tr(' · риелтор') : '' })}</div>
                </div>
                <span className="sm">{c.url ? <a className="link" href={c.url} target="_blank" rel="noreferrer noopener">{siteName(c.source)} <Icon n="link" s={12} /></a> : siteName(c.source)}</span>
                <b className="sm">{usd(c.price_usd)}</b>
                <span className="sm">{c.delta_pct === null ? '—' : `${c.delta_pct > 0 ? '+' : ''}${c.delta_pct}%`}{c.market_usd ? <span className="xs f3"> · {usd(c.market_usd)}</span> : null}</span>
                <span>{c.score === null ? '—' : <Pill kind={c.score >= 70 ? 'dk' : c.score >= 45 ? 'bg' : 'mu'}>{c.score}</Pill>}</span>
                <span><Pill kind={CAND[c.status][0]}>{CAND[c.status][1]}</Pill></span>
                <span className="xs ellipsis" title={c.reason ?? undefined}>
                  {c.status === 'published' && c.listing_id ? <Link to={'/listings/' + c.listing_id} className="link">{tr('карточка #{listing_id}{1}', { listing_id: c.listing_id, '1': c.dup_count ? tr(' · дублей {dup_count}', { dup_count: c.dup_count }) : '' })}</Link>
                    : c.status === 'duplicate' && c.listing_id ? <Link to={'/listings/' + c.listing_id} className="link">{c.reason}</Link>
                    : c.status === 'suspect' ? <Link to="/parsers?tab=dups" className="link">{tr('проверить в «Дубли»')}</Link>
                    : <span className="f3">{c.reason ?? '—'}</span>}
                </span>
                <span>{mod && c.status === 'rejected' && <button className="btn s" disabled={busy} onClick={() => void publish(c)} title={tr('Всё равно опубликовать')}>{tr('В каталог')}</button>}</span>
              </div>
            ))}
            <Pager data={data} onCursor={setCursor} />
          </div>
        )}
      </Loaded>
    </>
  );
}
const CAND_COLS = '64px 1.7fr 1fr .7fr .9fr .6fr .9fr 1.5fr .8fr';

function SelectionSettings({ s, onSaved, onRecheck, busy }: { s: SelSettings; onSaved: () => void; onRecheck: () => void; busy: boolean }) {
  const [f, setF] = useState({ ...s });
  const { busy: saving, run } = useAction();
  const n = (k: keyof SelSettings) => (e: { target: { value: string } }) => setF({ ...f, [k]: Number(e.target.value.replace(/\D/g, '')) || 0 });
  const changed = JSON.stringify(f) !== JSON.stringify(s);
  return (
    <div className="card col" style={{ gap: 12 }}>
      <CardHead title={tr('Правила отбора')} sub={tr('балл 0–100: цена к рынку 40, полнота 40, просмотры 10, свежесть 5, собственник 5')} />
      <Toggle on={f.enabled} onChange={v => setF({ ...f, enabled: v })} label={tr('Пускать в базу только лучшие')} />
      <div className="g2">
        <label className="fl">{tr('Минимальный балл')}<input className="inp" inputMode="numeric" value={f.min_score} onChange={n('min_score')} /></label>
        <label className="fl">{tr('Минимум фото')}<input className="inp" inputMode="numeric" value={f.min_photos} onChange={n('min_photos')} /></label>
        <label className="fl">{tr('Дороже рынка не более, %')}<input className="inp" inputMode="numeric" value={f.max_over_pct} onChange={n('max_over_pct')} /></label>
        <label className="fl">{tr('Дешевле рынка не более, %')}<input className="inp" inputMode="numeric" value={f.max_under_pct} onChange={n('max_under_pct')} /></label>
      </div>
      <div className="xs f3">{tr('Когда отбор выключен, объявления с сайтов идут в базу сразу, как раньше. Дубли между сайтами ищутся только при включённом отборе (вкладка «Дубли»).')}</div>
      <div className="row" style={{ justifyContent: 'flex-end', gap: 8 }}>
        <button className="btn" disabled={busy} onClick={onRecheck} title={tr('Пересмотреть отклонённые по текущим правилам')}>{tr('Пересмотреть отклонённые')}</button>
        <button className="btn bp" disabled={saving || !changed} onClick={() => void run(() => patch('/v1/admin/selection/settings', f), tr('Правила сохранены')).then(ok => ok && onSaved())}>{tr('Сохранить')}</button>
      </div>
    </div>
  );
}

// ---- дубли -----------------------------------------------------------------------------------------

type Side = {
  kind: 'candidate' | 'listing'; id?: number; source?: string; sources?: string[] | null; url?: string | null; listing_id?: number | null; status?: string;
  price_usd?: number | null; rooms?: number | null; area?: number | null; floor?: number | null; floors?: number | null; district_name?: string | null;
  photo?: string | null; snippet?: string | null; posted_at?: string | null;
};
type Suspect = Cand & { match: Side };
type Thresholds = { duplicate: number; suspect: number; max_area_diff: number; max_km: number };

/** One flat of a compared pair; values that differ from the other side are marked. */
function FlatSide({ x, other, title }: { x: Side; other: Side; title: string }) {
  const rows: [string, string, unknown, unknown][] = [
    [tr('Цена'), usd(x.price_usd), x.price_usd, other.price_usd],
    [tr('Комнат'), x.rooms === null || x.rooms === undefined ? '—' : roomsTitle(x.rooms), x.rooms, other.rooms],
    [tr('Площадь'), x.area ? tr('{area} м²', { area: x.area }) : '—', x.area, other.area],
    [tr('Этаж'), x.floor !== null && x.floor !== undefined ? `${x.floor}${x.floors ? tr(' из ') + x.floors : ''}` : '—', `${x.floor}/${x.floors}`, `${other.floor}/${other.floors}`],
    [tr('Район'), x.district_name ?? '—', x.district_name, other.district_name],
  ];
  const where = x.kind === 'listing' ? (x.sources ?? []).map(siteName).join(', ') || tr('каталог') : siteName(x.source ?? '');
  return (
    <div className="col" style={{ gap: 8, minWidth: 0 }}>
      <div className="row between"><span className="xs f3 sb6">{title}</span><span className="xs f3">{x.posted_at ? ago(x.posted_at) : ''}</span></div>
      {x.photo ? <img src={x.photo} alt="" style={{ width: '100%', height: 200, objectFit: 'cover', borderRadius: 12, background: 'var(--b1)' }} /> : <span style={{ height: 200, borderRadius: 12, background: 'var(--b1)', display: 'grid', placeItems: 'center' }} className="xs f3">{tr('нет фото')}</span>}
      <div className="kv2">
        {rows.map(([k, v, a, b]) => {
          const diff = a !== null && a !== undefined && b !== null && b !== undefined && String(a) !== String(b);
          return [<span key={k + 'k'}>{k}</span>, <b key={k + 'v'} style={diff ? { color: 'var(--bad)' } : undefined} title={diff ? tr('отличается') : undefined}>{v}</b>];
        })}
      </div>
      {x.snippet && <div className="xs f3" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{x.snippet}</div>}
      <div className="row wrap xs" style={{ gap: 10 }}>
        <span className="f3">{where}</span>
        {x.url && <a className="link" href={x.url} target="_blank" rel="noreferrer noopener">{tr('оригинал')} <Icon n="link" s={12} /></a>}
        {x.kind === 'listing' && x.listing_id && <Link to={'/listings/' + x.listing_id} className="link">{tr('карточка #{listing_id}', { listing_id: x.listing_id })}</Link>}
      </div>
    </div>
  );
}

function SuspectCard({ c, onDone }: { c: Suspect; onDone: () => void }) {
  const { me } = useApp();
  const { busy, run } = useAction();
  const mod = hasRole(me, ['ANALYST', 'MODERATOR']);
  const resolve = (same: boolean) => run(() => post(`/v1/admin/selection/candidates/${c.id}/resolve`, { same }), same ? tr('Отмечено как дубль') : tr('Разные квартиры: объявление пошло в отбор')).then(ok => ok && onDone());
  const self: Side = { kind: 'candidate', ...c };
  return (
    <div className="card col" style={{ gap: 14 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="row wrap" style={{ gap: 6 }}>
          <Pill kind="bg">{tr('Сходство {0}%', { '0': c.dup_score ?? '—' })}</Pill>
          {c.dup_reasons.map(r => <span key={r} className="chip" style={r.includes('отличается') ? { color: 'var(--bad)' } : undefined}>{r}</span>)}
        </div>
        {mod && (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" disabled={busy} onClick={() => void resolve(false)}><Icon n="x" s={15} />{tr('Разные квартиры')}</button>
            <button className="btn bp" disabled={busy} onClick={() => void resolve(true)}><Icon n="copy" s={15} />{tr('Это дубль')}</button>
          </div>
        )}
      </div>
      <div className="g2" style={{ gap: 18 }}>
        <FlatSide x={self} other={c.match} title={tr('Новое объявление')} />
        {c.match.price_usd === undefined
          ? <div className="col" style={{ justifyContent: 'center' }}><Empty icon="inbox" title={tr('Второго объявления уже нет')} text={tr('Его сняли с сайта или удалили из базы: решайте по первому.')} /></div>
          : <FlatSide x={c.match} other={self} title={c.match.kind === 'listing' ? tr('Уже в каталоге') : tr('Уже отобрано')} />}
      </div>
    </div>
  );
}

function Dups() {
  const [cursor, setCursor] = useState<string | null>(null);
  const [dcursor, setDcursor] = useState<string | null>(null);
  const sus = useLoad(() => api<Page<Suspect> & { thresholds: Thresholds }>('/v1/admin/selection/suspects' + qs({ cursor })), [cursor]);
  const dups = useLoad(() => api<Page<Cand>>('/v1/admin/selection/candidates' + qs({ status: 'duplicate', cursor: dcursor })), [dcursor]);
  const reload = () => { sus.reload(); dups.reload(); };
  const COLS = '1fr 1.6fr .8fr .7fr 2fr 1fr';
  return (
    <>
      <PageHead title={tr('Парсеры')} sub={tr('Дубли: одна и та же квартира на нескольких сайтах. Уверенные дубли отсекаются сами, похожие ждут решения сотрудника')}>
        <Tabs tab="dups" />
        <button className="btn" onClick={reload}><Icon n="refresh" s={15} />{tr('Обновить')}</button>
      </PageHead>
      {sus.data && <div className="note sm"><Icon n="info" s={16} /><span>{tr('Как сравниваем: разные комнаты, район, этаж, этажность, площадь больше чем на {max_area_diff} м² или точки дальше {max_km} км — точно разные квартиры. Остальное складывается в балл: тот же телефон, тот же текст на другом сайте, та же точка на карте, площадь, этаж, цена. От {duplicate}% — дубль, от {suspect}% — на проверку сюда.', { max_area_diff: sus.data.thresholds.max_area_diff, max_km: sus.data.thresholds.max_km, duplicate: sus.data.thresholds.duplicate, suspect: sus.data.thresholds.suspect })}</span></div>}
      <Loaded load={sus}>
        {data => (
          <>
            <div className="row between"><b style={{ fontSize: 17 }}>{tr('Похожие — нужна проверка{0}', { '0': data.total !== undefined ? ` · ${num(data.total)}` : '' })}</b></div>
            {data.items.length === 0
              ? <div className="card"><Empty icon="check" title={tr('Проверять нечего')} text={tr('Похожие объявления появятся здесь после запусков парсеров.')} /></div>
              : <div className="col" style={{ gap: 14 }}>{data.items.map(c => <SuspectCard key={c.id} c={c} onDone={reload} />)}</div>}
            {data.items.length > 0 && <div className="card p0"><Pager data={data} onCursor={setCursor} /></div>}
          </>
        )}
      </Loaded>
      <b style={{ fontSize: 17 }}>{tr('Отсечённые дубли')}</b>
      <Loaded load={dups}>
        {data => data.items.length === 0 ? <div className="card"><Empty icon="inbox" title={tr('Дублей пока нет')} /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Сайт')}</span><span>{tr('Квартира')}</span><span>{tr('Цена')}</span><span>{tr('Сходство')}</span><span>{tr('Почему')}</span><span>{tr('Оставлено')}</span></div>
            {data.items.map(c => (
              <div key={c.id} className="tr" style={{ gridTemplateColumns: COLS }}>
                <span className="sm">{siteName(c.source)}</span>
                <span className="sm">{c.rooms !== null ? roomsTitle(c.rooms) : '—'}{c.area ? tr(', {area} м²', { area: c.area }) : ''}{c.floor !== null ? tr(', {floor}{1} эт.', { floor: c.floor, '1': c.floors ? '/' + c.floors : '' }) : ''} · {c.district_name ?? tr('район?')}</span>
                <b className="sm">{usd(c.price_usd)}</b>
                <span>{c.dup_score === null ? '—' : <Pill kind="mu">{c.dup_score}%</Pill>}</span>
                <span className="xs f3 ellipsis" title={c.dup_reasons.join(', ')}>{c.dup_reasons.join(', ') || '—'}</span>
                <span className="xs">{c.listing_id ? <Link to={'/listings/' + c.listing_id} className="link">{tr('карточка #{listing_id}', { listing_id: c.listing_id })}</Link> : <span className="f3">{c.reason}</span>}</span>
              </div>
            ))}
            <Pager data={data} onCursor={setDcursor} />
          </div>
        )}
      </Loaded>
    </>
  );
}
