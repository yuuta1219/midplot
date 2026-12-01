import { redirect } from 'next/navigation';
import { LoginButtons } from '@/components/auth-buttons';
import { TopBar } from '@/components/TopBar';
import { devLoginEnabled, googleEnabled } from '@/lib/auth';
import { getUser } from '@/lib/session';

export default async function Home() {
  if (await getUser()) redirect('/plots');
  return (
    <>
      <TopBar />
      <main className="hero">
        <div>
          <h1>三幕構成で、<br />Claude と小説を書く。</h1>
          <p>15ビート・本文・伏線をひとつの場所に。Claude Code から MCP で直すと、画面にすぐ出る。</p>
          <LoginButtons google={googleEnabled} dev={devLoginEnabled} />
        </div>
      </main>
    </>
  );
}
