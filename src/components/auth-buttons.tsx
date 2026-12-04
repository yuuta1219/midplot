'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function LoginButtons({ google, dev, initialMode = 'in' }: { google: boolean; dev: boolean; initialMode?: 'in' | 'up' }) {
  const router = useRouter();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const devLogin = async () => {
    setBusy(true);
    setErr('');
    const email = 'dev@midplot.local';
    const password = 'midplot-dev-password';
    let { error } = await authClient.signIn.email({ email, password });
    if (error) ({ error } = await authClient.signUp.email({ email, password, name: '開発ユーザー' }));
    setBusy(false);
    if (error) return setErr(error.message ?? 'ログインできなかった');
    router.push('/plots');
    router.refresh();
  };

  const [mode, setMode] = useState<'in' | 'up'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    const { error } = mode === 'in'
      ? await authClient.signIn.email({ email, password })
      : await authClient.signUp.email({ email, password, name: email.split('@')[0] });
    setBusy(false);
    if (error) return setErr(authError(error, mode));
    router.push('/plots');
    router.refresh();
  };

  return (
    <div className="login">
      <div className="seg">
        <button type="button" className={mode === 'in' ? 'on' : ''} onClick={() => { setMode('in'); setErr(''); }}>ログイン</button>
        <button type="button" className={mode === 'up' ? 'on' : ''} onClick={() => { setMode('up'); setErr(''); }}>新しく登録</button>
      </div>
      <form className="login-form" onSubmit={submit}>
        <label><span>メールアドレス</span>
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label><span>パスワード{mode === 'up' && <span className="muted">（8文字以上）</span>}</span>
          <input type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'}
            value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn primary" disabled={busy}>{mode === 'in' ? 'ログイン' : '登録してはじめる'}</button>
      </form>
      {google && (
        <button className="btn ghost" onClick={() => authClient.signIn.social({ provider: 'google', callbackURL: '/plots' })}>Google でログイン</button>
      )}
      {dev && (
        <button className="btn ghost small" onClick={devLogin} disabled={busy}>開発用ログイン（ローカルだけ）</button>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}

function authError(error: { code?: string; message?: string; status?: number }, mode: 'in' | 'up') {
  const code = error.code ?? '';
  if (code.includes('INVALID_EMAIL_OR_PASSWORD')) return 'メールアドレスかパスワードがちがう';
  if (code.includes('USER_ALREADY_EXISTS')) return 'このメールアドレスはもう登録されている。「ログイン」から入ってください';
  if (code.includes('PASSWORD_TOO_SHORT')) return 'パスワードは8文字以上にしてください';
  if (error.status === 429) return '試す回数が多すぎる。少し待ってからもう一度';
  return error.message ?? (mode === 'in' ? 'ログインできなかった' : '登録できなかった');
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button className="btn ghost small" onClick={async () => { await authClient.signOut(); router.push('/'); router.refresh(); }}>
      ログアウト
    </button>
  );
}
