import { boolean, index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// ---- ログイン（better-auth のテーブル） ----
export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: now(),
  updatedAt: now(),
});

export const session = pgTable('session', {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  createdAt: now(),
  updatedAt: now(),
  ipAddress: text(),
  userAgent: text(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
});

export const account = pgTable('account', {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp({ withTimezone: true }),
  refreshTokenExpiresAt: timestamp({ withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: now(),
  updatedAt: now(),
});

export const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: now(),
  updatedAt: now(),
});

// ---- アプリ ----
export const plots = pgTable('plots', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  logline: text().notNull().default(''),
  createdAt: now(),
  updatedAt: now(), // 中の何かが変わるたびに更新する（画面の自動反映に使う）
}, (t) => [index('plots_user_idx').on(t.userId)]);

/** 15ビート。no は 1〜15 */
export const beats = pgTable('beats', {
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  no: integer().notNull(),
  text: text().notNull().default(''),
}, (t) => [primaryKey({ columns: [t.plotId, t.no] })]);

/** 本文の章 */
export const chapters = pgTable('chapters', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  position: integer().notNull(),
  title: text().notNull(),
  body: text().notNull().default(''),
  beatNo: integer(), // どのビートにあたる章か（なくてもいい）
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('chapters_plot_idx').on(t.plotId)]);

/** 伏線。張る場所 → 回収する場所。ビート・カード・章の3つの単位でそれぞれ持てる */
export const foreshadows = pgTable('foreshadows', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  title: text().notNull(),
  detail: text().notNull().default(''),
  plantChapterId: text().references(() => chapters.id, { onDelete: 'set null' }),
  plantBeat: integer(),
  plantSceneId: text().references(() => scenes.id, { onDelete: 'set null' }),
  payoffChapterId: text().references(() => chapters.id, { onDelete: 'set null' }),
  payoffBeat: integer(),
  payoffSceneId: text().references(() => scenes.id, { onDelete: 'set null' }),
  status: text({ enum: ['open', 'resolved'] }).notNull().default('open'),
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('foreshadows_plot_idx').on(t.plotId)]);

/**
 * シーンカード（Save the Cat の「ボード」の40枚）。
 * 語り順は (beatNo, position)。作中の時刻は (day, time) で、時系列表はこれで並べる
 */
export const scenes = pgTable('scenes', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  beatNo: integer(), // null はまだボードに置いていないカード
  position: integer().notNull(), // 同じビートの中での順番
  title: text().notNull(),
  summary: text().notNull().default(''),
  emotion: text().notNull().default(''), // 感情の変化（例: "+→−"）
  mood: integer(), // このシーンの終わりの気持ち（−5〜+5）。感情グラフに使う
  conflict: text().notNull().default(''), // 対立（だれ ＞＜ だれ）
  day: integer(), // 作中の何日目か
  time: text(), // 作中の時刻 "HH:MM"
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('scenes_plot_idx').on(t.plotId)]);

/** MCP 用のトークン（ハッシュだけ持つ） */
export const apiTokens = pgTable('api_tokens', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  tokenHash: text().notNull().unique(),
  prefix: text().notNull(),
  createdAt: now(),
  lastUsedAt: timestamp({ withTimezone: true }),
});
