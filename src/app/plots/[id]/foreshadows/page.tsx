import { ForeshadowBoard } from '@/components/ForeshadowBoard';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function ForeshadowsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  return <ForeshadowBoard initial={JSON.parse(JSON.stringify(data))} />;
}
