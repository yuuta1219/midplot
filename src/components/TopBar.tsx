import Link from 'next/link';
import { SignOutButton } from './auth-buttons';

export function TopBar({ user }: { user?: { name: string } | null }) {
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
    </header>
  );
}
