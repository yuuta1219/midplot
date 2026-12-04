import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginButtons } from '@/components/auth-buttons';
import { SiteFooter } from '@/components/SiteFooter';
import { TopBar } from '@/components/TopBar';
import Link from 'next/link';
import { devLoginEnabled, googleEnabled } from '@/lib/auth';
import { getUser } from '@/lib/session';

export const metadata: Metadata = { title: 'ログイン・登録 | midplot' };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  if (await getUser()) redirect('/plots');
  const { mode } = await searchParams;
  return (
    <>
      <TopBar />
      <main className="hero login-page">
        <div>
          <h1>{mode === 'signup' ? 'midplot をはじめる' : 'ログイン'}</h1>
          <p>メールアドレスとパスワードだけで使える。登録は無料。</p>
          <LoginButtons google={googleEnabled} dev={devLoginEnabled} initialMode={mode === 'signup' ? 'up' : 'in'} />
          <p className="login-terms">登録すると、<Link href="/terms">利用規約</Link>と<Link href="/privacy">プライバシーポリシー</Link>に同意したことになる。</p>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
