'use server';
// 画面からの書きこみ。どれもログイン中の人のデータだけを触る（チェックは data.ts）
import { redirect } from 'next/navigation';
import * as ch from '@/lib/characters';
import * as data from '@/lib/data';
import { requireUser } from '@/lib/session';

type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

async function run<T>(fn: (userId: string) => Promise<T>): Promise<Result<T>> {
  const user = await requireUser();
  try {
    return { ok: true, value: await fn(user.id) };
  } catch (e) {
    if (e instanceof data.InputError || e instanceof data.NotFoundError) return { ok: false, error: e.message };
    throw e;
  }
}

export async function createPlotAction(_prev: unknown, form: FormData) {
  const r = await run((u) => data.createPlot(u, { title: String(form.get('title') ?? ''), logline: String(form.get('logline') ?? '') }));
  if (!r.ok) return r;
  redirect(`/plots/${r.value.id}`);
}

export async function deletePlotAction(plotId: string) {
  await run((u) => data.deletePlot(u, plotId));
  redirect('/plots');
}

export const updatePlotInfoAction = async (plotId: string, input: { title?: string; logline?: string }) =>
  run(async (u) => { await data.updatePlotInfo(u, plotId, input); return null; });

export const updateBeatAction = async (plotId: string, no: number, text: string) =>
  run(async (u) => { await data.updateBeat(u, plotId, no, text); return null; });

export const createChapterAction = async (plotId: string, title: string, act: number) =>
  run(async (u) => (await data.createChapter(u, plotId, { title, act })).id);

export const updateChapterAction = async (chapterId: string, input: { title?: string; act?: number }) =>
  run(async (u) => { await data.updateChapter(u, chapterId, input); return null; });

export const moveChapterAction = async (chapterId: string, dir: 'up' | 'down') =>
  run((u) => data.moveChapter(u, chapterId, dir).then(() => null));

export const moveChapterToAction = async (chapterId: string, act: number, beforeId: string | null) =>
  run((u) => data.moveChapterTo(u, chapterId, act, beforeId).then(() => null));

export const moveEpisodeToAction = async (id: string, chapterId: string, beforeId: string | null) =>
  run((u) => data.moveEpisodeTo(u, id, chapterId, beforeId).then(() => null));

export const deleteChapterAction = async (chapterId: string) =>
  run((u) => data.deleteChapter(u, chapterId).then(() => null));

export const createEpisodeAction = async (chapterId: string, title: string) =>
  run(async (u) => (await data.createEpisode(u, chapterId, { title })).id);

export const updateEpisodeAction = async (id: string, input: { title?: string; body?: string; beat?: number | null; chapterId?: string }) =>
  run(async (u) => { await data.updateEpisode(u, id, input); return null; });

export const moveEpisodeAction = async (id: string, dir: 'up' | 'down') =>
  run((u) => data.moveEpisode(u, id, dir).then(() => null));

export const deleteEpisodeAction = async (id: string) =>
  run((u) => data.deleteEpisode(u, id).then(() => null));

type ForeshadowForm = {
  title?: string; detail?: string; status?: 'open' | 'resolved';
  plantChapterId?: string | null; plantBeat?: number | null; plantSceneId?: string | null;
  payoffChapterId?: string | null; payoffBeat?: number | null; payoffSceneId?: string | null;
};

export const addForeshadowAction = async (plotId: string, input: ForeshadowForm) =>
  run(async (u) => (await data.addForeshadow(u, plotId, input)).id);

export const updateForeshadowAction = async (id: string, input: ForeshadowForm) =>
  run(async (u) => { await data.updateForeshadow(u, id, input); return null; });

export const deleteForeshadowAction = async (id: string) =>
  run((u) => data.deleteForeshadow(u, id).then(() => null));

export const createTokenAction = async (name: string) => run((u) => data.createToken(u, name));

export const deleteTokenAction = async (id: string) => run((u) => data.deleteToken(u, id).then(() => null));

type SceneForm = {
  title?: string; summary?: string; emotion?: string; conflict?: string; mood?: number | null;
  characterIds?: string[]; povCharacterId?: string | null;
  beat?: number | null; day?: number | null; time?: string | null;
};

export const createSceneAction = async (plotId: string, input: SceneForm) =>
  run(async (u) => (await data.createScene(u, plotId, input)).id);

export const updateSceneAction = async (id: string, input: SceneForm) =>
  run(async (u) => { await data.updateScene(u, id, input); return null; });

export const moveSceneAction = async (id: string, beat: number | null, beforeId: string | null) =>
  run(async (u) => { await data.moveScene(u, id, beat, beforeId); return null; });

export const deleteSceneAction = async (id: string) =>
  run((u) => data.deleteScene(u, id).then(() => null));

export const setBeatCastAction = async (plotId: string, no: number, ids: string[]) =>
  run(async (u) => { await data.setBeatCast(u, plotId, no, ids); return null; });

// ---- 人物 ----
export const createCharacterAction = async (plotId: string, input: ch.CharacterInput) =>
  run(async (u) => ch.createCharacter(u, plotId, input));

export const updateCharacterAction = async (id: string, input: ch.CharacterInput) =>
  run(async (u) => { await ch.updateCharacter(u, id, input); return null; });

export const deleteCharacterAction = async (id: string) =>
  run((u) => ch.deleteCharacter(u, id).then(() => null));

// ---- 相関図 ----
type MapForm = { name?: string; kind?: 'surface' | 'truth' | 'pov'; povCharacterId?: string | null; note?: string };

export const createMapAction = async (plotId: string, input: MapForm, copyFrom?: string | null) =>
  run(async (u) => (copyFrom ? ch.duplicateMap(u, copyFrom, input) : ch.createMap(u, plotId, input)));

export const updateMapAction = async (id: string, input: MapForm) =>
  run(async (u) => { await ch.updateMap(u, id, input); return null; });

export const deleteMapAction = async (id: string) =>
  run((u) => ch.deleteMap(u, id).then(() => null));

export const getMapAction = async (id: string) =>
  run((u) => ch.getMapFull(u, id));

export const placeNodeAction = async (mapId: string, characterId: string, x?: number, y?: number) =>
  run((u) => ch.placeNode(u, mapId, characterId, x, y));

export const removeNodeAction = async (mapId: string, characterId: string) =>
  run((u) => ch.removeNode(u, mapId, characterId).then(() => null));

export const setRelationAction = async (mapId: string, fromId: string, toId: string, input: { kind?: string; label?: string; mutual?: boolean }) =>
  run((u) => ch.setRelation(u, mapId, fromId, toId, input));

export const updateEdgeAction = async (id: string, input: { kind?: string; label?: string; mutual?: boolean }) =>
  run((u) => ch.updateEdge(u, id, input).then(() => null));

export const deleteEdgeAction = async (id: string) =>
  run((u) => ch.deleteEdge(u, id).then(() => null));
