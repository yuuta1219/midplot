// データの読み書きはすべてここを通す（画面の Server Action も MCP も）。
// どの関数も userId を受けとって、その人のプロットかを確かめる。
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { db, schema } from '@/db';
import { BEATS, findBeat } from './beats';

const { plots, beats, chapters, foreshadows, apiTokens } = schema;

export class NotFoundError extends Error {}
export class InputError extends Error {}

export type Plot = typeof plots.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type Foreshadow = typeof foreshadows.$inferSelect;
export type ChapterSummary = Omit<Chapter, 'body'> & { chars: number };

const touch = (plotId: string) => db().update(plots).set({ updatedAt: new Date() }).where(eq(plots.id, plotId));

function beatNo(ref: string | number | null | undefined): number | null {
  if (ref === undefined || ref === null || ref === '') return null;
  const b = findBeat(ref);
  if (!b) throw new InputError(`ビートが見つからない: ${ref}（1〜15 の番号か名前）`);
  return b.no;
}

// ---------------- プロット ----------------

export async function listPlots(userId: string) {
  const rows = await db().select().from(plots).where(eq(plots.userId, userId)).orderBy(desc(plots.updatedAt));
  if (!rows.length) return [];
  const ids = rows.map((p) => p.id);
  const [filled, chs, open] = await Promise.all([
    db().select({ plotId: beats.plotId }).from(beats).where(and(inArray(beats.plotId, ids), ne(beats.text, ''))),
    db().select({ plotId: chapters.plotId }).from(chapters).where(inArray(chapters.plotId, ids)),
    db().select({ plotId: foreshadows.plotId }).from(foreshadows).where(and(inArray(foreshadows.plotId, ids), eq(foreshadows.status, 'open'))),
  ]);
  const count = (list: { plotId: string }[], id: string) => list.filter((x) => x.plotId === id).length;
  return rows.map((p) => ({ ...p, filled: count(filled, p.id), chapterCount: count(chs, p.id), openForeshadows: count(open, p.id) }));
}

export async function getPlot(userId: string, plotId: string): Promise<Plot> {
  const [p] = await db().select().from(plots).where(and(eq(plots.id, plotId), eq(plots.userId, userId)));
  if (!p) throw new NotFoundError(`プロットが見つからない: ${plotId}`);
  return p;
}

export async function createPlot(userId: string, input: { title: string; logline?: string }) {
  const title = input.title?.trim();
  if (!title) throw new InputError('タイトルを入れて');
  const id = randomUUID();
  await db().insert(plots).values({ id, userId, title, logline: input.logline?.trim() ?? '' });
  await db().insert(beats).values(BEATS.map((b) => ({ plotId: id, no: b.no, text: '' })));
  return getPlot(userId, id);
}

export async function updatePlotInfo(userId: string, plotId: string, input: { title?: string; logline?: string }) {
  await getPlot(userId, plotId);
  const set: Partial<Plot> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('タイトルは空にできない');
    set.title = input.title;
  }
  if (input.logline !== undefined) set.logline = input.logline;
  await db().update(plots).set(set).where(eq(plots.id, plotId));
  return getPlot(userId, plotId);
}

export async function deletePlot(userId: string, plotId: string) {
  await getPlot(userId, plotId);
  await db().delete(plots).where(eq(plots.id, plotId));
}

/** 画面の自動反映用: 最後に変わった時刻 */
export async function plotVersion(userId: string, plotId: string) {
  return (await getPlot(userId, plotId)).updatedAt.toISOString();
}

// ---------------- 15ビート ----------------

export async function getBeats(userId: string, plotId: string): Promise<Record<number, string>> {
  await getPlot(userId, plotId);
  const rows = await db().select().from(beats).where(eq(beats.plotId, plotId));
  const out: Record<number, string> = Object.fromEntries(BEATS.map((b) => [b.no, '']));
  for (const r of rows) out[r.no] = r.text;
  return out;
}

export async function updateBeat(userId: string, plotId: string, ref: string | number, text: string, mode: 'replace' | 'append' = 'replace') {
  await getPlot(userId, plotId);
  const no = beatNo(ref);
  if (!no) throw new InputError('ビートを指定して');
  const [cur] = await db().select().from(beats).where(and(eq(beats.plotId, plotId), eq(beats.no, no)));
  const next = mode === 'append' && cur?.text ? `${cur.text}\n\n${text.trim()}` : text;
  await db().insert(beats).values({ plotId, no, text: next })
    .onConflictDoUpdate({ target: [beats.plotId, beats.no], set: { text: next } });
  await touch(plotId);
  return { beat: BEATS[no - 1], text: next };
}

