import { useState } from 'react';
import { api, download, patch, post } from '../api';
import { Bars } from '../ui/charts';
import { CardHead, Dialog, Empty, Icon, Kpi, Loaded, num, PageHead, Pill, Toggle, useAction, useApp, useLoad, usd, toNum } from '../ui/kit';
import { tr } from '../i18n';

type Complex = {
  id: number; name: string; developer: string; district_id: number | null; district: string | null; address: string | null; stage: Stage; completion: string | null;
  floors: number | null; flats_total: number | null; price_m2_usd: number | null; aliases: string[]; photo: string | null; website: string | null; source: string;
  partner: boolean; note: string | null; active: boolean; active_listings: number; median_rent: number | null; rent_per_m2: number | null;
};
type Stage = 'project' | 'pit' | 'building' | 'done';
type List = { items: Complex[]; totals: { complexes: number; developers: number; partners: number; linked_listings: number; median_m2: number | null }; stages: Partial<Record<Stage, number>> };
type District = { id: number; name_ru: string };

const STAGE: Record<Stage, [string, 'dk' | 'bg' | 'tn' | 'out']> = { done: [tr('Сдан'), 'dk'], building: [tr('Строится'), 'bg'], pit: [tr('Котлован'), 'tn'], project: [tr('Проект'), 'out'] };
const SOURCE: Record<string, string> = { manual: tr('Вручную'), partner: tr('Партнёр'), import: tr('Импорт') };

export function Complexes() {
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<Complex | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const { busy, run } = useAction();
  const { toast } = useApp();
  const load = useLoad(async () => {
    const [list, d] = await Promise.all([api<List>('/v1/admin/complexes' + (q.trim() ? '?q=' + encodeURIComponent(q.trim()) : '')), api<{ items: District[] }>('/v1/admin/districts')]);
    return { ...list, districts: d.items };
  }, [q]);
  const relink = () => run(async () => {
    const r = await post<{ checked: number; linked: number }>('/v1/admin/complexes/relink');
    toast(tr('Проверено {0} объявлений, привязано {1}', { '0': num(r.checked), '1': num(r.linked) }));
    load.reload();
  });

  return (
    <>
      <PageHead title={tr('Новостройки и ЖК')} sub={tr('Справочник жилых комплексов и застройщиков. Объявления привязываются по названию ЖК в тексте поста')}>
        <button className="btn" disabled={busy} onClick={() => void relink()}><Icon n="link" s={15} />{tr('Привязать объявления')}</button>
        <button className="btn" onClick={() => download('/v1/admin/export/complexes.csv', 'kalito-complexes.csv').catch(e => toast(e.message))}><Icon n="download" s={15} />CSV</button>
        <button className="btn" onClick={() => setImporting(true)}><Icon n="upload" s={15} />{tr('Импорт')}</button>
        <button className="btn bp" onClick={() => setEdit('new')}><Icon n="plus" s={15} />{tr('Добавить ЖК')}</button>
      </PageHead>
      <Loaded load={load} rows={8}>{d => (
        <>
          <div className="g4">
            <Kpi dark icon="building" label={tr('ЖК в справочнике')} value={num(d.totals.complexes)} note={tr('{0} партнёров', { '0': num(d.totals.partners) })} />
            <Kpi icon="brief" label={tr('Застройщиков')} value={num(d.totals.developers)} />
            <Kpi icon="home" label={tr('Объявлений в ЖК')} value={num(d.totals.linked_listings)} note={tr('активные, привязанные по названию')} />
            <Kpi icon="coins" label={tr('Медиана $/м² (продажа)')} value={usd(d.totals.median_m2)} note={tr('по данным справочника')} />
          </div>
          <div className="g21">
            <div className="card">
              <CardHead title={tr('Цена за м² по ЖК')} sub={tr('продажа, USD, топ-10 из справочника')} />
              {d.items.some(x => x.price_m2_usd) ? (
                <Bars data={[...d.items].filter(x => x.price_m2_usd).sort((a, b) => (b.price_m2_usd ?? 0) - (a.price_m2_usd ?? 0)).slice(0, 10).map(x => ({ name: x.name, price: x.price_m2_usd }))} x="name" series={[{ key: 'price', name: tr('$/м²') }]} legend={false} />
              ) : <span className="muted sm">{tr('Укажите цену за м² у ЖК, чтобы увидеть сравнение.')}</span>}
            </div>
            <div className="card">
              <CardHead title={tr('Стадия строительства')} />
              <Bars data={(Object.keys(STAGE) as Stage[]).map(s => ({ stage: STAGE[s][0], n: d.stages[s] ?? 0 }))} x="stage" series={[{ key: 'n', name: tr('ЖК') }]} legend={false} />
            </div>
          </div>
          <div className="card p0">
            <div style={{ padding: '14px 18px' }} className="row between">
              <input className="inp" style={{ maxWidth: 320 }} placeholder={tr('Поиск по названию или застройщику')} value={q} onChange={e => setQ(e.target.value)} />
              <span className="xs f3">{tr('{0} ЖК', { '0': num(d.items.length) })}</span>
            </div>
            <div className="th" style={{ gridTemplateColumns: '2fr 1.3fr 1.1fr .9fr .9fr .9fr .9fr .9fr' }}><span>{tr('Жилой комплекс')}</span><span>{tr('Застройщик')}</span><span>{tr('Район')}</span><span>{tr('Стадия')}</span><span>{tr('$/м²')}</span><span>{tr('Объявл.')}</span><span>{tr('Аренда, мед.')}</span><span>{tr('Данные')}</span></div>
            {d.items.map(x => (
              <button key={x.id} className="tr" style={{ gridTemplateColumns: '2fr 1.3fr 1.1fr .9fr .9fr .9fr .9fr .9fr', width: '100%', textAlign: 'left', opacity: x.active ? 1 : 0.5 }} onClick={() => setEdit(x)}>
                <span><b className="sb6">{x.name}</b>{x.completion && <div className="xs f3">{tr('сдача {completion}', { completion: x.completion })}</div>}</span>
                <span className="sm">{x.developer || '—'}</span><span className="sm muted">{x.district ?? '—'}</span>
                <span><Pill kind={STAGE[x.stage][1]}>{STAGE[x.stage][0]}</Pill></span>
                <b>{usd(x.price_m2_usd)}</b><span>{num(x.active_listings)}</span><span>{usd(x.median_rent)}</span>
                <span className="sm muted">{x.partner ? tr('Партнёр') : SOURCE[x.source] ?? x.source}</span>
              </button>
            ))}
            {!d.items.length && <Empty icon="building" title={tr('Справочник пуст')} text={tr('Добавьте ЖК вручную или импортируйте CSV от застройщика.')} />}
          </div>
          {edit && <ComplexForm c={edit === 'new' ? null : edit} districts={d.districts} onClose={() => setEdit(null)} onDone={() => { setEdit(null); load.reload(); }} />}
          {importing && <ImportDialog onClose={() => setImporting(false)} onDone={() => { setImporting(false); load.reload(); }} />}
        </>
      )}</Loaded>
    </>
  );
}

