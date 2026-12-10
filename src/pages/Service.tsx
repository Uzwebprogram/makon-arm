import { useState } from 'react';
import { api, patch, post, put, qs, type Page } from '../api';
import { Link } from '../router';
import { CardHead, Dialog, Empty, Icon, Loaded, PageHead, Pager, Pill, Seg, ago, dt, useAction, useLoad, useApp } from '../ui/kit';
import { tr } from '../i18n';

type Ticket = { id: number; account_id: string; topic: string; subject: string; status: string; assignee: string | null; created_at: string; updated_at: string; last_message?: string; messages?: number };
type Thread = Ticket & { messages: { id: number; author: 'client' | 'staff'; author_id: string; body: string; created_at: string }[] };
const TOPIC: Record<string, string> = { listing: tr('Объявление'), payment: tr('Оплата'), bug: tr('Ошибка'), realtor: tr('Риелторы'), other: tr('Другое') };
const TSTATUS: Record<string, ['dk' | 'bg' | 'mu', string]> = { open: ['dk', tr('Новый')], waiting: ['bg', tr('Ждём клиента')], closed: ['mu', tr('Закрыт')] };

export function Support() {
  const [status, setStatus] = useState<'' | 'open' | 'waiting' | 'closed'>('open');
  const [cursor, setCursor] = useState<string | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const load = useLoad(() => api<Page<Ticket>>('/v1/admin/tickets' + qs({ status, cursor })), [status, cursor]);
  const c = load.data?.counts ?? {};
  return (
    <>
      <PageHead title={tr('Поддержка')} sub={tr('Обращения из мини-приложения. Ответ приходит клиенту в Telegram.')}>
        <Seg value={status} onChange={v => { setStatus(v); setCursor(null); setSel(null); }} options={[['open', tr('Новые'), c.open ?? 0], ['waiting', tr('Ждём клиента'), c.waiting ?? 0], ['closed', tr('Закрытые'), c.closed ?? 0], ['', tr('Все')]]} />
      </PageHead>
      <div className="g12" style={{ alignItems: 'start' }}>
        <Loaded load={load}>
          {data => data.items.length === 0 ? <div className="card"><Empty icon="chat" title={tr('Обращений нет')} /></div> : (
            <div className="card p0">
              {data.items.map(t => (
                <div key={t.id} className={'tr click' + (sel === t.id ? ' on' : '')} style={{ gridTemplateColumns: '1fr' }} onClick={() => setSel(t.id)}>
                  <div className="col" style={{ gap: 4, minWidth: 0 }}>
                    <div className="row"><b className="sb6 grow ellipsis">{t.subject}</b><span className="xs f3">{ago(t.updated_at)}</span></div>
                    <div className="xs muted ellipsis">{t.last_message}</div>
                    <div className="row"><Pill kind="mu">{TOPIC[t.topic] ?? t.topic}</Pill><Pill kind={TSTATUS[t.status]?.[0] ?? 'mu'} dot>{TSTATUS[t.status]?.[1] ?? t.status}</Pill><span className="xs f3">#{t.id}</span></div>
                  </div>
                </div>
              ))}
              <Pager data={data} onCursor={setCursor} />
            </div>
          )}
        </Loaded>
        {sel ? <TicketThread key={sel} id={sel} onChanged={load.reload} /> : <div className="card"><Empty icon="chat" title={tr('Выберите обращение')} text={tr('Слева список, здесь переписка и ответ.')} /></div>}
      </div>
    </>
  );
}

