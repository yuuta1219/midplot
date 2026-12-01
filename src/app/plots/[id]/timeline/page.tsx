import { TimelineView } from '@/components/TimelineView';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  return <TimelineView initial={JSON.parse(JSON.stringify(data))} />;
}
