// DB は DATABASE_URL の Postgres につなぐ。
// - ローカル: npm run dev が PGlite を小さな Postgres サーバー（127.0.0.1:5433）として立てて、DATABASE_URL を渡す
// - 本番: Neon などの接続文字列
// （PGlite をアプリの中に直接埋めこむと、Next の開発サーバーの裏のワーカーが同じフォルダを開いて DB が壊れる）
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

export type DB = NodePgDatabase<typeof schema>;

// 接続のプールはひとつだけ使いまわす。
// Drizzle の入れものは、スキーマが変わったら（開発中のホットリロード）作りなおす。
// 古いスキーマのまま使うと、列名の変換表が古くて、足した列やほかの列が取れなくなる。
const g = globalThis as unknown as { __midplotDb?: DB; __midplotPool?: Pool; __midplotSchema?: unknown };

export function db(): DB {
  if (!g.__midplotDb || g.__midplotSchema !== schema) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL がない。ローカルは npm run dev で起動する（DB サーバーもいっしょに立つ）');
    g.__midplotPool ??= new Pool({ connectionString: url, max: 5 });
    g.__midplotDb = drizzle(g.__midplotPool, { schema, casing: 'snake_case' });
    g.__midplotSchema = schema;
  }
  return g.__midplotDb;
}

/** 本当に使うときまでつながない入れもの（better-auth に渡す） */
export const lazyDb = new Proxy({} as DB, {
  get(_t, prop) {
    const real = db() as unknown as Record<string | symbol, unknown>;
    const v = real[prop];
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(real) : v;
  },
});

/** テスト用: DB を差しかえる */
export function setDb(d: DB) {
  g.__midplotDb = d;
  g.__midplotSchema = schema;
}

export { schema };