function ComplexForm({ c, districts, onClose, onDone }: { c: Complex | null; districts: District[]; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    name: c?.name ?? '', developer: c?.developer ?? '', district_id: c?.district_id ? String(c.district_id) : '', address: c?.address ?? '', stage: c?.stage ?? 'building',
    completion: c?.completion ?? '', floors: c?.floors ? String(c.floors) : '', flats_total: c?.flats_total ? String(c.flats_total) : '', price_m2_usd: c?.price_m2_usd ? String(c.price_m2_usd) : '',
    aliases: (c?.aliases ?? []).join(', '), website: c?.website ?? '', photo: c?.photo ?? '', note: c?.note ?? '', partner: c?.partner ?? false, active: c?.active ?? true,
  });
  const { busy, run } = useAction();
  const n = toNum;
  const body = {
    name: f.name.trim(), developer: f.developer.trim(), district_id: f.district_id ? Number(f.district_id) : null, address: f.address.trim() || null, stage: f.stage,
    completion: f.completion.trim() || null, floors: n(f.floors), flats_total: n(f.flats_total), price_m2_usd: n(f.price_m2_usd),
    aliases: f.aliases.split(',').map(s => s.trim()).filter(Boolean), website: f.website.trim() || null, photo: f.photo.trim() || null, note: f.note.trim() || null, partner: f.partner, active: f.active,
  };
  const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== null));
  const save = () => run(() => (c ? patch('/v1/admin/complexes/' + c.id, body) : post('/v1/admin/complexes', clean)), c ? tr('ЖК сохранён') : tr('ЖК добавлен')).then(ok => ok && onDone());
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  return (
    <Dialog title={c ? c.name : tr('Новый ЖК')} onClose={onClose} side>
      <label className="fl">{tr('Название')}<input className="inp" value={f.name} onChange={set('name')} placeholder="Mirabad Avenue" /></label>
      <div className="g2">
        <label className="fl">{tr('Застройщик')}<input className="inp" value={f.developer} onChange={set('developer')} /></label>
        <label className="fl">{tr('Район')}<select className="inp" value={f.district_id} onChange={set('district_id')}><option value="">—</option>{districts.map(d => <option key={d.id} value={d.id}>{d.name_ru}</option>)}</select></label>
      </div>
      <label className="fl">{tr('Адрес или ориентир')}<input className="inp" value={f.address} onChange={set('address')} /></label>
      <div className="g2">
        <label className="fl">{tr('Стадия')}<select className="inp" value={f.stage} onChange={set('stage')}>{(Object.keys(STAGE) as Stage[]).map(s => <option key={s} value={s}>{STAGE[s][0]}</option>)}</select></label>
        <label className="fl">{tr('Сдача')}<input className="inp" value={f.completion} onChange={set('completion')} placeholder={tr('IV кв. 2027')} /></label>
      </div>
      <div className="g2">
        <label className="fl">{tr('Этажность')}<input className="inp" inputMode="numeric" value={f.floors} onChange={set('floors')} /></label>
        <label className="fl">{tr('Квартир')}<input className="inp" inputMode="numeric" value={f.flats_total} onChange={set('flats_total')} /></label>
      </div>
      <label className="fl">{tr('Цена за м², $ (продажа)')}<input className="inp" inputMode="numeric" value={f.price_m2_usd} onChange={set('price_m2_usd')} /></label>
      <label className="fl">{tr('Другие названия, через запятую')}<input className="inp" value={f.aliases} onChange={set('aliases')} placeholder={tr('мирабад авеню, mirabad av')} />
        <span className="xs f3" style={{ fontWeight: 500 }}>{tr('По ним объявления из каналов привязываются к ЖК')}</span></label>
      <label className="fl">{tr('Сайт')}<input className="inp" value={f.website} onChange={set('website')} /></label>
      <label className="fl">{tr('Фото (ссылка)')}<input className="inp" value={f.photo} onChange={set('photo')} /></label>
      <label className="fl">{tr('Заметка')}<textarea className="inp" rows={2} value={f.note} onChange={set('note')} /></label>
      <Toggle on={f.partner} onChange={v => setF({ ...f, partner: v })} label={tr('Партнёр (данные от застройщика)')} />
      <Toggle on={f.active} onChange={v => setF({ ...f, active: v })} label={tr('Показывать в справочнике')} />
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !f.name.trim()} onClick={() => void save()}>{tr('Сохранить')}</button>
      </div>
    </Dialog>
  );
}

