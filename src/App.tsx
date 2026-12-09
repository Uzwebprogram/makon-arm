import { useEffect, useState, type ReactNode } from 'react';
import { onSessionExpired, restore, ROLE_TITLE, signOut, type Staff } from './auth';
import { Login } from './Login';
import { canSee, NAV, NAV_BY_ID, pathOf } from './nav';
import { Link, match, useLocation } from './router';
import { App as AppContext, Icon, initials, useToast } from './ui/kit';
import { Dashboard } from './pages/Dashboard';
import { ListingCard, Listings } from './pages/Listings';
import { Duplicates, Moderation } from './pages/Moderation';
import { Districts, Pipeline, SourceCard, Sources } from './pages/Data';
import { ClientCard, Clients, Realtors } from './pages/People';
import { Radar, RequestCard, Requests } from './pages/Radar';
import { Content, Support } from './pages/Service';
import { Audit, Settings, StaffPage } from './pages/System';
import { Forbidden, NotFound, Placeholder } from './pages/Misc';
import { Complexes } from './pages/Complexes';
import { AiParse, Analytics, Monitoring, Reports } from './pages/Insights';
import { AbTests, Campaigns, Collections, Marketing, Promo } from './pages/Growth';
import { Money, Payments, Plans } from './pages/Money';
import { ParserCard, ParserRun, Parsers } from './pages/Parsers';
import { Agents } from './pages/Agents';

type Page = { pattern: string; section: string; crumb?: string; render: (p: Record<string, string>) => ReactNode };

const PAGES: Page[] = [
  { pattern: '/', section: 'dash', render: () => <Dashboard /> },
  { pattern: '/analytics', section: 'analytics', render: () => <Analytics /> },
  { pattern: '/reports', section: 'reports', render: () => <Reports /> },
  { pattern: '/monitor', section: 'monitor', render: () => <Monitoring /> },
  { pattern: '/ai', section: 'ai', render: () => <AiParse /> },
  { pattern: '/complexes', section: 'complexes', render: () => <Complexes /> },
  { pattern: '/marketing', section: 'marketing', render: () => <Marketing /> },
  { pattern: '/campaigns', section: 'campaigns', render: () => <Campaigns /> },
  { pattern: '/promo', section: 'promo', render: () => <Promo /> },
  { pattern: '/collections', section: 'collections', render: () => <Collections /> },
  { pattern: '/abtests', section: 'abtests', render: () => <AbTests /> },
  { pattern: '/money', section: 'money', render: () => <Money /> },
  { pattern: '/plans', section: 'plans', render: () => <Plans /> },
  { pattern: '/payments', section: 'payments', render: () => <Payments /> },
  { pattern: '/listings', section: 'listings', render: () => <Listings /> },
  { pattern: '/listings/:id', section: 'listings', crumb: 'Карточка объявления', render: p => <ListingCard id={p.id} /> },
  { pattern: '/moderation', section: 'moderation', render: () => <Moderation /> },
  { pattern: '/dups', section: 'dups', render: () => <Duplicates /> },
  { pattern: '/sources', section: 'sources', render: () => <Sources /> },
  { pattern: '/sources/:id', section: 'sources', crumb: 'Карточка источника', render: p => <SourceCard id={p.id} /> },
  { pattern: '/parsers', section: 'parsers', render: () => <Parsers /> },
  { pattern: '/parsers/runs/:id', section: 'parsers', crumb: 'Запуск парсера', render: p => <ParserRun id={p.id} /> },
  { pattern: '/parsers/:id', section: 'parsers', crumb: 'Карточка парсера', render: p => <ParserCard id={p.id} /> },
  { pattern: '/pipeline', section: 'pipeline', render: () => <Pipeline /> },
  { pattern: '/dicts', section: 'dicts', render: () => <Districts /> },
  { pattern: '/clients', section: 'clients', render: () => <Clients /> },
  { pattern: '/clients/:id', section: 'clients', crumb: 'Профиль клиента', render: p => <ClientCard id={p.id} /> },
  { pattern: '/agents', section: 'agents', render: () => <Agents /> },
  { pattern: '/realtors', section: 'realtors', render: () => <Realtors /> },
  { pattern: '/requests', section: 'requests', render: () => <Requests /> },
  { pattern: '/requests/:id', section: 'requests', crumb: 'Заявка', render: p => <RequestCard id={p.id} /> },
  { pattern: '/radar', section: 'radar', render: () => <Radar /> },
  { pattern: '/support', section: 'support', render: () => <Support /> },
  { pattern: '/content', section: 'content', render: () => <Content /> },
  { pattern: '/staff', section: 'staff', render: () => <StaffPage /> },
  { pattern: '/audit', section: 'audit', render: () => <Audit /> },
  { pattern: '/settings', section: 'settings', render: () => <Settings /> },
];

