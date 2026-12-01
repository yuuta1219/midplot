import { ChaptersWriter } from '@/components/ChaptersWriter';
import { ViewDock } from '@/components/ViewDock';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function ChaptersPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ e?: string }>;
}) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  const { e } = await searchParams;
  const initial = JSON.parse(JSON.stringify(data));
  return (
    <>
      <ChaptersWriter initial={initial} initialEpisodeId={e ?? null} />
      <ViewDock initial={initial} />
    </>
  );
}
