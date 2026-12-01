import { describe, expect, it } from 'vitest';
import * as ch from '@/lib/characters';
import * as data from '@/lib/data';
import { makeUser } from './helpers';

describe('登場人物', () => {
  it('作る・直す。色は順番に入る。へんな色は断る', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const a = await ch.createCharacter(u, p.id, { name: '氷室', role: '犯人', secret: '殺した' });
    const b = await ch.createCharacter(u, p.id, { name: 'やにかわ' });
    expect(a.color).not.toBe(b.color);
    expect((await ch.updateCharacter(u, a.id, { want: '正しく暴かれたい' })).want).toBe('正しく暴かれたい');
    await expect(ch.updateCharacter(u, a.id, { color: 'red' })).rejects.toThrow(/#rrggbb/);
    expect((await ch.listCharacters(u, p.id)).map((c) => c.name)).toEqual(['氷室', 'やにかわ']);
  });

  it('カードとビートに付けられる。ほかのプロットの人物は付けられない。消すと外れる', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const other = await data.createPlot(u, { title: 'o' });
    const a = await ch.createCharacter(u, p.id, { name: '氷室' });
    const b = await ch.createCharacter(u, p.id, { name: '黒田' });
    const x = await ch.createCharacter(u, other.id, { name: 'よそ' });
    const s = await data.createScene(u, p.id, { title: '殺し', characterIds: [a.id, b.id], povCharacterId: a.id });
    await data.setBeatCast(u, p.id, 'ミッドポイント', [b.id]);
    expect((await data.listScenes(u, p.id))[0].characterIds.sort()).toEqual([a.id, b.id].sort());
    expect((await data.getBeatCast(u, p.id))[9]).toEqual([b.id]);
    await expect(data.updateScene(u, s.id, { characterIds: [x.id] })).rejects.toThrow(/人物が見つからない/);

    await ch.deleteCharacter(u, a.id);
    const after = await data.getScene(u, s.id);
    expect(after.povCharacterId).toBeNull();
    expect((await data.listScenes(u, p.id))[0].characterIds).toEqual([b.id]);
  });
});

describe('相関図', () => {
  it('いくつも作れる。線を引くと人物も置かれる。同じ向きは書きかえ。コピーできる', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const a = await ch.createCharacter(u, p.id, { name: '氷室' });
    const b = await ch.createCharacter(u, p.id, { name: 'ミナト' });
    const surface = await ch.createMap(u, p.id, { name: '表向き' });
    await ch.setRelation(u, surface.id, a.id, b.id, { kind: 'work', label: 'マネージャー' });
    await ch.setRelation(u, surface.id, a.id, b.id, { label: '忠実なマネージャー' });
    let full = await ch.getMapFull(u, surface.id);
    expect(full.nodes).toHaveLength(2);
    expect(full.edges.map((e) => [e.kind, e.label])).toEqual([['work', '忠実なマネージャー']]);

    const truth = await ch.duplicateMap(u, surface.id, { name: '真相', kind: 'truth' });
    await ch.setRelation(u, truth.id, a.id, b.id, { kind: 'enemy', label: '殺した' });
    full = await ch.getMapFull(u, surface.id);
    expect(full.edges[0].label).toBe('忠実なマネージャー'); // もとの図は変わらない
    expect((await ch.getMapFull(u, truth.id)).edges[0].label).toBe('殺した');
    expect((await ch.listMaps(u, p.id)).map((m) => `${m.name}:${m.kind}`)).toEqual(['表向き:surface', '真相:truth']);

    const pov = await ch.createMap(u, p.id, { name: '黒田から見た', kind: 'pov', povCharacterId: b.id });
    expect(pov.povCharacterId).toBe(b.id);
    await expect(ch.setRelation(u, surface.id, a.id, a.id, {})).rejects.toThrow(/同じ人物/);
    await expect(ch.setRelation(u, surface.id, a.id, b.id, { kind: 'rival' })).rejects.toThrow(/種類/);

    // 図から外すと、その人物の線も消える
    await ch.removeNode(u, surface.id, b.id);
    full = await ch.getMapFull(u, surface.id);
    expect([full.nodes.length, full.edges.length]).toEqual([1, 0]);
  });

  it('ほかの人の図は触れない', async () => {
    const a = await makeUser('a');
    const b = await makeUser('b');
    const p = await data.createPlot(a, { title: 't' });
    const m = await ch.createMap(a, p.id, { name: 'x' });
    await expect(ch.getMapFull(b, m.id)).rejects.toThrow(data.NotFoundError);
  });
});
