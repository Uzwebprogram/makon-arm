import { Fragment, useState } from 'react';
import { api, patch, post, put, qs, type Page } from '../api';
import { hasRole, ROLE_TITLE, ROLES, type Role } from '../auth';
import { actionLabel, actorLabel } from '../lib/audit';
import { parseHours } from '../lib/hours';
import { CardHead, Dialog, Empty, ErrorBox, FieldErr, Icon, Loaded, PageHead, Pill, Seg, Skeleton, Switch, dt, fullName, initials, useAction, useApp, useLoad } from '../ui/kit';
import { tr } from '../i18n';

// ---- staff (Keycloak) ------------------------------------------------------------------------------
type StaffUser = { id: string; email: string; first_name: string; last_name: string; enabled: boolean; roles: Role[]; created_at: string | null; pending_setup: boolean };
const GRANTABLE = ROLES.filter(r => r !== 'ADMIN');
const ROLE_SCOPE: Record<Role, string> = {
  ADMIN: tr('Всё, включая сотрудников, аудит и настройки. Выдаётся только в Keycloak.'),
  MODERATOR: tr('Объявления, жалобы, повторы, проверка риелторов, заявки.'),
  ANALYST: tr('Источники, конвейер, справочники, статистика радара.'),
  MARKETER: tr('Клиенты, заявки, радар, контент.'),
  SUPPORT: tr('Обращения, клиенты, риелторы, заявки, контент.'),
  FINANCE: tr('Монетизация и платежи (после MVP).'),
};

export function StaffPage() {
  const { me } = useApp();
  const load = useLoad(() => api<{ items: StaffUser[] }>('/v1/admin/staff'), []);
  const [form, setForm] = useState<StaffUser | 'new' | null>(null);
  const [created, setCreated] = useState<{ email: string; temp_password: string } | null>(null);
  const { run } = useAction();
  const notConfigured = load.error?.details?.reason === 'not_configured';
  const COLS = '1.8fr 2fr .9fr .6fr';
  return (
    <>
      <PageHead title={tr('Сотрудники и роли')} sub={tr('Учётные записи живут в Keycloak (realm makon-staff). Вход на странице админ-панели по email и паролю.')}>
        <button className="btn bp" disabled={!load.data} onClick={() => setForm('new')}><Icon n="userplus" s={15} />{tr('Пригласить')}</button>
      </PageHead>
      {notConfigured ? (
        <div className="alert"><Icon n="alert" /><div><b>{tr('Связь с Keycloak не настроена.')}</b>  {tr('Задайте KEYCLOAK_URL и секрет клиента makon-staff-admin для сервиса accounts.')}</div></div>
      ) : load.error ? <ErrorBox error={load.error} retry={load.reload} /> : !load.data ? <Skeleton /> : (
        <div className="card p0 tbl">
          <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Сотрудник')}</span><span>{tr('Роли')}</span><span>{tr('Создан')}</span><span>{tr('Доступ')}</span></div>
          {load.data.items.length === 0 && <Empty icon="users" title={tr('Сотрудников нет')} />}
          {load.data.items.map(u => {
            const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.email;
            return (
              <div key={u.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => setForm(u)}>
                <div className="row" style={{ minWidth: 0 }}><span className={'av' + (u.roles.includes('ADMIN') ? ' dk' : '')}>{initials(name)}</span><div style={{ minWidth: 0 }}><b className="sb6 ellipsis">{name}{u.id === me.id ? tr(' (вы)') : ''}</b><div className="xs f3 ellipsis">{u.email}{u.pending_setup ? tr(' · ещё не завершил вход') : ''}</div></div></div>
                <span className="tg">{u.roles.map(r => <Pill key={r} kind={r === 'ADMIN' ? 'dk' : 'bg'}>{ROLE_TITLE[r]}</Pill>)}</span>
                <span className="sm muted">{dt(u.created_at, false)}</span>
                <span onClick={e => e.stopPropagation()}>
                  <Switch on={u.enabled} label={tr('Доступ')} onChange={v => u.id !== me.id && run(() => patch('/v1/admin/staff/' + u.id, { enabled: v }), v ? tr('Доступ включён') : tr('Доступ отключён')).then(ok => ok && load.reload())} />
                </span>
              </div>
            );
          })}
        </div>
      )}
      <div className="card">
        <CardHead title={tr('Что может каждая роль')} sub={tr('Сервисы проверяют роль на каждом запросе, меню лишь скрывает недоступное')} />
        <div className="kv2">{ROLES.map(r => <Fragment key={r}><span>{ROLE_TITLE[r]}</span><b style={{ fontWeight: 500 }}>{ROLE_SCOPE[r]}</b></Fragment>)}</div>
      </div>
      {form && <StaffForm u={form === 'new' ? null : form} onClose={() => setForm(null)} onDone={res => { setForm(null); if (res) setCreated(res); load.reload(); }} />}
      {created && (
        <Dialog title={tr('Сотрудник приглашён')} onClose={() => setCreated(null)}>
          <span className="sm">{tr('Передайте данные для первого входа лично. Пароль показывается один раз, сохраните его в надёжном месте.')}</span>
          <div className="kv2"><span>{tr('Логин')}</span><b className="mono">{created.email}</b><span>{tr('Временный пароль')}</span><b className="mono">{created.temp_password}</b></div>
          <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn" onClick={() => navigator.clipboard?.writeText(created.temp_password)}><Icon n="copy" s={15} />{tr('Скопировать пароль')}</button><button className="btn bp" onClick={() => setCreated(null)}>{tr('Готово')}</button></div>
        </Dialog>
      )}
    </>
  );
}

