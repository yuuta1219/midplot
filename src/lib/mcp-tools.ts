// MCP のツール。どれも「つないだ人（userId）」のデータだけを触る
import { z } from 'zod';
import { ACTS, BEATS, MEMO_ACT, SECTIONS, actName, beatLabel } from './beats';
import * as ch from './characters';
import * as data from './data';
import { placeName, type Side } from './story-view';

type Server = {
  registerTool: (
    name: string,
    config: { title?: string; description: string; inputSchema: z.ZodObject; annotations?: Record<string, boolean> },
    cb: (args: never) => Promise<{ content: { type: 'text'; text: string }[]; isError?: boolean }>,
  ) => unknown;
};

const appUrl = () => (process.env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '');

const plotId = z.string().describe('プロットの id（list_plots でわかる）');
const chapterId = z.string().describe('章の id（list_chapters / read_plot でわかる）');
const beatRef = z.union([z.number().int(), z.string()]).describe('ビートの番号（1〜15）か名前（例: "ミッドポイント" / "Midpoint"）');
const BEAT_LIST = BEATS.map((b) => `${b.no}. ${b.name}（${ACTS[b.act - 1].name}）: ${b.hint}`).join('\n');

const episodeId = z.string().describe('話の id（list_chapters / read_plot でわかる）');

/** 幕 → 章 → 話 の木で書く */
function chapterTree(list: data.ChapterSummary[]) {
  if (!list.length) return '（まだ章がない。create_chapter で作れる）';
  const out: string[] = [];
  for (const a of SECTIONS) {
    const mine = list.filter((c) => c.act === a.act);
    if (a.act === MEMO_ACT && !mine.length) continue; // メモは空なら出さない
    out.push(`### ${a.name}${a.act === MEMO_ACT ? '（物語の外。設定メモ・ボツ稿など）' : ''}`);
    if (!mine.length) out.push('（章はまだない）');
    mine.forEach((c, i) => {
      out.push(`- 章${i + 1}「${c.title}」（${c.episodes.length}話・${c.chars}字） chapter_id=${c.id}`);
      c.episodes.forEach((e, j) => {
        out.push(`  - 第${j + 1}話「${e.title}」${e.beatNo ? ` [${beatLabel(e.beatNo)}]` : ''}（${e.chars}字） episode_id=${e.id}`);
      });
    });
  }
  return out.join('\n');
}

function foreshadowLine(f: data.Foreshadow, chapters: data.ChapterSummary[], scenes: data.Scene[]) {
  const where = (side: Side) => placeName(f, side, chapters, scenes, (no) => `ビート「${beatLabel(no)}」`);
  const mark = f.status === 'resolved' ? '✓回収ずみ' : '未回収';
  return `- [${mark}] ${f.title} id=${f.id}\n  張る: ${where('plant')} → 回収: ${where('payoff')}${f.detail ? `\n  メモ: ${f.detail}` : ''}`;
}

function sceneLine(s: data.SceneWithCast, order?: number, nameOf?: (id: string) => string) {
  const when = s.day !== null || s.time ? `［${s.day !== null ? `${s.day}日目` : ''}${s.time ? ` ${s.time}` : ''}］` : '';
  const beat = s.beatNo ? `[${beatLabel(s.beatNo)}]` : '[未配置]';
  const cast = nameOf && s.characterIds.length ? `人物 ${s.characterIds.map(nameOf).join('、')}${s.povCharacterId ? `（視点: ${nameOf(s.povCharacterId)}）` : ''}` : '';
  const extra = [cast, s.mood !== null && `気持ち ${s.mood > 0 ? '+' : ''}${s.mood}`, s.emotion && `感情 ${s.emotion}`, s.conflict && `対立 ${s.conflict}`].filter(Boolean).join('・');
  return `- ${order ? `#${order} ` : ''}${beat}${when} ${s.title} id=${s.id}${s.summary ? `\n  ${s.summary.replace(/\n/g, ' ')}` : ''}${extra ? `\n  ${extra}` : ''}`;
}

