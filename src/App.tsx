import { useEffect, useState, type ReactNode } from 'react';
import { onSessionExpired, restore, ROLE_TITLE, signOut, type Staff } from './auth';
import { Login } from './Login';
import { canSee, NAV_BY_ID, orderedNav, pathOf, type NavItem } from './nav';
import { resolvedMode, toggleMode, useUi } from './theme';
import { Appearance } from './pages/Appearance';
import { Link, match, useLocation } from './router';
import { App as AppContext, ErrorBoundary, Icon, initials, LangSelect, useToast } from './ui/kit';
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
import { tr } from './i18n';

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
  { pattern: '/listings/:id', section: 'listings', crumb: tr('Карточка объявления'), render: p => <ListingCard id={p.id} /> },
  { pattern: '/moderation', section: 'moderation', render: () => <Moderation /> },
  { pattern: '/dups', section: 'dups', render: () => <Duplicates /> },
  { pattern: '/sources', section: 'sources', render: () => <Sources /> },
  { pattern: '/sources/:id', section: 'sources', crumb: tr('Карточка источника'), render: p => <SourceCard id={p.id} /> },
  { pattern: '/parsers', section: 'parsers', render: () => <Parsers /> },
  { pattern: '/parsers/runs/:id', section: 'parsers', crumb: tr('Запуск парсера'), render: p => <ParserRun id={p.id} /> },
  { pattern: '/parsers/:id', section: 'parsers', crumb: tr('Карточка парсера'), render: p => <ParserCard id={p.id} /> },
  { pattern: '/pipeline', section: 'pipeline', render: () => <Pipeline /> },
  { pattern: '/dicts', section: 'dicts', render: () => <Districts /> },
  { pattern: '/clients', section: 'clients', render: () => <Clients /> },
  { pattern: '/clients/:id', section: 'clients', crumb: tr('Профиль клиента'), render: p => <ClientCard id={p.id} /> },
  { pattern: '/agents', section: 'agents', render: () => <Agents /> },
  { pattern: '/realtors', section: 'realtors', render: () => <Realtors /> },
  { pattern: '/requests', section: 'requests', render: () => <Requests /> },
  { pattern: '/requests/:id', section: 'requests', crumb: tr('Заявка'), render: p => <RequestCard id={p.id} /> },
  { pattern: '/radar', section: 'radar', render: () => <Radar /> },
  { pattern: '/support', section: 'support', render: () => <Support /> },
  { pattern: '/content', section: 'content', render: () => <Content /> },
  { pattern: '/staff', section: 'staff', render: () => <StaffPage /> },
  { pattern: '/audit', section: 'audit', render: () => <Audit /> },
  { pattern: '/settings', section: 'settings', render: () => <Settings /> },
  { pattern: '/appearance', section: 'appearance', render: () => <Appearance /> },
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
    onSessionExpired(() => { setMe(null); setNotice(tr('Сессия истекла. Войдите снова.')); });
    restore().then(setMe, (e: unknown) => setNotice(e instanceof Error ? e.message : null)).finally(() => setChecked(true));
  }, []);
  if (!checked) return <div className="center"><span>{tr('Загрузка…')}</span></div>;
  if (!me) return <Login onDone={s => { setNotice(null); setMe(s); }} notice={notice} />;
  if (!me.roles.length) return <div className="center"><Icon n="lock" s={28} /><b style={{ color: '#fff' }}>{tr('У вашей учётной записи нет роли')}</b><span>{tr('Попросите администратора выдать роль.')}</span><button className="btn" onClick={signOut}>{tr('Выйти')}</button></div>;
  return <Shell me={me} />;
}

