import { describe, expect, it } from 'vitest';
import * as data from '@/lib/data';
import { makeUser } from './helpers';

describe('プロットと15ビート', () => {
  it('作ると15ビートが空で入る。番号でも名前でも直せる', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: '名探偵', logline: 'ひとこと' });
    await data.updateBeat(u, p.id, 'ミッドポイント', '偽りの勝利');
    await data.updateBeat(u, p.id, 9, '賭け金が上がる', 'append');
    await data.updateBeat(u, p.id, 'Catalyst', '事件');
    const beats = await data.getBeats(u, p.id);
    expect(beats[9]).toBe('偽りの勝利\n\n賭け金が上がる');
    expect(beats[4]).toBe('事件');
    expect(beats[1]).toBe('');
    const [row] = await data.listPlots(u);
    expect(row.filled).toBe(2);
    await expect(data.updateBeat(u, p.id, 16, 'x')).rejects.toThrow(/ビート/);
  });

  it('ほかの人のプロットは見えないし直せない', async () => {
    const a = await makeUser('a');
    const b = await makeUser('b');
    const p = await data.createPlot(a, { title: 'Aの話' });
    const ch = await data.createChapter(a, p.id, { title: '1章' });
    await expect(data.getPlot(b, p.id)).rejects.toThrow(data.NotFoundError);
    await expect(data.updateBeat(b, p.id, 1, 'x')).rejects.toThrow(data.NotFoundError);
    await expect(data.getChapter(b, ch.id)).rejects.toThrow(data.NotFoundError);
    await expect(data.updateChapter(b, ch.id, { title: 'x' })).rejects.toThrow(data.NotFoundError);
    await expect(data.createEpisode(b, ch.id, { title: 'x' })).rejects.toThrow(data.NotFoundError);
    expect(await data.listPlots(b)).toEqual([]);
  });

  it('何か変わると updatedAt が進む（画面の自動反映）', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const v1 = await data.plotVersion(u, p.id);
    await new Promise((r) => setTimeout(r, 5));
    await data.updateBeat(u, p.id, 1, 'a');
    expect(await data.plotVersion(u, p.id)).not.toBe(v1);
  });
});

describe('本文（幕 → 章 → 話）', () => {
  it('章は幕の中に並ぶ。章に body を渡すと同じ名前の話が入る。ビートからその幕に入る', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const c1 = await data.createChapter(u, p.id, { title: '一', body: '雨が降っていた。', beat: 'オープニング・イメージ' });
    const c2 = await data.createChapter(u, p.id, { title: '二', act: 1 });
    const c3 = await data.createChapter(u, p.id, { title: '真相', beat: 13 });
    expect([c1.act, c2.act, c3.act]).toEqual([1, 1, 3]);
    let list = await data.listChapters(u, p.id);
    expect(list.map((c) => `${c.act}:${c.title}:${c.episodes.length}`)).toEqual(['1:一:1', '1:二:0', '3:真相:1']);
    expect(list[0].beatNo).toBe(1);
    expect(list[0].chars).toBe(8);

    await data.moveChapter(u, c2.id, 'up');
    await data.updateChapter(u, c3.id, { act: 2 });
    list = await data.listChapters(u, p.id);
    expect(list.map((c) => `${c.act}:${c.title}`)).toEqual(['1:二', '1:一', '2:真相']);
    await expect(data.updateChapter(u, c3.id, { act: 4 })).rejects.toThrow(/1〜3/);
  });

  it('話を作る・一部を置きかえる・足す・並べかえる・ほかの章へ移す', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const ch = await data.createChapter(u, p.id, { title: '一' });
    const ch2 = await data.createChapter(u, p.id, { title: '二' });
    const e1 = await data.createEpisode(u, ch.id, { title: '第1話', body: '雨が降っていた。猫が鳴いた。', beat: 4 });
    const e2 = await data.createEpisode(u, ch.id, { title: '第2話' });
    expect(e2.position).toBe(e1.position + 1);

    await data.editEpisodeText(u, e1.id, '猫が鳴いた', '犬が吠えた');
    await data.appendEpisode(u, e1.id, '夜が来た。');
    expect((await data.getEpisode(u, e1.id)).body).toBe('雨が降っていた。犬が吠えた。\n\n夜が来た。');
    await expect(data.editEpisodeText(u, e1.id, '存在しない', 'x')).rejects.toThrow(/見つからない/);
    await data.updateEpisode(u, e2.id, { body: 'あ、あ、あ' });
    await expect(data.editEpisodeText(u, e2.id, 'あ', 'い')).rejects.toThrow(/3 か所/);
    await data.editEpisodeText(u, e2.id, 'あ', 'い', true);
    expect((await data.getEpisode(u, e2.id)).body).toBe('い、い、い');

    await data.moveEpisode(u, e2.id, 'up');
    expect((await data.listChapters(u, p.id))[0].episodes.map((e) => e.title)).toEqual(['第2話', '第1話']);
    await data.updateEpisode(u, e1.id, { chapterId: ch2.id });
    const list = await data.listChapters(u, p.id);
    expect(list.map((c) => c.episodes.map((e) => e.title))).toEqual([['第2話'], ['第1話']]);

    // 章を消すと中の話も消える
    await data.deleteChapter(u, ch2.id);
    await expect(data.getEpisode(u, e1.id)).rejects.toThrow(data.NotFoundError);
  });

  it('置きかえ文に $ があってもそのまま入る', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const c = await data.createChapter(u, p.id, { title: '一' });
    const e = await data.createEpisode(u, c.id, { title: '一', body: '値段はX' });
    await data.editEpisodeText(u, e.id, 'X', '$& と $1');
    expect((await data.getEpisode(u, e.id)).body).toBe('値段は$& と $1');
  });
});

