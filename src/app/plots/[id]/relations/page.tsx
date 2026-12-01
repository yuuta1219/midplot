import { RelationMapView } from '@/components/RelationMapView';
import { getMapFull, listMaps } from '@/lib/characters';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ map?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const data = await orNotFound(getPlotFull(user.id, id));
  const maps = await listMaps(user.id, id);
  const { map } = await searchParams;
  const pick = maps.find((m) => m.id === map) ?? maps[0];
  const current = pick ? await getMapFull(user.id, pick.id) : null;
  const plain = <T,>(v: T) => JSON.parse(JSON.stringify(v));
  return <RelationMapView initial={plain(data)} maps={plain(maps)} current={plain(current)} />;
}
