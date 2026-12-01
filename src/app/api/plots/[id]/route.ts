// 画面の自動反映用。?v だけなら最後に変わった時刻、なければ全部
import { NotFoundError, getPlotFull, plotVersion } from '@/lib/data';
import { getUser } from '@/lib/session';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return Response.json({ error: 'ログインして' }, { status: 401 });
  const { id } = await params;
  try {
    if (new URL(req.url).searchParams.has('v')) return Response.json({ version: await plotVersion(user.id, id) });
    return Response.json(await getPlotFull(user.id, id));
  } catch (e) {
    if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
