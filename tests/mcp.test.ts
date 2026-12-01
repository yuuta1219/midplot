import { describe, expect, it } from 'vitest';
import { POST } from '@/app/api/mcp/route';
import * as data from '@/lib/data';
import { makeUser } from './helpers';

let n = 0;
async function rpc(token: string | null, method: string, params: object = {}) {
  const res = await POST(new Request('http://localhost:3000/api/mcp', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2025-06-18',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++n, method, params }),
  }));
  const text = await res.text();
  const json = text.trim().startsWith('{') ? text : text.split('\n').find((l) => l.startsWith('data:'))!.slice(5);
  return { status: res.status, body: JSON.parse(json) };
}
const call = async (token: string, name: string, args: object) => (await rpc(token, 'tools/call', { name, arguments: args })).body.result;
const textOf = (r: { content: { text: string }[] }) => r.content[0].text;

describe('MCP', () => {
  it('トークンがないと 401', async () => {
    const r = await rpc(null, 'tools/list');
    expect(r.status).toBe(401);
    expect((await rpc('mp_wrong', 'tools/list')).status).toBe(401);
  });

  it('つないだ人のプロットだけ読み書きできる', async () => {
    const u = await makeUser('me');
    const other = await makeUser('other');
    const { token } = await data.createToken(u, 'test');
    const theirs = await data.createPlot(other, { title: 'よその話' });

    const init = await rpc(token, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
    expect(init.body.result.serverInfo.name).toBe('midplot');

    const tools = (await rpc(token, 'tools/list')).body.result.tools.map((t: { name: string }) => t.name);
    expect(tools).toEqual(expect.arrayContaining(['read_plot', 'update_beat', 'edit_episode', 'add_foreshadow']));

    const created = textOf(await call(token, 'create_plot', { title: '名探偵の育て方' }));
    const plotId = created.match(/id=(\S+)/)![1];
    await call(token, 'update_beat', { plot_id: plotId, beat: 'ミッドポイント', text: '地下で死体' });
    const ch = textOf(await call(token, 'create_chapter', { plot_id: plotId, title: '一日目の夜', body: '雨が降る。', beat: 4 }));
    const chapterId = ch.match(/chapter_id=(\S+)/)![1];
    const tree = textOf(await call(token, 'list_chapters', { plot_id: plotId }));
    const episodeId = tree.match(/episode_id=(\S+)/)![1];
    await call(token, 'edit_episode', { episode_id: episodeId, old_text: '雨', new_text: '赤い雨' });
    await call(token, 'add_foreshadow', { plot_id: plotId, title: '白い砂', plant_chapter_id: chapterId, payoff_beat: 'Finale' });

    const plot = textOf(await call(token, 'read_plot', { plot_id: plotId }));
    expect(plot).toMatch(/9\. ミッドポイント[\s\S]*地下で死体/);
    expect(plot).toMatch(/### 第一幕\n- 章1「一日目の夜」（1話・7字）[\s\S]*第1話「一日目の夜」 \[4\. きっかけ\]/);
    expect(plot).toMatch(/\[未回収\] 白い砂[\s\S]*張る: 章「一日目の夜」 → 回収: ビート「14\. フィナーレ」/);
    expect(textOf(await call(token, 'read_episode', { episode_id: episodeId }))).toMatch(/第一幕・章「一日目の夜」・ビート: 4\. きっかけ[\s\S]*赤い雨が降る。/);
    const ep2 = textOf(await call(token, 'create_episode', { chapter_id: chapterId, title: '二話目' }));
    expect(ep2).toMatch(/episode_id=/);

    const list = textOf(await call(token, 'list_plots', {}));
    expect(list).toContain('名探偵の育て方');
    expect(list).not.toContain('よその話');

    const denied = await call(token, 'read_plot', { plot_id: theirs.id });
    expect(denied.isError).toBe(true);
  });
});

describe('MCP のシーンカード', () => {
  it('作って、動かして、時系列で読める', async () => {
    const u = await makeUser('me');
    const { token } = await data.createToken(u, 'test');
    const p = await data.createPlot(u, { title: '名探偵' });
    const id = (t: string) => t.match(/id=(\S+)/)![1];
    const a = id(textOf(await call(token, 'add_scene', { plot_id: p.id, title: '死体発見', beat: 9, day: 1, time: '22:30' })));
    id(textOf(await call(token, 'add_scene', { plot_id: p.id, title: '殺し（回想）', beat: 12, day: 1, time: '20:40' })));
    const c = id(textOf(await call(token, 'add_scene', { plot_id: p.id, title: '配信開始', beat: 1, day: 1, time: '09:00' })));
    await call(token, 'move_scene', { scene_id: c, beat: 9, before_scene_id: a });

    const story = textOf(await call(token, 'list_scenes', { plot_id: p.id }));
    expect(story.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.replace(/ id=.*/, '')))
      .toEqual(['- #1 [9. ミッドポイント]［1日目 09:00］ 配信開始', '- #2 [9. ミッドポイント]［1日目 22:30］ 死体発見', '- #3 [12. 心の暗闇]［1日目 20:40］ 殺し（回想）']);
    const time = textOf(await call(token, 'list_scenes', { plot_id: p.id, order: 'time' }));
    expect(time.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.match(/#\d+/)![0])).toEqual(['#1', '#3', '#2']);
    expect(textOf(await call(token, 'read_plot', { plot_id: p.id }))).toContain('シーンカード（語り順・3/40枚）');
  });
});

describe('MCP の人物と相関図', () => {
  it('人物を作ってカード・ビートに付け、相関図を表と裏で作れる', async () => {
    const u = await makeUser('me');
    const { token } = await data.createToken(u, 'test');
    const p = await data.createPlot(u, { title: '名探偵' });
    const id = (t: string) => t.match(/id=(\S+)/)![1];
    const himuro = id(textOf(await call(token, 'add_character', { plot_id: p.id, name: '氷室', role: '犯人', secret: 'ミナトを殺した' })));
    const minato = id(textOf(await call(token, 'add_character', { plot_id: p.id, name: 'ミナト', role: '被害者' })));
    await call(token, 'add_scene', { plot_id: p.id, title: '殺し', beat: 13, character_ids: [himuro, minato], pov_character_id: himuro });
    await call(token, 'set_beat_characters', { plot_id: p.id, beat: 'ミッドポイント', character_ids: [himuro] });

    const c = textOf(await call(token, 'read_character', { character_id: himuro }));
    expect(c).toContain('秘密・裏の顔: ミナトを殺した');
    expect(c).toContain('出てくるカード: 殺し（視点）');
    expect(c).toContain('中心になるビート: 9. ミッドポイント');

    const surface = id(textOf(await call(token, 'create_map', { plot_id: p.id, name: '表向き' })));
    await call(token, 'set_relation', { map_id: surface, from_character_id: himuro, to_character_id: minato, kind: 'work', label: 'マネージャー' });
    const truth = id(textOf(await call(token, 'create_map', { plot_id: p.id, name: '真相', kind: 'truth', copy_from_map_id: surface })));
    await call(token, 'set_relation', { map_id: truth, from_character_id: himuro, to_character_id: minato, kind: 'enemy', label: '殺した' });
    expect(textOf(await call(token, 'read_map', { map_id: surface }))).toContain('氷室 → ミナト［仕事］マネージャー');
    expect(textOf(await call(token, 'read_map', { map_id: truth }))).toContain('氷室 → ミナト［敵対］殺した');
    expect(textOf(await call(token, 'list_maps', { plot_id: p.id }))).toMatch(/表向き（表向き）[\s\S]*真相（裏（真相））/);
    const plot = textOf(await call(token, 'read_plot', { plot_id: p.id }));
    expect(plot).toContain('- 氷室（犯人）');
    expect(plot).toContain('中心の人物: 氷室');
  });
});

describe('MCP の削除と編集', () => {
  it('どれも消せる・並べかえられる。削除には destructiveHint が付く。プロットはタイトルが合わないと消えない', async () => {
    const u = await makeUser('me');
    const other = await makeUser('other');
    const { token } = await data.createToken(u, 'test');
    const p = await data.createPlot(u, { title: '名探偵' });
    const theirs = await data.createPlot(other, { title: 'よそ' });
    const id = (t: string, key = 'id') => t.match(new RegExp(`${key}=(\\S+)`))![1];

    const tools = (await rpc(token, 'tools/list')).body.result.tools as { name: string; annotations?: { destructiveHint?: boolean } }[];
    const hint = (n: string) => tools.find((t) => t.name === n)?.annotations?.destructiveHint;
    expect(hint('delete_episode')).toBe(true);
    expect(hint('edit_episode')).toBe(false);

    const c1 = id(textOf(await call(token, 'create_chapter', { plot_id: p.id, title: '一' })), 'chapter_id');
    const c2 = id(textOf(await call(token, 'create_chapter', { plot_id: p.id, title: '二' })), 'chapter_id');
    await call(token, 'move_chapter', { chapter_id: c2, direction: 'up' });
    expect((await data.listChapters(u, p.id)).map((c) => c.title)).toEqual(['二', '一']);
    const e1 = id(textOf(await call(token, 'create_episode', { chapter_id: c1, title: 'a' })), 'episode_id');
    const e2 = id(textOf(await call(token, 'create_episode', { chapter_id: c1, title: 'b' })), 'episode_id');
    await call(token, 'move_episode', { episode_id: e2, direction: 'up' });
    expect((await data.listChapters(u, p.id))[1].episodes.map((e) => e.title)).toEqual(['b', 'a']);

    const ch1 = id(textOf(await call(token, 'add_character', { plot_id: p.id, name: '氷室' })));
    const ch2 = id(textOf(await call(token, 'add_character', { plot_id: p.id, name: 'ミナト' })));
    const map = id(textOf(await call(token, 'create_map', { plot_id: p.id, name: '表' })));
    await call(token, 'set_relation', { map_id: map, from_character_id: ch1, to_character_id: ch2, label: '雇い主' });
    const rel = id(textOf(await call(token, 'read_map', { map_id: map })), 'relation_id');
    await call(token, 'update_relation', { relation_id: rel, kind: 'enemy', label: '殺した' });
    await call(token, 'place_on_map', { map_id: map, character_id: ch1, x: 100, y: 100 });
    await call(token, 'update_map', { map_id: map, name: '真相', kind: 'truth' });
    const m = textOf(await call(token, 'read_map', { map_id: map }));
    expect(m).toContain('# 真相（裏（真相））');
    expect(m).toContain('氷室(100,100)');
    expect(m).toContain('［敵対］殺した');

    const sc = id(textOf(await call(token, 'add_scene', { plot_id: p.id, title: 'x' })));
    const fs = id(textOf(await call(token, 'add_foreshadow', { plot_id: p.id, title: 'y' })));
    for (const [tool, args] of [
      ['delete_relation', { relation_id: rel }], ['remove_from_map', { map_id: map, character_id: ch2 }], ['delete_map', { map_id: map }],
      ['delete_episode', { episode_id: e1 }], ['delete_chapter', { chapter_id: c2 }], ['delete_scene', { scene_id: sc }],
      ['delete_foreshadow', { foreshadow_id: fs }], ['delete_character', { character_id: ch1 }],
    ] as const) {
      const r = await call(token, tool, args);
      expect(r.isError, `${tool}: ${textOf(r)}`).toBeFalsy();
    }
    expect((await data.listChapters(u, p.id)).map((c) => `${c.title}:${c.episodes.length}`)).toEqual(['一:1']);
    expect(await data.listScenes(u, p.id)).toHaveLength(0);

    expect((await call(token, 'delete_plot', { plot_id: p.id, confirm_title: 'ちがう' })).isError).toBe(true);
    expect((await call(token, 'delete_plot', { plot_id: theirs.id, confirm_title: 'よそ' })).isError).toBe(true); // よその人のは消せない
    expect((await call(token, 'delete_plot', { plot_id: p.id, confirm_title: '名探偵' })).isError).toBeFalsy();
    expect(await data.listPlots(u)).toEqual([]);
    expect(await data.listPlots(other)).toHaveLength(1);
  });
});
