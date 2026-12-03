// データの読み書きはすべてここを通す（画面の Server Action も MCP も）。
// どの関数も userId を受けとって、その人のプロットかを確かめる。
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { and, asc, count, desc, eq, inArray, isNull, ne } from 'drizzle-orm';
import { db, schema } from '@/db';
import { BEATS, findBeat } from './beats';

const { user, plots, beats, chapters, episodes, foreshadows, scenes, apiTokens, characters, sceneCharacters, beatCharacters } = schema;

export class NotFoundError extends Error {}
export class InputError extends Error {}

export type Plot = typeof plots.$inferSelect;
export type Chapter = typeof chapters.$inferSelect;
export type Foreshadow = typeof foreshadows.$inferSelect;
export type Scene = typeof scenes.$inferSelect;
export type SceneWithCast = Scene & { characterIds: string[] };

export const touch = (plotId: string) => db().update(plots).set({ updatedAt: new Date() }).where(eq(plots.id, plotId));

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

/** プランごとに作れるプロットの数 */
export const PLOT_LIMITS: Record<string, number> = { free: 1, pro: Infinity };

/** その人が作れるプロットの数と、いま持っている数 */
export async function plotQuota(userId: string) {
  const [u] = await db().select({ plan: user.plan }).from(user).where(eq(user.id, userId));
  const plan = u?.plan ?? 'free';
  const [{ n }] = await db().select({ n: count() }).from(plots).where(eq(plots.userId, userId));
  const limit = PLOT_LIMITS[plan] ?? PLOT_LIMITS.free;
  return { plan, limit, used: n, canCreate: n < limit };
}

