import { BeatsBoard } from '@/components/BeatsBoard';
import { ViewDock } from '@/components/ViewDock';
import { getPlotFull } from '@/lib/data';
import { orNotFound, requireUser } from '@/lib/session';

export default async function BeatsPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const data = await orNotFound(getPlotFull(user.id, (await params).id));
  const initial = JSON.parse(JSON.stringify(data));
  return (
    <>
      <BeatsBoard initial={initial} />
      <ViewDock initial={initial} />
    </>
  );
}
