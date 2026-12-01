// 登場人物と相関図の読み書き。どの関数も userId でプロットの持ち主を確かめる
import { randomUUID } from 'node:crypto';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db, schema } from '@/db';
import { InputError, NotFoundError, checkCharactersInPlot, getPlot, touch } from './data';

const { characters, scenes, relationMaps, mapNodes, mapEdges, plots } = schema;

export type Character = typeof characters.$inferSelect;
export type RelationMap = typeof relationMaps.$inferSelect;
export type MapNode = typeof mapNodes.$inferSelect;
export type MapEdge = typeof mapEdges.$inferSelect;

/** 人物の項目（名前以外は全部あとからでいい） */
export const CHARACTER_FIELDS = [
  'reading', 'role', 'color', 'oneLine', 'age', 'occupation', 'want', 'need', 'flaw', 'secret',
  'speech', 'appearance', 'backstory', 'arcStart', 'arcEnd', 'memo',
] as const;
export type CharacterInput = { name?: string } & Partial<Record<(typeof CHARACTER_FIELDS)[number], string>>;

export const EDGE_KINDS = ['friend', 'enemy', 'love', 'family', 'work', 'secret', 'other'] as const;
export type EdgeKind = (typeof EDGE_KINDS)[number];

// 人物の色（指定がなければ順番に）
const PALETTE = ['#c2553a', '#3f7d6e', '#4a5fa8', '#b08a2e', '#8a4fa0', '#2f8aa8', '#a84a6e', '#5c7a2e'];

