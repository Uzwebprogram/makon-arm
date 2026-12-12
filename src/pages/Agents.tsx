import { useState } from 'react';
import { api, img, patch, post } from '../api';
import { hasRole } from '../auth';
import { Dialog, Empty, Icon, Kpi, Loaded, num, PageHead, Pill, Switch, Toggle, initials, useAction, useApp, useLoad } from '../ui/kit';
import { tr } from '../i18n';

type Agent = {
  id: number; name: string; phone: string; telegram: string | null; photo: string | null; note: string | null; active: boolean;
  listings: number; contacts: number; contacts_7d: number; created_at: string;
};
type List = { items: Agent[]; unassigned: number };

const COLS = '1.6fr 1.1fr 1fr .8fr .9fr .9fr 70px 90px';
const phoneView = (p: string) => p.replace(/^(\+998)(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');

/**
 * Наши риелторы: the real people at Kalito who answer for listings that other realtors posted.
 * Such a listing is handed to the least loaded active realtor here, and the client sees that realtor's contact.
 */
export function Agents() {
  const { me, toast } = useApp();
  const mod = hasRole(me, ['MODERATOR']);
  const [edit, setEdit] = useState<Agent | 'new' | null>(null);
  const [del, setDel] = useState<Agent | null>(null);
  const { busy, run } = useAction();
  const load = useLoad(() => api<List>('/v1/admin/agents'), []);
  const assign = () => run(async () => {
    const r = await post<{ assigned: number }>('/v1/admin/agents/assign');
    toast(r.assigned ? tr('Распределено объявлений: {0}', { '0': num(r.assigned) }) : tr('Все объявления риелторов уже распределены'));
    load.reload();
  });
  const toggle = (a: Agent, active: boolean) => run(() => patch('/v1/admin/agents/' + a.id, { active }), active ? tr('Риелтор включён') : tr('Риелтор выключен, его объявления переданы другим')).then(ok => ok && load.reload());

  return (
    <>
      <PageHead title={tr('Наши риелторы')} sub={tr('Объявления, которые выложили сторонние риелторы, закрепляются за нашими риелторами. Клиент видит контакт нашего риелтора; у объявлений собственников остаётся контакт собственника')}>
        {mod && <button className="btn" disabled={busy} onClick={() => void assign()}><Icon n="refresh" s={15} />{tr('Распределить')}</button>}
        {mod && <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Добавить риелтора')}</button>}
      </PageHead>
      <Loaded load={load}>
        {d => {
          const active = d.items.filter(a => a.active);
          return (
            <>
              <div className="g4">
                <Kpi icon="users" label={tr('Активных риелторов')} value={num(active.length)} note={tr('всего {0}', { '0': num(d.items.length) })} dark />
                <Kpi icon="home" label={tr('Объявлений за ними')} value={num(active.reduce((s, a) => s + a.listings, 0))} />
                <Kpi icon="phone" label={tr('Открытий контакта, 7 дней')} value={num(d.items.reduce((s, a) => s + a.contacts_7d, 0))} />
                <Kpi icon="alert" label={tr('Без риелтора')} value={num(d.unassigned)} note={d.unassigned ? tr('нажмите «Распределить»') : tr('всё распределено')} />
              </div>
              {d.items.length === 0 ? (
                <div className="card"><Empty icon="users" title={tr('Риелторов пока нет')} text={tr('Добавьте сотрудников Kalito, которые будут отвечать клиентам по объявлениям риелторов. Пока список пуст, клиент видит контакт из самого объявления.')} /></div>
              ) : (
                <div className="card p0 tbl">
                  <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Риелтор')}</span><span>{tr('Телефон')}</span><span>Telegram</span><span>{tr('Объявлений')}</span><span>{tr('Контактов')}</span><span>{tr('За 7 дней')}</span><span>{tr('Активен')}</span><span /></div>
                  {d.items.map(a => (
                    <div key={a.id} className="tr" style={{ gridTemplateColumns: COLS, opacity: a.active ? 1 : 0.55 }}>
                      <div className="row" style={{ minWidth: 0 }}>
                        {a.photo ? <img className="av" src={img(a.photo)} alt="" style={{ objectFit: 'cover' }} /> : <span className="av">{initials(a.name)}</span>}
                        <div style={{ minWidth: 0 }}><b className="sb6 ellipsis">{a.name}</b>{a.note && <div className="xs f3 ellipsis">{a.note}</div>}</div>
                      </div>
                      <a className="sm" href={'tel:' + a.phone}>{phoneView(a.phone)}</a>
                      <span className="sm">{a.telegram ? '@' + a.telegram : '—'}</span>
                      <b>{num(a.listings)}</b>
                      <span>{num(a.contacts)}</span>
                      <span>{a.contacts_7d ? <Pill kind="dk">{num(a.contacts_7d)}</Pill> : <span className="f3">0</span>}</span>
                      <span>{mod ? <Switch on={a.active} onChange={v => void toggle(a, v)} label={tr('Активен')} /> : a.active ? tr('да') : tr('нет')}</span>
                      <span className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        {mod && <button className="btn s" aria-label={tr('Править')} onClick={() => setEdit(a)}><Icon n="edit" s={14} /></button>}
                        {mod && <button className="btn s" aria-label={tr('Удалить')} onClick={() => setDel(a)}><Icon n="trash" s={14} /></button>}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </>
          );
        }}
      </Loaded>
      {edit && <AgentForm a={edit === 'new' ? null : edit} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
      {del && (
        <Dialog title={tr('Удалить {name}?', { name: del.name })} onClose={() => setDel(null)}>
          <p className="sm">{tr('Его объявления ({0}) перейдут к другим активным риелторам. Если других нет, клиенты увидят контакт из самого объявления.', { '0': num(del.listings) })}</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setDel(null)}>{tr('Отмена')}</button>
            <button className="btn bp" disabled={busy} onClick={() => void run(() => api('/v1/admin/agents/' + del.id, { method: 'DELETE' }), tr('Риелтор удалён')).then(ok => { if (ok) { setDel(null); load.reload(); } })}>{tr('Удалить')}</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function AgentForm({ a, onClose, onDone }: { a: Agent | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: a?.name ?? '', phone: a?.phone ?? '+998 ', telegram: a?.telegram ?? '', photo: a?.photo ?? '', note: a?.note ?? '', active: a?.active ?? true });
  const { busy, run } = useAction();
  const body = { name: f.name.trim(), phone: f.phone.trim(), telegram: f.telegram.trim() || null, photo: f.photo.trim() || null, note: f.note.trim() || null, active: f.active };
  const save = () => run(() => (a ? patch('/v1/admin/agents/' + a.id, body) : post('/v1/admin/agents', body)), a ? tr('Сохранено') : tr('Риелтор добавлен, объявления распределены')).then(ok => ok && onDone());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = f.phone.replace(/\D/g, '').length;
  return (
    <Dialog title={a ? a.name : tr('Новый риелтор')} onClose={onClose} side>
      <label className="fl">{tr('Имя и фамилия')}<input className="inp" value={f.name} onChange={set('name')} /></label>
      <label className="fl">{tr('Телефон')}<input className="inp" inputMode="tel" value={f.phone} onChange={set('phone')} />
        <span className="xs f3" style={{ fontWeight: 500 }}>{tr('Этот номер клиент увидит по объявлениям риелторов')}</span></label>
      <label className="fl">Telegram<input className="inp" value={f.telegram} onChange={set('telegram')} placeholder={tr('username без @')} /></label>
      <label className="fl">{tr('Фото (ссылка)')}<input className="inp" value={f.photo} onChange={set('photo')} /></label>
      <label className="fl">{tr('Заметка')}<textarea className="inp" rows={2} value={f.note} onChange={set('note')} /></label>
      <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Получает объявления')} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !f.name.trim() || digits < 9} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}