// ---------------- 本文の章 ----------------

export async function listChapters(userId: string, plotId: string): Promise<ChapterSummary[]> {
  await getPlot(userId, plotId);
  const rows = await db().select().from(chapters).where(eq(chapters.plotId, plotId)).orderBy(asc(chapters.position));
  return rows.map(({ body, ...c }) => ({ ...c, chars: [...body].length }));
}

export async function getChapter(userId: string, chapterId: string): Promise<Chapter> {
  const [row] = await db().select({ c: chapters }).from(chapters)
    .innerJoin(plots, eq(plots.id, chapters.plotId))
    .where(and(eq(chapters.id, chapterId), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`章が見つからない: ${chapterId}`);
  return row.c;
}

export async function createChapter(userId: string, plotId: string, input: { title: string; body?: string; beat?: string | number | null }) {
  await getPlot(userId, plotId);
  const title = input.title?.trim();
  if (!title) throw new InputError('章のタイトルを入れて');
  const [last] = await db().select({ position: chapters.position }).from(chapters)
    .where(eq(chapters.plotId, plotId)).orderBy(desc(chapters.position)).limit(1);
  const id = randomUUID();
  await db().insert(chapters).values({
    id, plotId, title, body: input.body ?? '', beatNo: beatNo(input.beat), position: (last?.position ?? 0) + 1,
  });
  await touch(plotId);
  return getChapter(userId, id);
}

export async function updateChapter(userId: string, chapterId: string, input: { title?: string; body?: string; beat?: string | number | null }) {
  const c = await getChapter(userId, chapterId);
  const set: Partial<Chapter> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('章のタイトルは空にできない');
    set.title = input.title;
  }
  if (input.body !== undefined) set.body = input.body;
  if (input.beat !== undefined) set.beatNo = beatNo(input.beat);
  await db().update(chapters).set(set).where(eq(chapters.id, chapterId));
  await touch(c.plotId);
  return getChapter(userId, chapterId);
}

/** 本文の一部を置きかえる（old_text は本文にちょうど1回だけ出てくること。replaceAll なら全部） */
export async function editChapterText(userId: string, chapterId: string, oldText: string, newText: string, replaceAll = false) {
  const c = await getChapter(userId, chapterId);
  if (!oldText) throw new InputError('置きかえる文（old_text）が空');
  const hits = c.body.split(oldText).length - 1;
  if (hits === 0) throw new InputError('置きかえる文が本文に見つからない。read_chapter で今の本文を確かめて');
  if (hits > 1 && !replaceAll) throw new InputError(`置きかえる文が ${hits} か所ある。前後の文も含めて1か所に絞るか、replace_all を true に`);
  const body = replaceAll ? c.body.split(oldText).join(newText) : c.body.replace(oldText, () => newText);
  await updateChapter(userId, chapterId, { body });
  return { replaced: replaceAll ? hits : 1 };
}

export async function appendChapter(userId: string, chapterId: string, text: string) {
  const c = await getChapter(userId, chapterId);
  const body = c.body ? `${c.body.replace(/\s+$/, '')}\n\n${text.trim()}` : text.trim();
  return updateChapter(userId, chapterId, { body });
}

export async function moveChapter(userId: string, chapterId: string, dir: 'up' | 'down') {
  const c = await getChapter(userId, chapterId);
  const list = await db().select().from(chapters).where(eq(chapters.plotId, c.plotId)).orderBy(asc(chapters.position));
  const i = list.findIndex((x) => x.id === chapterId);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  await db().update(chapters).set({ position: list[j].position }).where(eq(chapters.id, list[i].id));
  await db().update(chapters).set({ position: list[i].position }).where(eq(chapters.id, list[j].id));
  await touch(c.plotId);
}

export async function deleteChapter(userId: string, chapterId: string) {
  const c = await getChapter(userId, chapterId);
  await db().delete(chapters).where(eq(chapters.id, chapterId));
  await touch(c.plotId);
}

// ---------------- 伏線 ----------------

type ForeshadowInput = {
  title?: string;
  detail?: string;
  plantChapterId?: string | null;
  plantBeat?: string | number | null;
  payoffChapterId?: string | null;
  payoffBeat?: string | number | null;
  status?: 'open' | 'resolved';
};

async function checkChapterInPlot(plotId: string, chapterId: string | null | undefined) {
  if (!chapterId) return null;
  const [c] = await db().select({ id: chapters.id }).from(chapters).where(and(eq(chapters.id, chapterId), eq(chapters.plotId, plotId)));
  if (!c) throw new InputError(`このプロットに章が見つからない: ${chapterId}`);
  return chapterId;
}

