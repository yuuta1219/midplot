import { TokensPanel } from '@/components/TokensPanel';
import { appUrl } from '@/lib/app-url';
import { SiteFooter } from '@/components/SiteFooter';
import { TopBar } from '@/components/TopBar';
import { listTokens } from '@/lib/data';
import { requireUser } from '@/lib/session';

export default async function SettingsPage() {
  const user = await requireUser();
  const tokens = await listTokens(user.id);
  const mcpUrl = `${appUrl()}/api/mcp`;
  return (
    <>
      <TopBar user={user} />
      <main className="page narrow">
        <h1 style={{ fontSize: 24, margin: '0 0 6px' }}>Claude とつなぐ</h1>
        <p className="muted" style={{ margin: '0 0 24px' }}>
          トークンを作って Claude Code に登録すると、Claude があなたのプロット・本文・伏線を読んだり直したりできる。直した内容はこの画面にすぐ出る。
        </p>
        <TokensPanel mcpUrl={mcpUrl} initial={JSON.parse(JSON.stringify(tokens))} />
      </main>
      <SiteFooter />
    </>
  );
}
