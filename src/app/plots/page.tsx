import Link from 'next/link';
import { NewPlotForm } from '@/components/NewPlotForm';
import { SiteFooter } from '@/components/SiteFooter';
import { TopBar } from '@/components/TopBar';
import { listPlots, plotQuota } from '@/lib/data';
import { requireUser } from '@/lib/session';

export default async function PlotsPage() {
  const user = await requireUser();
  const [plots, quota] = await Promise.all([listPlots(user.id), plotQuota(user.id)]);
  return (
    <>
      <TopBar user={user} />
      <main className="page">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
          <h1 style={{ margin: 0, fontSize: 24 }}>プロット</h1>
          <div style={{ flex: 1 }} />
          {quota.canCreate
            ? <NewPlotForm />
            : <span className="quota-note">無料プランはプロット{quota.limit}つまで</span>}
        </div>
        {plots.length === 0 ? (
          <div className="empty">
            <p>まだプロットがない。「＋ 新しいプロット」から作るか、Claude に「midplot でプロットを作って」と頼んでね。</p>
          </div>
        ) : (
          <div className="grid-cards">
            {plots.map((p) => (
              <Link key={p.id} href={`/plots/${p.id}`} className="plot-card">
                <h3>{p.title}</h3>
                <p>{p.logline || 'ログラインはまだない'}</p>
                <div className="stats">
                  <span>ビート <b>{p.filled}</b>/15</span>
                  <span>章 <b>{p.chapterCount}</b></span>
                  <span>未回収の伏線 <b>{p.openForeshadows}</b></span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
