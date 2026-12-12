import { useEffect, useState } from 'react';
import { api, patch, post } from '../api';
import { isHttps, sharesError } from '../lib/hours';
import { setQuery, useLocation } from '../router';
import { Bars, Lines } from '../ui/charts';
import { CardHead, Dialog, dt, Empty, FieldErr, fullName, Icon, Kpi, Loaded, num, PageHead, Pill, Seg, Toggle, useAction, useApp, useLoad, usd, toNum } from '../ui/kit';
import { tr } from '../i18n';

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 + '%' : '—');
const SOURCE_NAME = (s: string) => (s === 'organic' ? tr('Без метки') : s === 'referral' ? tr('Рефералы') : s === 'other' ? tr('Прочие') : s);
const PALETTE = ['#141414', '#C9BBA5', '#8A7A62', '#5B5B5B', '#E4D9C7'];

// ---- Маркетинг -------------------------------------------------------------------------------------

type Link = { code: string; name: string; channel: string; cost_usd: string | null; note: string | null; active: boolean; created_at: string;
  signups: number; signups_period: number; active_7d: number; returned: number; realtors: number; paying: number };
type Marketing = { days: number; links: Link[]; by_source: { source: string; signups: number; signups_period: number }[]; series: string[];
  daily: Record<string, number | string>[]; referrals: { referred: number; referrers: number }; app_link: string | null;
  heard?: { answer: string; total: number; period: number }[]; heard_asked?: number };
type Followups = { asked: number; answered: number; items: { answer: string; owner_kind: string; n: number }[] };
// what people answer in the bot: «Where did you hear about Kalito?» and Kiki's question the day after a call
const HEARD_NAME: Record<string, () => string> = {
  tg_channel: () => tr('Telegram-канал или группа'), friend: () => tr('Друг или знакомый'), instagram: () => 'Instagram', tiktok: () => 'TikTok',
  youtube: () => 'YouTube', google: () => 'Google', realtor: () => tr('Риелтор или хозяин'), other: () => tr('Другое'), skip: () => tr('Пропустили'),
};
const FOLLOWUP_NAME: Record<string, () => string> = {
  owner: () => tr('Ответил сам хозяин'), fee: () => tr('Посредник, просил комиссию'), taken: () => tr('Уже сдана'), no_answer: () => tr('Не ответили'), not_yet: () => tr('Ещё не звонили'),
};
const KIND_NAME: Record<string, () => string> = { owner: () => tr('хозяин'), verified: () => tr('хозяин'), realtor: () => tr('риелтор'), unknown: () => tr('не определено') };