function StaffForm({ u, onClose, onDone }: { u: StaffUser | null; onClose: () => void; onDone: (created?: { email: string; temp_password: string }) => void }) {
  const [f, setF] = useState({ email: u?.email ?? '', first_name: u?.first_name ?? '', last_name: u?.last_name ?? '' });
  const [roles, setRoles] = useState<Role[]>(u?.roles.filter(r => r !== 'ADMIN') ?? []);
  const { busy, run } = useAction();
  const toggle = (r: Role) => setRoles(roles.includes(r) ? roles.filter(x => x !== r) : [...roles, r]);
  const save = async () => {
    if (u) {
      if (await run(() => put(`/v1/admin/staff/${u.id}/roles`, { roles }), tr('Роли обновлены'))) onDone();
      return;
    }
    let res: { email: string; temp_password: string } | undefined;
    if (await run(async () => { res = await post('/v1/admin/staff', { ...f, roles }); })) onDone(res);
  };
  return (
    <Dialog title={u ? tr('Роли сотрудника') : tr('Новый сотрудник')} onClose={onClose} side>
      {u ? <div className="kv2"><span>Email</span><b>{u.email}</b><span>{tr('Имя')}</span><b>{[u.first_name, u.last_name].join(' ')}</b></div> : (
        <>
          <label className="fl">{tr('Рабочий email')}<input className="inp" type="email" value={f.email} onChange={e => setF({ ...f, email: e.target.value })} /></label>
          <div className="g2">
            <label className="fl">{tr('Имя')}<input className="inp" value={f.first_name} onChange={e => setF({ ...f, first_name: e.target.value })} /></label>
            <label className="fl">{tr('Фамилия')}<input className="inp" value={f.last_name} onChange={e => setF({ ...f, last_name: e.target.value })} /></label>
          </div>
        </>
      )}
      {u?.roles.includes('ADMIN') && <div className="note"><Icon n="shield" s={16} />{tr('Роль администратора меняется только в консоли Keycloak.')}</div>}
      <div className="col" style={{ gap: 8 }}>
        {GRANTABLE.map(r => (
          <button key={r} className={'rc' + (roles.includes(r) ? ' on' : '')} onClick={() => toggle(r)}>
            <span className={'cb' + (roles.includes(r) ? ' on' : '')}>{roles.includes(r) && <Icon n="check" s={12} w={3} />}</span>
            <div><b>{ROLE_TITLE[r]}</b><div className="xs muted">{ROLE_SCOPE[r]}</div></div>
          </button>
        ))}
      </div>
      <div className="row" style={{ justifyContent: 'flex-end' }}>
        <button className="btn" onClick={onClose}>{tr('Отмена')}</button>
        <button className="btn bp" disabled={busy || !roles.length || (!u && (!f.email || !f.first_name || !f.last_name))} onClick={save}>{u ? tr('Сохранить') : tr('Пригласить')}</button>
      </div>
    </Dialog>
  );
}

// ---- audit -----------------------------------------------------------------------------------------
type AuditRow = { id: number; actor_id: string; actor_name: string | null; action: string; object_type: string; object_id: string; details: unknown; request_id: string | null; created_at: string; service?: string };
const SERVICES = ['accounts', 'listings', 'radar', 'operations'] as const;
const SERVICE_TITLE: Record<string, string> = { accounts: tr('Люди и сотрудники'), listings: tr('Каталог'), radar: tr('Радар'), operations: tr('Данные и сервис') };

