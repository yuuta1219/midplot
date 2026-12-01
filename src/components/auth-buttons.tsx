'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { authClient } from '@/lib/auth-client';

export function LoginButtons({ google, dev }: { google: boolean; dev: boolean }) {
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center' }}>
      {google ? (
        <button className="btn primary" style={{ padding: '10px 22px' }}
          onClick={() => authClient.signIn.social({ provider: 'google', callbackURL: '/plots' })}>
          Google でログイン
        </button>
      ) : (
        <p className="muted" style={{ fontSize: 13, margin: 0 }}>Google ログインはまだ設定されていない（.env.local の GOOGLE_CLIENT_ID）</p>
      )}
      {dev && (
        <button className="btn ghost" onClick={devLogin} disabled={busy}>
          開発用ログイン（ローカルだけ）
        </button>
      )}
      {err && <p className="err">{err}</p>}
    </div>
  );
}

export function SignOutButton() {
  const router = useRouter();
  return (
    <button className="btn ghost small" onClick={async () => { await authClient.signOut(); router.push('/'); router.refresh(); }}>
      ログアウト
    </button>
  );
}
