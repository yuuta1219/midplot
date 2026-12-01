import { db, schema } from '@/db';

export async function makeUser(id = 'u1') {
  await db().insert(schema.user).values({ id, name: id, email: `${id}@example.com` });
  return id;
}
