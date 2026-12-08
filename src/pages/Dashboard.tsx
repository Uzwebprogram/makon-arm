import { api } from '../api';
import { hasRole } from '../auth';
import { Link } from '../router';
import { CardHead, Icon, Kpi, num, PageHead, Skeleton, useApp, useLoad, usd } from '../ui/kit';

type ListingStats = {
  active: number; hidden: number; new_today: number; new_7d: number; suspicious: number; owners: number; realtors: number; posts_24h: number;
  open_reports: number; open_duplicates: number; contacts_7d: number;
  daily: { day: string; listings: number; posts: number }[];
  by_district: { district: string; listings: number; median_1k: number | null; median_2k: number | null; median_3k: number | null }[];
  by_channel: { channel: string; posts: number; listings: number }[];
};
type AccountStats = { total: number; new_7d: number; dau: number; mau: number; blocked: number; realtors_pending: number; daily: { day: string; signups: number }[] };
type RadarStats = { active_requests: number; subscribers: number; matches_24h: number; offers_24h: number; contacts_opened_7d: number; found_here: number; sent_24h: number; pending: number; failing: number };

const settle = <T,>(p: Promise<T>) => p.then(v => v, () => undefined);

export function Dashboard() {
  const { me } = useApp();
  const load = useLoad(async () => {
    const [l, a, r] = await Promise.all([
      settle(api<ListingStats>('/v1/admin/stats/listings')),
      settle(api<AccountStats>('/v1/admin/stats/accounts')),
      hasRole(me, ['MARKETER', 'SUPPORT', 'ANALYST']) ? settle(api<RadarStats>('/v1/admin/radar/stats')) : Promise.resolve(undefined),
    ]);
    return { l, a, r };
  }, []);
  const hello = new Date().getHours() < 12 ? 'Доброе утро' : new Date().getHours() < 18 ? 'Добрый день' : 'Добрый вечер';

  return (
    <>
      <PageHead title={`${hello}, ${me.name.split(' ')[0] || 'коллега'}`} sub="Сводка по Ташкенту: аренда квартир">
        <button className="btn" onClick={load.reload}><Icon n="refresh" s={15} />Обновить</button>
      </PageHead>
      {!load.data ? <Skeleton rows={8} /> : <Body {...load.data} />}
    </>
  );
}

