import { useState, type FormEvent } from 'react';
import { LoginError, signIn, type Staff } from './auth';
import { Icon, LangSelect } from './ui/kit';
import { tr } from './i18n';

/** Sign-in page from the approved admin prototype. Credentials go to Keycloak in the background. */
export function Login({ onDone, notice }: { onDone: (s: Staff) => void; notice?: string | null }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [forgot, setForgot] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) { setError(tr('Введите email и пароль.')); return; }
    setBusy(true);
    setError(null);
    try {
      onDone(await signIn(username, password, remember));
    } catch (err) {
      setError(err instanceof LoginError ? err.message : tr('Не удалось войти. Попробуйте ещё раз.'));
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  const bad = error && !notice ? 'bad' : '';
  return (
    <div className="login">
      <div className="lg-brand">
        <span className="ring" />
        <div className="row" style={{ gap: 12 }}>
          <img className="lg-mark" src="/brand/kalito-icon.png" alt="Kalito" />
          <div><b style={{ fontSize: 18 }}>Kalito</b><div style={{ fontSize: 13, color: '#B9B0A3' }}>{tr('Панель управления')}</div></div>
        </div>
        <div className="col" style={{ gap: 18, maxWidth: 520 }}>
          <h2>{tr('Все квартиры Ташкента в одном месте — и под контролем')}</h2>
          <p>{tr('Источники, модерация, заявки клиентов, маркетинг и аналитика. Доступ к разделам зависит от вашей роли.')}</p>
          <div className="lg-tiles">
            {[[tr('Объявления'), tr('модерация и дубли')], [tr('Источники'), tr('Telegram-каналы')], [tr('Клиенты'), tr('заявки и Радар')]].map(([a, b]) => (
              <div key={a}><b>{a}</b><div>{b}</div></div>
            ))}
          </div>
        </div>
        <div style={{ fontSize: 12, color: '#8A8378' }}>{'© 2026 Kalito'}</div>
      </div>
      <div className="lg-side">
        <form className="col lg-form" onSubmit={submit} noValidate>
          <div className="row" style={{ justifyContent: 'flex-end' }}><LangSelect /></div>
          <div className="lg-mob row" style={{ gap: 12 }}><img className="lg-mark dk" src="/brand/kalito-icon.png" alt="Kalito" /><b style={{ fontSize: 18 }}>Kalito</b></div>
          <div>
            <h1>{tr('Вход для сотрудников')}</h1>
            <p className="muted" style={{ marginTop: 6 }}>{tr('Используйте рабочую учётную запись')}</p>
          </div>
          {error && <div className="alert" role="alert"><Icon n="alert" s={18} /><span>{error}</span></div>}
          <label className="fl">Email
            <span className={`inp ${bad}`}><Icon n="mail" s={15} />
              <input className="lg-in" autoComplete="username" autoFocus placeholder="name@kalito.uz" value={username} onChange={e => setUsername(e.target.value)} disabled={busy} />
            </span>
          </label>
          <label className="fl">{tr('Пароль')}
            <span className={`inp ${bad}`}><Icon n="lock" s={15} />
              <input className="lg-in" type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="••••••••••" value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
              <button type="button" className="lg-eye" aria-label={show ? tr('Скрыть пароль') : tr('Показать пароль')} onClick={() => setShow(v => !v)}><Icon n={show ? 'eyeoff' : 'eye'} s={15} /></button>
            </span>
          </label>
          <div className="row between sm">
            <button type="button" className="row" style={{ gap: 8 }} onClick={() => setRemember(v => !v)} aria-pressed={remember}>
              <span className={`cb ${remember ? 'on' : ''}`}>{remember && <Icon n="check" s={12} w={3} />}</span>{tr('Запомнить устройство')}
            </button>
            <button type="button" style={{ color: '#141414', fontWeight: 600 }} onClick={() => setForgot(v => !v)}>{tr('Забыли пароль?')}</button>
          </div>
          {forgot && <div className="note"><Icon n="info" s={16} />{tr('Пароль сбрасывает администратор в разделе «Сотрудники и роли». Напишите ему.')}</div>}
          <button className="btn bp" style={{ minHeight: 46 }} type="submit" disabled={busy}>{busy ? tr('Входим…') : tr('Войти')}</button>
          <div className="note"><Icon n="shield" s={16} />{tr('Вход защищён: после 5 неверных попыток аккаунт временно блокируется.')}</div>
        </form>
      </div>
    </div>
  );
}
