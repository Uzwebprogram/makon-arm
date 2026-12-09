import { useEffect, useState } from 'react';
import { api, patch, post, qs, type Page } from '../api';
import { hasRole } from '../auth';
import { Link, navigate, setQuery, useLocation } from '../router';
import { Bars } from '../ui/charts';
import { CardHead, Dialog, Empty, Icon, Kpi, Loaded, PageHead, Pager, Pill, Seg, ago, dt, num, roomsTitle, useAction, useApp, useLoad, usd, type Load } from '../ui/kit';

/** «Парсеры»: сайты OLX.uz и joymee.uz, их расписание, запуски, что стало с каждым объявлением и ошибки. */

type Counts = { found: number; created: number; reposts: number; updated: number; skipped: number; failed: number; runs: number; failed_runs: number };
type Run = {
  id: number; parser_id: number; site?: string; title?: string; trigger: 'schedule' | 'manual'; started_by: string | null; status: string;
  started_at: string; finished_at: string | null; heartbeat_at: string; pages: number; requests: number; found: number; created: number; reposts: number;
  updated: number; skipped: number; failed: number; error_sample: string | null; errors: string[];
};
type Parser = {
  id: number; site: string; title: string; base_url: string; config: Record<string, unknown> & { label?: string }; status: 'active' | 'paused';
  interval_minutes: number; max_pages: number; delay_ms: number; run_requested_at: string | null; stop_requested_at: string | null;
  state: { newest?: string; uzs_per_usd?: number }; last_run_at: string | null; next_run_at: string | null; last_run: Run | null;
  day: Counts; week: Counts; created_total: number;
};
type Item = { id: number; external_id: string; url: string | null; title: string | null; outcome: string; reason: string | null; listing_id: number | null; price_usd: number | null; rooms: number | null; created_at: string };

const RUN_STATUS: Record<string, ['dk' | 'bg' | 'out' | 'mu' | 'tn', string]> = {
  running: ['tn', 'Идёт'], ok: ['dk', 'Успешно'], partial: ['bg', 'С ошибками'], failed: ['out', 'Ошибка'], stopped: ['mu', 'Остановлен'],
};
const OUTCOME: Record<string, ['dk' | 'bg' | 'out' | 'mu' | 'tn', string]> = {
  created: ['dk', 'Новое'], updated: ['bg', 'Обновлено'], repost: ['tn', 'Повтор'], skipped: ['mu', 'Пропущено'], failed: ['out', 'Ошибка'],
};
const SITE_LOGO: Record<string, string> = { olx: 'OLX', joymee: 'JM' };