function TicketThread({ id, onChanged }: { id: number; onChanged: () => void }) {
  const load = useLoad(() => api<Thread>('/v1/admin/tickets/' + id), [id]);
  const [body, setBody] = useState('');
  const { busy, run } = useAction();
  const { toast } = useApp();
  const reply = (close: boolean) => run(async () => {
    const r = await post<{ id: number; delivered: boolean }>(`/v1/admin/tickets/${id}/reply`, { body: body.trim(), close });
    const where = r.delivered ? tr('клиент получил его в Telegram') : tr('сохранён, но в Telegram не ушёл (бот недоступен или клиент его заблокировал)');
    toast(tr('Ответ {where}{1}', { where, '1': close ? tr(' · обращение закрыто') : '' }));
  }).then(ok => { if (ok) { setBody(''); load.reload(); onChanged(); } });
  return (
    <Loaded load={load}>
      {t => (
        <div className="card col">
          <div className="row">
            <div className="grow"><b style={{ fontSize: 16 }}>{t.subject}</b><div className="xs f3">#{t.id} · {TOPIC[t.topic] ?? t.topic}  {tr('· создано')} {dt(t.created_at)} · <Link to={'/clients/' + t.account_id} className="link">{tr('профиль клиента')}</Link></div></div>
            {t.status !== 'closed'
              ? <button className="btn s" disabled={busy} onClick={() => run(() => patch('/v1/admin/tickets/' + id, { status: 'closed' }), tr('Обращение закрыто')).then(ok => { if (ok) { load.reload(); onChanged(); } })}>{tr('Закрыть')}</button>
              : <button className="btn s" disabled={busy} onClick={() => run(() => patch('/v1/admin/tickets/' + id, { status: 'open' }), tr('Обращение открыто')).then(ok => { if (ok) { load.reload(); onChanged(); } })}>{tr('Открыть снова')}</button>}
          </div>
          <div className="col" style={{ gap: 8, maxHeight: 420, overflowY: 'auto', padding: '4px 0' }}>
            {t.messages.map(m => (
              <div key={m.id} className={'msg' + (m.author === 'staff' ? ' staff' : '')}>
                {m.body}
                <div className="xs" style={{ opacity: 0.6, marginTop: 4 }}>{m.author === 'staff' ? tr('Поддержка') : tr('Клиент')} · {dt(m.created_at)}</div>
              </div>
            ))}
          </div>
          <textarea className="inp" rows={4} placeholder={tr('Ответ клиенту')} value={body} onChange={e => setBody(e.target.value)} />
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" disabled={busy || !body.trim()} onClick={() => reply(true)}>{tr('Ответить и закрыть')}</button>
            <button className="btn bp" disabled={busy || !body.trim()} onClick={() => reply(false)}><Icon n="send" s={15} />{tr('Ответить')}</button>
          </div>
        </div>
      )}
    </Loaded>
  );
}

type ContentRow = { key: string; uz?: string; ru?: string; en?: string };
const CONTENT_TITLE: Record<string, string> = { 'bot.start': tr('Приветствие бота (/start)'), 'faq.scam': tr('Памятка: как не попасть на мошенников') };

export function Content() {
  const load = useLoad(() => api<{ items: ContentRow[] }>('/v1/admin/content'), []);
  const [edit, setEdit] = useState<ContentRow | null>(null);
  return (
    <>
      <PageHead title={tr('Контент и переводы')} sub={tr('Тексты бота и мини-приложения на трёх языках')}>
        <button className="btn bp" onClick={() => setEdit({ key: '' })}><Icon n="plus" s={15} />{tr('Новый текст')}</button>
      </PageHead>
      <Loaded load={load}>
        {({ items }) => (
          <div className="g2">
            {items.map(x => (
              <div key={x.key} className="card col">
                <CardHead title={CONTENT_TITLE[x.key] ?? x.key} sub={x.key}><button className="btn s" onClick={() => setEdit(x)}><Icon n="edit" s={14} />{tr('Править')}</button></CardHead>
                {(['ru', 'uz', 'en'] as const).map(l => (
                  <div key={l} className="row" style={{ alignItems: 'flex-start' }}>
                    <Pill kind={x[l] ? 'bg' : 'out'}>{l.toUpperCase()}</Pill>
                    <span className="sm muted" style={{ whiteSpace: 'pre-wrap' }}>{x[l] ? (x[l]!.length > 160 ? x[l]!.slice(0, 160) + '…' : x[l]) : tr('нет перевода')}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </Loaded>
      {edit && <ContentForm x={edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
    </>
  );
}

function ContentForm({ x, onClose, onDone }: { x: ContentRow; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ key: x.key, ru: x.ru ?? '', uz: x.uz ?? '', en: x.en ?? '' });
  const { busy, run } = useAction();
  const okKey = /^[a-z0-9_.]{3,60}$/.test(f.key);
  return (
    <Dialog title={x.key ? CONTENT_TITLE[x.key] ?? x.key : tr('Новый текст')} onClose={onClose} side>
      {!x.key && <label className="fl">{tr('Ключ')}<input className="inp" placeholder="faq.payment" value={f.key} onChange={e => setF({ ...f, key: e.target.value })} /></label>}
      {(['ru', 'uz', 'en'] as const).map(l => (
        <label key={l} className="fl">{{ ru: tr('Русский'), uz: "O'zbekcha", en: 'English' }[l]}<textarea className="inp" rows={6} value={f[l]} onChange={e => setF({ ...f, [l]: e.target.value })} /></label>
      ))}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !okKey || !(f.ru || f.uz || f.en)} onClick={() => run(() => put('/v1/admin/content/' + f.key, { ru: f.ru || undefined, uz: f.uz || undefined, en: f.en || undefined }), tr('Текст сохранён')).then(ok => ok && onDone())}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}
