import { describe, expect, it } from 'vitest';
import * as data from '@/lib/data';
import { moodOf, timelineRows } from '@/lib/story-view';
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