export async function createPlot(userId: string, input: { title: string; logline?: string }) {
  const title = input.title?.trim();
  if (!title) throw new InputError('タイトルを入れて');
  const q = await plotQuota(userId);
  if (!q.canCreate) throw new InputError(`無料プランで作れるプロットは${q.limit}つまで。いまのプロットを消すと新しく作れる`);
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

// ---------------- 章（フォルダ）と話（本文） ----------------
// 幕（1〜3）→ 章 → 話。章は幕の中で順番を持ち、話は章の中で順番を持つ

export type Episode = typeof episodes.$inferSelect;
export type EpisodeSummary = Omit<Episode, 'body'> & { chars: number };
/** 画面と MCP に渡す章の形。beatNo は中の話のビートでいちばん早いもの（伏線の位置などに使う） */
export type ChapterSummary = Chapter & { beatNo: number | null; chars: number; episodes: EpisodeSummary[] };

function checkAct(act: number | undefined) {
  if (act !== undefined && ![0, 1, 2, 3].includes(act)) throw new InputError(`幕は 1〜3（メモは 0）: ${act}`);
}

/** 章の一覧（幕 → 章の順。中の話の一覧つき） */
export async function listChapters(userId: string, plotId: string): Promise<ChapterSummary[]> {
  await getPlot(userId, plotId);
  const rows = await db().select().from(chapters).where(eq(chapters.plotId, plotId));
  const eps = rows.length ? await db().select().from(episodes).where(inArray(episodes.chapterId, rows.map((r) => r.id))) : [];
  return rows
    .sort((x, y) => x.act - y.act || x.position - y.position)
    .map((c) => {
      const mine = eps.filter((e) => e.chapterId === c.id).sort((x, y) => x.position - y.position)
        .map(({ body, ...e }) => ({ ...e, chars: [...body].length }));
      const beats = mine.map((e) => e.beatNo).filter((v): v is number => v !== null);
      return { ...c, episodes: mine, chars: mine.reduce((n, e) => n + e.chars, 0), beatNo: beats.length ? Math.min(...beats) : null };
    });
}

export async function getChapter(userId: string, chapterId: string): Promise<Chapter> {
  const [row] = await db().select({ c: chapters }).from(chapters)
    .innerJoin(plots, eq(plots.id, chapters.plotId))
    .where(and(eq(chapters.id, chapterId), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`章が見つからない: ${chapterId}`);
  return row.c;
}

async function nextChapterPosition(plotId: string, act: number) {
  const rows = await db().select({ p: chapters.position }).from(chapters).where(and(eq(chapters.plotId, plotId), eq(chapters.act, act)));
  return rows.reduce((m, r) => Math.max(m, r.p), 0) + 1;
}

/** 章を作る。body を渡すと、同じ名前の話を1つ入れて作る（章＝本文として使うとき） */
export async function createChapter(userId: string, plotId: string, input: { title: string; act?: number; body?: string; beat?: string | number | null }) {
  await getPlot(userId, plotId);
  const title = input.title?.trim();
  if (!title) throw new InputError('章のタイトルを入れて');
  checkAct(input.act);
  const beat = beatNo(input.beat);
  const act = input.act ?? (beat ? BEATS[beat - 1].act : 1);
  const id = randomUUID();
  await db().insert(chapters).values({ id, plotId, title, act, position: await nextChapterPosition(plotId, act) });
  if (input.body !== undefined || beat) {
    await db().insert(episodes).values({ id: randomUUID(), chapterId: id, position: 1, title, body: input.body ?? '', beatNo: beat });
  }
  await touch(plotId);
  return getChapter(userId, id);
}

export async function updateChapter(userId: string, chapterId: string, input: { title?: string; act?: number }) {
  const c = await getChapter(userId, chapterId);
  checkAct(input.act);
  const set: Partial<Chapter> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('章のタイトルは空にできない');
    set.title = input.title;
  }
  if (input.act !== undefined && input.act !== c.act) {
    set.act = input.act;
    set.position = await nextChapterPosition(c.plotId, input.act); // 新しい幕のいちばんうしろへ
  }
  await db().update(chapters).set(set).where(eq(chapters.id, chapterId));
  await touch(c.plotId);
  return getChapter(userId, chapterId);
}

/** 章を幕の中で1つ上・下へ */
export async function moveChapter(userId: string, chapterId: string, dir: 'up' | 'down') {
  const c = await getChapter(userId, chapterId);
  const list = await db().select().from(chapters).where(and(eq(chapters.plotId, c.plotId), eq(chapters.act, c.act))).orderBy(asc(chapters.position));
  const i = list.findIndex((x) => x.id === chapterId);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  await db().update(chapters).set({ position: list[j].position }).where(eq(chapters.id, list[i].id));
  await db().update(chapters).set({ position: list[i].position }).where(eq(chapters.id, list[j].id));
  await touch(c.plotId);
}

/** 章を好きな位置へ動かす。act の幕（0 はメモ）へ移して、beforeId の章の前（なければいちばんうしろ）に入れる */
export async function moveChapterTo(userId: string, chapterId: string, act: number, beforeId?: string | null) {
  const c = await getChapter(userId, chapterId);
  checkAct(act);
  const lane = (await db().select().from(chapters).where(and(eq(chapters.plotId, c.plotId), eq(chapters.act, act))))
    .filter((x) => x.id !== chapterId).sort((x, y) => x.position - y.position);
  let at = beforeId ? lane.findIndex((x) => x.id === beforeId) : lane.length;
  if (beforeId && at < 0) throw new InputError(`その幕に前に入れる章が見つからない: ${beforeId}`);
  if (at < 0) at = lane.length;
  lane.splice(at, 0, { ...c, act });
  for (const [i, x] of lane.entries()) {
    if (x.id === chapterId || x.position !== i + 1) {
      await db().update(chapters).set({ act, position: i + 1, ...(x.id === chapterId ? { updatedAt: new Date() } : {}) }).where(eq(chapters.id, x.id));
    }
  }
  await touch(c.plotId);
  return getChapter(userId, chapterId);
}

/** 章を消す（中の話も消える） */
export async function deleteChapter(userId: string, chapterId: string) {
  const c = await getChapter(userId, chapterId);
  await db().delete(chapters).where(eq(chapters.id, chapterId));
  await touch(c.plotId);
}

export async function getEpisode(userId: string, id: string): Promise<Episode & { plotId: string; act: number }> {
  const [row] = await db().select({ e: episodes, plotId: chapters.plotId, act: chapters.act }).from(episodes)
    .innerJoin(chapters, eq(chapters.id, episodes.chapterId))
    .innerJoin(plots, eq(plots.id, chapters.plotId))
    .where(and(eq(episodes.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`話が見つからない: ${id}`);
  return { ...row.e, plotId: row.plotId, act: row.act };
}

async function nextEpisodePosition(chapterId: string) {
  const rows = await db().select({ p: episodes.position }).from(episodes).where(eq(episodes.chapterId, chapterId));
  return rows.reduce((m, r) => Math.max(m, r.p), 0) + 1;
}

/** 話を作る（章のいちばんうしろに） */
export async function createEpisode(userId: string, chapterId: string, input: { title: string; body?: string; beat?: string | number | null }) {
  const c = await getChapter(userId, chapterId);
  const title = input.title?.trim();
  if (!title) throw new InputError('話のタイトルを入れて');
  const id = randomUUID();
  await db().insert(episodes).values({ id, chapterId, title, body: input.body ?? '', beatNo: beatNo(input.beat), position: await nextEpisodePosition(chapterId) });
  await touch(c.plotId);
  return getEpisode(userId, id);
}

/** 話を直す。chapterId を変えると、その章のいちばんうしろへ移る */
export async function updateEpisode(userId: string, id: string, input: { title?: string; body?: string; beat?: string | number | null; chapterId?: string }) {
  const e = await getEpisode(userId, id);
  const set: Partial<Episode> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('話のタイトルは空にできない');
    set.title = input.title;
  }
  if (input.body !== undefined) set.body = input.body;
  if (input.beat !== undefined) set.beatNo = beatNo(input.beat);
  if (input.chapterId !== undefined && input.chapterId !== e.chapterId) {
    const to = await getChapter(userId, input.chapterId);
    if (to.plotId !== e.plotId) throw new InputError('ほかのプロットの章には移せない');
    set.chapterId = to.id;
    set.position = await nextEpisodePosition(to.id);
  }
  await db().update(episodes).set(set).where(eq(episodes.id, id));
  await touch(e.plotId);
  return getEpisode(userId, id);
}

/** 本文の一部を置きかえる（old_text は本文にちょうど1回だけ出てくること。replaceAll なら全部） */
export async function editEpisodeText(userId: string, id: string, oldText: string, newText: string, replaceAll = false) {
  const e = await getEpisode(userId, id);
  if (!oldText) throw new InputError('置きかえる文（old_text）が空');
  const hits = e.body.split(oldText).length - 1;
  if (hits === 0) throw new InputError('置きかえる文が本文に見つからない。read_episode で今の本文を確かめて');
  if (hits > 1 && !replaceAll) throw new InputError(`置きかえる文が ${hits} か所ある。前後の文も含めて1か所に絞るか、replace_all を true に`);
  const body = replaceAll ? e.body.split(oldText).join(newText) : e.body.replace(oldText, () => newText);
  await updateEpisode(userId, id, { body });
  return { replaced: replaceAll ? hits : 1 };
}

export async function appendEpisode(userId: string, id: string, text: string) {
  const e = await getEpisode(userId, id);
  const body = e.body ? `${e.body.replace(/\s+$/, '')}\n\n${text.trim()}` : text.trim();
  return updateEpisode(userId, id, { body });
}

/** 話を章の中で1つ上・下へ */
export async function moveEpisode(userId: string, id: string, dir: 'up' | 'down') {
  const e = await getEpisode(userId, id);
  const list = await db().select().from(episodes).where(eq(episodes.chapterId, e.chapterId)).orderBy(asc(episodes.position));
  const i = list.findIndex((x) => x.id === id);
  const j = dir === 'up' ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return;
  await db().update(episodes).set({ position: list[j].position }).where(eq(episodes.id, list[i].id));
  await db().update(episodes).set({ position: list[i].position }).where(eq(episodes.id, list[j].id));
  await touch(e.plotId);
}

/** 話を好きな位置へ動かす。chapterId の章へ移して、beforeId の話の前（なければいちばんうしろ）に入れる */
export async function moveEpisodeTo(userId: string, id: string, chapterId: string, beforeId?: string | null) {
  const e = await getEpisode(userId, id);
  const to = await getChapter(userId, chapterId);
  if (to.plotId !== e.plotId) throw new InputError('ほかのプロットの章には移せない');
  const lane = (await db().select().from(episodes).where(eq(episodes.chapterId, chapterId)))
    .filter((x) => x.id !== id).sort((x, y) => x.position - y.position);
  let at = beforeId ? lane.findIndex((x) => x.id === beforeId) : lane.length;
  if (beforeId && at < 0) throw new InputError(`その章に前に入れる話が見つからない: ${beforeId}`);
  if (at < 0) at = lane.length;
  lane.splice(at, 0, { ...e, chapterId });
  for (const [i, x] of lane.entries()) {
    if (x.id === id || x.position !== i + 1) {
      await db().update(episodes).set({ chapterId, position: i + 1, ...(x.id === id ? { updatedAt: new Date() } : {}) }).where(eq(episodes.id, x.id));
    }
  }
  await touch(e.plotId);
  return getEpisode(userId, id);
}

export async function deleteEpisode(userId: string, id: string) {
  const e = await getEpisode(userId, id);
  await db().delete(episodes).where(eq(episodes.id, id));
  await touch(e.plotId);
}

// ---------------- 伏線 ----------------

type ForeshadowInput = {
  title?: string;
  detail?: string;
  plantChapterId?: string | null;
  plantBeat?: string | number | null;
  plantSceneId?: string | null;
  payoffChapterId?: string | null;
  payoffBeat?: string | number | null;
  payoffSceneId?: string | null;
  status?: 'open' | 'resolved';
};

/**
 * 張る／回収する場所は、ビート・カード・章の3つの単位でそれぞれ持てる（全部でも、どれかだけでもいい）。
 * 渡されたものだけ変える（null で外す）
 */
async function placeInput(plotId: string, side: 'plant' | 'payoff', input: ForeshadowInput) {
  const out: Partial<Foreshadow> = {};
  const chapterId = input[`${side}ChapterId`];
  const beat = input[`${side}Beat`];
  const sceneId = input[`${side}SceneId`];
  if (chapterId !== undefined) out[`${side}ChapterId`] = await checkChapterInPlot(plotId, chapterId);
  if (beat !== undefined) out[`${side}Beat`] = beatNo(beat);
  if (sceneId !== undefined) out[`${side}SceneId`] = await checkSceneInPlot(plotId, sceneId);
  return out;
}

async function checkSceneInPlot(plotId: string, sceneId: string | null | undefined) {
  if (!sceneId) return null;
  const [s] = await db().select({ id: scenes.id }).from(scenes).where(and(eq(scenes.id, sceneId), eq(scenes.plotId, plotId)));
  if (!s) throw new InputError(`このプロットにカードが見つからない: ${sceneId}`);
  return sceneId;
}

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
    ...(await placeInput(plotId, 'plant', input)),
    ...(await placeInput(plotId, 'payoff', input)),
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
  Object.assign(set, await placeInput(f.plotId, 'plant', input), await placeInput(f.plotId, 'payoff', input));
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

// ---------------- シーンカード（ボード） ----------------

type SceneInput = {
  title?: string;
  summary?: string;
  emotion?: string;
  conflict?: string;
  mood?: number | null;
  characterIds?: string[]; // 出てくる人物
  povCharacterId?: string | null; // 視点の人物
  beat?: string | number | null;
  day?: number | null;
  time?: string | null;
};

/** "9:5" "21:50" "2150" などを "HH:MM" にそろえる。空なら null */
export function normalizeTime(t: string | null | undefined): string | null {
  if (t === undefined || t === null || t.trim() === '') return null;
  const m = t.trim().replace('：', ':').match(/^(\d{1,2}):?(\d{2})$/);
  if (!m || Number(m[1]) > 47 || Number(m[2]) > 59) throw new InputError(`時刻は HH:MM で（例: 21:50）: ${t}`);
  return `${m[1].padStart(2, '0')}:${m[2]}`;
}

function normalizeMood(m: number | null | undefined): number | null | undefined {
  if (m === undefined || m === null) return m;
  if (!Number.isInteger(m) || m < -5 || m > 5) throw new InputError(`気持ちは −5〜+5 の整数で: ${m}`);
  return m;
}

function normalizeDay(d: number | null | undefined): number | null | undefined {
  if (d === undefined || d === null) return d;
  if (!Number.isInteger(d)) throw new InputError(`日は整数で（1日目なら 1）: ${d}`);
  return d;
}

/** 語り順（ビート順 → ビートの中の順番。ボードに置いていないカードは最後） */
export async function listScenes(userId: string, plotId: string): Promise<SceneWithCast[]> {
  await getPlot(userId, plotId);
  const rows = await db().select().from(scenes).where(eq(scenes.plotId, plotId));
  const links = rows.length
    ? await db().select().from(sceneCharacters).where(inArray(sceneCharacters.sceneId, rows.map((r) => r.id)))
    : [];
  return rows
    .map((r) => ({ ...r, characterIds: links.filter((l) => l.sceneId === r.id).map((l) => l.characterId) }))
    .sort((a, b) => (a.beatNo ?? 99) - (b.beatNo ?? 99) || a.position - b.position);
}

/** このプロットの人物か確かめる（ちがう id があれば InputError） */
export async function checkCharactersInPlot(plotId: string, ids: (string | null | undefined)[]) {
  const want = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  if (!want.length) return;
  const found = await db().select({ id: characters.id }).from(characters).where(and(eq(characters.plotId, plotId), inArray(characters.id, want)));
  const missing = want.filter((id) => !found.some((f) => f.id === id));
  if (missing.length) throw new InputError(`このプロットに人物が見つからない: ${missing.join(', ')}`);
}

async function setSceneCast(sceneId: string, ids: string[]) {
  await db().delete(sceneCharacters).where(eq(sceneCharacters.sceneId, sceneId));
  const uniq = [...new Set(ids)];
  if (uniq.length) await db().insert(sceneCharacters).values(uniq.map((characterId) => ({ sceneId, characterId })));
}

/** ビートの中心になる人物（ビート番号 → 人物 id） */
export async function getBeatCast(userId: string, plotId: string): Promise<Record<number, string[]>> {
  await getPlot(userId, plotId);
  const rows = await db().select().from(beatCharacters).where(eq(beatCharacters.plotId, plotId));
  const out: Record<number, string[]> = Object.fromEntries(BEATS.map((b) => [b.no, [] as string[]]));
  for (const r of rows) out[r.beatNo].push(r.characterId);
  return out;
}

export async function setBeatCast(userId: string, plotId: string, ref: string | number, ids: string[]) {
  await getPlot(userId, plotId);
  const no = beatNo(ref);
  if (!no) throw new InputError('ビートを指定して');
  await checkCharactersInPlot(plotId, ids);
  await db().delete(beatCharacters).where(and(eq(beatCharacters.plotId, plotId), eq(beatCharacters.beatNo, no)));
  const uniq = [...new Set(ids)];
  if (uniq.length) await db().insert(beatCharacters).values(uniq.map((characterId) => ({ plotId, beatNo: no, characterId })));
  await touch(plotId);
  return { beat: BEATS[no - 1], ids: uniq };
}

/** 作中の時刻の順（日 → 時刻。時刻がないものはその日の最後、日がないものは最後） */
export function sortByStoryTime<T extends { day: number | null; time: string | null }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    (a.day ?? Infinity) - (b.day ?? Infinity) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
}

export async function getScene(userId: string, id: string): Promise<Scene> {
  const [row] = await db().select({ s: scenes }).from(scenes)
    .innerJoin(plots, eq(plots.id, scenes.plotId))
    .where(and(eq(scenes.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`カードが見つからない: ${id}`);
  return row.s;
}

async function nextPosition(plotId: string, beat: number | null) {
  const rows = await db().select({ p: scenes.position }).from(scenes)
    .where(and(eq(scenes.plotId, plotId), beat === null ? isNull(scenes.beatNo) : eq(scenes.beatNo, beat)));
  return rows.reduce((m, r) => Math.max(m, r.p), 0) + 1;
}

export async function createScene(userId: string, plotId: string, input: SceneInput) {
  await getPlot(userId, plotId);
  const title = input.title?.trim();
  if (!title) throw new InputError('カードのタイトルを入れて');
  const beat = beatNo(input.beat);
  await checkCharactersInPlot(plotId, [...(input.characterIds ?? []), input.povCharacterId]);
  const id = randomUUID();
  await db().insert(scenes).values({
    povCharacterId: input.povCharacterId ?? null,
    id, plotId, title, beatNo: beat, position: await nextPosition(plotId, beat),
    summary: input.summary ?? '', emotion: input.emotion ?? '', conflict: input.conflict ?? '',
    mood: normalizeMood(input.mood) ?? null,
    day: normalizeDay(input.day) ?? null, time: normalizeTime(input.time),
  });
  if (input.characterIds) await setSceneCast(id, input.characterIds);
  await touch(plotId);
  return getScene(userId, id);
}

export async function updateScene(userId: string, id: string, input: SceneInput) {
  const s = await getScene(userId, id);
  const set: Partial<Scene> = { updatedAt: new Date() };
  if (input.title !== undefined) {
    if (!input.title.trim()) throw new InputError('カードのタイトルは空にできない');
    set.title = input.title;
  }
  if (input.summary !== undefined) set.summary = input.summary;
  if (input.emotion !== undefined) set.emotion = input.emotion;
  if (input.conflict !== undefined) set.conflict = input.conflict;
  if (input.mood !== undefined) set.mood = normalizeMood(input.mood);
  await checkCharactersInPlot(s.plotId, [...(input.characterIds ?? []), input.povCharacterId]);
  if (input.povCharacterId !== undefined) set.povCharacterId = input.povCharacterId;
  if (input.characterIds !== undefined) await setSceneCast(id, input.characterIds);
  if (input.day !== undefined) set.day = normalizeDay(input.day);
  if (input.time !== undefined) set.time = normalizeTime(input.time);
  if (input.beat !== undefined) {
    const beat = beatNo(input.beat);
    if (beat !== s.beatNo) {
      set.beatNo = beat;
      set.position = await nextPosition(s.plotId, beat); // 新しいビートのいちばんうしろへ
    }
  }
  await db().update(scenes).set(set).where(eq(scenes.id, id));
  await touch(s.plotId);
  return getScene(userId, id);
}

/** カードを動かす。beat のビートへ移して、beforeId のカードの前（なければいちばんうしろ）に入れる */
export async function moveScene(userId: string, id: string, beat: string | number | null, beforeId?: string | null) {
  const s = await getScene(userId, id);
  const to = beatNo(beat);
  const lane = (await db().select().from(scenes)
    .where(and(eq(scenes.plotId, s.plotId), to === null ? isNull(scenes.beatNo) : eq(scenes.beatNo, to))))
    .filter((x) => x.id !== id)
    .sort((a, b) => a.position - b.position);
  let at = beforeId ? lane.findIndex((x) => x.id === beforeId) : -1;
  if (beforeId && at < 0) throw new InputError(`そのビートに前に入れるカードが見つからない: ${beforeId}`);
  if (at < 0) at = lane.length;
  lane.splice(at, 0, { ...s, beatNo: to });
  for (const [i, x] of lane.entries()) {
    if (x.id === id || x.position !== i + 1) {
      await db().update(scenes).set({ position: i + 1, beatNo: to, ...(x.id === id ? { updatedAt: new Date() } : {}) }).where(eq(scenes.id, x.id));
    }
  }
  await touch(s.plotId);
  return getScene(userId, id);
}

export async function deleteScene(userId: string, id: string) {
  const s = await getScene(userId, id);
  await db().delete(scenes).where(eq(scenes.id, id));
  await touch(s.plotId);
}

// ---------------- 画面にまとめて渡す ----------------

export async function getPlotFull(userId: string, plotId: string) {
  const [plot, beatMap, chapterList, foreshadowList, sceneList, characterList, beatCast] = await Promise.all([
    getPlot(userId, plotId),
    getBeats(userId, plotId),
    listChapters(userId, plotId),
    listForeshadows(userId, plotId),
    listScenes(userId, plotId),
    db().select().from(characters).where(eq(characters.plotId, plotId)).orderBy(asc(characters.position)),
    getBeatCast(userId, plotId),
  ]);
  return { plot, beats: beatMap, chapters: chapterList, foreshadows: foreshadowList, scenes: sceneList, characters: characterList, beatCast };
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