function BotAnswers({ d }: { d: Marketing }) {
  const fu = useLoad(() => api<Followups>('/v1/admin/stats/followups'), []);
  const heard = d.heard ?? [];
  const period = heard.filter(x => x.answer !== 'skip').reduce((s, x) => s + x.period, 0);
  return (
    <div className="g2">
      <div className="card">
        <CardHead title={tr('Откуда узнали о нас')} sub={tr('вопрос в боте: за {days} дн. / всего', { days: d.days })} />
        {heard.length ? heard.map(x => (
          <div key={x.answer} className="row between" style={{ padding: '7px 0', borderBottom: '1px solid var(--line, #eee)' }}>
            <span className="sm sb6">{HEARD_NAME[x.answer]?.() ?? x.answer}</span>
            <span className="sm"><b>{num(x.period)}</b> <span className="f3">/ {num(x.total)}{x.answer !== 'skip' && period ? ` · ${Math.round((x.period / period) * 100)}%` : ''}</span></span>
          </div>
        )) : <span className="muted sm">{tr('Пока никто не ответил.')}</span>}
        {d.heard_asked ? <div className="xs f3" style={{ marginTop: 8 }}>{tr('Спросили за период: {n}', { n: num(d.heard_asked) })}</div> : null}
      </div>
      <div className="card">
        <CardHead title={tr('Как прошёл звонок')} sub={tr('вопрос Кики на следующий день после открытого контакта, 30 дней')} />
        <Loaded load={fu} rows={4}>{f => {
          const by = new Map<string, { n: number; kinds: string[] }>();
          for (const x of f.items) {
            const v = by.get(x.answer) ?? { n: 0, kinds: [] };
            v.n += x.n; v.kinds.push(`${KIND_NAME[x.owner_kind]?.() ?? x.owner_kind} ${num(x.n)}`);
            by.set(x.answer, v);
          }
          return (
            <>
              {by.size ? [...by].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => (
                <div key={k} className="row between" style={{ padding: '7px 0', borderBottom: '1px solid var(--line, #eee)' }}>
                  <span className="sm sb6">{FOLLOWUP_NAME[k]?.() ?? k}<div className="xs f3">{tr('объявление отмечено как')}: {v.kinds.join(', ')}</div></span>
                  <b className="sm">{num(v.n)}</b>
                </div>
              )) : <span className="muted sm">{tr('Пока нет ответов.')}</span>}
              <div className="xs f3" style={{ marginTop: 8 }}>{tr('Спросили: {a}, ответили: {b}. «Посредник» у объявления хозяина и «Уже сдана» попадают в жалобы на модерацию.', { a: num(f.asked), b: num(f.answered) })}</div>
            </>
          );
        }}</Loaded>
      </div>
    </div>
  );
}
const CHANNELS: Record<string, string> = { telegram: 'Telegram', instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', offline: tr('Офлайн'), partner: tr('Партнёр'), ads: tr('Реклама'), other: tr('Другое') };

export function Marketing() {
  const [days, setDays] = useState<'7' | '30' | '90'>('30');
  const [edit, setEdit] = useState<Link | 'new' | null>(null);
  const { toast } = useApp();
  const load = useLoad(() => api<Marketing>('/v1/admin/marketing?days=' + days), [days]);
  const linkOf = (d: Marketing, code: string) => (d.app_link ? `${d.app_link}?startapp=${code}` : `startapp=${code}`);
  const copy = (s: string) => navigator.clipboard.writeText(s).then(() => toast(tr('Ссылка скопирована')), () => toast(s));
  return (
    <>
      <PageHead title={tr('Маркетинг')} sub={tr('Откуда приходят пользователи: метки в ссылке на мини-приложение (startapp), рефералы и органика')}>
        <Seg value={days} onChange={setDays} options={[['7', tr('7 дней')], ['30', tr('30 дней')], ['90', tr('90 дней')]]} />
        <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Новая ссылка')}</button>
      </PageHead>
      <Loaded load={load} rows={8}>{d => {
        const period = d.by_source.reduce((s, x) => s + x.signups_period, 0);
        const tagged = d.by_source.filter(x => x.source !== 'organic').reduce((s, x) => s + x.signups_period, 0);
        const spend = d.links.reduce((s, x) => s + Number(x.cost_usd ?? 0), 0);
        const fromLinks = d.links.reduce((s, x) => s + x.signups, 0);
        return (
          <>
            {!d.app_link && <div className="note"><Icon n="info" s={16} />{tr('Чтобы получать готовые ссылки, укажите переменную TELEGRAM_APP_LINK (например https://t.me/makon_bot/app) в настройках сервера. Пока показываем только параметр startapp.')}</div>}
            <div className="g4">
              <Kpi dark icon="userplus" label={tr('Регистрации за {days} дн.', { days: d.days })} value={num(period)} note={tr('{0} с меткой', { '0': pct(tagged, period) })} />
              <Kpi icon="link" label={tr('Активных ссылок')} value={num(d.links.filter(x => x.active).length)} note={tr('{0} пришли по ним', { '0': num(fromLinks) })} />
              <Kpi icon="gift" label={tr('По приглашениям')} value={num(d.referrals.referred)} note={tr('{0} пригласивших', { '0': num(d.referrals.referrers) })} />
              <Kpi icon="coins" label={tr('Стоимость привлечения')} value={fromLinks && spend ? usd(Math.round((spend / fromLinks) * 100) / 100) : '—'} note={tr('расход {0} по ссылкам', { '0': usd(spend) })} />
            </div>
            <div className="g21">
              <div className="card">
                <CardHead title={tr('Регистрации по источникам')} sub={tr('по дням')} />
                <Bars data={d.daily} x="day" series={d.series.map((k, i) => ({ key: k, name: SOURCE_NAME(k), color: PALETTE[i % PALETTE.length] }))} stacked />
              </div>
              <div className="card">
                <CardHead title={tr('Источники')} sub={tr('за {days} дн. / всего', { days: d.days })} />
                {d.by_source.length ? d.by_source.slice(0, 10).map(x => (
                  <div key={x.source} className="row between" style={{ padding: '7px 0', borderBottom: '1px solid var(--line, #eee)' }}>
                    <span className="sm sb6">{SOURCE_NAME(x.source)}</span><span className="sm"><b>{num(x.signups_period)}</b> <span className="f3">/ {num(x.signups)}</span></span>
                  </div>
                )) : <span className="muted sm">{tr('Пока нет регистраций.')}</span>}
              </div>
            </div>
            <BotAnswers d={d} />
            <div className="card p0">
              <div style={{ padding: '14px 18px' }}><CardHead title={tr('Ссылки с метками')} sub={tr('регистрации, удержание и стоимость по каждой ссылке')} /></div>
              <div className="th" style={{ gridTemplateColumns: '1.8fr 1fr .8fr .8fr .8fr .8fr .8fr .9fr 1.1fr' }}><span>{tr('Ссылка')}</span><span>{tr('Канал')}</span><span>{tr('Регистр.')}</span><span>{tr('За период')}</span><span>{tr('Активны 7д')}</span><span>{tr('Вернулись')}</span><span>{tr('Риелторы')}</span><span>CPA</span><span></span></div>
              {d.links.map(x => (
                <div key={x.code} className="tr" style={{ gridTemplateColumns: '1.8fr 1fr .8fr .8fr .8fr .8fr .8fr .9fr 1.1fr', opacity: x.active ? 1 : 0.5 }}>
                  <span><b className="sb6">{x.name}</b><div className="xs f3 mono">{x.code}</div></span>
                  <span className="sm">{CHANNELS[x.channel] ?? x.channel}</span>
                  <b>{num(x.signups)}</b><span>{num(x.signups_period)}</span><span>{num(x.active_7d)}</span>
                  <span>{pct(x.returned, x.signups)}</span><span>{num(x.realtors)}</span>
                  <span>{x.cost_usd && x.signups ? usd(Math.round((Number(x.cost_usd) / x.signups) * 100) / 100) : '—'}</span>
                  <span className="row" style={{ gap: 6 }}>
                    <button className="btn s" onClick={() => void copy(linkOf(d, x.code))}><Icon n="copy" s={14} />{tr('Ссылка')}</button>
                    <button className="btn s" onClick={() => setEdit(x)}><Icon n="edit" s={14} /></button>
                  </span>
                </div>
              ))}
              {!d.links.length && <Empty icon="link" title={tr('Ссылок пока нет')} text={tr('Создайте ссылку для каждого канала (пост в Telegram, Instagram, листовка), чтобы видеть, откуда приходят люди.')} />}
            </div>
            {edit && <LinkForm l={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
          </>
        );
      }}</Loaded>
    </>
  );
}

function LinkForm({ l, onClose, onDone }: { l: Link | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ code: l?.code ?? '', name: l?.name ?? '', channel: l?.channel ?? 'telegram', cost: l?.cost_usd ?? '', note: l?.note ?? '', active: l?.active ?? true });
  const { busy, run } = useAction();
  const body = { name: f.name.trim(), channel: f.channel, ...(String(f.cost).trim() ? { cost_usd: toNum(String(f.cost)) } : {}), ...(f.note.trim() ? { note: f.note.trim() } : {}) };
  const save = () => run(() => (l ? patch('/v1/admin/marketing/links/' + l.code, { ...body, active: f.active }) : post('/v1/admin/marketing/links', { ...body, code: f.code.trim() })), tr('Сохранено')).then(ok => ok && onDone());
  return (
    <Dialog title={l ? l.name : tr('Новая ссылка')} onClose={onClose}>
      {!l && <label className="fl">{tr('Метка (латиница, цифры, _)')}<input className="inp mono" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toLowerCase() })} placeholder="insta_dec" /></label>}
      <label className="fl">{tr('Название')}<input className="inp" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} placeholder={tr('Пост в Instagram, декабрь')} /></label>
      <div className="g2">
        <label className="fl">{tr('Канал')}<select className="inp" value={f.channel} onChange={e => setF({ ...f, channel: e.target.value })}>{Object.entries(CHANNELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fl">{tr('Расход, $')}<input className="inp" inputMode="decimal" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} /></label>
      </div>
      <label className="fl">{tr('Заметка')}<input className="inp" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      {l && <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Активна')} />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !f.name.trim() || (!l && !/^[a-z0-9_]{2,40}$/.test(f.code))} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

// ---- Рассылки --------------------------------------------------------------------------------------

type Audience = { kinds?: string[]; langs?: string[]; active_days?: number; sources?: string[]; plans?: string[] };
type CampaignRow = { id: string; title: string; status: string; scheduled_at: string | null; started_at: string | null; finished_at: string | null; total: number;
  created_by_name: string | null; created_at: string; ab: boolean; audience: Audience; sent: number; blocked: number; failed: number; pending: number; opened: number };
type Campaign = CampaignRow & { text: string; text_b: string | null; button_text: string | null; button_path: string | null;
  variants: { variant: string; total: number; sent: number; blocked: number; failed: number; pending: number; opened: number }[]; errors: { error: string; n: number }[] };
const C_STATUS: Record<string, [string, 'dk' | 'bg' | 'tn' | 'out' | 'mu']> = { draft: [tr('Черновик'), 'out'], scheduled: [tr('Запланирована'), 'tn'], sending: [tr('Отправляется'), 'bg'], done: [tr('Отправлена'), 'dk'], cancelled: [tr('Отменена'), 'mu'] };
const KINDS: [string, string][] = [['client', tr('Клиенты')], ['owner', tr('Хозяева')], ['realtor', tr('Риелторы')]];
const LANGS: [string, string][] = [['ru', tr('Русский')], ['uz', tr('Узбекский')], ['en', tr('Английский')]];
const PATHS: [string, string][] = [['', tr('Главная')], ['feed', tr('Лента')], ['map', tr('Карта')], ['radar', tr('Радар')], ['offers', tr('Предложения')], ['profile', tr('Профиль')]];

function audienceText(a: Audience) {
  const p: string[] = [];
  if (a.kinds?.length) p.push(a.kinds.map(k => KINDS.find(x => x[0] === k)?.[1] ?? k).join(', '));
  if (a.langs?.length) p.push(a.langs.join(', ').toUpperCase());
  if (a.active_days) p.push(tr('активны за {active_days} дн.', { active_days: a.active_days }));
  if (a.sources?.length) p.push(tr('источник: ') + a.sources.join(', '));
  if (a.plans?.length) p.push(tr('тариф: ') + a.plans.join(', '));
  return p.length ? p.join(' · ') : tr('Все пользователи');
}

export function Campaigns() {
  const [open, setOpen] = useState<string | 'new' | null>(null);
  const load = useLoad(() => api<{ items: CampaignRow[]; totals_30d: { sent: number; opened: number; blocked: number } }>('/v1/admin/campaigns'), []);
  useEffect(() => {
    if (!load.data?.items.some(x => x.status === 'sending')) return;
    const t = setTimeout(load.reload, 4000);
    return () => clearTimeout(t);
  }, [load.data]);
  return (
    <>
      <PageHead title={tr('Рассылки')} sub={tr('Сообщения пользователям через бота. Получают только те, кто не отключил уведомления')}>
        <button className="btn bp" onClick={() => setOpen('new')}><Icon n="plus" s={15} />{tr('Новая рассылка')}</button>
      </PageHead>
      <Loaded load={load} rows={6}>{d => (
        <>
          <div className="g4">
            <Kpi dark icon="send" label={tr('Доставлено за 30 дн.')} value={num(d.totals_30d.sent)} />
            <Kpi icon="eye" label={tr('Открыли приложение')} value={num(d.totals_30d.opened)} note={pct(d.totals_30d.opened, d.totals_30d.sent) + tr(' от доставленных')} />
            <Kpi icon="ban" label={tr('Бот заблокирован')} value={num(d.totals_30d.blocked)} note={pct(d.totals_30d.blocked, d.totals_30d.sent + d.totals_30d.blocked)} />
            <Kpi icon="mega" label={tr('Рассылок')} value={num(d.items.length)} note={tr('{length} черновиков', { length: d.items.filter(x => x.status === 'draft').length })} />
          </div>
          <div className="card p0">
            <div className="th" style={{ gridTemplateColumns: '2fr 1fr 1.6fr .8fr .8fr .8fr 1fr' }}><span>{tr('Рассылка')}</span><span>{tr('Статус')}</span><span>{tr('Аудитория')}</span><span>{tr('Получат')}</span><span>{tr('Доставлено')}</span><span>{tr('Открыли')}</span><span>{tr('Дата')}</span></div>
            {d.items.map(x => (
              <button key={x.id} className="tr" style={{ gridTemplateColumns: '2fr 1fr 1.6fr .8fr .8fr .8fr 1fr', width: '100%', textAlign: 'left' }} onClick={() => setOpen(x.id)}>
                <span><b className="sb6">{x.title}</b>{x.ab && <> <Pill kind="tn">A/B</Pill></>}<div className="xs f3">{x.created_by_name ?? ''}</div></span>
                <span><Pill kind={C_STATUS[x.status][1]} dot={x.status === 'sending'}>{C_STATUS[x.status][0]}</Pill></span>
                <span className="sm muted">{audienceText(x.audience)}</span>
                <span>{x.total ? num(x.total) : '—'}</span><b>{num(x.sent)}</b><span>{x.sent ? `${num(x.opened)} · ${pct(x.opened, x.sent)}` : '—'}</span>
                <span className="sm muted">{dt(x.finished_at ?? x.started_at ?? x.scheduled_at ?? x.created_at)}</span>
              </button>
            ))}
            {!d.items.length && <Empty icon="mega" title={tr('Рассылок пока нет')} text={tr('Напишите сообщение, выберите аудиторию и отправьте сразу или по расписанию.')} />}
          </div>
          {open && <CampaignDialog id={open === 'new' ? null : open} onClose={() => { setOpen(null); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function toggle(list: string[] | undefined, v: string) {
  const s = new Set(list ?? []);
  if (s.has(v)) s.delete(v); else s.add(v);
  return [...s];
}

function CampaignDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const load = useLoad(() => (id ? api<Campaign>('/v1/admin/campaigns/' + id) : Promise.resolve(null)), [id]);
  return (
    <Dialog title={id ? tr('Рассылка') : tr('Новая рассылка')} onClose={onClose} side>
      {id ? <Loaded load={load}>{c => (c && c.status !== 'draft' && c.status !== 'scheduled' ? <CampaignStats c={c} onClose={onClose} /> : <CampaignForm c={c} onClose={onClose} />)}</Loaded> : <CampaignForm c={null} onClose={onClose} />}
    </Dialog>
  );
}

function CampaignStats({ c, onClose }: { c: Campaign; onClose: () => void }) {
  const { busy, run } = useAction();
  return (
    <>
      <div className="row between"><b>{c.title}</b><Pill kind={C_STATUS[c.status][1]}>{C_STATUS[c.status][0]}</Pill></div>
      <div className="sm muted">{tr('{0} · начата {1}{2}', { '0': audienceText(c.audience), '1': dt(c.started_at), '2': c.finished_at ? tr(' · завершена {0}', { '0': dt(c.finished_at) }) : '' })}</div>
      {c.variants.map(v => (
        <div key={v.variant} className="card" style={{ padding: 14 }}>
          <div className="row between"><b>{c.text_b ? tr('Вариант {0}', { '0': v.variant.toUpperCase() }) : tr('Текст')}</b><span className="xs f3">{tr('{0} получателей', { '0': num(v.total) })}</span></div>
          <p className="sm" style={{ whiteSpace: 'pre-wrap', margin: '8px 0' }}>{v.variant === 'b' ? c.text_b : c.text}</p>
          <div className="g4" style={{ gap: 8 }}>
            <div><div className="xs f3">{tr('Доставлено')}</div><b>{num(v.sent)}</b></div>
            <div><div className="xs f3">{tr('Открыли')}</div><b>{num(v.opened)}</b> <span className="xs f3">{pct(v.opened, v.sent)}</span></div>
            <div><div className="xs f3">{tr('Заблокировали')}</div><b>{num(v.blocked)}</b></div>
            <div><div className="xs f3">{tr('В очереди / ошибки')}</div><b>{num(v.pending)} / {num(v.failed)}</b></div>
          </div>
        </div>
      ))}
      {c.errors.length > 0 && <div className="note"><Icon n="alert" s={16} /><span>{tr('Ошибки: {0}', { '0': c.errors.map(e => `${e.error} (${e.n})`).join(', ') })}</span></div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        {c.status === 'sending' && <button className="btn" disabled={busy} onClick={() => void run(() => post(`/v1/admin/campaigns/${c.id}/cancel`), tr('Рассылка остановлена')).then(ok => ok && onClose())}>{tr('Остановить')}</button>}
        <button className="btn" onClick={onClose}>{tr('Закрыть')}</button>
      </div>
    </>
  );
}

/** ISO time -> value of <input type="datetime-local"> in the browser's time zone. */
const localInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function CampaignForm({ c, onClose }: { c: Campaign | null; onClose: () => void }) {
  const [f, setF] = useState({ title: c?.title ?? '', text: c?.text ?? '', ab: Boolean(c?.text_b), text_b: c?.text_b ?? '', button_text: c?.button_text ?? tr('Открыть'), button_path: c?.button_path ?? 'feed', audience: c?.audience ?? {} as Audience, at: localInput(c?.scheduled_at), test: '' });
  const [reach, setReach] = useState<{ n: number; uz: number; ru: number; en: number } | null>(null);
  const { busy, run } = useAction();
  const { toast } = useApp();
  useEffect(() => {
    const t = setTimeout(() => { post<{ n: number; uz: number; ru: number; en: number }>('/v1/admin/campaigns/estimate', { audience: f.audience }).then(setReach, () => setReach(null)); }, 300);
    return () => clearTimeout(t);
  }, [JSON.stringify(f.audience)]);
  const body = { title: f.title.trim(), text: f.text.trim(), text_b: f.ab ? f.text_b.trim() : '', button_text: f.button_text.trim(), button_path: f.button_path, audience: f.audience };
  const saveDraft = async () => {
    if (c) { await patch('/v1/admin/campaigns/' + c.id, body); return c.id; }
    const { text_b, ...rest } = body;
    return (await post<{ id: string }>('/v1/admin/campaigns', text_b ? body : rest)).id;
  };
  const launch = () => run(async () => {
    const id = await saveDraft();
    await post(`/v1/admin/campaigns/${id}/launch`, f.at ? { at: new Date(f.at).toISOString() } : {});
  }, f.at ? tr('Рассылка запланирована') : tr('Рассылка запущена')).then(ok => ok && onClose());
  const test = () => run(async () => {
    const id = await saveDraft();
    const r = await post<{ status: string; mode?: string }>(`/v1/admin/campaigns/${id}/test`, { to: f.test.trim() });
    toast(r.mode === 'log' ? tr('Бот без токена: сообщение записано в лог') : r.status === 'blocked' ? tr('Этот пользователь заблокировал бота') : tr('Тест отправлен'));
  });
  const a = f.audience;
  const setA = (patch_: Partial<Audience>) => setF({ ...f, audience: { ...a, ...patch_ } });
  const past = Boolean(f.at) && new Date(f.at).getTime() < Date.now() - 60_000;
  const valid = f.title.trim() && f.text.trim() && (!f.ab || f.text_b.trim()) && !past;
  return (
    <>
      <label className="fl">{tr('Название (видно только сотрудникам)')}<input className="inp" value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder={tr('Новые квартиры от хозяев, декабрь')} /></label>
      <label className="fl">{tr('Текст сообщения')}<textarea className="inp" rows={5} maxLength={3500} value={f.text} onChange={e => setF({ ...f, text: e.target.value })} /></label>
      <Toggle on={f.ab} onChange={v => setF({ ...f, ab: v })} label={tr('A/B-тест: второй вариант текста для половины аудитории')} />
      {f.ab && <label className="fl">{tr('Вариант B')}<textarea className="inp" rows={4} maxLength={3500} value={f.text_b} onChange={e => setF({ ...f, text_b: e.target.value })} /></label>}
      <div className="g2">
        <label className="fl">{tr('Кнопка')}<input className="inp" maxLength={40} value={f.button_text} onChange={e => setF({ ...f, button_text: e.target.value })} placeholder={tr('без кнопки, если пусто')} /></label>
        <label className="fl">{tr('Открывает экран')}<select className="inp" value={f.button_path} onChange={e => setF({ ...f, button_path: e.target.value })}>{PATHS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      <div className="fl">{tr('Кому')}
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{KINDS.map(([k, v]) => <button key={k} className={'chip' + (a.kinds?.includes(k) ? ' on' : '')} onClick={() => setA({ kinds: toggle(a.kinds, k) })}>{v}</button>)}</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{LANGS.map(([k, v]) => <button key={k} className={'chip' + (a.langs?.includes(k) ? ' on' : '')} onClick={() => setA({ langs: toggle(a.langs, k) })}>{v}</button>)}</div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{[0, 7, 30, 90].map(n => <button key={n} className={'chip' + ((a.active_days ?? 0) === n ? ' on' : '')} onClick={() => setA({ active_days: n || undefined })}>{n ? tr('Активны за {n} дн.', { n }) : tr('Любая активность')}</button>)}</div>
        <input className="inp" placeholder={tr('Источник (метки через запятую, необязательно)')} value={(a.sources ?? []).join(', ')} onChange={e => setA({ sources: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} />
      </div>
      <div className="note"><Icon n="users" s={16} /><span>{tr('Получат:')} <b>{reach ? num(reach.n) : '…'}</b>{reach && reach.n > 0 && <span className="f3"> (RU {num(reach.ru)}, UZ {num(reach.uz)}, EN {num(reach.en)})</span>}</span></div>
      <div className="g2">
        <label className="fl">{tr('Тест на свой Telegram')}<input className="inp" value={f.test} onChange={e => setF({ ...f, test: e.target.value })} placeholder={tr('@username, открывавший мини-приложение')} /></label>
        <label className="fl">{tr('Отправить позже (необязательно)')}<input className="inp" type="datetime-local" value={f.at} min={localInput(new Date().toISOString())} onChange={e => setF({ ...f, at: e.target.value })} />{past && <span className="xs" style={{ color: 'var(--bad)' }}>{tr('Это время уже прошло')}</span>}</label>
      </div>
      <div className="row" style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        {c && <button className="btn" disabled={busy} onClick={() => void run(() => post(`/v1/admin/campaigns/${c.id}/cancel`), tr('Отменено')).then(ok => ok && onClose())}>{tr('Отменить')}</button>}
        <button className="btn" disabled={busy || !valid || !f.test.trim()} onClick={() => void test()}><Icon n="send" s={14} />{tr('Тест')}</button>
        <button className="btn" disabled={busy || !valid} onClick={() => void run(saveDraft, tr('Черновик сохранён')).then(ok => ok && onClose())}>{tr('Сохранить черновик')}</button>
        <button className="btn bp" disabled={busy || !valid || !reach?.n} onClick={() => void launch()}>{f.at ? tr('Запланировать') : tr('Отправить {0}', { '0': reach ? num(reach.n) : '' })}</button>
      </div>
    </>
  );
}

// ---- Промокоды и рефералы --------------------------------------------------------------------------

type Promo = { code: string; plan: string; plan_name: string | null; days: number; max_uses: number | null; used: number; valid_until: string | null; only_new: boolean; note: string | null; active: boolean; created_at: string };
type PromoData = { codes: Promo[]; recent: { code: string; created_at: string; account_id: string; first_name: string; last_name: string; username: string | null }[];
  referrers: { id: string; first_name: string; last_name: string; username: string | null; ref_code: string | null; invited: number; active: number; realtors: number }[];
  daily: { day: string; redemptions: number; referrals: number }[] };

export function Promo() {
  const [tab, setTab] = useState<'codes' | 'refs'>('codes');
  const [edit, setEdit] = useState<Promo | 'new' | null>(null);
  const load = useLoad(async () => {
    const [d, plans] = await Promise.all([api<PromoData>('/v1/admin/promo'), api<{ items: { code: string; name: string }[] }>('/v1/admin/plans')]);
    return { ...d, plans: plans.items };
  }, []);
  return (
    <>
      <PageHead title={tr('Промокоды и рефералы')} sub={tr('Промокод даёт тариф на N дней (оплаты пока нет). Рефералы: пользователь делится своей ссылкой из профиля')}>
        <Seg value={tab} onChange={setTab} options={[['codes', tr('Промокоды')], ['refs', tr('Рефералы')]]} />
        {tab === 'codes' && <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Промокод')}</button>}
      </PageHead>
      <Loaded load={load} rows={6}>{d => (
        <>
          <div className="g4">
            <Kpi dark icon="gift" label={tr('Активных промокодов')} value={num(d.codes.filter(x => x.active).length)} />
            <Kpi icon="check" label={tr('Активаций всего')} value={num(d.codes.reduce((s, x) => s + x.used, 0))} />
            <Kpi icon="userplus" label={tr('Приглашено')} value={num(d.referrers.reduce((s, x) => s + x.invited, 0))} note={tr('{0} пригласивших', { '0': num(d.referrers.length) })} />
            <Kpi icon="users" label={tr('Из них активны')} value={num(d.referrers.reduce((s, x) => s + x.active, 0))} note={tr('заходили после первого дня')} />
          </div>
          <div className="card">
            <CardHead title={tr('Активации и приглашения')} sub={tr('30 дней')} />
            <Lines data={d.daily} x="day" series={[{ key: 'redemptions', name: tr('Промокоды') }, { key: 'referrals', name: tr('Приглашения'), color: '#C9BBA5' }]} />
          </div>
          {tab === 'codes' ? (
            <div className="g21">
              <div className="card p0">
                <div className="th" style={{ gridTemplateColumns: '1.2fr 1fr .7fr 1fr 1fr .6fr' }}><span>{tr('Код')}</span><span>{tr('Тариф')}</span><span>{tr('Дней')}</span><span>{tr('Использовано')}</span><span>{tr('До')}</span><span></span></div>
                {d.codes.map(x => (
                  <div key={x.code} className="tr" style={{ gridTemplateColumns: '1.2fr 1fr .7fr 1fr 1fr .6fr', opacity: x.active ? 1 : 0.5 }}>
                    <span><b className="mono">{x.code}</b>{x.only_new && <div className="xs f3">{tr('только новым')}</div>}</span>
                    <span className="sm">{x.plan_name ?? x.plan}</span><span>{x.days}</span>
                    <span>{num(x.used)}{x.max_uses ? ` / ${num(x.max_uses)}` : ''}</span>
                    <span className="sm muted">{x.valid_until ? dt(x.valid_until, false) : tr('без срока')}</span>
                    <span><button className="btn s" onClick={() => setEdit(x)}><Icon n="edit" s={14} /></button></span>
                  </div>
                ))}
                {!d.codes.length && <Empty icon="gift" title={tr('Промокодов нет')} text={tr('Например START30: 30 дней тарифа «Профи» первым риелторам.')} />}
              </div>
              <div className="card">
                <CardHead title={tr('Последние активации')} />
                {d.recent.length ? d.recent.slice(0, 15).map(x => (
                  <div key={x.code + x.account_id} className="row between" style={{ padding: '6px 0' }}><span className="sm">{fullName(x)}</span><span className="xs f3"><span className="mono">{x.code}</span> · {dt(x.created_at)}</span></div>
                )) : <span className="muted sm">{tr('Пока никто не активировал.')}</span>}
              </div>
            </div>
          ) : (
            <div className="card p0">
              <div className="th" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr' }}><span>{tr('Пригласивший')}</span><span>{tr('Код')}</span><span>{tr('Пришли')}</span><span>{tr('Активны')}</span><span>{tr('Риелторов')}</span></div>
              {d.referrers.map(x => (
                <div key={x.id} className="tr" style={{ gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr' }}>
                  <span className="sb6">{fullName(x)}</span><span className="mono sm">{x.ref_code}</span><b>{num(x.invited)}</b><span>{num(x.active)}</span><span>{num(x.realtors)}</span>
                </div>
              ))}
              {!d.referrers.length && <Empty icon="userplus" title={tr('Приглашений пока нет')} text={tr('Ссылка-приглашение есть у каждого пользователя в профиле мини-приложения.')} />}
            </div>
          )}
          {edit && <PromoForm p={edit === 'new' ? null : edit} plans={d.plans} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function PromoForm({ p, plans, onClose, onDone }: { p: Promo | null; plans: { code: string; name: string }[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ code: p?.code ?? '', plan: p?.plan ?? plans.find(x => x.code !== 'free')?.code ?? 'paid', days: String(p?.days ?? 30), max: p?.max_uses ? String(p.max_uses) : '',
    until: p?.valid_until?.slice(0, 10) ?? '', only_new: p?.only_new ?? false, note: p?.note ?? '', active: p?.active ?? true });
  const { busy, run } = useAction();
  const save = () => run(() => (p
    ? patch('/v1/admin/promo/' + p.code, { max_uses: f.max ? toNum(f.max) : null, valid_until: f.until || null, note: f.note, active: f.active })
    : post('/v1/admin/promo', { code: f.code.trim().toUpperCase(), plan: f.plan, days: toNum(f.days), only_new: f.only_new, ...(f.max ? { max_uses: toNum(f.max) } : {}), ...(f.until ? { valid_until: f.until } : {}), ...(f.note ? { note: f.note } : {}) })), tr('Сохранено')).then(ok => ok && onDone());
  return (
    <Dialog title={p ? p.code : tr('Новый промокод')} onClose={onClose}>
      {!p && <>
        <label className="fl">{tr('Код')}<input className="inp mono" value={f.code} onChange={e => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="START30" /></label>
        <div className="g2">
          <label className="fl">{tr('Тариф')}<select className="inp" value={f.plan} onChange={e => setF({ ...f, plan: e.target.value })}>{plans.map(x => <option key={x.code} value={x.code}>{x.name}</option>)}</select></label>
          <label className="fl">{tr('Дней')}<input className="inp" inputMode="numeric" value={f.days} onChange={e => setF({ ...f, days: e.target.value })} /></label>
        </div>
        <Toggle on={f.only_new} onChange={v => setF({ ...f, only_new: v })} label={tr('Только для тех, у кого не было подписки')} />
      </>}
      <div className="g2">
        <label className="fl">{tr('Лимит активаций')}<input className="inp" inputMode="numeric" value={f.max} onChange={e => setF({ ...f, max: e.target.value })} placeholder={tr('без лимита')} /></label>
        <label className="fl">{tr('Действует до')}<input className="inp" type="date" value={f.until} onChange={e => setF({ ...f, until: e.target.value })} /></label>
      </div>
      <label className="fl">{tr('Заметка')}<input className="inp" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></label>
      {p && <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Активен')} />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || (!p && (!/^[A-Z0-9_-]{3,32}$/.test(f.code) || !(Number(f.days) >= 1)))} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

// ---- Подборки и баннеры ----------------------------------------------------------------------------

type Collection = { id: number; slug: string; title_ru: string; title_uz: string | null; title_en: string | null; subtitle_ru: string | null; subtitle_uz: string | null; subtitle_en: string | null;
  query: string; cover: string | null; sort: number; active: boolean; opens: number; count: number };
type Banner = { id: number; title_ru: string; title_uz: string | null; title_en: string | null; text_ru: string | null; text_uz: string | null; text_en: string | null; image: string | null;
  action: string; target: string | null; placement: string; langs: string[]; starts_at: string | null; ends_at: string | null; experiment: string | null; variant: string | null;
  sort: number; active: boolean; views: number; clicks: number; views_7d: number; clicks_7d: number; ctr: number | null };
type District = { id: number; name_ru: string };

export function Collections() {
  const { query } = useLocation();
  const tab: 'collections' | 'banners' = query.get('tab') === 'banners' ? 'banners' : 'collections';
  const setTab = (v: 'collections' | 'banners') => setQuery({ tab: v === 'collections' ? undefined : v });
  const [editC, setEditC] = useState<Collection | 'new' | null>(null);
  const [editB, setEditB] = useState<Banner | 'new' | null>(null);
  const load = useLoad(async () => {
    const [c, b, d, e] = await Promise.all([api<{ items: Collection[] }>('/v1/admin/collections'), api<{ items: Banner[]; daily: { day: string; views: number; clicks: number }[] }>('/v1/admin/banners'),
      api<{ items: District[] }>('/v1/admin/districts'), api<{ items: { key: string; name: string; status: string; variants: { key: string; name: string }[] }[] }>('/v1/admin/experiments').catch(() => ({ items: [] }))]);
    return { collections: c.items, banners: b.items, daily: b.daily, districts: d.items, experiments: e.items };
  }, []);
  return (
    <>
      <PageHead title={tr('Подборки и баннеры')} sub={tr('Что видят пользователи мини-приложения над лентой. Подборка обновляется сама: это сохранённый фильтр')}>
        <Seg value={tab} onChange={setTab} options={[['collections', tr('Подборки')], ['banners', tr('Баннеры')]]} />
        <button className="btn bp" onClick={() => (tab === 'collections' ? setEditC('new') : setEditB('new'))}><Icon n="plus" s={15} />{tab === 'collections' ? tr('Подборка') : tr('Баннер')}</button>
      </PageHead>
      <Loaded load={load} rows={6}>{d => {
        const views = d.banners.reduce((s, x) => s + x.views_7d, 0), clicks = d.banners.reduce((s, x) => s + x.clicks_7d, 0);
        return (
          <>
            <div className="g4">
              <Kpi dark icon="image" label={tr('Подборок в приложении')} value={num(d.collections.filter(x => x.active && x.count > 0).length)} note={tr('{0} всего', { '0': num(d.collections.length) })} />
              <Kpi icon="eye" label={tr('Открытий подборок')} value={num(d.collections.reduce((s, x) => s + x.opens, 0))} />
              <Kpi icon="flag" label={tr('Показы баннеров, 7 дн.')} value={num(views)} note={tr('{0} активных', { '0': num(d.banners.filter(x => x.active).length) })} />
              <Kpi icon="target" label={tr('CTR баннеров, 7 дн.')} value={pct(clicks, views)} note={tr('{0} нажатий', { '0': num(clicks) })} />
            </div>
            {tab === 'collections' ? (
              <div className="card p0">
                <div className="th" style={{ gridTemplateColumns: '2fr 2fr .8fr .8fr .6fr .5fr' }}><span>{tr('Подборка')}</span><span>{tr('Фильтр')}</span><span>{tr('Квартир')}</span><span>{tr('Открытий')}</span><span>{tr('Порядок')}</span><span></span></div>
                {d.collections.map(x => (
                  <div key={x.id} className="tr" style={{ gridTemplateColumns: '2fr 2fr .8fr .8fr .6fr .5fr', opacity: x.active ? 1 : 0.5 }}>
                    <span><b className="sb6">{x.title_ru}</b><div className="xs f3">{x.subtitle_ru ?? x.slug}</div></span>
                    <span className="sm muted">{queryText(x.query, d.districts)}</span>
                    <b>{num(x.count)}</b><span>{num(x.opens)}</span><span>{x.sort}</span>
                    <span><button className="btn s" onClick={() => setEditC(x)}><Icon n="edit" s={14} /></button></span>
                  </div>
                ))}
                {!d.collections.length && <Empty icon="image" title={tr('Подборок нет')} text={tr('Например «От хозяев до $500» или «Рядом с метро в Юнусабаде».')} />}
              </div>
            ) : (
              <>
                <div className="card">
                  <CardHead title={tr('Показы и нажатия')} sub={tr('все баннеры, 30 дней')} />
                  <Lines data={d.daily} x="day" series={[{ key: 'views', name: tr('Показы') }, { key: 'clicks', name: tr('Нажатия'), color: '#C9BBA5' }]} />
                </div>
                <div className="card p0">
                  <div className="th" style={{ gridTemplateColumns: '2fr 1fr 1.2fr 1fr .8fr .8fr .7fr .5fr' }}><span>{tr('Баннер')}</span><span>{tr('Место')}</span><span>{tr('Действие')}</span><span>{tr('Период')}</span><span>{tr('Показы')}</span><span>{tr('Нажатия')}</span><span>CTR</span><span></span></div>
                  {d.banners.map(x => (
                    <div key={x.id} className="tr" style={{ gridTemplateColumns: '2fr 1fr 1.2fr 1fr .8fr .8fr .7fr .5fr', opacity: x.active ? 1 : 0.5 }}>
                      <span><b className="sb6">{x.title_ru}</b>{x.experiment && <div className="xs f3">A/B {x.experiment} · {x.variant}</div>}</span>
                      <span className="sm">{PLACEMENT[x.placement]}</span>
                      <span className="sm muted">{ACTION[x.action]}{x.target ? ': ' + x.target : ''}</span>
                      <span className="xs muted">{x.starts_at || x.ends_at ? `${x.starts_at ? dt(x.starts_at, false) : '…'} – ${x.ends_at ? dt(x.ends_at, false) : '…'}` : tr('всегда')}</span>
                      <span>{num(x.views)}</span><span>{num(x.clicks)}</span><b>{x.ctr === null ? '—' : x.ctr + '%'}</b>
                      <span><button className="btn s" onClick={() => setEditB(x)}><Icon n="edit" s={14} /></button></span>
                    </div>
                  ))}
                  {!d.banners.length && <Empty icon="flag" title={tr('Баннеров нет')} text={tr('Баннер над лентой может вести в подборку, на экран приложения или на сайт.')} />}
                </div>
              </>
            )}
            {editC && <CollectionForm c={editC === 'new' ? null : editC} districts={d.districts} onClose={() => setEditC(null)} onDone={() => { setEditC(null); load.reload(); }} />}
            {editB && <BannerForm b={editB === 'new' ? null : editB} collections={d.collections} experiments={d.experiments} onClose={() => setEditB(null)} onDone={() => { setEditB(null); load.reload(); }} />}
          </>
        );
      }}</Loaded>
    </>
  );
}
const PLACEMENT: Record<string, string> = { feed: tr('Лента'), map: tr('Карта'), radar: tr('Радар') };
const ACTION: Record<string, string> = { none: tr('Без перехода'), collection: tr('Подборка'), path: tr('Экран'), url: tr('Ссылка') };

function queryText(query: string, districts: District[]) {
  const q = new URLSearchParams(query);
  const p: string[] = [];
  const ds = q.get('district_in')?.split(',').map(Number);
  if (ds?.length) p.push(ds.map(id => districts.find(d => d.id === id)?.name_ru ?? id).join(', '));
  const rooms = q.get('rooms_in');
  if (rooms) p.push(rooms.split(',').map(r => (r === '0' ? tr('студия') : r)).join('/') + tr(' комн.'));
  if (q.get('price_min')) p.push(tr('от $') + q.get('price_min'));
  if (q.get('price_max')) p.push(tr('до $') + q.get('price_max'));
  if (q.get('owners_only')) p.push(tr('только хозяева'));
  if (q.get('pick') === 'week') p.push(tr('выгодные недели'));
  if (q.get('complex')) p.push(tr('ЖК #') + q.get('complex'));
  return p.length ? p.join(' · ') : tr('Все квартиры');
}

function CollectionForm({ c, districts, onClose, onDone }: { c: Collection | null; districts: District[]; onClose: () => void; onDone: () => void }) {
  const q0 = new URLSearchParams(c?.query ?? '');
  const [f, setF] = useState({
    slug: c?.slug ?? '', title_ru: c?.title_ru ?? '', title_uz: c?.title_uz ?? '', title_en: c?.title_en ?? '', subtitle_ru: c?.subtitle_ru ?? '', subtitle_uz: c?.subtitle_uz ?? '', subtitle_en: c?.subtitle_en ?? '',
    cover: c?.cover ?? '', sort: String(c?.sort ?? 0), active: c?.active ?? true,
    districts: q0.get('district_in')?.split(',').filter(Boolean) ?? [], rooms: q0.get('rooms_in')?.split(',').filter(Boolean) ?? [],
    price_min: q0.get('price_min') ?? '', price_max: q0.get('price_max') ?? '', owners: Boolean(q0.get('owners_only')), week: q0.get('pick') === 'week', sort_by: q0.get('sort') ?? 'new',
  });
  const [count, setCount] = useState<number | null>(null);
  const { busy, run, fieldError } = useAction();
  const query = new URLSearchParams();
  if (f.districts.length) query.set('district_in', f.districts.join(','));
  if (f.rooms.length) query.set('rooms_in', f.rooms.join(','));
  if (f.price_min) query.set('price_min', f.price_min);
  if (f.price_max) query.set('price_max', f.price_max);
  if (f.owners) query.set('owners_only', '1');
  if (f.week) query.set('pick', 'week');
  if (f.sort_by !== 'new') query.set('sort', f.sort_by);
  const qs = query.toString();
  useEffect(() => {
    const t = setTimeout(() => { post<{ count: number }>('/v1/admin/collections/preview', { query: qs }).then(r => setCount(r.count), () => setCount(null)); }, 300);
    return () => clearTimeout(t);
  }, [qs]);
  const body = { title_ru: f.title_ru.trim(), title_uz: f.title_uz.trim(), title_en: f.title_en.trim(), subtitle_ru: f.subtitle_ru.trim(), subtitle_uz: f.subtitle_uz.trim(), subtitle_en: f.subtitle_en.trim(),
    cover: f.cover.trim(), sort: Number(f.sort) || 0, query: qs };
  const coverErr = f.cover.trim() && !isHttps(f.cover) ? tr('Нужна ссылка, начинающаяся с https://') : fieldError('cover');
  const slugErr = fieldError('slug');
  const save = () => run(() => (c ? patch('/v1/admin/collections/' + c.id, { ...body, active: f.active })
    : post('/v1/admin/collections', Object.fromEntries(Object.entries({ ...body, slug: f.slug.trim() }).filter(([, v]) => v !== '')))), tr('Сохранено')).then(ok => ok && onDone());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog title={c ? c.title_ru : tr('Новая подборка')} onClose={onClose} side>
      {!c && <label className="fl">{tr('Адрес (латиница)')}<input className={'inp mono' + (slugErr ? ' bad' : '')} value={f.slug} onChange={e => setF({ ...f, slug: e.target.value.toLowerCase() })} placeholder="owners-cheap" /><FieldErr text={slugErr} /></label>}
      <label className="fl">{tr('Название, RU')}<input className="inp" value={f.title_ru} onChange={set('title_ru')} placeholder={tr('От хозяев до $500')} /></label>
      <div className="g2">
        <label className="fl">UZ<input className="inp" value={f.title_uz} onChange={set('title_uz')} /></label>
        <label className="fl">EN<input className="inp" value={f.title_en} onChange={set('title_en')} /></label>
      </div>
      <label className="fl">{tr('Подзаголовок, RU')}<input className="inp" value={f.subtitle_ru} onChange={set('subtitle_ru')} /></label>
      <div className="g2">
        <label className="fl">UZ<input className="inp" value={f.subtitle_uz} onChange={set('subtitle_uz')} /></label>
        <label className="fl">EN<input className="inp" value={f.subtitle_en} onChange={set('subtitle_en')} /></label>
      </div>
      <div className="fl">{tr('Районы')}
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>{districts.map(d => <button key={d.id} className={'chip' + (f.districts.includes(String(d.id)) ? ' on' : '')} onClick={() => setF({ ...f, districts: toggle(f.districts, String(d.id)) })}>{d.name_ru}</button>)}</div>
      </div>
      <div className="fl">{tr('Комнат')}
        <div className="row" style={{ gap: 6 }}>{['0', '1', '2', '3', '4', '5'].map(r => <button key={r} className={'chip' + (f.rooms.includes(r) ? ' on' : '')} onClick={() => setF({ ...f, rooms: toggle(f.rooms, r) })}>{r === '0' ? tr('Студия') : r === '5' ? '5+' : r}</button>)}</div>
      </div>
      <div className="g2">
        <label className="fl">{tr('Цена от, $')}<input className="inp" inputMode="numeric" value={f.price_min} onChange={set('price_min')} /></label>
        <label className="fl">{tr('Цена до, $')}<input className="inp" inputMode="numeric" value={f.price_max} onChange={set('price_max')} /></label>
      </div>
      <Toggle on={f.owners} onChange={v => setF({ ...f, owners: v })} label={tr('Только от хозяев')} />
      <Toggle on={f.week} onChange={v => setF({ ...f, week: v })} label={tr('Только выгодные (ниже рынка, свежие)')} />
      <label className="fl">{tr('Сортировка')}<select className="inp" value={f.sort_by} onChange={set('sort_by')}><option value="new">{tr('Сначала новые')}</option><option value="price_asc">{tr('Сначала дешёвые')}</option><option value="market">{tr('Ниже рынка')}</option></select></label>
      <div className="note"><Icon n="home" s={16} /><span>{tr('Сейчас подходит квартир:')} <b>{count === null ? '…' : num(count)}</b>{tr('. Пустая подборка в приложении не показывается.')}</span></div>
      <div className="g2">
        <label className="fl">{tr('Обложка (https-ссылка)')}<input className={'inp' + (coverErr ? ' bad' : '')} value={f.cover} onChange={set('cover')} /><FieldErr text={coverErr} /></label>
        <label className="fl">{tr('Порядок')}<input className="inp" inputMode="numeric" value={f.sort} onChange={set('sort')} /></label>
      </div>
      {c && <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Показывать в приложении')} />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !f.title_ru.trim() || (!c && !/^[a-z0-9-]{2,60}$/.test(f.slug))} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

function BannerForm({ b, collections, experiments, onClose, onDone }: { b: Banner | null; collections: Collection[]; experiments: { key: string; name: string; status: string; variants: { key: string; name: string }[] }[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    title_ru: b?.title_ru ?? '', title_uz: b?.title_uz ?? '', title_en: b?.title_en ?? '', text_ru: b?.text_ru ?? '', text_uz: b?.text_uz ?? '', text_en: b?.text_en ?? '',
    image: b?.image ?? '', action: b?.action ?? 'collection', target: b?.target ?? '', placement: b?.placement ?? 'feed', langs: b?.langs ?? ['uz', 'ru', 'en'],
    starts_at: b?.starts_at?.slice(0, 10) ?? '', ends_at: b?.ends_at?.slice(0, 10) ?? '', experiment: b?.experiment ?? '', variant: b?.variant ?? '', sort: String(b?.sort ?? 0), active: b?.active ?? true,
  });
  const { busy, run, fieldError } = useAction();
  const exp = experiments.find(e => e.key === f.experiment);
  // checked here first; the API answer (details.field) lands under the same fields
  const imageErr = f.image.trim() && !isHttps(f.image) ? tr('Нужна ссылка, начинающаяся с https://') : fieldError('image');
  const targetErr = f.action === 'url' && f.target.trim() && !isHttps(f.target) ? tr('Ссылка должна начинаться с https:// (http:// небезопасна)') : fieldError('target');
  const body = { ...f, title_ru: f.title_ru.trim(), target: f.action === 'none' ? '' : f.target.trim(), sort: Number(f.sort) || 0, variant: f.experiment ? f.variant : '' };
  const save = () => run(() => (b ? patch('/v1/admin/banners/' + b.id, body)
    : post('/v1/admin/banners', Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== '' && k !== 'active')))), tr('Сохранено')).then(ok => ok && onDone());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog title={b ? b.title_ru : tr('Новый баннер')} onClose={onClose} side>
      <label className="fl">{tr('Заголовок, RU')}<input className="inp" maxLength={80} value={f.title_ru} onChange={set('title_ru')} /></label>
      <div className="g2">
        <label className="fl">UZ<input className="inp" maxLength={80} value={f.title_uz} onChange={set('title_uz')} /></label>
        <label className="fl">EN<input className="inp" maxLength={80} value={f.title_en} onChange={set('title_en')} /></label>
      </div>
      <label className="fl">{tr('Текст, RU')}<input className="inp" maxLength={200} value={f.text_ru} onChange={set('text_ru')} /></label>
      <div className="g2">
        <label className="fl">UZ<input className="inp" maxLength={200} value={f.text_uz} onChange={set('text_uz')} /></label>
        <label className="fl">EN<input className="inp" maxLength={200} value={f.text_en} onChange={set('text_en')} /></label>
      </div>
      <label className="fl">{tr('Картинка (https-ссылка, необязательно)')}<input className={'inp' + (imageErr ? ' bad' : '')} value={f.image} onChange={set('image')} aria-invalid={Boolean(imageErr)} /><FieldErr text={imageErr} /></label>
      <div className="g2">
        <label className="fl">{tr('Где показывать')}<select className="inp" value={f.placement} onChange={set('placement')}>{Object.entries(PLACEMENT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label className="fl">{tr('При нажатии')}<select className="inp" value={f.action} onChange={e => setF({ ...f, action: e.target.value, target: '' })}>{Object.entries(ACTION).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
      </div>
      {f.action === 'collection' && <label className="fl">{tr('Подборка')}<select className="inp" value={f.target} onChange={set('target')}><option value="">—</option>{collections.map(c => <option key={c.slug} value={c.slug}>{c.title_ru}</option>)}</select></label>}
      {f.action === 'path' && <label className="fl">{tr('Экран')}<select className="inp" value={f.target} onChange={set('target')}><option value="">—</option>{PATHS.filter(p => p[0]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>}
      {f.action === 'url' && <label className="fl">{tr('Ссылка')}<input className={'inp' + (targetErr ? ' bad' : '')} value={f.target} onChange={set('target')} placeholder="https://" inputMode="url" aria-invalid={Boolean(targetErr)} /><FieldErr text={targetErr} /></label>}
      {f.action !== 'url' && f.action !== 'none' && <FieldErr text={fieldError('target')} />}
      <div className="fl">{tr('Языки')}<div className="row" style={{ gap: 6 }}>{LANGS.map(([k, v]) => <button key={k} className={'chip' + (f.langs.includes(k) ? ' on' : '')} onClick={() => setF({ ...f, langs: toggle(f.langs, k) })}>{v}</button>)}</div></div>
      <div className="g2">
        <label className="fl">{tr('Показывать с')}<input className="inp" type="date" value={f.starts_at} onChange={set('starts_at')} /></label>
        <label className="fl">{tr('по')}<input className="inp" type="date" value={f.ends_at} onChange={set('ends_at')} /></label>
      </div>
      <div className="g2">
        <label className="fl">{tr('A/B-тест')}<select className="inp" value={f.experiment} onChange={e => setF({ ...f, experiment: e.target.value, variant: '' })}><option value="">{tr('Показывать всем')}</option>{experiments.map(e => <option key={e.key} value={e.key}>{e.name}</option>)}</select></label>
        {exp && <label className="fl">{tr('Только варианту')}<select className="inp" value={f.variant} onChange={set('variant')}><option value="">—</option>{exp.variants.map(v => <option key={v.key} value={v.key}>{v.name}</option>)}</select></label>}
      </div>
      <label className="fl">{tr('Порядок')}<input className="inp" inputMode="numeric" value={f.sort} onChange={set('sort')} /></label>
      {b && <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Активен')} />}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !f.title_ru.trim() || !f.langs.length || (f.action !== 'none' && !f.target) || (Boolean(f.experiment) && !f.variant) || Boolean(imageErr && !fieldError('image')) || Boolean(targetErr && !fieldError('target'))} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

// ---- A/B-тесты -------------------------------------------------------------------------------------

type ExpVariant = { key: string; name: string; weight: number; params?: Record<string, unknown>; exposures: number; conversions: number; rate: number | null; p_value: number | null };
type Experiment = { key: string; name: string; hypothesis: string | null; variants: ExpVariant[]; metric: string; status: 'draft' | 'running' | 'stopped'; winner: string | null; started_at: string | null; stopped_at: string | null; created_at: string };
const E_STATUS: Record<string, [string, 'dk' | 'bg' | 'out']> = { draft: [tr('Черновик'), 'out'], running: [tr('Идёт'), 'bg'], stopped: [tr('Завершён'), 'dk'] };

export function AbTests() {
  const [edit, setEdit] = useState<Experiment | 'new' | null>(null);
  const { busy, run } = useAction();
  const load = useLoad(() => api<{ items: Experiment[] }>('/v1/admin/experiments'), []);
  const act = (e: Experiment, action: 'start' | 'stop', winner?: string) => run(() => post(`/v1/admin/experiments/${e.key}/${action}`, winner ? { winner } : {}), action === 'start' ? tr('Тест запущен') : tr('Тест завершён')).then(ok => ok && load.reload());
  return (
    <>
      <PageHead title={tr('A/B-тесты')} sub={tr('Пользователь всегда попадает в один и тот же вариант. Показ и целевое действие считает мини-приложение (например, нажатие на баннер)')}>
        <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Новый тест')}</button>
      </PageHead>
      <Loaded load={load} rows={6}>{d => (
        <>
          <div className="g4">
            <Kpi dark icon="flask" label={tr('Идут сейчас')} value={num(d.items.filter(x => x.status === 'running').length)} />
            <Kpi icon="check" label={tr('Завершено')} value={num(d.items.filter(x => x.status === 'stopped').length)} />
            <Kpi icon="users" label={tr('Участников')} value={num(d.items.reduce((s, x) => s + x.variants.reduce((a, v) => a + v.exposures, 0), 0))} />
            <Kpi icon="target" label={tr('Целевых действий')} value={num(d.items.reduce((s, x) => s + x.variants.reduce((a, v) => a + v.conversions, 0), 0))} />
          </div>
          {d.items.map(e => {
            const best = e.variants.slice(1).find(v => v.p_value !== null && v.p_value < 0.05 && (v.rate ?? 0) > (e.variants[0].rate ?? 0));
            return (
              <div key={e.key} className="card">
                <CardHead title={e.name} sub={<><span className="mono">{e.key}</span> · {e.metric}{e.started_at ? tr(' · с {0}', { '0': dt(e.started_at, false) }) : ''}</>}>
                  <div className="row" style={{ gap: 8 }}>
                  <Pill kind={E_STATUS[e.status][1]} dot={e.status === 'running'}>{E_STATUS[e.status][0]}</Pill>
                  {e.status === 'draft' && <button className="btn s" onClick={() => setEdit(e)}><Icon n="edit" s={14} /></button>}
                  {e.status !== 'running' && <button className="btn s" disabled={busy} onClick={() => void act(e, 'start')}><Icon n="play" s={14} />{e.status === 'stopped' ? tr('Возобновить') : tr('Запустить')}</button>}
                  {e.status === 'running' && <button className="btn s" disabled={busy} onClick={() => void act(e, 'stop', best?.key)}><Icon n="pause" s={14} />{tr('Завершить')}</button>}
                  </div>
                </CardHead>
                {e.hypothesis && <p className="sm muted" style={{ marginTop: 0 }}>{e.hypothesis}</p>}
                <div className="g21">
                  <div>
                    <div className="th" style={{ gridTemplateColumns: '1.6fr .7fr 1fr 1fr .9fr .9fr' }}><span>{tr('Вариант')}</span><span>{tr('Доля')}</span><span>{tr('Участники')}</span><span>{tr('Действия')}</span><span>{tr('Конверсия')}</span><span>p-value</span></div>
                    {e.variants.map((v, i) => (
                      <div key={v.key} className="tr" style={{ gridTemplateColumns: '1.6fr .7fr 1fr 1fr .9fr .9fr' }}>
                        <span><b className="sb6">{v.name}</b> <span className="xs f3 mono">{v.key}</span>{i === 0 && <div className="xs f3">{tr('контроль')}</div>}{e.winner === v.key && <div className="xs"><Pill kind="dk">{tr('победитель')}</Pill></div>}</span>
                        <span>{v.weight}%</span><span>{num(v.exposures)}</span><span>{num(v.conversions)}</span><b>{v.rate === null ? '—' : v.rate + '%'}</b>
                        <span className="sm">{v.p_value === null ? '—' : v.p_value < 0.05 ? <b>{v.p_value}</b> : v.p_value}</span>
                      </div>
                    ))}
                    <p className="xs f3">{tr('p-value < 0.05: разница с контролем, скорее всего, не случайна. Нужно хотя бы несколько сотен участников в каждом варианте.')}</p>
                  </div>
                  <Bars data={e.variants.map(v => ({ name: v.name, rate: v.rate ?? 0 }))} x="name" series={[{ key: 'rate', name: tr('Конверсия, %') }]} legend={false} height={180} />
                </div>
              </div>
            );
          })}
          {!d.items.length && <div className="card"><Empty icon="flask" title={tr('Тестов пока нет')} text={tr('Создайте тест, затем привяжите к его вариантам баннеры (Подборки и баннеры) или используйте A/B в рассылке.')} /></div>}
          {edit && <ExperimentForm e={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function ExperimentForm({ e, onClose, onDone }: { e: Experiment | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ key: e?.key ?? '', name: e?.name ?? '', hypothesis: e?.hypothesis ?? '', metric: e?.metric ?? tr('Нажатие на баннер'),
    variants: e?.variants.map(v => ({ key: v.key, name: v.name, weight: String(v.weight) })) ?? [{ key: 'a', name: tr('Контроль'), weight: '50' }, { key: 'b', name: tr('Вариант B'), weight: '50' }] });
  const { busy, run, fieldError } = useAction();
  const variants = f.variants.map(v => ({ key: v.key.trim(), name: v.name.trim(), weight: Number(v.weight) || 0 }));
  const shares = sharesError(variants.map(v => v.weight));
  const body = { name: f.name.trim(), hypothesis: f.hypothesis.trim() || undefined, metric: f.metric.trim() || undefined, variants };
  const save = () => run(() => (e ? patch('/v1/admin/experiments/' + e.key, body) : post('/v1/admin/experiments', { ...body, key: f.key.trim() })), tr('Сохранено')).then(ok => ok && onDone());
  const setV = (i: number, k: 'key' | 'name' | 'weight', val: string) => setF({ ...f, variants: f.variants.map((v, j) => (j === i ? { ...v, [k]: val } : v)) });
  const valid = f.name.trim() && (e || /^[a-z0-9_]{2,40}$/.test(f.key)) && variants.length >= 2 && variants.every(v => /^[a-z0-9_]+$/.test(v.key) && v.name && v.weight >= 1) && !shares;
  return (
    <Dialog title={e ? e.name : tr('Новый A/B-тест')} onClose={onClose}>
      {!e && <label className="fl">{tr('Ключ (латиница)')}<input className="inp mono" value={f.key} onChange={ev => setF({ ...f, key: ev.target.value.toLowerCase() })} placeholder="feed_banner_dec" /></label>}
      <label className="fl">{tr('Название')}<input className="inp" value={f.name} onChange={ev => setF({ ...f, name: ev.target.value })} /></label>
      <label className="fl">{tr('Гипотеза')}<textarea className="inp" rows={2} value={f.hypothesis} onChange={ev => setF({ ...f, hypothesis: ev.target.value })} placeholder={tr('Баннер с ценой привлечёт больше нажатий, чем баннер с районом')} /></label>
      <label className="fl">{tr('Целевое действие')}<input className="inp" value={f.metric} onChange={ev => setF({ ...f, metric: ev.target.value })} /></label>
      <div className="fl">{tr('Варианты (первый: контроль), доля в %')}
        {f.variants.map((v, i) => (
          <div key={i} className="row" style={{ gap: 6 }}>
            <input className="inp mono" style={{ width: 70 }} value={v.key} onChange={ev => setV(i, 'key', ev.target.value.toLowerCase())} />
            <input className="inp" value={v.name} onChange={ev => setV(i, 'name', ev.target.value)} />
            <input className={'inp' + (shares ? ' bad' : '')} style={{ width: 70 }} inputMode="numeric" aria-label={tr('Доля, %')} value={v.weight} onChange={ev => setV(i, 'weight', ev.target.value.replace(/\D/g, ''))} />
            {f.variants.length > 2 && <button className="btn s" onClick={() => setF({ ...f, variants: f.variants.filter((_, j) => j !== i) })}><Icon n="x" s={14} /></button>}
          </div>
        ))}
        <FieldErr text={shares ?? fieldError('variants')} />
        {f.variants.length < 5 && <button className="btn s" style={{ alignSelf: 'flex-start' }} onClick={() => setF({ ...f, variants: [...f.variants, { key: String.fromCharCode(97 + f.variants.length), name: tr('Вариант ') + String.fromCharCode(65 + f.variants.length), weight: '0' }] })}><Icon n="plus" s={14} />{tr('Вариант')}</button>}
        {f.variants.length > 1 && shares && <button className="btn s" style={{ alignSelf: 'flex-start' }} onClick={() => { const n = f.variants.length, base = Math.floor(100 / n); setF({ ...f, variants: f.variants.map((v, i) => ({ ...v, weight: String(base + (i < 100 - base * n ? 1 : 0)) })) }); }}>{tr('Разделить поровну')}</button>}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !valid} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}