function resolve(path: string): { page?: Page; params: Record<string, string>; section?: string } {
  for (const page of PAGES) {
    const params = match(page.pattern, path);
    if (params) return { page, params, section: page.section };
  }
  const id = path.slice(1);
  if (NAV_BY_ID[id] && !NAV_BY_ID[id].ready) return { params: {}, section: id };
  return { params: {} };
}

export function Root() {
  const [me, setMe] = useState<Staff | null>(null);
  const [checked, setChecked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => {
    onSessionExpired(() => { setMe(null); setNotice('Сессия истекла. Войдите снова.'); });
    restore().then(setMe, (e: unknown) => setNotice(e instanceof Error ? e.message : null)).finally(() => setChecked(true));
  }, []);
  if (!checked) return <div className="center"><span>Загрузка…</span></div>;
  if (!me) return <Login onDone={s => { setNotice(null); setMe(s); }} notice={notice} />;
  if (!me.roles.length) return <div className="center"><Icon n="lock" s={28} /><b style={{ color: '#fff' }}>У вашей учётной записи нет роли</b><span>Попросите администратора выдать роль.</span><button className="btn" onClick={signOut}>Выйти</button></div>;
  return <Shell me={me} />;
}

function Shell({ me }: { me: Staff }) {
  const { path } = useLocation();
  const [toastText, toast] = useToast();
  const { page, params, section } = resolve(path);
  const nav = section ? NAV_BY_ID[section] : undefined;
  const allowed = !section || canSee(me.roles, section);

  useEffect(() => {
    document.title = (nav ? nav.title + ' · ' : '') + 'Makon · Админ-панель';
    document.querySelector('.ct')?.scrollTo(0, 0);
  }, [path, nav]);

  let body: ReactNode;
  if (!section) body = <NotFound />;
  else if (!allowed) body = <Forbidden />;
  else if (!page) body = <Placeholder title={nav!.title} />;
  else body = page.render(params);

  return (
    <AppContext.Provider value={{ me, toast }}>
      <div className="app">
        <aside className="sb">
          <div className="sb-logo">
            <span className="lg">M</span>
            <div><b>Makon</b><small>Админ-панель</small></div>
          </div>
          <nav className="sb-nav">
            {NAV.map(([group, items]) => {
              const visible = items.filter(i => canSee(me.roles, i.id));
              if (!visible.length) return null;
              return (
                <div key={group} style={{ display: 'contents' }}>
                  <div className="sb-g">{group}</div>
                  {visible.map(i => (
                    <Link key={i.id} to={pathOf(i.id)} className={'sb-it' + (section === i.id ? ' on' : '')}>
                      <span className="ib"><Icon n={i.icon} s={15} /></span>
                      <span className="ellipsis">{i.title}</span>
                      {!i.ready && <span className="cnt" style={{ background: 'rgba(255,255,255,.12)', color: '#D9CBB5' }}>скоро</span>}
                    </Link>
                  ))}
                </div>
              );
            })}
          </nav>
          <div className="sb-me">
            <span className="av b4">{initials(me.name)}</span>
            <div className="grow"><b>{me.name || me.email}</b><small>{me.roles.map(r => ROLE_TITLE[r]).join(', ')}</small></div>
            <button className="ic sm" onClick={signOut} title="Выйти" aria-label="Выйти"><Icon n="logout" s={15} /></button>
          </div>
        </aside>
        <main className="main">
          <div className="tb">
            <div className="crumb">
              <Link to="/">Makon</Link>
              {nav && <><Icon n="right" s={12} />{page?.crumb ? <Link to={pathOf(nav.id)}>{nav.title}</Link> : <b>{nav.title}</b>}</>}
              {page?.crumb && <><Icon n="right" s={12} /><b>{page.crumb}</b></>}
            </div>
          </div>
          <div className="ct">{body}</div>
        </main>
        {toastText && <div className="toast" role="status"><i><Icon n="check" s={13} w={3} /></i>{toastText}</div>}
      </div>
    </AppContext.Provider>
  );
}
