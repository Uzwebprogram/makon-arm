import { useState, type FormEvent } from 'react';
import { LoginError, signIn, type Staff } from './auth';
import { Icon } from './ui/kit';

/** Our own sign-in page: credentials go to Keycloak in the background, the user stays here. */
export function Login({ onDone, notice }: { onDone: (s: Staff) => void; notice?: string | null }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) { setError('Введите логин и пароль.'); return; }
    setBusy(true);
    setError(null);
    try {
      onDone(await signIn(username, password, otp));
    } catch (err) {
      setError(err instanceof LoginError ? err.message : 'Не удалось войти. Попробуйте ещё раз.');
      setPassword('');
      setOtp('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="app login">
      <form className="login-card card" onSubmit={submit} noValidate>
        <div className="login-logo"><span className="lg">M</span><div><b>Makon</b><small>Админ-панель</small></div></div>
        <h1>Вход для сотрудников</h1>
        <label className="login-f"><span>Логин или e-mail</span>
          <input className="inp" autoComplete="username" autoFocus value={username} onChange={e => setUsername(e.target.value)} disabled={busy} />
        </label>
        <label className="login-f"><span>Пароль</span>
          <input className="inp" type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
        </label>
        <label className="login-f"><span>Код 2FA <i>если включён</i></span>
          <input className="inp" inputMode="numeric" autoComplete="one-time-code" maxLength={8} placeholder="000000" value={otp} onChange={e => setOtp(e.target.value.replace(/[^\d ]/g, ''))} disabled={busy} />
        </label>
        {error && <div className="login-err" role="alert"><Icon n="alert" s={16} />{error}</div>}
        <button className="btn bp login-btn" type="submit" disabled={busy}>{busy ? 'Входим…' : 'Войти'}</button>
      </form>
    </div>
  );
}