function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState('');
  const [res, setRes] = useState<{ created: number; updated: number; errors: string[] } | null>(null);
  const { busy, run } = useAction();
  const file = async (f: File | undefined) => { if (f) setText(await f.text()); };
  return (
    <Dialog title={tr('Импорт ЖК из CSV')} onClose={res ? onDone : onClose}>
      <p className="sm muted" style={{ lineHeight: 1.5 }}>{tr('Первая строка: названия колонок. Поддерживаются')} <span className="mono">name, developer, district, address, stage, completion, floors, flats_total, price_m2_usd, aliases, website</span>  {tr('(или русские: ЖК, застройщик, район, стадия, сдача…). Excel: «Сохранить как → CSV».')}</p>
      <input type="file" accept=".csv,text/csv" onChange={e => void file(e.target.files?.[0])} />
      <textarea className="inp" rows={8} value={text} onChange={e => setText(e.target.value)} placeholder={tr('name;developer;district;stage;price_m2_usd\nAkay City;Akay;Яшнабад;строится;1240')} />
      {res && <div className="note"><Icon n="check" s={16} />{tr('Добавлено')} {res.created}{tr(', обновлено')} {res.updated}{res.errors.length ? tr('. Пропущено: {0}', { '0': res.errors.join('; ') }) : ''}</div>}
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={res ? onDone : onClose}>{res ? tr('Готово') : tr('Отмена')}</button>
        {!res && <button className="btn bp" disabled={busy || !text.trim()} onClick={() => void run(async () => setRes(await post('/v1/admin/complexes/import', { csv: text })))}>{tr('Импортировать')}</button>}
      </div>
    </Dialog>
  );
}
