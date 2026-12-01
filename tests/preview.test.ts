import { describe, expect, it } from 'vitest';
import { renderNovel } from '@/components/PreviewDialog';
import * as data from '@/lib/data';
import { makeUser } from './helpers';

describe('プレビューの本文', () => {
  it('ルビ（｜あり・なし）、縦書きの縦中横、HTML はエスケープ', () => {
    const h = renderNovel('｜名探偵《めいたんてい》と氷室《ひむろ》。\n21時50分、<b>雨</b>!?', true);
    expect(h).toContain('<ruby>名探偵<rt>めいたんてい</rt></ruby>');
    expect(h).toContain('<ruby>氷室<rt>ひむろ</rt></ruby>');
    expect(h).toContain('<span class="tcy">21</span>時<span class="tcy">50</span>分');
    expect(h).toContain('&lt;b&gt;雨&lt;/b&gt;');
    expect(h).toContain('<span class="tcy">!?</span>');
    expect(renderNovel('2026年', true)).not.toContain('tcy'); // 3けた以上はそのまま
    expect(renderNovel('21時', false)).not.toContain('tcy'); // 横書きでは使わない
  });

  it('本文の木に「メモ」（幕 0）を作れる', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const memo = await data.createChapter(u, p.id, { title: '設定メモ', act: 0 });
    await data.createChapter(u, p.id, { title: '第1章', act: 1 });
    expect(memo.act).toBe(0);
    expect((await data.listChapters(u, p.id)).map((c) => `${c.act}:${c.title}`)).toEqual(['0:設定メモ', '1:第1章']);
    await expect(data.createChapter(u, p.id, { title: 'x', act: 5 })).rejects.toThrow(/メモは 0/);
  });
});

describe('本文の木を動かす', () => {
  it('章を別の幕・メモの好きな位置へ、話を別の章の好きな位置へ', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const a = await data.createChapter(u, p.id, { title: 'A', act: 1 });
    const b = await data.createChapter(u, p.id, { title: 'B', act: 1 });
    const c = await data.createChapter(u, p.id, { title: 'C', act: 2 });
    await data.moveChapterTo(u, b.id, 1, a.id);
    await data.moveChapterTo(u, c.id, 0);
    const tree = async () => (await data.listChapters(u, p.id)).map((x) => `${x.act}:${x.title}[${x.episodes.map((e) => e.title).join(',')}]`);
    expect(await tree()).toEqual(['0:C[]', '1:B[]', '1:A[]']);

    const e1 = await data.createEpisode(u, a.id, { title: '1' });
    const e2 = await data.createEpisode(u, a.id, { title: '2' });
    const e3 = await data.createEpisode(u, b.id, { title: '3' });
    await data.moveEpisodeTo(u, e2.id, a.id, e1.id);
    await data.moveEpisodeTo(u, e3.id, a.id, e1.id);
    await data.moveEpisodeTo(u, e1.id, c.id);
    expect(await tree()).toEqual(['0:C[1]', '1:B[]', '1:A[2,3]']);
    await expect(data.moveEpisodeTo(u, e2.id, a.id, 'nope')).rejects.toThrow(/見つからない/);
  });
});