export function registerTools(server: Server, userId: string) {
  const tool = <S extends z.ZodObject>(
    name: string,
    description: string,
    inputSchema: S,
    run: (args: z.infer<S>) => Promise<string>,
    readOnly = false,
    destructive = false, // 消す・元に戻せない操作（クライアントが実行前に確認を出せる）
  ) => {
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: readOnly, destructiveHint: destructive } }, (async (args: z.infer<S>) => {
      try {
        return { content: [{ type: 'text' as const, text: await run(args) }] };
      } catch (e) {
        return { content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }], isError: true };
      }
    }) as never);
  };

  // ---- プロット ----
  tool('list_plots', '自分のプロットの一覧（id・15ビート中いくつ書いたか・章の数・未回収の伏線の数）', z.object({}), async () => {
    const list = await data.listPlots(userId);
    if (!list.length) return 'まだプロットがない。create_plot で作れる。';
    return list.map((p) => `- ${p.title} id=${p.id}（ビート ${p.filled}/15・章 ${p.chapterCount}・未回収の伏線 ${p.openForeshadows}）`).join('\n');
  }, true);

  tool('read_plot', 'プロットの全体を読む: ログライン・15ビートの本文・章の一覧（本文は含まない）・伏線。直す前にまずこれで全体を見る', z.object({ plot_id: plotId }), async ({ plot_id }) => {
    const { plot, beats, chapters, foreshadows, scenes, characters, beatCast } = await data.getPlotFull(userId, plot_id);
    const nameOf = (id: string) => characters.find((c) => c.id === id)?.name ?? '?';
    const out = [`# ${plot.title}`, `ログライン: ${plot.logline || '（まだ空）'}`, `画面: ${appUrl()}/plots/${plot.id}`, ''];
    out.push('## 登場人物', characters.length ? characters.map((c) => `- ${c.name}${c.role ? `（${c.role}）` : ''}${c.oneLine ? `: ${c.oneLine}` : ''} id=${c.id}`).join('\n') : '（まだない）', '');
    for (const a of ACTS) {
      out.push(`## ${a.name}`);
      for (const b of BEATS.filter((x) => x.act === a.act)) {
        const cast = beatCast[b.no]?.length ? `中心の人物: ${beatCast[b.no].map(nameOf).join('、')}\n` : '';
        out.push(`### ${b.no}. ${b.name}（${b.en}）`, cast + (beats[b.no] || `（まだ空。目安: ${b.hint}）`), '');
      }
    }
    out.push('## 本文（幕 → 章 → 話）', chapterTree(chapters), '');
    out.push('## 伏線', foreshadows.length ? foreshadows.map((f) => foreshadowLine(f, chapters, scenes)).join('\n') : '（まだない）', '');
    out.push(`## シーンカード（語り順・${scenes.length}/40枚）`, scenes.length ? scenes.map((x, i) => sceneLine(x, i + 1, nameOf)).join('\n') : '（まだない）');
    return out.join('\n');
  }, true);

  tool('create_plot', '新しいプロットを作る（15ビートは空で用意される）。無料プランは1人1つまでで、上限ならエラーになる', z.object({ title: z.string(), logline: z.string().optional() }), async (a) => {
    const p = await data.createPlot(userId, a);
    return `作った: ${p.title} id=${p.id}\n画面: ${appUrl()}/plots/${p.id}`;
  });

  tool('update_plot_info', 'プロットのタイトルかログライン（話をひとことで）を書きかえる', z.object({ plot_id: plotId, title: z.string().optional(), logline: z.string().optional() }), async ({ plot_id, ...rest }) => {
    const p = await data.updatePlotInfo(userId, plot_id, rest);
    return `タイトル: ${p.title}\nログライン: ${p.logline}`;
  });

  // ---- 15ビート ----
  tool('update_beat', `15ビートのうち1つを書きかえる（mode="append" ならうしろに足す）。ほかのビートは変わらない。\nビート:\n${BEAT_LIST}`,
    z.object({ plot_id: plotId, beat: beatRef, text: z.string(), mode: z.enum(['replace', 'append']).optional() }),
    async ({ plot_id, beat, text, mode }) => {
      const r = await data.updateBeat(userId, plot_id, beat, text, mode);
      return `${r.beat.no}. ${r.beat.name} を${mode === 'append' ? '足した' : '書きかえた'}。\n\n${r.text}`;
    });

  // ---- 本文（幕 → 章 → 話） ----
  const act = z.number().int().min(0).max(3).describe('第何幕か（1〜3）。0 はメモ（物語の外。設定メモ・ボツ稿・資料など）');

  tool('list_chapters', '本文の目次。幕（1〜3）→ 章 → 話 の木で、id・ビート・字数がわかる', z.object({ plot_id: plotId }), async ({ plot_id }) => {
    return chapterTree(await data.listChapters(userId, plot_id));
  }, true);

  tool('create_chapter', '章（フォルダ）を作る。act でどの幕に入れるか（省略で第一幕。beat を渡すとそのビートの幕）。body を渡すと同じ名前の話を1つ入れて作る（章＝本文として使うとき）',
    z.object({ plot_id: plotId, title: z.string(), act: act.optional(), body: z.string().optional(), beat: beatRef.optional() }),
    async ({ plot_id, ...rest }) => {
      const c = await data.createChapter(userId, plot_id, rest);
      return `作った: ${actName(c.act)}の章「${c.title}」 chapter_id=${c.id}`;
    });

  tool('update_chapter', '章の名前を変える・別の幕へ移す', z.object({ chapter_id: chapterId, title: z.string().optional(), act: act.optional() }),
    async ({ chapter_id, ...rest }) => {
      const c = await data.updateChapter(userId, chapter_id, rest);
      return `直した: ${actName(c.act)}の章「${c.title}」`;
    });

  tool('create_episode', '章の中に話（本文）を作る（章のいちばんうしろ）。beat でどのビートの話かを付けられる',
    z.object({ chapter_id: chapterId, title: z.string(), body: z.string().optional(), beat: beatRef.optional() }),
    async ({ chapter_id, ...rest }) => {
      const e = await data.createEpisode(userId, chapter_id, rest);
      return `作った: 話「${e.title}」 episode_id=${e.id}`;
    });

  tool('read_episode', '話の本文を読む。edit_episode で直す前に、今の本文をこれで確かめる', z.object({ episode_id: episodeId }), async ({ episode_id }) => {
    const e = await data.getEpisode(userId, episode_id);
    const c = await data.getChapter(userId, e.chapterId);
    const beat = e.beatNo ? `・ビート: ${beatLabel(e.beatNo)}` : '';
    return `# ${e.title}\n${actName(c.act)}・章「${c.title}」${beat}・字数: ${[...e.body].length}\n\n${e.body || '（本文はまだ空）'}`;
  }, true);

  tool('edit_episode', '話の本文の一部を置きかえる。old_text は本文にちょうど1回だけ出てくる文にする（足りなければ前後の文も含める）。全部置きかえるなら replace_all',
    z.object({ episode_id: episodeId, old_text: z.string(), new_text: z.string(), replace_all: z.boolean().optional() }),
    async ({ episode_id, old_text, new_text, replace_all }) => {
      const r = await data.editEpisodeText(userId, episode_id, old_text, new_text, replace_all);
      return `${r.replaced} か所置きかえた。`;
    });

  tool('append_episode', '話の本文のうしろに文を足す', z.object({ episode_id: episodeId, text: z.string() }), async ({ episode_id, text }) => {
    const e = await data.appendEpisode(userId, episode_id, text);
    return `足した。いまの字数: ${[...e.body].length}`;
  });

  tool('update_episode', '話のタイトル・本文まるごと・ビートを書きかえる。chapter_id を渡すとその章へ移す。本文の一部だけなら edit_episode',
    z.object({ episode_id: episodeId, title: z.string().optional(), body: z.string().optional(), beat: beatRef.nullable().optional(), chapter_id: z.string().optional() }),
    async ({ episode_id, chapter_id, ...rest }) => {
      const e = await data.updateEpisode(userId, episode_id, { ...rest, chapterId: chapter_id });
      return `書きかえた: ${e.title}（${[...e.body].length}字）`;
    });

  // ---- シーンカード ----
  const sceneFields = {
    summary: z.string().optional().describe('何が起きるか'),
    emotion: z.string().optional().describe('感情の変化（例: "+→−"）'),
    conflict: z.string().optional().describe('対立（例: "氷室 ＞＜ やにかわ"）'),
    mood: z.number().int().min(-5).max(5).nullable().optional().describe('このシーンの終わりの主人公の気持ち −5〜+5（感情グラフに使う）'),
    character_ids: z.array(z.string()).optional().describe('出てくる人物の id（list_characters でわかる）。渡すと入れかわる'),
    pov_character_id: z.string().nullable().optional().describe('視点の人物の id'),
    day: z.number().int().nullable().optional().describe('作中の何日目か（1日目なら 1）'),
    time: z.string().nullable().optional().describe('作中の時刻 "HH:MM"'),
  };

  tool('list_scenes', 'シーンカード（Save the Cat のボードの40枚）の一覧。order="story" で語り順、"time" で作中の時刻の順（時系列）',
    z.object({ plot_id: plotId, order: z.enum(['story', 'time']).optional() }),
    async ({ plot_id, order }) => {
      const [list, cast] = await Promise.all([data.listScenes(userId, plot_id), ch.listCharacters(userId, plot_id)]);
      if (!list.length) return 'まだカードがない。add_scene で作れる。';
      const nameOf = (id: string) => cast.find((c) => c.id === id)?.name ?? '?';
      const storyNo = new Map(list.map((s, i) => [s.id, i + 1]));
      const shown = order === 'time' ? data.sortByStoryTime(list) : list;
      return shown.map((s) => sceneLine(s, storyNo.get(s.id), nameOf)).join('\n') + (order === 'time' ? '\n（#は語り順）' : '');
    }, true);

  tool('add_scene', 'シーンカードを作る。beat を付けるとボードのそのビートのいちばんうしろに置く。day/time で作中の日時を付けると時系列表に出る',
    z.object({ plot_id: plotId, title: z.string(), beat: beatRef.nullable().optional(), ...sceneFields }),
    async ({ plot_id, character_ids, pov_character_id, ...rest }) => {
      const s = await data.createScene(userId, plot_id, { ...rest, characterIds: character_ids, povCharacterId: pov_character_id });
      return `作った: ${s.title} id=${s.id}`;
    });

  tool('update_scene', 'シーンカードを直す。beat を変えると新しいビートのいちばんうしろへ動く（順番まで決めるなら move_scene）',
    z.object({ scene_id: z.string(), title: z.string().optional(), beat: beatRef.nullable().optional(), ...sceneFields }),
    async ({ scene_id, character_ids, pov_character_id, ...rest }) => {
      const s = await data.updateScene(userId, scene_id, { ...rest, characterIds: character_ids, povCharacterId: pov_character_id });
      return `直した: ${s.title}`;
    });

  tool('move_scene', 'シーンカードを動かす。beat のビートへ移して、before_scene_id のカードの前に入れる（省略でいちばんうしろ）。beat=null でボードから外す',
    z.object({ scene_id: z.string(), beat: beatRef.nullable(), before_scene_id: z.string().optional() }),
    async ({ scene_id, beat, before_scene_id }) => {
      const s = await data.moveScene(userId, scene_id, beat, before_scene_id);
      return `動かした: ${s.title} → ${s.beatNo ? beatLabel(s.beatNo) : '未配置'}`;
    });

  // ---- 登場人物 ----
  const characterFields = {
    reading: z.string().optional().describe('読み'),
    role: z.string().optional().describe('役割（主人公・相棒・敵・犯人・被害者・師匠・脇役 など）'),
    color: z.string().optional().describe('印の色 #rrggbb'),
    one_line: z.string().optional().describe('ひとことで言うとどんな人か'),
    age: z.string().optional(),
    occupation: z.string().optional().describe('職業・立場'),
    want: z.string().optional().describe('欲しいもの（表の目的）'),
    need: z.string().optional().describe('本当に必要なもの（本人は気づいていない）'),
    flaw: z.string().optional().describe('弱さ・欠点'),
    secret: z.string().optional().describe('秘密・裏の顔'),
    speech: z.string().optional().describe('一人称・口調'),
    appearance: z.string().optional().describe('見た目'),
    backstory: z.string().optional().describe('過去'),
    arc_start: z.string().optional().describe('物語の始まりの姿'),
    arc_end: z.string().optional().describe('物語の終わりの姿'),
    memo: z.string().optional(),
  };
  type CF = { [K in keyof typeof characterFields]?: string };
  const toCharacter = ({ one_line, arc_start, arc_end, ...rest }: CF) => ({ ...rest, oneLine: one_line, arcStart: arc_start, arcEnd: arc_end });
  const LABELS: [keyof ch.Character, string][] = [
    ['reading', '読み'], ['role', '役割'], ['oneLine', 'ひとことで'], ['age', '年齢'], ['occupation', '職業・立場'],
    ['want', '欲しいもの'], ['need', '本当に必要なもの'], ['flaw', '弱さ'], ['secret', '秘密・裏の顔'], ['speech', '一人称・口調'],
    ['appearance', '見た目'], ['backstory', '過去'], ['arcStart', '始まりの姿'], ['arcEnd', '終わりの姿'], ['memo', 'メモ'],
  ];

  tool('list_characters', '登場人物の一覧（id・役割・ひとことで）', z.object({ plot_id: plotId }), async ({ plot_id }) => {
    const list = await ch.listCharacters(userId, plot_id);
    return list.length ? list.map((c) => `- ${c.name}${c.role ? `（${c.role}）` : ''}${c.oneLine ? `: ${c.oneLine}` : ''} id=${c.id}`).join('\n') : 'まだ人物がいない。add_character で作れる。';
  }, true);

  tool('read_character', '人物の設定を全部読む。出てくるカードとビートも', z.object({ character_id: z.string() }), async ({ character_id }) => {
    const c = await ch.getCharacter(userId, character_id);
    const [scenes, beatCast] = await Promise.all([data.listScenes(userId, c.plotId), data.getBeatCast(userId, c.plotId)]);
    const out = [`# ${c.name}`];
    for (const [k, label] of LABELS) if (c[k]) out.push(`${label}: ${c[k]}`);
    const inScenes = scenes.filter((s) => s.characterIds.includes(c.id) || s.povCharacterId === c.id);
    const inBeats = Object.entries(beatCast).filter(([, ids]) => ids.includes(c.id)).map(([no]) => beatLabel(Number(no)));
    out.push('', `出てくるカード: ${inScenes.map((s) => `${s.title}${s.povCharacterId === c.id ? '（視点）' : ''}`).join('、') || 'なし'}`);
    out.push(`中心になるビート: ${inBeats.join('、') || 'なし'}`);
    return out.join('\n');
  }, true);

  tool('add_character', '登場人物を作る。名前だけでもいい（ほかの項目はあとから）',
    z.object({ plot_id: plotId, name: z.string(), ...characterFields }),
    async ({ plot_id, name, ...rest }) => {
      const c = await ch.createCharacter(userId, plot_id, { name, ...toCharacter(rest) });
      return `作った: ${c.name} id=${c.id}`;
    });

  tool('update_character', '人物の設定を直す。渡した項目だけ変わる',
    z.object({ character_id: z.string(), name: z.string().optional(), ...characterFields }),
    async ({ character_id, name, ...rest }) => {
      const c = await ch.updateCharacter(userId, character_id, { name, ...toCharacter(rest) });
      return `直した: ${c.name}`;
    });

  tool('set_beat_characters', '15ビートの1つに、中心になる人物を付ける（渡した人物で入れかわる。空の配列で外す）',
    z.object({ plot_id: plotId, beat: beatRef, character_ids: z.array(z.string()) }),
    async ({ plot_id, beat, character_ids }) => {
      const r = await data.setBeatCast(userId, plot_id, beat, character_ids);
      return `${r.beat.no}. ${r.beat.name} の人物を ${r.ids.length} 人にした`;
    });

  // ---- 相関図 ----
  const KIND_LABEL: Record<string, string> = { friend: '友好', enemy: '敵対', love: '恋愛', family: '家族', work: '仕事', secret: '秘密', other: 'その他' };
  const MAP_KIND: Record<string, string> = { surface: '表向き', truth: '裏（真相）', pov: 'だれかから見た' };

  tool('list_maps', '相関図の一覧（表向き・裏・だれかから見た）', z.object({ plot_id: plotId }), async ({ plot_id }) => {
    const [maps, cast] = await Promise.all([ch.listMaps(userId, plot_id), ch.listCharacters(userId, plot_id)]);
    if (!maps.length) return 'まだ相関図がない。create_map で作れる。';
    return maps.map((m) => `- ${m.name}（${MAP_KIND[m.kind]}${m.povCharacterId ? `: ${cast.find((c) => c.id === m.povCharacterId)?.name ?? '?'}` : ''}） id=${m.id}`).join('\n');
  }, true);

  tool('read_map', '相関図の中身（置いた人物と、関係の線）', z.object({ map_id: z.string() }), async ({ map_id }) => {
    const { map, nodes, edges } = await ch.getMapFull(userId, map_id);
    const cast = await ch.listCharacters(userId, map.plotId);
    const name = (id: string) => cast.find((c) => c.id === id)?.name ?? '?';
    return [
      `# ${map.name}（${MAP_KIND[map.kind]}${map.povCharacterId ? `: ${name(map.povCharacterId)}から見た` : ''}）`,
      map.note && `メモ: ${map.note}`,
      `人物（位置 x,y。図は横1000×縦640）: ${nodes.map((n) => `${name(n.characterId)}(${n.x},${n.y}) character_id=${n.characterId}`).join('、') || 'なし'}`,
      '関係:',
      ...(edges.length ? edges.map((e) => `- ${name(e.fromId)} ${e.mutual ? '⇄' : '→'} ${name(e.toId)}［${KIND_LABEL[e.kind] ?? e.kind}］${e.label} relation_id=${e.id}`) : ['（まだない）']),
    ].filter(Boolean).join('\n');
  }, true);

  tool('create_map', '相関図を作る。kind: surface=表向き / truth=裏（真相） / pov=だれかから見た（pov_character_id）。copy_from_map_id を渡すとその図をコピーして作る',
    z.object({
      plot_id: plotId, name: z.string(), kind: z.enum(['surface', 'truth', 'pov']).optional(),
      pov_character_id: z.string().nullable().optional(), note: z.string().optional(), copy_from_map_id: z.string().optional(),
    }),
    async ({ plot_id, name, kind, pov_character_id, note, copy_from_map_id }) => {
      const m = copy_from_map_id
        ? await ch.duplicateMap(userId, copy_from_map_id, { name, kind, povCharacterId: pov_character_id })
        : await ch.createMap(userId, plot_id, { name, kind, povCharacterId: pov_character_id, note });
      return `作った: ${m.name} id=${m.id}\n画面: ${appUrl()}/plots/${m.plotId}/relations?map=${m.id}`;
    });

  tool('set_relation', '相関図に関係の線を引く（from → to）。同じ向きの線があれば書きかえる。図にいない人物は自動で置く。kind: friend/enemy/love/family/work/secret/other',
    z.object({
      map_id: z.string(), from_character_id: z.string(), to_character_id: z.string(),
      kind: z.enum(ch.EDGE_KINDS).optional(), label: z.string().optional().describe('関係をひとことで（例: 雇い主、恨んでいる）'),
      mutual: z.boolean().optional().describe('両方向の関係なら true'),
    }),
    async ({ map_id, from_character_id, to_character_id, kind, label, mutual }) => {
      const e = await ch.setRelation(userId, map_id, from_character_id, to_character_id, { kind, label, mutual });
      return `線を引いた: ${KIND_LABEL[e.kind] ?? e.kind}「${e.label}」`;
    });

  // ---- 伏線 ----
  // 張る／回収する場所は、ビート・カード・章の3つの単位でそれぞれ付けられる（どれかだけでもいい）
  const where = {
    plant_scene_id: z.string().nullable().optional().describe('張るカードの id'),
    plant_chapter_id: z.string().nullable().optional().describe('張る章の id'),
    plant_beat: beatRef.nullable().optional().describe('張るビート'),
    payoff_scene_id: z.string().nullable().optional().describe('回収するカードの id'),
    payoff_chapter_id: z.string().nullable().optional().describe('回収する章の id'),
    payoff_beat: beatRef.nullable().optional().describe('回収するビート'),
  };
  type Where = { [K in keyof typeof where]?: z.infer<(typeof where)[K]> };
  const toInput = (a: Where) => ({
    plantSceneId: a.plant_scene_id, plantChapterId: a.plant_chapter_id, plantBeat: a.plant_beat,
    payoffSceneId: a.payoff_scene_id, payoffChapterId: a.payoff_chapter_id, payoffBeat: a.payoff_beat,
  });

  tool('list_foreshadows', '伏線の一覧。status="open" で未回収だけ', z.object({ plot_id: plotId, status: z.enum(['open', 'resolved']).optional() }), async ({ plot_id, status }) => {
    const [list, chapters, scenes] = await Promise.all([data.listForeshadows(userId, plot_id, status), data.listChapters(userId, plot_id), data.listScenes(userId, plot_id)]);
    return list.length ? list.map((f) => foreshadowLine(f, chapters, scenes)).join('\n') : '伏線はない。';
  }, true);

  tool('add_foreshadow', '伏線を登録する。どこで張って、どこで回収するかを、ビート・カード・章の単位でそれぞれ付けられる（大まかにビートだけ、詳しくカードまで、など）。あとから決めてもいい',
    z.object({ plot_id: plotId, title: z.string().describe('伏線の名前（例: 氷室の靴の白い砂）'), detail: z.string().optional(), ...where }),
    async ({ plot_id, title, detail, ...rest }) => {
      const f = await data.addForeshadow(userId, plot_id, { title, detail, ...toInput(rest) });
      return `登録した: ${f.title} id=${f.id}`;
    });

  tool('update_foreshadow', '伏線を直す。回収したら status="resolved"。場所は渡した単位だけ変わる。null を渡すとその場所を外す',
    z.object({ foreshadow_id: z.string(), title: z.string().optional(), detail: z.string().optional(), status: z.enum(['open', 'resolved']).optional(), ...where }),
    async ({ foreshadow_id, title, detail, status, ...rest }) => {
      const f = await data.updateForeshadow(userId, foreshadow_id, { title, detail, status, ...toInput(rest) });
      return `直した: ${f.title}（${f.status === 'resolved' ? '回収ずみ' : '未回収'}）`;
    });

  // ---- 並べかえ・相関図の編集 ----
  const dir = z.enum(['up', 'down']).describe('up=1つ前へ / down=1つうしろへ');

  tool('move_chapter', '章を動かす。direction で1つ前・うしろへ。または act（0〜3。0 はメモ）と before_chapter_id で好きな位置へ（before を省くとその幕のいちばんうしろ）',
    z.object({ chapter_id: chapterId, direction: dir.optional(), act: act.optional(), before_chapter_id: z.string().optional() }),
    async ({ chapter_id, direction, act: toAct, before_chapter_id }) => {
      if (direction) { await data.moveChapter(userId, chapter_id, direction); return '動かした。'; }
      const cur = await data.getChapter(userId, chapter_id);
      const c = await data.moveChapterTo(userId, chapter_id, toAct ?? cur.act, before_chapter_id);
      return `動かした: ${actName(c.act)}の章「${c.title}」`;
    });

  tool('move_episode', '話を動かす。direction で1つ前・うしろへ。または chapter_id と before_episode_id で好きな位置へ（before を省くとその章のいちばんうしろ）',
    z.object({ episode_id: episodeId, direction: dir.optional(), chapter_id: z.string().optional(), before_episode_id: z.string().optional() }),
    async ({ episode_id, direction, chapter_id, before_episode_id }) => {
      if (direction) { await data.moveEpisode(userId, episode_id, direction); return '動かした。'; }
      const cur = await data.getEpisode(userId, episode_id);
      const e = await data.moveEpisodeTo(userId, episode_id, chapter_id ?? cur.chapterId, before_episode_id);
      return `動かした: 話「${e.title}」`;
    });

  tool('update_map', '相関図の名前・種類（surface/truth/pov）・だれから見たか・メモを直す',
    z.object({ map_id: z.string(), name: z.string().optional(), kind: z.enum(['surface', 'truth', 'pov']).optional(), pov_character_id: z.string().nullable().optional(), note: z.string().optional() }),
    async ({ map_id, name, kind, pov_character_id, note }) => {
      const m = await ch.updateMap(userId, map_id, { name, kind, povCharacterId: pov_character_id, note });
      return `直した: ${m.name}（${MAP_KIND[m.kind]}）`;
    });

  tool('update_relation', '相関図の線を直す（relation_id は read_map でわかる）',
    z.object({ relation_id: z.string(), kind: z.enum(ch.EDGE_KINDS).optional(), label: z.string().optional(), mutual: z.boolean().optional() }),
    async ({ relation_id, ...rest }) => { await ch.updateEdge(userId, relation_id, rest); return '直した。'; });

  tool('place_on_map', '相関図に人物を置く・動かす。x（0〜1000）, y（0〜640）を省くと空いていそうな場所に置く',
    z.object({ map_id: z.string(), character_id: z.string(), x: z.number().optional(), y: z.number().optional() }),
    async ({ map_id, character_id, x, y }) => {
      const n = await ch.placeNode(userId, map_id, character_id, x, y);
      return `置いた: (${n.x}, ${n.y})`;
    });

  // ---- 削除（元に戻せない） ----
  tool('delete_plot', 'プロットをまるごと消す（ビート・本文・カード・伏線・人物・相関図も全部消える。元に戻せない）。まちがい防止のため confirm_title にプロットのタイトルをそのまま入れる',
    z.object({ plot_id: plotId, confirm_title: z.string().describe('消すプロットのタイトル（一字一句同じ）') }),
    async ({ plot_id, confirm_title }) => {
      const p = await data.getPlot(userId, plot_id);
      if (p.title !== confirm_title) throw new Error(`confirm_title がタイトルとちがう。タイトルは「${p.title}」`);
      await data.deletePlot(userId, plot_id);
      return `消した: ${p.title}`;
    }, false, true);

  tool('delete_chapter', '章を消す（中の話も全部消える。元に戻せない）', z.object({ chapter_id: chapterId }), async ({ chapter_id }) => {
    const c = await data.getChapter(userId, chapter_id);
    await data.deleteChapter(userId, chapter_id);
    return `消した: 章「${c.title}」`;
  }, false, true);

  tool('delete_episode', '話（本文）を消す（元に戻せない）', z.object({ episode_id: episodeId }), async ({ episode_id }) => {
    const e = await data.getEpisode(userId, episode_id);
    await data.deleteEpisode(userId, episode_id);
    return `消した: 話「${e.title}」（${[...e.body].length}字）`;
  }, false, true);

  tool('delete_scene', 'シーンカードを消す（そのカードに付けた伏線の場所は外れる。元に戻せない）', z.object({ scene_id: z.string() }), async ({ scene_id }) => {
    const s = await data.getScene(userId, scene_id);
    await data.deleteScene(userId, scene_id);
    return `消した: カード「${s.title}」`;
  }, false, true);

  tool('delete_foreshadow', '伏線を消す（元に戻せない）', z.object({ foreshadow_id: z.string() }), async ({ foreshadow_id }) => {
    const f = await data.getForeshadow(userId, foreshadow_id);
    await data.deleteForeshadow(userId, foreshadow_id);
    return `消した: 伏線「${f.title}」`;
  }, false, true);

  tool('delete_character', '人物を消す（カード・ビート・相関図からも外れる。元に戻せない）', z.object({ character_id: z.string() }), async ({ character_id }) => {
    const c = await ch.getCharacter(userId, character_id);
    await ch.deleteCharacter(userId, character_id);
    return `消した: ${c.name}`;
  }, false, true);

  tool('delete_map', '相関図を1つ消す（元に戻せない）', z.object({ map_id: z.string() }), async ({ map_id }) => {
    const m = await ch.getMap(userId, map_id);
    await ch.deleteMap(userId, map_id);
    return `消した: 相関図「${m.name}」`;
  }, false, true);

  tool('delete_relation', '相関図の線を1本消す（relation_id は read_map でわかる）', z.object({ relation_id: z.string() }), async ({ relation_id }) => {
    await ch.deleteEdge(userId, relation_id);
    return '線を消した。';
  }, false, true);

  tool('remove_from_map', '相関図から人物を外す（その人物の線も消える。人物そのものは消えない）', z.object({ map_id: z.string(), character_id: z.string() }),
    async ({ map_id, character_id }) => { await ch.removeNode(userId, map_id, character_id); return '図から外した。'; }, false, true);
}

export const MCP_INSTRUCTIONS = `midplot: 三幕構成（Save the Cat の15ビート）で小説を管理する。
- まず list_plots → read_plot で全体を見る
- 15ビートは update_beat。本文は 幕 → 章 → 話。list_chapters で目次を見て、read_episode → edit_episode（一部の置きかえ）/ append_episode
- 伏線は add_foreshadow で登録し、回収したら update_foreshadow で status="resolved"
- 人物は add_character / update_character。カードには character_ids、ビートには set_beat_characters で付ける
- 相関図は create_map（表向き・裏・だれかから見た。copy_from_map_id でコピー）と set_relation
- 場面はシーンカード（add_scene / move_scene）。作中の日時（day/time）を付けると list_scenes order="time" で時系列になる
- 並べかえは move_scene / move_chapter / move_episode。相関図は update_map / update_relation / place_on_map
- 削除は delete_*（plot / chapter / episode / scene / foreshadow / character / map / relation）と remove_from_map。元に戻せないので、消す前に何が消えるかを確かめる
- 直した内容は Web の画面にすぐ出る`;
