import { CharactersView } from '@/components/CharactersView';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ c?: string }> }) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  const { c } = await searchParams;
  return <CharactersView initial={JSON.parse(JSON.stringify(data))} initialId={c ?? null} />;
}