function Shell({ me }: { me: Staff }) {
  const { path } = useLocation();
  const [toastText, toast] = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const { page, params, section } = resolve(path);
  useEffect(() => setMenuOpen(false), [path]);
  useEffect(() => {
    if (!menuOpen) return;
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [menuOpen]);
  const nav = section ? NAV_BY_ID[section] : undefined;
  const allowed = !section || canSee(me.roles, section);

  useEffect(() => {
    document.title = (nav ? nav.title + ' · ' : '') + tr('Kalito · Админ-панель');
    document.querySelector('.ct')?.scrollTo(0, 0);
  }, [path, nav]);

  let body: ReactNode;
  if (!section) body = <NotFound />;
  else if (!allowed) body = <Forbidden />;
  else if (!page) body = <Placeholder title={nav!.title} />;
  else body = page.render(params);

  const ui = useUi();
  const dark = resolvedMode(ui) === 'dark';
  const groups = orderedNav(ui.groups)
    .map(([group, items]) => [group, items.filter(i => canSee(me.roles, i.id))] as [string, NavItem[]])
    .filter(([, items]) => items.length);

  return (
    <AppContext.Provider value={{ me, toast }}>
      <div className={'app m-' + ui.menu + (menuOpen ? ' nav-open' : '')}>
        {ui.menu === 'top' && <TopNav groups={groups} section={section} me={me} />}
        {/* On phones the side menu is a drawer behind the menu button, whatever the menu position. */}
        <aside className={'sb' + (ui.menu === 'top' ? ' sb-mobile' : '')} id="side-menu" aria-label={tr('Меню')}>
          <div className="sb-logo">
            <img className="lg" src="/brand/kalito-icon.png" alt="Kalito" />
            <div className="grow"><b>Kalito</b><small>{tr('Админ-панель')}</small></div>
            <button className="ic sm sb-x" onClick={() => setMenuOpen(false)} aria-label={tr('Закрыть меню')}><Icon n="x" s={16} /></button>
          </div>
          <nav className="sb-nav" onClick={e => (e.target as HTMLElement).closest("a") && setMenuOpen(false)}>
            {groups.map(([group, items]) => (
              <div key={group} style={{ display: 'contents' }}>
                <div className="sb-g">{tr(group)}</div>
                {items.map(i => <NavLink key={i.id} i={i} on={section === i.id} />)}
              </div>
            ))}
          </nav>
          <div className="sb-me">
            <span className="av b4">{initials(me.name)}</span>
            <div className="grow"><b>{me.name || me.email}</b><small>{me.roles.map(r => ROLE_TITLE[r]).join(', ')}</small></div>
            <button className="ic sm" onClick={signOut} title={tr('Выйти')} aria-label={tr('Выйти')}><Icon n="logout" s={15} /></button>
          </div>
        </aside>
        {menuOpen && <div className="sb-scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <main className="main">
          <div className="tb">
            <button className="ic tb-menu" onClick={() => setMenuOpen(true)} aria-label={tr('Открыть меню')} aria-controls="side-menu" aria-expanded={menuOpen}><Icon n="menu" s={18} /></button>
            <div className="crumb">
              <Link to="/">Kalito</Link>
              {nav && <><Icon n="right" s={12} />{page?.crumb ? <Link to={pathOf(nav.id)}>{nav.title}</Link> : <b>{nav.title}</b>}</>}
              {page?.crumb && <><Icon n="right" s={12} /><b>{page.crumb}</b></>}
            </div>
            <LangSelect />
            <button className="ic" onClick={toggleMode} title={dark ? tr('Светлая тема') : tr('Тёмная тема')} aria-label={dark ? tr('Включить светлую тему') : tr('Включить тёмную тему')}>
              <Icon n={dark ? 'sun' : 'moon'} s={17} />
            </button>
            <Link to="/appearance" className={'ic' + (section === 'appearance' ? ' on' : '')} title={tr('Внешний вид')} aria-label={tr('Внешний вид')}><Icon n="palette" s={17} /></Link>
          </div>
          <div className="ct"><ErrorBoundary resetKey={path}>{body}</ErrorBoundary></div>
        </main>
        {toastText && <div className="toast" role="status"><i><Icon n="check" s={13} w={3} /></i>{toastText}</div>}
      </div>
    </AppContext.Provider>
  );
}

function NavLink({ i, on }: { i: NavItem; on: boolean }) {
  return (
    <Link to={pathOf(i.id)} className={'sb-it' + (on ? ' on' : '')}>
      <span className="ib"><Icon n={i.icon} s={15} /></span>
      <span className="ellipsis">{i.title}</span>
      {!i.ready && <span className="cnt soon">{tr('скоро')}</span>}
    </Link>
  );
}

/** Menu along the top: one button per group, its sections in a drop-down. */
function TopNav({ groups, section, me }: { groups: [string, NavItem[]][]; section?: string; me: Staff }) {
  const [open, setOpen] = useState<string | null>(null);
  const { path } = useLocation();
  useEffect(() => setOpen(null), [path]);
  return (
    <header className="tn">
      <Link to="/" className="sb-logo"><img className="lg" src="/brand/kalito-icon.png" alt="Kalito" /><div><b>Kalito</b><small>{tr('Админ-панель')}</small></div></Link>
      <nav className="tn-nav" onMouseLeave={() => setOpen(null)}>
        {groups.map(([group, items]) => {
          const active = items.some(i => i.id === section);
          if (items.length === 1) {
            const i = items[0];
            return <Link key={group} to={pathOf(i.id)} className={'tn-g' + (active ? ' on' : '')}><Icon n={i.icon} s={15} />{i.title}</Link>;
          }
          return (
            <div key={group} className="tn-w" onMouseEnter={() => setOpen(group)}>
              <button className={'tn-g' + (active ? ' on' : '')} aria-expanded={open === group} onClick={() => setOpen(open === group ? null : group)}>
                {tr(group)}<Icon n="down" s={13} />
              </button>
              {open === group && (
                <div className="tn-pop" role="menu">
                  {items.map(i => (
                    <Link key={i.id} to={pathOf(i.id)} className={'tn-it' + (i.id === section ? ' on' : '')}>
                      <span className="ib"><Icon n={i.icon} s={15} /></span>{i.title}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      <div className="tn-me">
        <span className="av b4">{initials(me.name)}</span>
        <button className="ic sm" onClick={signOut} title={tr('Выйти')} aria-label={tr('Выйти')}><Icon n="logout" s={15} /></button>
      </div>
    </header>
  );
}
