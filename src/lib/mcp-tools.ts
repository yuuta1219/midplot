// MCP のツール。どれも「つないだ人（userId）」のデータだけを触る
import { z } from 'zod';
import { ACTS, BEATS, beatLabel } from './beats';
import * as data from './data';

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

function chapterLine(c: data.ChapterSummary) {
  const beat = c.beatNo ? ` [${beatLabel(c.beatNo)}]` : '';
  return `- ${c.position}. ${c.title}${beat}（${c.chars}字） id=${c.id}`;
}

function foreshadowLine(f: data.Foreshadow, chapters: data.ChapterSummary[]) {
  const where = (chId: string | null, beat: number | null) => {
    const parts = [];
    if (chId) parts.push(`章「${chapters.find((c) => c.id === chId)?.title ?? '?'}」`);
    if (beat) parts.push(`ビート「${beatLabel(beat)}」`);
    return parts.join('・') || '未定';
  };
  const mark = f.status === 'resolved' ? '✓回収ずみ' : '未回収';
  return `- [${mark}] ${f.title} id=${f.id}\n  張る: ${where(f.plantChapterId, f.plantBeat)} → 回収: ${where(f.payoffChapterId, f.payoffBeat)}${f.detail ? `\n  メモ: ${f.detail}` : ''}`;
}