export function Audit() {
  const [svc, setSvc] = useState<'' | (typeof SERVICES)[number]>('');
  const [open, setOpen] = useState<AuditRow | null>(null);
  const load = useLoad(async () => {
    const list = svc ? [svc] : SERVICES;
    const pages = await Promise.all(list.map(s => api<Page<AuditRow>>(`/v1/admin/audit/${s}` + qs({ limit: 100 })).then(p => p.items.map(x => ({ ...x, service: s })))));
    const rows = pages.flat().sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 200);
    // Actions taken by clients themselves (cabinet, mini-app) carry the account id and no name: look the names up.
    const ids = [...new Set(rows.filter(r => !r.actor_name && /^[0-9a-f-]{36}$/.test(r.actor_id)).map(r => r.actor_id))].slice(0, 40);
    const found = await Promise.all(ids.map(id => api<{ first_name: string; last_name: string | null; username: string | null }>('/v1/admin/clients/' + id).then(a => [id, fullName(a)] as const, () => [id, undefined] as const)));
    return { rows, clients: Object.fromEntries(found) as Record<string, string | undefined> };
  }, [svc]);
  const COLS = '1fr 1.2fr 1.5fr 1.2fr .9fr';
  return (
    <>
      <PageHead title={tr('Аудит')} sub={tr('Каждое действие сотрудника: кто, что и когда. Последние 100 записей каждого сервиса.')}>
        <Seg value={svc} onChange={setSvc} options={[['', tr('Все')], ...SERVICES.map(s => [s, SERVICE_TITLE[s]] as [typeof s, string])]} />
      </PageHead>
      <Loaded load={load}>
        {({ rows, clients }) => rows.length === 0 ? <div className="card"><Empty icon="audit" title={tr('Записей пока нет')} /></div> : (
          <div className="card p0 tbl">
            <div className="th" style={{ gridTemplateColumns: COLS }}><span>{tr('Когда')}</span><span>{tr('Кто')}</span><span>{tr('Действие')}</span><span>{tr('Объект')}</span><span>{tr('Раздел')}</span></div>
            {rows.map(r => {
              const who = actorLabel(r, clients);
              return (
                <div key={r.service + r.id} className="tr click" style={{ gridTemplateColumns: COLS }} onClick={() => setOpen(r)}>
                  <span className="sm">{dt(r.created_at)}</span>
                  <span style={{ minWidth: 0 }}><b className="sb6 ellipsis" style={{ display: 'block' }}>{who.name}</b>{who.client && <span className="xs f3">{tr('клиент')}</span>}</span>
                  <span style={{ minWidth: 0 }}><span className="sm sb6">{actionLabel(r.action)}</span>{actionLabel(r.action) !== r.action && <div className="xs f3 mono ellipsis">{r.action}</div>}</span>
                  <span className="mono ellipsis">{r.object_type}:{r.object_id}</span>
                  <span className="sm muted">{SERVICE_TITLE[r.service ?? ''] ?? r.service}</span>
                </div>
              );
            })}
          </div>
        )}
      </Loaded>
      {open && (
        <Dialog title={actionLabel(open.action)} onClose={() => setOpen(null)}>
          <div className="kv2">
            <span>{tr('Когда')}</span><b>{dt(open.created_at)}</b>
            <span>{tr('Кто')}</span><b>{actorLabel(open, load.data?.clients).name}{actorLabel(open, load.data?.clients).client ? tr(' (клиент)') : ''}</b>
            <span>ID</span><b className="mono" style={{ wordBreak: 'break-all' }}>{open.actor_id}</b>
            <span>{tr('Код действия')}</span><b className="mono">{open.action}</b>
            <span>{tr('Объект')}</span><b className="mono">{open.object_type}:{open.object_id}</b>
            <span>request_id</span><b className="mono" style={{ wordBreak: 'break-all' }}>{open.request_id ?? '—'}</b>
          </div>
          <div className="post json">{JSON.stringify(open.details, null, 2)}</div>
        </Dialog>
      )}
    </>
  );
}

