import { boolean, index, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';

const now = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// ---- ログイン（better-auth のテーブル） ----
export const user = pgTable('user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  /** 'free'（プロット1つまで）か 'pro'（無制限） */
  plan: text().notNull().default('free'),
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

/** 章（フォルダ）。幕（1〜3）の下にあって、中に話（本文）が入る */
export const chapters = pgTable('chapters', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  act: integer().notNull().default(1), // 第何幕か
  position: integer().notNull(), // 幕の中での順番
  title: text().notNull(),
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('chapters_plot_idx').on(t.plotId)]);

/** 話（本文）。章の中にある */
export const episodes = pgTable('episodes', {
  id: text().primaryKey(),
  chapterId: text().notNull().references(() => chapters.id, { onDelete: 'cascade' }),
  position: integer().notNull(), // 章の中での順番
  title: text().notNull(),
  body: text().notNull().default(''),
  beatNo: integer(), // どのビートにあたる話か（なくてもいい）
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('episodes_chapter_idx').on(t.chapterId)]);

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
  povCharacterId: text(), // 視点の人物（characters.id。人物を消したら外す）
  day: integer(), // 作中の何日目か
  time: text(), // 作中の時刻 "HH:MM"
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('scenes_plot_idx').on(t.plotId)]);

/** 登場人物 */
export const characters = pgTable('characters', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  position: integer().notNull(),
  name: text().notNull(),
  reading: text().notNull().default(''), // 読み
  role: text().notNull().default(''), // 役割（主人公・相棒・敵・犯人…）
  color: text().notNull().default(''), // 印の色（#rrggbb）
  oneLine: text().notNull().default(''), // ひとことで
  age: text().notNull().default(''),
  occupation: text().notNull().default(''),
  want: text().notNull().default(''), // 欲しいもの（表の目的）
  need: text().notNull().default(''), // 本当に必要なもの
  flaw: text().notNull().default(''), // 弱さ・欠点
  secret: text().notNull().default(''), // 秘密・裏の顔
  speech: text().notNull().default(''), // 一人称・口調
  appearance: text().notNull().default(''), // 見た目
  backstory: text().notNull().default(''), // 過去
  arcStart: text().notNull().default(''), // 始まりの姿
  arcEnd: text().notNull().default(''), // 終わりの姿
  memo: text().notNull().default(''),
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('characters_plot_idx').on(t.plotId)]);

/** カードに出てくる人物 */
export const sceneCharacters = pgTable('scene_characters', {
  sceneId: text().notNull().references(() => scenes.id, { onDelete: 'cascade' }),
  characterId: text().notNull().references(() => characters.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.sceneId, t.characterId] })]);

/** ビートの中心になる人物 */
export const beatCharacters = pgTable('beat_characters', {
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  beatNo: integer().notNull(),
  characterId: text().notNull().references(() => characters.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.plotId, t.beatNo, t.characterId] })]);

/** 相関図。kind: surface=表向き / truth=裏（真相） / pov=だれかから見た（povCharacterId） */
export const relationMaps = pgTable('relation_maps', {
  id: text().primaryKey(),
  plotId: text().notNull().references(() => plots.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  kind: text({ enum: ['surface', 'truth', 'pov'] }).notNull().default('surface'),
  povCharacterId: text().references(() => characters.id, { onDelete: 'set null' }),
  note: text().notNull().default(''),
  position: integer().notNull(),
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('relation_maps_plot_idx').on(t.plotId)]);

/** 相関図に置いた人物と、その位置 */
export const mapNodes = pgTable('map_nodes', {
  mapId: text().notNull().references(() => relationMaps.id, { onDelete: 'cascade' }),
  characterId: text().notNull().references(() => characters.id, { onDelete: 'cascade' }),
  x: integer().notNull(),
  y: integer().notNull(),
}, (t) => [primaryKey({ columns: [t.mapId, t.characterId] })]);

/** 相関図の線（from → to の関係） */
export const mapEdges = pgTable('map_edges', {
  id: text().primaryKey(),
  mapId: text().notNull().references(() => relationMaps.id, { onDelete: 'cascade' }),
  fromId: text().notNull().references(() => characters.id, { onDelete: 'cascade' }),
  toId: text().notNull().references(() => characters.id, { onDelete: 'cascade' }),
  kind: text().notNull().default('other'), // friend / enemy / love / family / work / secret / other
  label: text().notNull().default(''),
  mutual: boolean().notNull().default(false), // 両方向か
  createdAt: now(),
  updatedAt: now(),
}, (t) => [index('map_edges_map_idx').on(t.mapId)]);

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
