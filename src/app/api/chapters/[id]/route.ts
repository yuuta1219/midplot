import { NotFoundError, getChapter } from '@/lib/data';
import { getUser } from '@/lib/session';

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return Response.json({ error: 'ログインして' }, { status: 401 });
  try {
    return Response.json(await getChapter(user.id, (await params).id));
  } catch (e) {
    if (e instanceof NotFoundError) return Response.json({ error: e.message }, { status: 404 });
    throw e;
  }
}