// ---- settings --------------------------------------------------------------------------------------
type Setting = { key: string; value: Record<string, number | number[]>; updated_by: string | null; updated_at: string };
const SETTING_TITLE: Record<string, [string, string]> = {
  market: [tr('Рыночная оценка'), tr('Пороги «ниже рынка» и выборка для медианы')],
  quota: [tr('Квоты предложений'), tr('Сколько предложений в день заявка получает от каждого типа отправителя')],
  radar: [tr('Радар'), tr('Лимит активных заявок и часы дайджеста (Ташкент)')],
  privacy: [tr('Приватность'), tr('Сколько дней хранить телефоны из постов')],
  ai: [tr('ИИ (Claude)'), tr('Консультант, разбор запросов и дневной бюджет на все функции ИИ')],
};
const FIELD_TITLE: Record<string, string> = {
  good_pct: tr('Хорошая цена: ниже рынка на, %'), warn_pct: tr('Подозрительно: ниже рынка на, %'), min_sample: tr('Минимум объявлений для медианы'), radius_km: tr('Радиус, км'),
  owner: tr('Хозяин'), realtor_paid: tr('Риелтор, платный тариф'), realtor_free: tr('Риелтор, бесплатный тариф'),
  max_active_requests: tr('Активных заявок на пользователя'), digest_hours: tr('Часы дайджеста'), phone_retention_days: tr('Хранить телефоны, дней'),
  advisor_on: tr('Консультант включён (1/0)'), parse_on: tr('ИИ-разбор запросов включён (1/0)'), per_user_daily: tr('Вопросов консультанту на человека в день'), daily_budget_usd: tr('Бюджет ИИ в день, $'),
};

export function Settings() {
  const { me } = useApp();
  const load = useLoad(() => api<{ items: Setting[] }>('/v1/admin/settings'), []);
  const admin = hasRole(me, []);
  return (
    <>
      <PageHead title={tr('Настройки')} sub={admin ? tr('Изменения применяются сервисами в течение минуты и попадают в аудит') : tr('Только просмотр. Менять настройки может администратор.')} />
      <Loaded load={load}>
        {({ items }) => <div className="g2">{items.map(s => <SettingCard key={s.key} s={s} editable={admin} onSaved={load.reload} />)}</div>}
      </Loaded>
    </>
  );
}

function SettingCard({ s, editable, onSaved }: { s: Setting; editable: boolean; onSaved: () => void }) {
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(s.value).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : String(v)])));
  const { busy, run, fieldError } = useAction();
  const parsed: Record<string, number | number[]> = {};
  const errors: Record<string, string> = {};
  for (const [k, raw] of Object.entries(draft)) {
    if (Array.isArray(s.value[k])) {
      const r = parseHours(raw);
      if ('error' in r) errors[k] = r.error;
      else parsed[k] = r.hours;
    } else {
      const n = Number(raw.trim().replace(',', '.'));
      if (raw.trim() === '' || !Number.isFinite(n) || n < 0) errors[k] = tr('Нужно неотрицательное число');
      parsed[k] = n;
    }
  }
  const valid = !Object.keys(errors).length;
  const dirty = !valid || JSON.stringify(parsed) !== JSON.stringify(s.value);
  const [title, sub] = SETTING_TITLE[s.key] ?? [s.key, ''];
  return (
    <div className="card col">
      <CardHead title={title} sub={sub} />
      {Object.keys(s.value).map(k => {
        const err = errors[k] ?? fieldError(k, 'value');
        return (
          <div key={k} className="col" style={{ gap: 4 }}>
            <label className="row between sm" style={{ gap: 16 }}>
              <span>{FIELD_TITLE[k] ?? k}{Array.isArray(s.value[k]) && <span className="xs f3">  {tr('(0–23, через запятую)')}</span>}</span>
              <input className={'inp s' + (err ? ' bad' : '')} style={{ width: 140, textAlign: 'right' }} disabled={!editable} value={draft[k]} aria-invalid={Boolean(err)}
                onChange={e => setDraft({ ...draft, [k]: e.target.value })} />
            </label>
            {editable && <div style={{ alignSelf: 'flex-end' }}><FieldErr text={err} /></div>}
          </div>
        );
      })}
      <div className="row between">
        <span className="xs f3">{s.updated_by ? tr('Изменил: {updated_by}, {1}', { updated_by: s.updated_by, '1': dt(s.updated_at) }) : tr('Значения по умолчанию')}</span>
        {editable && <button className="btn bp s" disabled={busy || !dirty || !valid} onClick={() => run(() => put('/v1/admin/settings/' + s.key, { value: parsed }), tr('Настройки сохранены')).then(ok => ok && onSaved())}>{tr('Сохранить')}</button>}
      </div>
    </div>
  );
}