export function registerTools(server: Server, userId: string) {
  const tool = <S extends z.ZodObject>(
    name: string,
    description: string,
    inputSchema: S,
    run: (args: z.infer<S>) => Promise<string>,
    readOnly = false,
  ) => {
    server.registerTool(name, { description, inputSchema, annotations: { readOnlyHint: readOnly, destructiveHint: false } }, (async (args: z.infer<S>) => {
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
    const { plot, beats, chapters, foreshadows } = await data.getPlotFull(userId, plot_id);
    const out = [`# ${plot.title}`, `ログライン: ${plot.logline || '（まだ空）'}`, `画面: ${appUrl()}/plots/${plot.id}`, ''];
    for (const a of ACTS) {
      out.push(`## ${a.name}`);
      for (const b of BEATS.filter((x) => x.act === a.act)) {
        out.push(`### ${b.no}. ${b.name}（${b.en}）`, beats[b.no] || `（まだ空。目安: ${b.hint}）`, '');
      }
    }
    out.push('## 章', chapters.length ? chapters.map(chapterLine).join('\n') : '（まだない）', '');
    out.push('## 伏線', foreshadows.length ? foreshadows.map((f) => foreshadowLine(f, chapters)).join('\n') : '（まだない）');
    return out.join('\n');
  }, true);

  tool('create_plot', '新しいプロットを作る（15ビートは空で用意される）', z.object({ title: z.string(), logline: z.string().optional() }), async (a) => {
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

  // ---- 本文 ----
  tool('list_chapters', '章の一覧（順番・タイトル・どのビートか・字数・id）', z.object({ plot_id: plotId }), async ({ plot_id }) => {
    const list = await data.listChapters(userId, plot_id);
    return list.length ? list.map(chapterLine).join('\n') : 'まだ章がない。create_chapter で作れる。';
  }, true);

  tool('read_chapter', '章の本文を読む。edit_chapter で直す前に、今の本文をこれで確かめる', z.object({ chapter_id: chapterId }), async ({ chapter_id }) => {
    const c = await data.getChapter(userId, chapter_id);
    const beat = c.beatNo ? `ビート: ${beatLabel(c.beatNo)}\n` : '';
    return `# ${c.title}\n${beat}字数: ${[...c.body].length}\n\n${c.body || '（本文はまだ空）'}`;
  }, true);

  tool('create_chapter', '章を作る（いちばんうしろに足される）。beat でどのビートの章かを付けられる',
    z.object({ plot_id: plotId, title: z.string(), body: z.string().optional(), beat: beatRef.optional() }),
    async ({ plot_id, ...rest }) => {
      const c = await data.createChapter(userId, plot_id, rest);
      return `作った: ${c.title} id=${c.id}`;
    });

  tool('edit_chapter', '章の本文の一部を置きかえる。old_text は本文にちょうど1回だけ出てくる文にする（足りなければ前後の文も含める）。全部置きかえるなら replace_all',
    z.object({ chapter_id: chapterId, old_text: z.string(), new_text: z.string(), replace_all: z.boolean().optional() }),
    async ({ chapter_id, old_text, new_text, replace_all }) => {
      const r = await data.editChapterText(userId, chapter_id, old_text, new_text, replace_all);
      return `${r.replaced} か所置きかえた。`;
    });

  tool('append_chapter', '章の本文のうしろに文を足す', z.object({ chapter_id: chapterId, text: z.string() }), async ({ chapter_id, text }) => {
    const c = await data.appendChapter(userId, chapter_id, text);
    return `足した。いまの字数: ${[...c.body].length}`;
  });

  tool('update_chapter', '章のタイトル・本文まるごと・ビートを書きかえる。本文の一部だけなら edit_chapter を使う',
    z.object({ chapter_id: chapterId, title: z.string().optional(), body: z.string().optional(), beat: beatRef.nullable().optional() }),
    async ({ chapter_id, ...rest }) => {
      const c = await data.updateChapter(userId, chapter_id, rest);
      return `書きかえた: ${c.title}（${[...c.body].length}字）`;
    });

  // ---- 伏線 ----
  const where = {
    plant_chapter_id: z.string().nullable().optional().describe('張る章の id'),
    plant_beat: beatRef.nullable().optional().describe('張るビート'),
    payoff_chapter_id: z.string().nullable().optional().describe('回収する章の id'),
    payoff_beat: beatRef.nullable().optional().describe('回収するビート'),
  };
  const toInput = (a: { plant_chapter_id?: string | null; plant_beat?: string | number | null; payoff_chapter_id?: string | null; payoff_beat?: string | number | null }) => ({
    plantChapterId: a.plant_chapter_id, plantBeat: a.plant_beat, payoffChapterId: a.payoff_chapter_id, payoffBeat: a.payoff_beat,
  });

  tool('list_foreshadows', '伏線の一覧。status="open" で未回収だけ', z.object({ plot_id: plotId, status: z.enum(['open', 'resolved']).optional() }), async ({ plot_id, status }) => {
    const [list, chapters] = await Promise.all([data.listForeshadows(userId, plot_id, status), data.listChapters(userId, plot_id)]);
    return list.length ? list.map((f) => foreshadowLine(f, chapters)).join('\n') : '伏線はない。';
  }, true);

  tool('add_foreshadow', '伏線を登録する。どこで張って、どこで回収するか（章かビート）を付けられる。あとから決めてもいい',
    z.object({ plot_id: plotId, title: z.string().describe('伏線の名前（例: 氷室の靴の白い砂）'), detail: z.string().optional(), ...where }),
    async ({ plot_id, title, detail, ...rest }) => {
      const f = await data.addForeshadow(userId, plot_id, { title, detail, ...toInput(rest) });
      return `登録した: ${f.title} id=${f.id}`;
    });

  tool('update_foreshadow', '伏線を直す。回収したら status="resolved"。null を渡すとその場所を外す',
    z.object({ foreshadow_id: z.string(), title: z.string().optional(), detail: z.string().optional(), status: z.enum(['open', 'resolved']).optional(), ...where }),
    async ({ foreshadow_id, title, detail, status, ...rest }) => {
      const f = await data.updateForeshadow(userId, foreshadow_id, { title, detail, status, ...toInput(rest) });
      return `直した: ${f.title}（${f.status === 'resolved' ? '回収ずみ' : '未回収'}）`;
    });
}

export const MCP_INSTRUCTIONS = `midplot: 三幕構成（Save the Cat の15ビート）で小説を管理する。
- まず list_plots → read_plot で全体を見る
- 15ビートは update_beat、本文は章ごとに read_chapter → edit_chapter（一部の置きかえ）/ append_chapter
- 伏線は add_foreshadow で登録し、回収したら update_foreshadow で status="resolved"
- 直した内容は Web の画面にすぐ出る`;
