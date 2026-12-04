import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { auth } from './auth';

export async function getUser() {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.user ?? null;
}

/** ログインしていなければログイン画面へ */
export async function requireUser() {
  const u = await getUser();
  if (!u) redirect('/login');
  return u;
}

/** 見つからなければ 404 ページにする */
export async function orNotFound<T>(p: Promise<T>): Promise<T> {
  const { NotFoundError } = await import('./data');
  return p.catch((e) => {
    if (e instanceof NotFoundError) notFound();
    throw e;
  });
}
