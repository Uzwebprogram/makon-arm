import { useState } from 'react';
import { api, patch, post, qs, type Page } from '../api';
import { canWrite } from '../lib/perm';
import { navigate, setQuery, useLocation } from '../router';
import { CardHead, Dialog, Empty, FieldErr, Icon, Kpi, Loaded, PageHead, Pager, Pill, Seg, Switch, ago, dt, num, useAction, useApp, useLoad, usd, toNum } from '../ui/kit';
import { tr } from '../i18n';

type Run = { id: number; source_id: number | null; handle?: string; started_at: string; finished_at: string | null; posts_in: number; skipped: number; listings_created: number; reposts: number; errors: number; status: string; error_sample: string | null; skip_reasons?: Record<string, number> | null };
type Source = {
  id: number; handle: string; title: string; lang: string; status: string; poll_minutes: number; last_message_id: number; last_polled_at: string | null; note: string | null;
  last_run: Omit<Run, 'id' | 'source_id'> | null; posts_7d: number; listings_7d: number; skipped_7d: number; runs?: Run[];
};

const RUN_STATUS: Record<string, ['dk' | 'bg' | 'out' | 'mu', string]> = { ok: ['dk', 'OK'], partial: ['bg', tr('Частично')], failed: ['out', tr('Ошибка')], running: ['mu', tr('Идёт')] };
const SRC_STATUS: Record<string, ['dk' | 'bg' | 'mu', string]> = { active: ['dk', tr('Активен')], paused: ['bg', tr('Пауза')], removed: ['mu', tr('Удалён')] };
const SKIP: Record<string, string> = {
  too_short: tr('короткий пост'), sale_not_in_mvp: tr('продажа'), not_a_rental: tr('не аренда'), no_rooms: tr('нет комнат'), no_price: tr('нет цены'),
};
const LANG: Record<string, string> = { uz: tr('Узбекский'), ru: tr('Русский'), mixed: tr('Смешанный') };

