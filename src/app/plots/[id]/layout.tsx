import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PlotTabs } from '@/components/PlotTabs';
import { TopBar } from '@/components/TopBar';
import { NotFoundError, getPlot } from '@/lib/data';
import { requireUser } from '@/lib/session';

export default async function PlotLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const plot = await getPlot(user.id, id).catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
  return (
    <>
      <TopBar user={user} />
      <div className="plot-head">
        <div className="crumb"><Link href="/plots">プロット</Link> / {plot.title}</div>
        <PlotTabs plotId={plot.id} />
      </div>
      {children}
    </>
  );
}
