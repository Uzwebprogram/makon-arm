import { Link } from '../router';
import { Icon, PageHead } from '../ui/kit';

/** Sections from the prototype that are planned after the MVP. */
export function Placeholder({ title }: { title: string }) {
  return (
    <>
      <PageHead title={title} />
      <div className="card">
        <div className="empty">
          <div className="ei"><Icon n="clock" s={28} /></div>
          <b>Раздел в разработке</b>
          <span className="muted sm" style={{ maxWidth: 420 }}>Он есть в утверждённом прототипе и появится после MVP. Сейчас доступны каталог, данные, люди, поддержка и система.</span>
          <Link to="/" className="btn">На дашборд</Link>
        </div>
      </div>
    </>
  );
}

export function Forbidden() {
  return (
    <div className="card">
      <div className="empty">
        <div className="ei"><Icon n="lock" s={28} /></div>
        <b>Нет доступа</b>
        <span className="muted sm">У вашей роли нет прав на этот раздел. Если доступ нужен для работы, обратитесь к администратору.</span>
        <Link to="/" className="btn">На дашборд</Link>
      </div>
    </div>
  );
}

export function NotFound() {
  return (
    <div className="card">
      <div className="empty">
        <div className="ei"><Icon n="search" s={28} /></div>
        <b>Страница не найдена</b>
        <span className="muted sm">Проверьте адрес или вернитесь на дашборд.</span>
        <Link to="/" className="btn">На дашборд</Link>
      </div>
    </div>
  );
}
