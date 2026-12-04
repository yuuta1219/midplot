import Link from 'next/link';
import { SignOutButton } from './auth-buttons';

export function TopBar({ user, guest = false }: { user?: { name: string } | null; guest?: boolean }) {
  return (
    <header className="bar">
      <Link href={user ? '/plots' : '/'} className="logo">mid<span>plot</span></Link>
      <div className="spacer" />
      {user && (
        <>
          <Link href="/plots" className="btn ghost small">プロット一覧</Link>
          <Link href="/settings" className="btn ghost small">Claude とつなぐ</Link>
          <span className="who">{user.name}</span>
          <SignOutButton />
        </>
      )}
      {!user && guest && (
        <>
          <Link href="/login" className="btn ghost small">ログイン</Link>
          <Link href="/login?mode=signup" className="btn primary small">無料ではじめる</Link>
        </>
      )}
    </header>
  );
}
