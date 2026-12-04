import { SiteFooter } from './SiteFooter';
import { TopBar } from './TopBar';
import { getUser } from '@/lib/session';

/** 利用規約・プライバシーポリシーの共通の枠 */
export async function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  const user = await getUser();
  return (
    <>
      <TopBar user={user} guest />
      <main className="legal">
        <h1>{title}</h1>
        <p className="legal-date">最終更新日: {updated}</p>
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