function pickFields(input: CharacterInput) {
  const out: Partial<Character> = {};
  for (const k of CHARACTER_FIELDS) if (input[k] !== undefined) out[k] = String(input[k]);
  if (out.color && !/^#[0-9a-fA-F]{6}$/.test(out.color)) throw new InputError(`色は #rrggbb で: ${out.color}`);
  return out;
}

// ---------------- 人物 ----------------

export async function listCharacters(userId: string, plotId: string) {
  await getPlot(userId, plotId);
  return db().select().from(characters).where(eq(characters.plotId, plotId)).orderBy(asc(characters.position));
}

export async function getCharacter(userId: string, id: string): Promise<Character> {
  const [row] = await db().select({ c: characters }).from(characters)
    .innerJoin(plots, eq(plots.id, characters.plotId))
    .where(and(eq(characters.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`人物が見つからない: ${id}`);
  return row.c;
}

export async function createCharacter(userId: string, plotId: string, input: CharacterInput) {
  await getPlot(userId, plotId);
  const name = input.name?.trim();
  if (!name) throw new InputError('人物の名前を入れて');
  const list = await db().select({ position: characters.position }).from(characters).where(eq(characters.plotId, plotId));
  const id = randomUUID();
  await db().insert(characters).values({
    id, plotId, name, position: list.reduce((m, r) => Math.max(m, r.position), 0) + 1,
    color: PALETTE[list.length % PALETTE.length],
    ...pickFields(input),
  });
  await touch(plotId);
  return getCharacter(userId, id);
}

export async function updateCharacter(userId: string, id: string, input: CharacterInput) {
  const c = await getCharacter(userId, id);
  const set: Partial<Character> = { updatedAt: new Date(), ...pickFields(input) };
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new InputError('名前は空にできない');
    set.name = input.name;
  }
  await db().update(characters).set(set).where(eq(characters.id, id));
  await touch(c.plotId);
  return getCharacter(userId, id);
}

export async function deleteCharacter(userId: string, id: string) {
  const c = await getCharacter(userId, id);
  await db().update(scenes).set({ povCharacterId: null }).where(eq(scenes.povCharacterId, id));
  await db().delete(characters).where(eq(characters.id, id));
  await touch(c.plotId);
}

// ---------------- 相関図 ----------------

export async function listMaps(userId: string, plotId: string) {
  await getPlot(userId, plotId);
  return db().select().from(relationMaps).where(eq(relationMaps.plotId, plotId)).orderBy(asc(relationMaps.position));
}

export async function getMap(userId: string, id: string): Promise<RelationMap> {
  const [row] = await db().select({ m: relationMaps }).from(relationMaps)
    .innerJoin(plots, eq(plots.id, relationMaps.plotId))
    .where(and(eq(relationMaps.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`相関図が見つからない: ${id}`);
  return row.m;
}

/** 図と、置いた人物・線をまとめて */
export async function getMapFull(userId: string, id: string) {
  const map = await getMap(userId, id);
  const [nodes, edges] = await Promise.all([
    db().select().from(mapNodes).where(eq(mapNodes.mapId, id)),
    db().select().from(mapEdges).where(eq(mapEdges.mapId, id)).orderBy(asc(mapEdges.createdAt)),
  ]);
  return { map, nodes, edges };
}

type MapInput = { name?: string; kind?: RelationMap['kind']; povCharacterId?: string | null; note?: string };

async function checkMapInput(plotId: string, input: MapInput) {
  if (input.kind && !['surface', 'truth', 'pov'].includes(input.kind)) throw new InputError(`図の種類は surface / truth / pov: ${input.kind}`);
  await checkCharactersInPlot(plotId, [input.povCharacterId]);
}

export async function createMap(userId: string, plotId: string, input: MapInput) {
  await getPlot(userId, plotId);
  const name = input.name?.trim();
  if (!name) throw new InputError('図の名前を入れて');
  await checkMapInput(plotId, input);
  const list = await db().select({ position: relationMaps.position }).from(relationMaps).where(eq(relationMaps.plotId, plotId));
  const id = randomUUID();
  await db().insert(relationMaps).values({
    id, plotId, name, kind: input.kind ?? 'surface', povCharacterId: input.povCharacterId ?? null, note: input.note ?? '',
    position: list.reduce((m, r) => Math.max(m, r.position), 0) + 1,
  });
  await touch(plotId);
  return getMap(userId, id);
}

export async function updateMap(userId: string, id: string, input: MapInput) {
  const m = await getMap(userId, id);
  await checkMapInput(m.plotId, input);
  const set: Partial<RelationMap> = { updatedAt: new Date() };
  if (input.name !== undefined) {
    if (!input.name.trim()) throw new InputError('図の名前は空にできない');
    set.name = input.name;
  }
  if (input.kind !== undefined) set.kind = input.kind;
  if (input.povCharacterId !== undefined) set.povCharacterId = input.povCharacterId;
  if (input.note !== undefined) set.note = input.note;
  await db().update(relationMaps).set(set).where(eq(relationMaps.id, id));
  await touch(m.plotId);
  return getMap(userId, id);
}

/** 図をコピーする（表向きの図から裏の図を作るときなど） */
export async function duplicateMap(userId: string, id: string, input: MapInput) {
  const { map, nodes, edges } = await getMapFull(userId, id);
  const copy = await createMap(userId, map.plotId, {
    name: input.name ?? `${map.name}のコピー`, kind: input.kind ?? map.kind,
    povCharacterId: input.povCharacterId !== undefined ? input.povCharacterId : map.povCharacterId, note: map.note,
  });
  if (nodes.length) await db().insert(mapNodes).values(nodes.map((n) => ({ ...n, mapId: copy.id })));
  if (edges.length) {
    await db().insert(mapEdges).values(edges.map((e) => ({ ...e, id: randomUUID(), mapId: copy.id, createdAt: new Date(), updatedAt: new Date() })));
  }
  return copy;
}

export async function deleteMap(userId: string, id: string) {
  const m = await getMap(userId, id);
  await db().delete(relationMaps).where(eq(relationMaps.id, id));
  await touch(m.plotId);
}

const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
export const MAP_W = 1000;
export const MAP_H = 640;

/** 人物を図に置く・動かす。x, y を省くと空いていそうな場所に置く */
export async function placeNode(userId: string, mapId: string, characterId: string, x?: number, y?: number) {
  const m = await getMap(userId, mapId);
  await checkCharactersInPlot(m.plotId, [characterId]);
  const existing = await db().select().from(mapNodes).where(eq(mapNodes.mapId, mapId));
  let px = x, py = y;
  if (px === undefined || py === undefined) {
    const cur = existing.find((n) => n.characterId === characterId);
    if (cur) { px ??= cur.x; py ??= cur.y; } else {
      // 円の上に順番に置く
      const i = existing.length;
      const a = (i * 2.4) % (Math.PI * 2);
      const r = 180 + 40 * Math.floor(i / 6);
      px ??= MAP_W / 2 + r * Math.cos(a);
      py ??= MAP_H / 2 + r * 0.75 * Math.sin(a);
    }
  }
  const nx = clamp(px!, 40, MAP_W - 40), ny = clamp(py!, 30, MAP_H - 30);
  await db().insert(mapNodes).values({ mapId, characterId, x: nx, y: ny })
    .onConflictDoUpdate({ target: [mapNodes.mapId, mapNodes.characterId], set: { x: nx, y: ny } });
  await db().update(relationMaps).set({ updatedAt: new Date() }).where(eq(relationMaps.id, mapId));
  await touch(m.plotId);
  return { characterId, x: nx, y: ny };
}

/** 図から人物を外す（その人物の線も消える） */
export async function removeNode(userId: string, mapId: string, characterId: string) {
  const m = await getMap(userId, mapId);
  await db().delete(mapNodes).where(and(eq(mapNodes.mapId, mapId), eq(mapNodes.characterId, characterId)));
  const gone = await db().select({ id: mapEdges.id, fromId: mapEdges.fromId, toId: mapEdges.toId }).from(mapEdges).where(eq(mapEdges.mapId, mapId));
  const ids = gone.filter((e) => e.fromId === characterId || e.toId === characterId).map((e) => e.id);
  if (ids.length) await db().delete(mapEdges).where(inArray(mapEdges.id, ids));
  await touch(m.plotId);
}

type EdgeInput = { kind?: string; label?: string; mutual?: boolean };

function checkKind(kind: string | undefined) {
  if (kind !== undefined && !EDGE_KINDS.includes(kind as EdgeKind)) throw new InputError(`関係の種類は ${EDGE_KINDS.join(' / ')}: ${kind}`);
}

/**
 * from → to の関係を書く。同じ向きの線がもうあれば書きかえる。
 * 図にまだ置いていない人物は、いっしょに置く
 */
export async function setRelation(userId: string, mapId: string, fromId: string, toId: string, input: EdgeInput) {
  const m = await getMap(userId, mapId);
  if (fromId === toId) throw new InputError('同じ人物どうしには線を引けない');
  await checkCharactersInPlot(m.plotId, [fromId, toId]);
  checkKind(input.kind);
  const nodes = await db().select().from(mapNodes).where(eq(mapNodes.mapId, mapId));
  for (const cid of [fromId, toId]) if (!nodes.some((n) => n.characterId === cid)) await placeNode(userId, mapId, cid);
  const [cur] = await db().select().from(mapEdges).where(and(eq(mapEdges.mapId, mapId), eq(mapEdges.fromId, fromId), eq(mapEdges.toId, toId)));
  if (cur) {
    await db().update(mapEdges).set({
      updatedAt: new Date(),
      ...(input.kind !== undefined ? { kind: input.kind } : {}),
      ...(input.label !== undefined ? { label: input.label } : {}),
      ...(input.mutual !== undefined ? { mutual: input.mutual } : {}),
    }).where(eq(mapEdges.id, cur.id));
  } else {
    await db().insert(mapEdges).values({ id: randomUUID(), mapId, fromId, toId, kind: input.kind ?? 'other', label: input.label ?? '', mutual: input.mutual ?? false });
  }
  await touch(m.plotId);
  const [row] = await db().select().from(mapEdges).where(and(eq(mapEdges.mapId, mapId), eq(mapEdges.fromId, fromId), eq(mapEdges.toId, toId)));
  return row;
}

async function getEdge(userId: string, id: string) {
  const [row] = await db().select({ e: mapEdges, plotId: relationMaps.plotId }).from(mapEdges)
    .innerJoin(relationMaps, eq(relationMaps.id, mapEdges.mapId))
    .innerJoin(plots, eq(plots.id, relationMaps.plotId))
    .where(and(eq(mapEdges.id, id), eq(plots.userId, userId)));
  if (!row) throw new NotFoundError(`線が見つからない: ${id}`);
  return row;
}

export async function updateEdge(userId: string, id: string, input: EdgeInput) {
  const { e, plotId } = await getEdge(userId, id);
  checkKind(input.kind);
  await db().update(mapEdges).set({
    updatedAt: new Date(),
    ...(input.kind !== undefined ? { kind: input.kind } : {}),
    ...(input.label !== undefined ? { label: input.label } : {}),
    ...(input.mutual !== undefined ? { mutual: input.mutual } : {}),
  }).where(eq(mapEdges.id, e.id));
  await touch(plotId);
}

export async function deleteEdge(userId: string, id: string) {
  const { e, plotId } = await getEdge(userId, id);
  await db().delete(mapEdges).where(eq(mapEdges.id, e.id));
  await touch(plotId);
}
