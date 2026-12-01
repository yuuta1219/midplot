import { BeatsBoard } from '@/components/BeatsBoard';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function BeatsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  return <BeatsBoard initial={JSON.parse(JSON.stringify(data))} />;
}