function Body({ l, a, r }: { l?: ListingStats; a?: AccountStats; r?: RadarStats }) {
  const { me } = useApp();
  const mod = hasRole(me, ['MODERATOR']);
  return (
    <>
      <div className="g4">
        <Kpi dark icon="home" label="Активные объявления" value={num(l?.active)} note={l ? `+${num(l.new_today)} сегодня · +${num(l.new_7d)} за 7 дней` : undefined} />
        <Kpi icon="users" label="Пользователи" value={num(a?.total)} note={a ? `DAU ${num(a.dau)} · MAU ${num(a.mau)}` : undefined} />
        <Kpi icon="radar" label="Активные заявки" value={num(r?.active_requests)} note={r ? `${num(r.matches_24h)} совпадений за сутки` : 'нет доступа к радару'} />
        <Kpi icon="phone" label="Открытия контактов" value={num(l?.contacts_7d)} note="за 7 дней" />
      </div>

      {mod && l && (
        <div className="g3">
          <Todo to="/moderation" icon="flag" title="Жалобы" n={l.open_reports} text="ждут решения модератора" />
          <Todo to="/dups" icon="copy" title="Возможные повторы" n={l.open_duplicates} text="пары объявлений на сверку" />
          <Todo to="/listings?suspicious=1" icon="alert" title="Подозрительные" n={l.suspicious} text="цена сильно ниже рынка" />
        </div>
      )}

      <div className="g21">
        <div className="card">
          <CardHead title="Новые объявления за 30 дней" sub="чёрный: карточки · бежевый: посты из каналов" />
          {l ? <Bars rows={l.daily.map(d => [d.listings, d.posts])} labels={l.daily.map(d => d.day.slice(5))} /> : <span className="muted sm">Нет данных</span>}
        </div>
        <div className="card">
          <CardHead title="Кто публикует" sub="активные объявления" />
          {l ? (
            <div className="col">
              <Share label="Хозяева" n={l.owners} of={l.active} />
              <Share label="Риелторы" n={l.realtors} of={l.active} tan />
              <Share label="Не ясно" n={Math.max(0, l.active - l.owners - l.realtors)} of={l.active} tan />
              <div className="note" style={{ marginTop: 8 }}><Icon n="info" s={16} />Хозяина определяем по тексту поста и по числу объявлений с одного телефона.</div>
            </div>
          ) : <span className="muted sm">Нет данных</span>}
        </div>
      </div>

      <div className="g2">
        <div className="card p0">
          <div style={{ padding: '18px 20px 0' }}><CardHead title="Медианы по районам" sub="активные объявления, USD в месяц" /></div>
          <div className="th" style={{ gridTemplateColumns: '1.6fr .7fr .8fr .8fr .8fr' }}><span>Район</span><span>Объявл.</span><span>1-комн.</span><span>2-комн.</span><span>3-комн.</span></div>
          {l?.by_district.map(d => (
            <div key={d.district} className="tr" style={{ gridTemplateColumns: '1.6fr .7fr .8fr .8fr .8fr' }}>
              <b className="sb6">{d.district}</b><span>{num(d.listings)}</span><span>{usd(d.median_1k)}</span><span>{usd(d.median_2k)}</span><span>{usd(d.median_3k)}</span>
            </div>
          ))}
        </div>
        <div className="col" style={{ gap: 14 }}>
          <div className="card p0">
            <div style={{ padding: '18px 20px 0' }}><CardHead title="Каналы за 30 дней" sub={l ? `${num(l.posts_24h)} постов за сутки` : undefined} /></div>
            <div className="th" style={{ gridTemplateColumns: '2fr 1fr 1fr' }}><span>Канал</span><span>Посты</span><span>Карточки</span></div>
            {l?.by_channel.slice(0, 8).map(c => (
              <div key={c.channel} className="tr" style={{ gridTemplateColumns: '2fr 1fr 1fr' }}><span className="mono">{c.channel}</span><span>{num(c.posts)}</span><span>{num(c.listings)}</span></div>
            ))}
          </div>
          {r && (
            <div className="card">
              <CardHead title="Радар и уведомления" sub="за последние сутки" />
              <div className="kv2">
                <span>Отправлено в Telegram</span><b>{num(r.sent_24h)}</b>
                <span>В очереди</span><b>{num(r.pending)}</b>
                <span>С ошибками (3+ попытки)</span><b>{num(r.failing)}</b>
                <span>Предложений хозяев и риелторов</span><b>{num(r.offers_24h)}</b>
                <span>Нашли квартиру у нас</span><b>{num(r.found_here)}</b>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function Todo({ to, icon, title, n, text }: { to: string; icon: string; title: string; n: number; text: string }) {
  return (
    <Link to={to} className="card row" >
      <span className="av dk"><Icon n={icon} s={16} /></span>
      <div className="grow"><b>{title}: {num(n)}</b><div className="sm muted">{text}</div></div>
      <Icon n="right" s={16} />
    </Link>
  );
}

function Share({ label, n, of, tan }: { label: string; n: number; of: number; tan?: boolean }) {
  const pct = of ? Math.round((n / of) * 100) : 0;
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row between sm"><span>{label}</span><b>{num(n)} · {pct}%</b></div>
      <div className={'prog' + (tan ? ' t' : '')}><i style={{ width: pct + '%' }} /></div>
    </div>
  );
}

function Bars({ rows, labels }: { rows: [number, number][]; labels: string[] }) {
  const max = Math.max(1, ...rows.flat());
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="bars">
        {rows.map(([a, b], i) => (
          <div key={i} style={{ flex: 1, display: 'flex', gap: 1, alignItems: 'flex-end', height: '100%' }} title={`${labels[i]}: ${a} карточек, ${b} постов`}>
            <i style={{ height: (a / max) * 100 + '%' }} />
            <i className="t" style={{ height: (b / max) * 100 + '%' }} />
          </div>
        ))}
      </div>
      <div className="row between xs f3"><span>{labels[0]}</span><span>{labels[Math.floor(labels.length / 2)]}</span><span>{labels[labels.length - 1]}</span></div>
    </div>
  );
}
