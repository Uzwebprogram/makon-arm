import { useState } from 'react';
import { api, img, patch, post } from '../api';
import { hasRole } from '../auth';
import { Dialog, Empty, Icon, Kpi, Loaded, num, PageHead, Pill, Switch, Toggle, initials, useAction, useApp, useLoad } from '../ui/kit';

type Agent = {
  id: number; name: string; phone: string; telegram: string | null; photo: string | null; note: string | null; active: boolean;
  listings: number; contacts: number; contacts_7d: number; created_at: string;
};
type List = { items: Agent[]; unassigned: number };

const COLS = '1.6fr 1.1fr 1fr .8fr .9fr .9fr 70px 90px';
const phoneView = (p: string) => p.replace(/^(\+998)(\d{2})(\d{3})(\d{2})(\d{2})$/, '$1 $2 $3 $4 $5');

/**
 * Наши риелторы: the real people at Makon who answer for listings that other realtors posted.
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
    toast(r.assigned ? `Распределено объявлений: ${num(r.assigned)}` : 'Все объявления риелторов уже распределены');
    load.reload();
  });
  const toggle = (a: Agent, active: boolean) => run(() => patch('/v1/admin/agents/' + a.id, { active }), active ? 'Риелтор включён' : 'Риелтор выключен, его объявления переданы другим').then(ok => ok && load.reload());

  return (
    <>
      <PageHead title="Наши риелторы" sub="Объявления, которые выложили сторонние риелторы, закрепляются за нашими риелторами. Клиент видит контакт нашего риелтора; у объявлений собственников остаётся контакт собственника">
        {mod && <button className="btn" disabled={busy} onClick={() => void assign()}><Icon n="refresh" s={15} />Распределить</button>}
        {mod && <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />Добавить риелтора</button>}
      </PageHead>
      <Loaded load={load}>
        {d => {
          const active = d.items.filter(a => a.active);
          return (
            <>
              <div className="g4">
                <Kpi icon="users" label="Активных риелторов" value={num(active.length)} note={`всего ${num(d.items.length)}`} dark />
                <Kpi icon="home" label="Объявлений за ними" value={num(active.reduce((s, a) => s + a.listings, 0))} />
                <Kpi icon="phone" label="Открытий контакта, 7 дней" value={num(d.items.reduce((s, a) => s + a.contacts_7d, 0))} />
                <Kpi icon="alert" label="Без риелтора" value={num(d.unassigned)} note={d.unassigned ? 'нажмите «Распределить»' : 'всё распределено'} />
              </div>
              {d.items.length === 0 ? (
                <div className="card"><Empty icon="users" title="Риелторов пока нет" text="Добавьте сотрудников Makon, которые будут отвечать клиентам по объявлениям риелторов. Пока список пуст, клиент видит контакт из самого объявления." /></div>
              ) : (
                <div className="card p0 tbl">
                  <div className="th" style={{ gridTemplateColumns: COLS }}><span>Риелтор</span><span>Телефон</span><span>Telegram</span><span>Объявлений</span><span>Контактов</span><span>За 7 дней</span><span>Активен</span><span /></div>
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
                      <span>{mod ? <Switch on={a.active} onChange={v => void toggle(a, v)} label="Активен" /> : a.active ? 'да' : 'нет'}</span>
                      <span className="row" style={{ gap: 4, justifyContent: 'flex-end' }}>
                        {mod && <button className="btn s" aria-label="Править" onClick={() => setEdit(a)}><Icon n="edit" s={14} /></button>}
                        {mod && <button className="btn s" aria-label="Удалить" onClick={() => setDel(a)}><Icon n="trash" s={14} /></button>}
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
        <Dialog title={`Удалить ${del.name}?`} onClose={() => setDel(null)}>
          <p className="sm">Его объявления ({num(del.listings)}) перейдут к другим активным риелторам. Если других нет, клиенты увидят контакт из самого объявления.</p>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button className="btn" onClick={() => setDel(null)}>Отмена</button>
            <button className="btn bp" disabled={busy} onClick={() => void run(() => api('/v1/admin/agents/' + del.id, { method: 'DELETE' }), 'Риелтор удалён').then(ok => { if (ok) { setDel(null); load.reload(); } })}>Удалить</button>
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
  const save = () => run(() => (a ? patch('/v1/admin/agents/' + a.id, body) : post('/v1/admin/agents', body)), a ? 'Сохранено' : 'Риелтор добавлен, объявления распределены').then(ok => ok && onDone());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const digits = f.phone.replace(/\D/g, '').length;
  return (
    <Dialog title={a ? a.name : 'Новый риелтор'} onClose={onClose} side>
      <label className="fl">Имя и фамилия<input className="inp" value={f.name} onChange={set('name')} /></label>
      <label className="fl">Телефон<input className="inp" inputMode="tel" value={f.phone} onChange={set('phone')} />
        <span className="xs f3" style={{ fontWeight: 500 }}>Этот номер клиент увидит по объявлениям риелторов</span></label>
      <label className="fl">Telegram<input className="inp" value={f.telegram} onChange={set('telegram')} placeholder="username без @" /></label>
      <label className="fl">Фото (ссылка)<input className="inp" value={f.photo} onChange={set('photo')} /></label>
      <label className="fl">Заметка<textarea className="inp" rows={2} value={f.note} onChange={set('note')} /></label>
      <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label="Получает объявления" />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>Отмена</button>
        <button className="btn bp" disabled={busy || !f.name.trim() || digits < 9} onClick={() => void save()}>Сохранить</button>
      </div>
    </Dialog>
  );
}
