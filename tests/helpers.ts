import { db, schema } from '@/db';

/** テスト用の人。プロットの数で止まらないよう、ふだんは pro にしておく */
export async function makeUser(id = 'u1', plan: 'free' | 'pro' = 'pro') {
  await db().insert(schema.user).values({ id, name: id, email: `${id}@example.com`, plan });
  return id;
}
