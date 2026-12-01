import { ChaptersWriter } from '@/components/ChaptersWriter';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function ChaptersPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ c?: string }>;
}) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  const { c } = await searchParams;
  return <ChaptersWriter initial={JSON.parse(JSON.stringify(data))} initialChapterId={c ?? data.chapters[0]?.id ?? null} />;
}