export async function listForeshadows(userId: string, plotId: string, status?: 'open' | 'resolved') {
  await getPlot(userId, plotId);
  const where = status ? and(eq(foreshadows.plotId, plotId), eq(foreshadows.status, status)) : eq(foreshadows.plotId, plotId);
  return db().select().from(foreshadows).where(where).orderBy(asc(foreshadows.createdAt));
}

export async function getForeshadow(userId: string, id: string): Promise<Foreshadow> {
  const [row] = await db().select({ f: foreshadows }).from(foreshadows)
    .innerJoin(plots, eq(plots.id, foreshadows.plotId))
    .where(and(eq(foreshadows.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`伏線が見つからない: ${id}`);
  return row.f;
}

export async function addForeshadow(userId: string, plotId: string, input: ForeshadowInput) {
  await getPlot(userId, plotId);
  const title = input.title?.trim();
  if (!title) throw new InputError('伏線の名前を入れて');
  const id = randomUUID();
  await db().insert(foreshadows).values({
    id,
    plotId,
    title,
    detail: input.detail ?? '',
    plantChapterId: await checkChapterInPlot(plotId, input.plantChapterId),
    plantBeat: beatNo(input.plantBeat),
    payoffChapterId: await checkChapterInPlot(plotId, input.payoffChapterId),
    payoffBeat: beatNo(input.payoffBeat),
    status: input.status ?? 'open',
  });
  await touch(plotId);
  return getForeshadow(userId, id);
}

export async function updateForeshadow(userId: string, id: string, input: ForeshadowInput) {
  const f = await getForeshadow(userId, id);
  const set: Partial<Foreshadow> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('伏線の名前は空にできない');
    set.title = input.title;
  }
  if (input.detail !== undefined) set.detail = input.detail;
  if (input.plantChapterId !== undefined) set.plantChapterId = await checkChapterInPlot(f.plotId, input.plantChapterId);
  if (input.plantBeat !== undefined) set.plantBeat = beatNo(input.plantBeat);
  if (input.payoffChapterId !== undefined) set.payoffChapterId = await checkChapterInPlot(f.plotId, input.payoffChapterId);
  if (input.payoffBeat !== undefined) set.payoffBeat = beatNo(input.payoffBeat);
  if (input.status !== undefined) set.status = input.status;
  await db().update(foreshadows).set(set).where(eq(foreshadows.id, id));
  await touch(f.plotId);
  return getForeshadow(userId, id);
}

export async function deleteForeshadow(userId: string, id: string) {
  const f = await getForeshadow(userId, id);
  await db().delete(foreshadows).where(eq(foreshadows.id, id));
  await touch(f.plotId);
}

// ---------------- 画面にまとめて渡す ----------------

export async function getPlotFull(userId: string, plotId: string) {
  const [plot, beatMap, chapterList, foreshadowList] = await Promise.all([
    getPlot(userId, plotId),
    getBeats(userId, plotId),
    listChapters(userId, plotId),
    listForeshadows(userId, plotId),
  ]);
  return { plot, beats: beatMap, chapters: chapterList, foreshadows: foreshadowList };
}

// ---------------- MCP のトークン ----------------

const hash = (t: string) => createHash('sha256').update(t).digest('hex');

/** 作ったときだけ token を返す（DB にはハッシュしか残らない） */
export async function createToken(userId: string, name: string) {
  const token = `mp_${randomBytes(32).toString('base64url')}`;
  const id = randomUUID();
  await db().insert(apiTokens).values({ id, userId, name: name.trim() || 'Claude', tokenHash: hash(token), prefix: token.slice(0, 7) });
  return { id, token };
}

export async function listTokens(userId: string) {
  return db().select({ id: apiTokens.id, name: apiTokens.name, prefix: apiTokens.prefix, createdAt: apiTokens.createdAt, lastUsedAt: apiTokens.lastUsedAt })
    .from(apiTokens).where(eq(apiTokens.userId, userId)).orderBy(desc(apiTokens.createdAt));
}

export async function deleteToken(userId: string, id: string) {
  await db().delete(apiTokens).where(and(eq(apiTokens.id, id), eq(apiTokens.userId, userId)));
}

/** トークンから userId を引く。だめなら null */
export async function userIdFromToken(token: string | undefined | null): Promise<string | null> {
  if (!token?.startsWith('mp_')) return null;
  const [row] = await db().select().from(apiTokens).where(eq(apiTokens.tokenHash, hash(token)));
  if (!row) return null;
  // 最後に使った時刻は1分に1回だけ書く
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > 60_000) {
    await db().update(apiTokens).set({ lastUsedAt: new Date() }).where(eq(apiTokens.id, row.id));
  }
  return row.userId;
}