export function Sources() {
  const { query } = useLocation();
  const removed = query.get('status') === 'removed';
  const load = useLoad(() => api<{ items: Source[] }>('/v1/admin/sources' + qs({ status: removed ? 'removed' : undefined })), [removed]);
  const [adding, setAdding] = useState(false);
  const { busy, run } = useAction();
  const COLS = '1.6fr .8fr .8fr .8fr .8fr 1fr .9fr';
  const restore = (s: Source) => run(() => patch('/v1/admin/sources/' + s.id, { status: 'active' }), tr('Канал {handle} восстановлен', { handle: s.handle })).then(ok => ok && load.reload());
  return (
    <>
      <PageHead title={tr('Источники')} sub={tr('Telegram-каналы, из которых собираются объявления')}>
        <Seg value={removed ? 'removed' : 'live'} onChange={v => setQuery({ status: v === 'removed' ? 'removed' : undefined })} options={[['live', tr('Работают')], ['removed', tr('Удалённые')]]} />
        <button className="btn bp" onClick={() => setAdding(true)}><Icon n="plus" s={15} />{tr('Добавить канал')}</button>
      </PageHead>
      <Loaded load={load}>
        {({ items }) => {
          const active = items.filter(s => s.status === 'active');
          if (removed) return items.length === 0 ? <div className="card"><Empty icon="trash" title={tr('Удалённых каналов нет')} /></div> : (
            <div className="card p0 tbl">
              <div className="th" style={{ gridTemplateColumns: '1.6fr .8fr 1fr 1fr .9fr' }}><span>{tr('Канал')}</span><span>{tr('Язык')}</span><span>{tr('Последний опрос')}</span><span>{tr('Постов 7д')}</span><span></span></div>
              {items.map(s => (
                <div key={s.id} className="tr" style={{ gridTemplateColumns: '1.6fr .8fr 1fr 1fr .9fr' }}>
                  <div style={{ minWidth: 0 }}><b className="mono">{s.handle}</b><div className="xs f3 ellipsis">{s.title || '—'}</div></div>
                  <span className="sm">{LANG[s.lang] ?? s.lang}</span>
                  <span className="sm f3">{s.last_polled_at ? ago(s.last_polled_at) : '—'}</span>
                  <span>{num(s.posts_7d)}</span>
                  <span><button className="btn s" disabled={busy} onClick={() => void restore(s)}><Icon n="undo" s={14} />{tr('Восстановить')}</button></span>
                </div>
              ))}
            </div>
          );
          return (
            <>
              <div className="g4">
                <Kpi dark icon="rss" label={tr('Активных каналов')} value={num(active.length)} note={tr('на паузе: {0}', { '0': items.length - active.length })} />
                <Kpi icon="inbox" label={tr('Постов за 7 дней')} value={num(items.reduce((a, s) => a + s.posts_7d, 0))} />
                <Kpi icon="home" label={tr('Новых карточек')} value={num(items.reduce((a, s) => a + s.listings_7d, 0))} note={tr('за 7 дней')} />
                <Kpi icon="filter" label={tr('Пропущено')} value={num(items.reduce((a, s) => a + s.skipped_7d, 0))} note={tr('не аренда квартиры')} />
              </div>
              {items.length === 0 ? <div className="card"><Empty icon="rss" title={tr('Каналов нет')} text={tr('Добавьте первый канал.')} /></div> : (
                <div className="card p0 tbl">
                  <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Канал')}</span><span>{tr('Язык')}</span><span>{tr('Посты 7д')}</span><span>{tr('Карточки 7д')}</span><span>{tr('Пропуск 7д')}</span><span>{tr('Последний опрос')}</span><span>{tr('Статус')}</span></div>
                  {items.map(s => (
                    <div key={s.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => navigate('/sources/' + s.id)}>
                      <div style={{ minWidth: 0 }}><b className="mono">{s.handle}</b><div className="xs f3 ellipsis">{s.title || '—'}</div></div>
                      <span className="sm">{LANG[s.lang] ?? s.lang}</span>
                      <span>{num(s.posts_7d)}</span><span>{num(s.listings_7d)}</span><span>{num(s.skipped_7d)}</span>
                      <span className="sm">{s.last_run ? <><Pill kind={RUN_STATUS[s.last_run.status]?.[0] ?? 'mu'}>{RUN_STATUS[s.last_run.status]?.[1] ?? s.last_run.status}</Pill> <span className="f3">{ago(s.last_polled_at ?? s.last_run.started_at)}</span></> : <span className="f3">{tr('ещё не было')}</span>}</span>
                      <span><Pill kind={SRC_STATUS[s.status]?.[0] ?? 'mu'} dot>{SRC_STATUS[s.status]?.[1] ?? s.status}</Pill></span>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        }}
      </Loaded>
      {adding && <AddSource onClose={() => setAdding(false)} onDone={() => { setAdding(false); load.reload(); }} />}
    </>
  );
}

function AddSource({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ handle: '', title: '', lang: 'mixed', poll_minutes: '15', note: '' });
  const { busy, run, fieldError } = useAction();
  const valid = /^@?[A-Za-z0-9_]{5,64}$/.test(f.handle.trim());
  return (
    <Dialog title={tr('Новый канал')} onClose={onClose}>
      <label className="fl">{tr('Username канала')}<input className={'inp' + (f.handle && !valid ? ' bad' : '')} placeholder="@arenda_tashkent" value={f.handle} onChange={e => setF({ ...f, handle: e.target.value })} /></label>
      {f.handle && !valid && <span className="err"><Icon n="alert" s={14} />{tr('Только латиница, цифры и _, от 5 символов')}</span>}
      {valid && <FieldErr text={fieldError('handle')} />}
      <label className="fl">{tr('Название')}<input className="inp" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <div className="g2">
        <label className="fl">{tr('Язык постов')}<select className="inp" value={f.lang} onChange={e => setF({ ...f, lang: e.target.value })}>{Object.entries(LANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fl">{tr('Опрос, мин')}<input className="inp" inputMode="numeric" value={f.poll_minutes} onChange={e => setF({ ...f, poll_minutes: e.target.value })} /></label>
      </div>
      <label className="fl">{tr('Заметка')}<textarea className="inp" rows={2} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      <div className="note"><Icon n="info" s={16} />{tr('Канал должен быть публичным. Сборщик начнёт с новых постов.')}</div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !valid} onClick={() => run(() => post('/v1/admin/sources', { handle: f.handle.trim(), title: f.title.trim() || undefined, lang: f.lang, poll_minutes: f.poll_minutes.trim() ? toNum(f.poll_minutes) : 15, note: f.note.trim() || undefined }), tr('Канал добавлен')).then(ok => ok && onDone())}>{tr('Добавить')}</button>
      </div>
    </Dialog>
  );
}

export function SourceCard({ id }: { id: string }) {
  const load = useLoad(() => api<Source>('/v1/admin/sources/' + id), [id]);
  const { busy, run } = useAction();
  const [editing, setEditing] = useState(false);
  const setStatus = (status: string, done: string) => run(() => patch('/v1/admin/sources/' + id, { status }), done).then(ok => ok && load.reload());
  return (
    <Loaded load={load}>
      {s => (
        <>
          <PageHead title={s.handle} sub={s.title || tr('Telegram-канал')}>
            <Pill kind={SRC_STATUS[s.status]?.[0] ?? 'mu'} dot>{SRC_STATUS[s.status]?.[1] ?? s.status}</Pill>
            {s.status === 'active' && <button className="btn" disabled={busy} onClick={() => setStatus('paused', tr('Канал на паузе'))}><Icon n="pause" s={15} />{tr('Пауза')}</button>}
            {s.status !== 'active' && <button className="btn bp" disabled={busy} onClick={() => setStatus('active', tr('Канал снова собирается'))}><Icon n="play" s={15} />{tr('Включить')}</button>}
            <button className="btn" onClick={() => setEditing(true)}><Icon n="edit" s={15} />{tr('Изменить')}</button>
            {s.status !== 'removed' && <button className="btn" disabled={busy} onClick={() => setStatus('removed', tr('Канал удалён'))}><Icon n="trash" s={15} />{tr('Удалить')}</button>}
          </PageHead>
          {s.status === 'removed' && <div className="note"><Icon n="info" s={16} />{tr('Канал удалён и не собирается. «Включить» вернёт его в работу.')}</div>}
          {editing && <EditSource s={s} onClose={() => setEditing(false)} onDone={() => { setEditing(false); load.reload(); }} />}
          <div className="g4">
            <Kpi dark icon="inbox" label={tr('Постов за 7 дней')} value={num(s.posts_7d)} />
            <Kpi icon="home" label={tr('Новых карточек')} value={num(s.listings_7d)} note={tr('за 7 дней')} />
            <Kpi icon="filter" label={tr('Пропущено')} value={num(s.skipped_7d)} />
            <Kpi icon="clock" label={tr('Опрос')} value={tr('{poll_minutes} мин', { poll_minutes: s.poll_minutes })} note={tr('последний: {0}', { '0': ago(s.last_polled_at) })} />
          </div>
          <div className="g31">
            <RunsTable runs={s.runs ?? []} />
            <div className="card">
              <div className="kv2">
                <span>{tr('Язык')}</span><b>{LANG[s.lang] ?? s.lang}</b>
                <span>{tr('Последний пост')}</span><b className="mono">#{s.last_message_id}</b>
                <span>{tr('Заметка')}</span><b>{s.note ?? '—'}</b>
              </div>
              <SkipReasons runs={s.runs ?? []} />
            </div>
          </div>
        </>
      )}
    </Loaded>
  );
}

function EditSource({ s, onClose, onDone }: { s: Source; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ title: s.title ?? '', lang: s.lang, poll_minutes: String(s.poll_minutes), note: s.note ?? '' });
  const { busy, run, fieldError } = useAction();
  const minutes = Number(f.poll_minutes);
  const minutesErr = !/^\d+$/.test(f.poll_minutes.trim()) || minutes < 1 || minutes > 1440 ? tr('Целое число минут от 1 до 1440') : fieldError('poll_minutes');
  const save = () => run(() => patch('/v1/admin/sources/' + s.id, { title: f.title.trim(), lang: f.lang, poll_minutes: minutes, note: f.note.trim() }), tr('Канал сохранён')).then(ok => ok && onDone());
  return (
    <Dialog title={s.handle} onClose={onClose}>
      <label className="fl">{tr('Название')}<input className="inp" maxLength={120} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} /><FieldErr text={fieldError('title')} /></label>
      <div className="g2">
        <label className="fl">{tr('Язык постов')}<select className="inp" value={f.lang} onChange={e => setF({ ...f, lang: e.target.value })}>{Object.entries(LANG).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fl">{tr('Опрос, мин')}<input className={'inp' + (minutesErr ? ' bad' : '')} inputMode="numeric" value={f.poll_minutes} onChange={e => setF({ ...f, poll_minutes: e.target.value })} /><FieldErr text={minutesErr} /></label>
      </div>
      <label className="fl">{tr('Заметка')}<textarea className="inp" rows={2} maxLength={500} value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      <div className="row dlg-acts">
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || Boolean(minutesErr && !fieldError('poll_minutes'))} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

/** Why posts were skipped, summed over the runs shown. */
function SkipReasons({ runs }: { runs: Run[] }) {
  const sum: Record<string, number> = {};
  for (const r of runs) for (const [k, n] of Object.entries(r.skip_reasons ?? {})) sum[k] = (sum[k] ?? 0) + n;
  const rows = Object.entries(sum).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return null;
  return (
    <div className="col" style={{ gap: 8, marginTop: 16 }}>
      <span className="xs f3">{tr('Почему пропущены')}</span>
      <div className="row wrap" style={{ gap: 6 }}>{rows.map(([k, n]) => <Pill key={k} kind="out">{SKIP[k] ?? k} · {n}</Pill>)}</div>
    </div>
  );
}

function RunsTable({ runs, withSource }: { runs: Run[]; withSource?: boolean }) {
  const COLS = (withSource ? '1.2fr ' : '') + '1.1fr .6fr .6fr .6fr .6fr .6fr .8fr';
  if (!runs.length) return <div className="card"><Empty icon="layers" title={tr('Запусков ещё не было')} /></div>;
  return (
    <div className="card p0 tbl">
      <div className="th" style={{ gridTemplateColumns: COLS }}>{withSource && <span>{tr('Канал')}</span>}<span>{tr('Начало')}</span><span>{tr('Посты')}</span><span>{tr('Пропуск')}</span><span>{tr('Новые')}</span><span>{tr('Повторы')}</span><span>{tr('Ошибки')}</span><span>{tr('Статус')}</span></div>
      {runs.map(r => (
        <div key={r.id} className="tr" style={{ gridTemplateColumns: COLS }} title={r.error_sample ?? (r.skip_reasons ? Object.entries(r.skip_reasons).map(([k, n]) => `${SKIP[k] ?? k}: ${n}`).join(', ') : undefined)}>
          {withSource && <span className="mono ellipsis">{r.handle ?? '—'}</span>}
          <span className="sm">{dt(r.started_at)}</span><span>{r.posts_in}</span><span>{r.skipped}</span><span>{r.listings_created}</span><span>{r.reposts}</span><span>{r.errors}</span>
          <span><Pill kind={RUN_STATUS[r.status]?.[0] ?? 'mu'}>{RUN_STATUS[r.status]?.[1] ?? r.status}</Pill></span>
        </div>
      ))}
    </div>
  );
}

export function Pipeline() {
  const [cursor, setCursor] = useState<string | null>(null);
  const load = useLoad(() => api<Page<Run> & { last_24h: { posts: number; skipped: number; created: number; reposts: number; errors: number; failed_runs: number } }>('/v1/admin/pipeline/runs' + qs({ cursor })), [cursor]);
  return (
    <>
      <PageHead title={tr('Конвейер')} sub={tr('Сбор постов → разбор полей → склейка повторов → карточка')}>
        <button className="btn" onClick={load.reload}><Icon n="refresh" s={15} />{tr('Обновить')}</button>
      </PageHead>
      <Loaded load={load}>
        {data => (
          <>
            <div className="g5">
              <Kpi dark icon="inbox" label={tr('Постов за сутки')} value={num(data.last_24h.posts)} />
              <Kpi icon="home" label={tr('Новых карточек')} value={num(data.last_24h.created)} />
              <Kpi icon="copy" label={tr('Повторных постов')} value={num(data.last_24h.reposts)} />
              <Kpi icon="filter" label={tr('Пропущено')} value={num(data.last_24h.skipped)} />
              <Kpi icon="alert" label={tr('Ошибок')} value={num(data.last_24h.errors)} note={tr('упавших запусков: {failed_runs}', { failed_runs: data.last_24h.failed_runs })} />
            </div>
            <RunsTable runs={data.items} withSource />
            <div className="card p0"><Pager data={data} onCursor={setCursor} /></div>
          </>
        )}
      </Loaded>
    </>
  );
}

type DistrictRow = { id: number; slug: string; name_uz: string; name_ru: string; name_en: string; aliases: string[]; lat: number | null; lng: number | null; active: boolean; active_listings: number; median_2k: number | null };

export function Districts() {
  const { me } = useApp();
  const load = useLoad(() => api<{ items: DistrictRow[] }>('/v1/admin/districts'), []);
  const [edit, setEdit] = useState<DistrictRow | 'new' | null>(null);
  const { run } = useAction();
  const canEdit = canWrite(me.roles, 'districts');
  const COLS = '1.3fr 1fr 2fr .7fr .7fr .5fr';
  return (
    <>
      <PageHead title={tr('Справочники')} sub={tr('Районы Ташкента и написания, по которым разбор узнаёт район в тексте поста') + (canEdit ? '' : tr('. Только просмотр: справочник меняет аналитик'))}>
        {canEdit && <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Район')}</button>}
      </PageHead>
      <Loaded load={load}>
        {({ items }) => (
          <div className="card p0 tbl">
            <CardHead title="" />
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Район (ru)')}</span><span>uz / en</span><span>{tr('Написания в постах')}</span><span>{tr('Объявл.')}</span><span>{tr('Медиана 2к')}</span><span>{tr('Вкл.')}</span></div>
            {items.map(d => (
              <div key={d.id} className={'tr' + (canEdit ? ' click' : '')} style={{ gridTemplateColumns: COLS }} onClick={() => canEdit && setEdit(d)}>
                <b className="sb6">{d.name_ru}</b>
                <span className="sm">{d.name_uz} · {d.name_en}</span>
                <span className="xs f3 ellipsis">{d.aliases.join(', ') || '—'}</span>
                <span>{num(d.active_listings)}</span>
                <span>{usd(d.median_2k)}</span>
                <span onClick={e => e.stopPropagation()}>
                  <Switch on={d.active} label={tr('Активен')} disabled={!canEdit} title={canEdit ? undefined : tr('Включать и выключать районы может аналитик')} onChange={v => canEdit && run(() => patch('/v1/admin/districts/' + d.id, { active: v }), v ? tr('Район включён') : tr('Район выключен')).then(ok => ok && load.reload())} />
                </span>
              </div>
            ))}
          </div>
        )}
      </Loaded>
      {edit && <DistrictForm d={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
    </>
  );
}

function DistrictForm({ d, onClose, onDone }: { d: DistrictRow | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ slug: d?.slug ?? '', name_ru: d?.name_ru ?? '', name_uz: d?.name_uz ?? '', name_en: d?.name_en ?? '', aliases: d?.aliases.join(', ') ?? '' });
  const { busy, run } = useAction();
  const aliases = f.aliases.split(',').map(s => s.trim()).filter(Boolean);
  const save = () => run(
    () => d ? patch('/v1/admin/districts/' + d.id, { name_ru: f.name_ru, name_uz: f.name_uz, name_en: f.name_en, aliases })
      : post('/v1/admin/districts', { slug: f.slug.trim(), name_ru: f.name_ru, name_uz: f.name_uz, name_en: f.name_en, aliases }),
    tr('Справочник обновлён')).then(ok => ok && onDone());
  return (
    <Dialog title={d ? d.name_ru : tr('Новый район')} onClose={onClose}>
      {!d && <label className="fl">{tr('Код (латиница)')}<input className="inp" value={f.slug} onChange={e => setF({ ...f, slug: e.target.value })} placeholder="sergeli" /></label>}
      <div className="g3">
        <label className="fl">{tr('Русский')}<input className="inp" value={f.name_ru} onChange={e => setF({ ...f, name_ru: e.target.value })} /></label>
        <label className="fl">O'zbek<input className="inp" value={f.name_uz} onChange={e => setF({ ...f, name_uz: e.target.value })} /></label>
        <label className="fl">English<input className="inp" value={f.name_en} onChange={e => setF({ ...f, name_en: e.target.value })} /></label>
      </div>
      <label className="fl">{tr('Написания через запятую')}<textarea className="inp" rows={4} value={f.aliases} onChange={e => setF({ ...f, aliases: e.target.value })} /></label>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={onClose}>{tr('Отмена')}</button><button className="btn bp" disabled={busy || !f.name_ru || !f.name_uz || !f.name_en || (!d && !f.slug)} onClick={save}>{tr('Сохранить')}</button></div>
    </Dialog>
  );
}