describe('伏線', () => {
  it('張る→回収、未回収だけの一覧、ほかのプロットの章は付けられない', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const other = await data.createPlot(u, { title: 'o' });
    const c = await data.createChapter(u, p.id, { title: '一' });
    const oc = await data.createChapter(u, other.id, { title: '別' });

    const f = await data.addForeshadow(u, p.id, { title: '白い砂', plantChapterId: c.id, payoffBeat: 'フィナーレ' });
    expect(f.status).toBe('open');
    expect(f.payoffBeat).toBe(14);
    await data.addForeshadow(u, p.id, { title: '盾' });
    expect(await data.listForeshadows(u, p.id, 'open')).toHaveLength(2);

    await data.updateForeshadow(u, f.id, { status: 'resolved' });
    expect((await data.listForeshadows(u, p.id, 'open')).map((x) => x.title)).toEqual(['盾']);

    await expect(data.addForeshadow(u, p.id, { title: 'x', plantChapterId: oc.id })).rejects.toThrow(/章が見つからない/);

    // 章を消すと伏線の章のリンクだけ外れる
    await data.deleteChapter(u, c.id);
    expect((await data.getForeshadow(u, f.id)).plantChapterId).toBeNull();
  });
});

describe('MCP のトークン', () => {
  it('作ったトークンで userId が引ける。消すと使えない', async () => {
    const u = await makeUser();
    const { id, token } = await data.createToken(u, 'Claude Code');
    expect(token.startsWith('mp_')).toBe(true);
    expect(await data.userIdFromToken(token)).toBe(u);
    expect(await data.userIdFromToken('mp_wrong')).toBeNull();
    expect(await data.userIdFromToken(undefined)).toBeNull();
    const [row] = await data.listTokens(u);
    expect(row).not.toHaveProperty('tokenHash');
    await data.deleteToken(u, id);
    expect(await data.userIdFromToken(token)).toBeNull();
  });
});

describe('シーンカード', () => {
  it('ビートごとに並ぶ。動かすと前に入る。ビートを変えるとうしろへ', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    const a = await data.createScene(u, p.id, { title: 'A', beat: 4 });
    const b = await data.createScene(u, p.id, { title: 'B', beat: 4 });
    const c = await data.createScene(u, p.id, { title: 'C', beat: 'Midpoint' });
    const loose = await data.createScene(u, p.id, { title: '未配置' });
    const titles = async () => (await data.listScenes(u, p.id)).map((s) => s.title);
    expect(await titles()).toEqual(['A', 'B', 'C', '未配置']);

    await data.moveScene(u, b.id, 4, a.id); // B を A の前へ
    expect(await titles()).toEqual(['B', 'A', 'C', '未配置']);
    await data.moveScene(u, loose.id, 9, c.id); // 未配置を C の前へ
    expect(await titles()).toEqual(['B', 'A', '未配置', 'C']);
    await data.updateScene(u, a.id, { beat: 9 }); // ビートを変えるとそのビートのうしろ
    expect(await titles()).toEqual(['B', '未配置', 'C', 'A']);
    await data.moveScene(u, c.id, null); // ボードから外す
    expect(await titles()).toEqual(['B', '未配置', 'A', 'C']);
  });

  it('作中の時刻でならべる。時刻の書き方をそろえる', async () => {
    const u = await makeUser();
    const p = await data.createPlot(u, { title: 't' });
    await data.createScene(u, p.id, { title: '夜', day: 1, time: '21:50' });
    await data.createScene(u, p.id, { title: '朝', day: 2, time: '6:30' });
    await data.createScene(u, p.id, { title: '殺し', day: 1, time: '2040' });
    await data.createScene(u, p.id, { title: '日だけ', day: 1 });
    await data.createScene(u, p.id, { title: 'いつか不明' });
    const sorted = data.sortByStoryTime(await data.listScenes(u, p.id));
    expect(sorted.map((s) => `${s.title}:${s.day ?? '-'}:${s.time ?? '-'}`))
      .toEqual(['殺し:1:20:40', '夜:1:21:50', '日だけ:1:-', '朝:2:06:30', 'いつか不明:-:-']);
    await expect(data.createScene(u, p.id, { title: 'x', time: '25時' })).rejects.toThrow(/HH:MM/);
  });

  it('ほかの人のカードは触れない', async () => {
    const a = await makeUser('a');
    const b = await makeUser('b');
    const p = await data.createPlot(a, { title: 't' });
    const s = await data.createScene(a, p.id, { title: 'x' });
    await expect(data.updateScene(b, s.id, { title: 'y' })).rejects.toThrow(data.NotFoundError);
    await expect(data.moveScene(b, s.id, 1)).rejects.toThrow(data.NotFoundError);
  });

  it('無料プランはプロット1つまで（消せばまた作れる）', async () => {
    const u = await makeUser('free1', 'free');
    expect(await data.plotQuota(u)).toMatchObject({ plan: 'free', limit: 1, used: 0, canCreate: true });
    const p = await data.createPlot(u, { title: 'ひとつめ' });
    await expect(data.createPlot(u, { title: 'ふたつめ' })).rejects.toThrow(/1つまで/);
    expect((await data.plotQuota(u)).canCreate).toBe(false);
    await data.deletePlot(u, p.id);
    await data.createPlot(u, { title: 'つくりなおし' });
  });
});
