import { describe, expect, it } from 'vitest';
import * as data from '@/lib/data';
import { moodOf, placeColumn, placeName, timelineRows } from '@/lib/story-view';
import { makeUser } from './helpers';

describe('感情グラフ・時系列の計算', () => {
  it('気持ちは mood、なければ感情の変化の終わりから ±3', () => {
    expect(moodOf({ mood: -2, emotion: '+→+' })).toBe(-2);
    expect(moodOf({ mood: null, emotion: '+→−' })).toBe(-3);
    expect(moodOf({ mood: null, emotion: '−→+' })).toBe(3);
    expect(moodOf({ mood: null, emotion: '' })).toBeNull();
  });

  it('気持ちは −5〜+5 だけ入る', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const s = await data.createScene(u, p.id, { title: 'a', mood: 4 });
    expect(s.mood).toBe(4);
    await expect(data.updateScene(u, s.id, { mood: 6 })).rejects.toThrow(/−5〜\+5/);
    expect((await data.updateScene(u, s.id, { mood: null })).mood).toBeNull();
  });

  it('あとの時刻の場面が先に語られていると「あとで語られる」になる', () => {
    const sc = (id: string, beatNo: number, time: string) => ({ id, beatNo, position: 1, day: 1, time });
    const { timed } = timelineRows([sc('死体', 9, '22:30'), sc('殺し', 13, '20:40'), sc('配信', 1, '10:00')]);
    expect(timed.map((r) => `${r.scene.id}#${r.storyNo}${r.flashback ? '↺' : ''}`)).toEqual(['配信#1', '殺し#3↺', '死体#2']);
  });
});

describe('伏線の場所（ビート・カード・章を別々に）', () => {
  it('3つの単位でそれぞれ持てて、渡したものだけ変わる。単位ごとの列が出る', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const s1 = await data.createScene(u, p.id, { title: '発見', beat: 9 });
    const s2 = await data.createScene(u, p.id, { title: '解決', beat: 14 });
    const ch = await data.createChapter(u, p.id, { title: '一章', body: '', beat: 4 }); // 中の話のビートが 4
    const f = await data.addForeshadow(u, p.id, { title: '白い砂', plantChapterId: ch.id, payoffSceneId: s2.id });
    // ビートは決めていない → 章・カードのビートから出す
    const chapters = await data.listChapters(u, p.id);
    const scenes = await data.listScenes(u, p.id);
    expect(placeColumn(f, 'plant', 'beat', chapters, scenes)).toBe(4);
    expect(placeColumn(f, 'payoff', 'beat', chapters, scenes)).toBe(14);
    expect(placeColumn(f, 'payoff', 'scene', chapters, scenes)).toBe(2);
    expect(placeColumn(f, 'plant', 'scene', chapters, scenes)).toBeNull();
    expect(placeColumn(f, 'plant', 'chapter', chapters, scenes)).toBe(1);

    // カードを足しても章は残る。ビートを決めると、ビートの位置はそちらが勝つ
    const g = await data.updateForeshadow(u, f.id, { plantSceneId: s1.id, plantBeat: 3 });
    expect([g.plantChapterId, g.plantSceneId, g.plantBeat]).toEqual([ch.id, s1.id, 3]);
    expect(placeColumn(g, 'plant', 'beat', chapters, scenes)).toBe(3);
    expect(placeName(g, 'plant', chapters, scenes, (n) => `B${n}`)).toBe('B3・カード「発見」・章「一章」');

    // カードを消すと、カードの場所だけ外れる
    await data.deleteScene(u, s1.id);
    const h = await data.getForeshadow(u, f.id);
    expect([h.plantSceneId, h.plantBeat, h.plantChapterId]).toEqual([null, 3, ch.id]);
  });
});
