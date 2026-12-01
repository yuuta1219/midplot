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
    expect(tools).toEqual(expect.arrayContaining(['read_plot', 'update_beat', 'edit_chapter', 'add_foreshadow']));

    const created = textOf(await call(token, 'create_plot', { title: '名探偵の育て方' }));
    const plotId = created.match(/id=(\S+)/)![1];
    await call(token, 'update_beat', { plot_id: plotId, beat: 'ミッドポイント', text: '地下で死体' });
    const ch = textOf(await call(token, 'create_chapter', { plot_id: plotId, title: '一日目の夜', body: '雨が降る。', beat: 4 }));
    const chapterId = ch.match(/id=(\S+)/)![1];
    await call(token, 'edit_chapter', { chapter_id: chapterId, old_text: '雨', new_text: '赤い雨' });
    await call(token, 'add_foreshadow', { plot_id: plotId, title: '白い砂', plant_chapter_id: chapterId, payoff_beat: 'Finale' });

    const plot = textOf(await call(token, 'read_plot', { plot_id: plotId }));
    expect(plot).toMatch(/9\. ミッドポイント[\s\S]*地下で死体/);
    expect(plot).toMatch(/一日目の夜 \[4\. きっかけ\]/);
    expect(plot).toMatch(/\[未回収\] 白い砂[\s\S]*張る: 章「一日目の夜」 → 回収: ビート「14\. フィナーレ」/);
    expect(textOf(await call(token, 'read_chapter', { chapter_id: chapterId }))).toContain('赤い雨が降る。');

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