const RunPill = ({ s }: { s: string }) => <Pill kind={RUN_STATUS[s]?.[0] ?? 'mu'} dot={s === 'running'}>{RUN_STATUS[s]?.[1] ?? s}</Pill>;
const short = (d: string) => d.slice(8, 10) + '.' + d.slice(5, 7);
const every = (m: number) => (m % 60 === 0 ? `каждые ${m / 60} ч` : `каждые ${m} мин`);
const took = (r: Run) => {
  const ms = new Date(r.finished_at ?? r.heartbeat_at).getTime() - new Date(r.started_at).getTime();
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} с` : `${Math.floor(s / 60)} мин ${s % 60} с`;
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
    start: (p: Parser) => run(() => post(`/v1/admin/parsers/${p.id}/run`), `${p.title}: запуск поставлен в очередь`).then(ok => ok && reload()),
    stop: (p: Parser) => run(() => post(`/v1/admin/parsers/${p.id}/stop`), `${p.title}: остановка запрошена`).then(ok => ok && reload()),
    toggle: (p: Parser) => run(() => patch(`/v1/admin/parsers/${p.id}`, { status: p.status === 'active' ? 'paused' : 'active' }), p.status === 'active' ? 'Парсер на паузе' : 'Парсер включён').then(ok => ok && reload()),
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
        ? <button className="btn" disabled={a.busy || !!p.stop_requested_at} onClick={() => a.stop(p)}><Icon n="x" s={15} />{p.stop_requested_at ? 'Останавливается…' : 'Остановить'}</button>
        : <button className="btn bp" disabled={a.busy || !!p.run_requested_at} onClick={() => a.start(p)}><Icon n="play" s={15} />{p.run_requested_at ? 'В очереди…' : 'Запустить сейчас'}</button>}
      <button className="btn" disabled={a.busy} onClick={() => a.toggle(p)}><Icon n={p.status === 'active' ? 'pause' : 'refresh'} s={15} />{p.status === 'active' ? 'Пауза' : 'Включить'}</button>
      <button className="btn" onClick={onSettings}><Icon n="sliders" s={15} />Расписание</button>
    </div>
  );
}

function ParserTile({ p, reload }: { p: Parser; reload: () => void }) {
  const [settings, setSettings] = useState(false);
  const r = p.last_run;
  return (
    <div className="card click col" style={{ gap: 14, cursor: 'pointer' }} onClick={() => navigate('/parsers/' + p.id)}>
      <div className="row" style={{ gap: 12 }}>
        <span className="lg" style={{ width: 44, height: 44, borderRadius: 12, background: '#141414', color: '#F4EFE6', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13, flex: 'none' }}>{SITE_LOGO[p.site] ?? p.site.slice(0, 2).toUpperCase()}</span>
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row" style={{ gap: 8 }}><b style={{ fontSize: 17 }}>{p.title}</b><Pill kind={p.status === 'active' ? 'dk' : 'bg'} dot>{p.status === 'active' ? 'Активен' : 'Пауза'}</Pill>{r?.status === 'running' && <RunPill s="running" />}</div>
          <div className="xs f3 ellipsis">{p.config.label ?? p.base_url}</div>
        </div>
        <a className="ic sm" href={p.base_url} target="_blank" rel="noreferrer noopener" onClick={e => e.stopPropagation()} title="Открыть сайт"><Icon n="link" s={15} /></a>
      </div>
      <div className="g4" style={{ gap: 10 }}>
        <Mini label="Новых за сутки" value={num(p.day.created)} />
        <Mini label="Обновлено" value={num(p.day.updated + p.day.reposts)} />
        <Mini label="Пропущено" value={num(p.day.skipped)} />
        <Mini label="Ошибок" value={num(p.day.failed)} warn={p.day.failed > 0 || p.day.failed_runs > 0} />
      </div>
      {r?.status === 'running' && <RunProgress r={r} />}
      <div className="kv2">
        <span>Последний запуск</span><b>{r ? <><RunPill s={r.status} /> <span className="sm f3">{ago(r.started_at)} · {r.trigger === 'manual' ? 'вручную' : 'по расписанию'}</span></> : 'ещё не было'}</b>
        <span>Следующий</span><b className="sm">{p.status === 'paused' ? 'на паузе' : p.next_run_at && new Date(p.next_run_at) > new Date() ? dt(p.next_run_at) : 'в ближайшую минуту'}</b>
        <span>Расписание</span><b className="sm">{every(p.interval_minutes)} · до {p.max_pages} стр. · пауза {p.delay_ms / 1000} с</b>
        <span>Всего карточек</span><b className="sm">{num(p.created_total)} создано за 30 дней</b>
      </div>
      {r?.error_sample && r.status !== 'ok' && <div className="alert sm"><Icon n="alert" s={16} /><span className="ellipsis">{r.error_sample}</span></div>}
      <Buttons p={p} reload={reload} onSettings={() => setSettings(true)} />
      {settings && <Settings p={p} onClose={() => setSettings(false)} onDone={() => { setSettings(false); reload(); }} />}
    </div>
  );
}

function Mini({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return <div style={{ background: warn ? '#F3E3DA' : 'var(--b1)', borderRadius: 12, padding: '10px 12px' }}><div className="xs f3">{label}</div><b style={{ fontSize: 19 }}>{value}</b></div>;
}

function RunProgress({ r }: { r: Run }) {
  return (
    <div className="note sm" style={{ alignItems: 'center' }}>
      <Icon n="refresh" s={16} />
      <span>Идёт {took(r)}: страниц {r.pages}, запросов {r.requests}, найдено {r.found} · новых {r.created} · обновлено {r.updated + r.reposts} · пропущено {r.skipped} · ошибок {r.failed}</span>
    </div>
  );
}

function Settings({ p, onClose, onDone }: { p: Parser; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ interval: String(p.interval_minutes), pages: String(p.max_pages), delay: String(p.delay_ms / 1000) });
  const { busy, run } = useAction();
  const interval = Number(f.interval), pages = Number(f.pages), delay = Number(f.delay);
  const valid = Number.isInteger(interval) && interval >= 10 && interval <= 1440 && Number.isInteger(pages) && pages >= 1 && pages <= 20 && delay >= 1 && delay <= 30;
  return (
    <Dialog title={`Расписание · ${p.title}`} onClose={onClose}>
      <div className="g3">
        <label className="fl">Интервал, мин<input className="inp" inputMode="numeric" value={f.interval} onChange={e => setF({ ...f, interval: e.target.value })} /></label>
        <label className="fl">Страниц за запуск<input className="inp" inputMode="numeric" value={f.pages} onChange={e => setF({ ...f, pages: e.target.value })} /></label>
        <label className="fl">Пауза между запросами, с<input className="inp" inputMode="decimal" value={f.delay} onChange={e => setF({ ...f, delay: e.target.value })} /></label>
      </div>
      <div className="note"><Icon n="info" s={16} />Интервал 10–1440 мин, страниц 1–20, пауза 1–30 с. Не ставьте паузу меньше 2 с: сайт может закрыть доступ серверу.</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !valid} onClick={() => run(() => patch('/v1/admin/parsers/' + p.id, { interval_minutes: interval, max_pages: pages, delay_ms: Math.round(delay * 1000) }), 'Расписание сохранено').then(ok => ok && onDone())}>Сохранить</button>
      </div>
    </Dialog>
  );
}

function RunsTable({ runs, withSite }: { runs: Run[]; withSite?: boolean }) {
  const COLS = (withSite ? '1fr ' : '') + '1.2fr .8fr .55fr .55fr .55fr .6fr .55fr .55fr .7fr 1fr';
  if (!runs.length) return <div className="card"><Empty icon="layers" title="Запусков ещё не было" text="Нажмите «Запустить сейчас» или дождитесь расписания." /></div>;
  return (
    <div className="card p0 tbl">
      <div className="th" style={{ gridTemplateColumns: COLS }}>{withSite && <span>Сайт</span>}<span>Начало</span><span>Запуск</span><span>Стр.</span><span>Найдено</span><span>Новые</span><span>Обновл.</span><span>Пропуск</span><span>Ошибки</span><span>Длилось</span><span>Статус</span></div>
      {runs.map(r => (
        <div key={r.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/parsers/runs/' + r.id)} title={r.error_sample ?? undefined}>
          {withSite && <b className="sm">{r.title ?? r.site}</b>}
          <span className="sm">{dt(r.started_at)}</span>
          <span className="xs f3 ellipsis">{r.trigger === 'manual' ? `вручную${r.started_by ? ' · ' + r.started_by : ''}` : 'расписание'}</span>
          <span>{r.pages}</span><span>{num(r.found)}</span><b>{num(r.created)}</b><span>{num(r.updated + r.reposts)}</span><span>{num(r.skipped)}</span>
          <span style={r.failed ? { color: '#9A3B1E', fontWeight: 700 } : undefined}>{num(r.failed)}</span>
          <span className="sm f3">{took(r)}</span>
          <span><RunPill s={r.status} /></span>
        </div>
      ))}
    </div>
  );
}

// ---- pages -----------------------------------------------------------------------------------------

export function Parsers() {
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
      <PageHead title="Парсеры" sub="Сбор объявлений с сайтов: что, откуда и когда собрано, с какими ошибками">
        <button className="btn" onClick={reload}><Icon n="refresh" s={15} />Обновить</button>
      </PageHead>
      <Loaded load={load}>
        {({ items, daily }) => {
          const sum = (k: keyof Counts) => items.reduce((a, p) => a + p.day[k], 0);
          const chart = Object.values(daily.reduce<Record<string, Record<string, number | string>>>((acc, d) => {
            const row = acc[d.day] ?? (acc[d.day] = { day: short(d.day) });
            row[d.site] = d.created;
            return acc;
          }, {}));
          return (
            <>
              <div className="g4">
                <Kpi dark icon="globe" label="Парсеров работает" value={`${items.filter(p => p.status === 'active').length} из ${items.length}`} note={live ? 'сейчас идёт сбор' : 'сейчас простаивают'} />
                <Kpi icon="home" label="Новых карточек за сутки" value={num(sum('created'))} note={`найдено объявлений: ${num(sum('found'))}`} />
                <Kpi icon="refresh" label="Обновлено за сутки" value={num(sum('updated') + sum('reposts'))} note="цена и «ещё на сайте»" />
                <Kpi icon="alert" label="Ошибок за сутки" value={num(sum('failed'))} note={`упавших запусков: ${sum('failed_runs')}`} />
              </div>
              <div className="g2">{items.map(p => <ParserTile key={p.id} p={p} reload={reload} />)}</div>
              <div className="card">
                <CardHead title="Новые карточки по дням" sub="за 14 дней, по сайтам" />
                <Bars data={chart} x="day" stacked series={items.map((p, i) => ({ key: p.site, name: p.title, color: i ? '#C9BBA5' : '#141414' }))} />
              </div>
              <div className="row between wrap">
                <b style={{ fontSize: 17 }}>Журнал запусков</b>
                <div className="row wrap" style={{ gap: 8 }}>
                  <select className="inp s" style={{ width: 150 }} value={f.parser_id} onChange={e => { setCursor(null); setQuery({ parser_id: e.target.value || undefined }); }} aria-label="Сайт">
                    <option value="">Все сайты</option>{items.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                  <select className="inp s" style={{ width: 150 }} value={f.status} onChange={e => { setCursor(null); setQuery({ status: e.target.value || undefined }); }} aria-label="Статус">
                    <option value="">Все статусы</option>{Object.entries(RUN_STATUS).map(([k, v]) => <option key={k} value={k}>{v[1]}</option>)}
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
            <div className="card p0"><Pager next={data.next_cursor} isFirst={!cursor} onNext={() => setCursor(data.next_cursor)} onFirst={() => setCursor(null)} /></div>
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
            <Pill kind={p.status === 'active' ? 'dk' : 'bg'} dot>{p.status === 'active' ? 'Активен' : 'Пауза'}</Pill>
            <Buttons p={p} reload={reload} onSettings={() => setSettings(true)} />
          </PageHead>
          {p.last_run?.status === 'running' && <RunProgress r={p.last_run} />}
          <div className="g4">
            <Kpi dark icon="home" label="Новых за 7 дней" value={num(p.week.created)} note={`за сутки: ${num(p.day.created)}`} />
            <Kpi icon="refresh" label="Обновлено" value={num(p.week.updated + p.week.reposts)} note="за 7 дней" />
            <Kpi icon="filter" label="Пропущено" value={num(p.week.skipped)} note="не подходит под фильтр" />
            <Kpi icon="alert" label="Ошибок" value={num(p.week.failed)} note={`запусков: ${p.week.runs}, упало: ${p.week.failed_runs}`} />
          </div>
          <div className="g31">
            <div className="card">
              <CardHead title="По дням" sub="найдено, новые, обновлённые и ошибки" />
              <Bars data={p.daily.map(d => ({ ...d, day: short(d.day) }))} x="day" series={[{ key: 'created', name: 'Новые' }, { key: 'updated', name: 'Обновлены', color: '#C9BBA5' }, { key: 'failed', name: 'Ошибки', color: '#9A3B1E' }]} />
            </div>
            <div className="card">
              <CardHead title="Настройки" />
              <div className="kv2">
                <span>Сайт</span><b><a className="link" href={p.base_url} target="_blank" rel="noreferrer noopener">{new URL(p.base_url).host.replace(/^www\./, '')}</a></b>
                <span>Расписание</span><b>{every(p.interval_minutes)}</b>
                <span>Страниц</span><b>до {p.max_pages}</b>
                <span>Пауза</span><b>{p.delay_ms / 1000} с между запросами</b>
                <span>Следующий</span><b>{p.status === 'paused' ? 'на паузе' : dt(p.next_run_at)}</b>
                <span>Видели до</span><b>{dt(p.state.newest)}</b>
                {p.state.uzs_per_usd && <><span>Курс сайта</span><b>{num(Math.round(p.state.uzs_per_usd))} сум за $</b></>}
              </div>
              {p.reasons.length > 0 && (
                <>
                  <div className="sb6 sm" style={{ marginTop: 14 }}>Почему пропускаем (7 дней)</div>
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
            <PageHead title={`Запуск #${r.id} · ${r.title ?? r.site}`} sub={`${dt(r.started_at)} · ${r.trigger === 'manual' ? 'вручную' + (r.started_by ? ' · ' + r.started_by : '') : 'по расписанию'} · длился ${took(r)}`}>
              <RunPill s={r.status} />
              <Link to={'/parsers/' + r.parser_id} className="btn"><Icon n="left" s={15} />К парсеру</Link>
            </PageHead>
            <div className="g5">
              <Kpi dark icon="search" label="Найдено" value={num(r.found)} note={`страниц ${r.pages}, запросов ${r.requests}`} />
              <Kpi icon="home" label="Новые карточки" value={num(r.created)} />
              <Kpi icon="refresh" label="Обновлено" value={num(r.updated + r.reposts)} note={`из них повторов: ${r.reposts}`} />
              <Kpi icon="filter" label="Пропущено" value={num(r.skipped)} />
              <Kpi icon="alert" label="Ошибки" value={num(r.failed)} />
            </div>
            {r.errors.length > 0 && (
              <div className="card">
                <CardHead title="Ошибки" sub={`${r.errors.length} шт. · запуск не прерывается из-за одного объявления`} />
                <div className="col" style={{ gap: 6 }}>{r.errors.map((e, i) => <div key={i} className="mono xs" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{e}</div>)}</div>
              </div>
            )}
            {r.reasons.length > 0 && (
              <div className="card row wrap" style={{ gap: 8 }}>
                <span className="sm sb6">Причины:</span>{r.reasons.map(x => <span key={x.reason} className="chip">{x.reason} · {x.n}</span>)}
              </div>
            )}
            <div className="row between wrap">
              <b style={{ fontSize: 17 }}>Объявления</b>
              <Seg value={outcome} onChange={v => { setCursor(null); setOutcome(v); }} options={[['', 'Все', total], ...Object.entries(OUTCOME).map(([k, v]) => [k, v[1], r.counts[k] ?? 0] as [string, string, number])]} />
            </div>
            {r.items.items.length === 0 ? <div className="card"><Empty icon="inbox" title="Пусто" text={r.status === 'running' ? 'Объявления появятся по ходу запуска.' : 'В этом запуске таких объявлений нет.'} /></div> : (
              <div className="card p0 tbl">
                <div className="th" style={{ gridTemplateColumns: COLS }}><span>ID на сайте</span><span>Заголовок</span><span>Комнат</span><span>Цена</span><span>Итог</span><span>Причина / карточка</span><span>Оригинал</span></div>
                {r.items.items.map(x => (
                  <div key={x.id} className="tr" style={{ gridTemplateColumns: COLS }}>
                    <span className="mono xs">{x.external_id}</span>
                    <span className="sm ellipsis" title={x.title ?? undefined}>{x.title ?? '—'}</span>
                    <span className="sm">{x.rooms === null ? '—' : roomsTitle(x.rooms)}</span>
                    <span className="sm">{usd(x.price_usd)}</span>
                    <span><Pill kind={OUTCOME[x.outcome]?.[0] ?? 'mu'}>{OUTCOME[x.outcome]?.[1] ?? x.outcome}</Pill></span>
                    <span className="xs ellipsis" title={x.reason ?? undefined}>{x.listing_id ? <Link to={'/listings/' + x.listing_id} className="link">карточка #{x.listing_id}</Link> : <span className="f3">{x.reason ?? '—'}</span>}</span>
                    <span className="xs">{x.url ? <a className="link" href={x.url} target="_blank" rel="noreferrer noopener">открыть <Icon n="link" s={12} /></a> : '—'}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="card p0"><Pager next={r.items.next_cursor} isFirst={!cursor} onNext={() => setCursor(r.items.next_cursor)} onFirst={() => setCursor(null)} /></div>
          </>
        );
      }}
    </Loaded>
  );
}
