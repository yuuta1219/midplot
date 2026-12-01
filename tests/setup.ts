// テストはメモリ上の PGlite で動かす（本番・開発は pg ドライバーだが、どちらも Postgres なので SQL は同じ）
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { beforeEach } from 'vitest';
import { setDb, schema, type DB } from '@/db';

beforeEach(async () => {
  const d = drizzle(new PGlite(), { schema, casing: 'snake_case' });
  await migrate(d, { migrationsFolder: 'drizzle' });
  setDb(d as unknown as DB);
});
