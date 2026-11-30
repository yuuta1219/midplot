#!/usr/bin/env node
// midplot の MCP サーバー（stdio・依存なし）
// 起動すると、ブラウザの画面（http://localhost:4545）もいっしょに立ち上げる（もう動いていればそのまま）
import { execFile } from 'node:child_process';
import readline from 'node:readline';
import { ACTS, BEATS, findBeat } from './lib/beats.mjs';
import { startServer, DEFAULT_PORT } from './lib/server.mjs';
import * as store from './lib/store.mjs';

const log = (...a) => console.error('[midplot]', ...a);
const BOARD = `http://localhost:${DEFAULT_PORT}`;

if (process.env.MIDPLOT_NO_BOARD !== '1') {
  startServer().then(
    () => log(`画面: ${BOARD}`),
    (e) => log(e.code === 'EADDRINUSE' ? `画面はほかで起動ずみ: ${BOARD}` : `画面を起動できない: ${e.message}`),
  );
}

const SLUG = { type: 'string', description: '話のファイル名（英小文字・数字・ハイフン。例: my-story）' };
const BEAT = { type: ['string', 'integer'], description: 'ビートの番号（1〜15）か名前（例: "ミッドポイント" / "Midpoint"）' };
const BEAT_LIST = BEATS.map((b) => `${b.id}. ${b.name}（${ACTS[b.act - 1].name}）: ${b.hint}`).join('\n');

const TOOLS = [
  {
    name: 'list_stories',
    description: '管理している話の一覧（ファイル名・タイトル・15ビート中いくつ書いたか）',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'read_story',
    description: '話のタイトル・ログライン・15ビートすべての本文を読む。直す前にまずこれで全体を見る',
    inputSchema: { type: 'object', properties: { slug: SLUG }, required: ['slug'] },
  },
  {
    name: 'read_beat',
    description: '1つのビートの本文だけを読む',
    inputSchema: { type: 'object', properties: { slug: SLUG, beat: BEAT }, required: ['slug', 'beat'] },
  },
  {
    name: 'update_beat',
    description: `1つのビートの本文を書きかえる（mode="append" ならうしろに足す）。ほかのビートは変わらない。本文はプレーンテキストか箇条書き（行頭に # は使わない）。\nビート:\n${BEAT_LIST}`,
    inputSchema: {
      type: 'object',
      properties: {
        slug: SLUG,
        beat: BEAT,
        text: { type: 'string', description: '新しい本文' },
        mode: { type: 'string', enum: ['replace', 'append'], description: 'replace（書きかえ・既定）か append（うしろに足す）' },
      },
      required: ['slug', 'beat', 'text'],
    },
  },
  {
    name: 'update_story_info',
    description: '話のタイトルかログライン（話をひとことで）を書きかえる',
    inputSchema: {
      type: 'object',
      properties: { slug: SLUG, title: { type: 'string' }, logline: { type: 'string' } },
      required: ['slug'],
    },
  },
  {
    name: 'create_story',
    description: '新しい話を作る（15ビートが空の状態で）',
    inputSchema: {
      type: 'object',
      properties: { slug: SLUG, title: { type: 'string' }, logline: { type: 'string' } },
      required: ['slug', 'title'],
    },
  },
  {
    name: 'open_board',
    description: 'ブラウザで三幕の画面を開く',
    inputSchema: { type: 'object', properties: { slug: { ...SLUG, description: '開く話（省略可）' } } },
  },
];

function storyText(s) {
  const out = [`# ${s.title}（${s.slug}）`, `ログライン: ${s.logline || '（まだ空）'}`, `15ビート中 ${s.filled} 書いた`, ''];
  for (const a of ACTS) {
    out.push(`## ${a.name}`);
    for (const b of BEATS.filter((x) => x.act === a.act)) {
      out.push(`### ${b.id}. ${b.name}（${b.en}・p.${b.page}）`);
      out.push(s.beats[b.id] || `（まだ空。目安: ${b.hint}）`, '');
    }
  }
  return out.join('\n');
}

const handlers = {
  list_stories() {
    const list = store.listStories();
    if (!list.length) return `まだ話がない。create_story で作れる。（保存先: ${store.storiesDir()}）`;
    return list.map((s) => `- ${s.slug}: ${s.title}（${s.filled}/15）`).join('\n');
  },
  read_story: ({ slug }) => storyText(store.readStory(slug)),
  read_beat({ slug, beat }) {
    const b = findBeat(beat);
    if (!b) throw new Error(`ビートが見つからない: ${beat}`);
    const s = store.readStory(slug);
    return `${b.id}. ${b.name}（${b.en}）\n目安: ${b.hint}\n\n${s.beats[b.id] || '（まだ空）'}`;
  },
  update_beat({ slug, beat, text, mode }) {
    const r = store.updateBeat(slug, beat, text, mode);
    return `${r.beat.id}. ${r.beat.name} を${mode === 'append' ? '足した' : '書きかえた'}。\n\n${r.text}`;
  },
  update_story_info({ slug, title, logline }) {
    const s = store.updateInfo(slug, { title, logline });
    return `タイトル: ${s.title}\nログライン: ${s.logline}`;
  },
  create_story({ slug, title, logline }) {
    const s = store.createStory(slug, title, logline);
    return `作った: ${s.slug}（${s.title}）\n画面: ${BOARD}/#${s.slug}`;
  },
  open_board({ slug } = {}) {
    const url = slug ? `${BOARD}/#${store.checkSlug(slug)}` : BOARD;
    if (process.platform === 'darwin') execFile('open', [url], () => {});
    return `開いた: ${url}`;
  },
};

function reply(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}
function replyError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}

function handle(msg) {
  const { id, method, params } = msg;
  const isRequest = id !== undefined && id !== null;
  switch (method) {
    case 'initialize':
      return reply(id, {
        protocolVersion: params?.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'midplot', version: '0.1.0' },
        instructions: `三幕構成（Save the Cat の15ビート）で話を管理する。直す前に read_story で全体を読み、update_beat で1ビートずつ直す。直した結果はブラウザ ${BOARD} にすぐ出る。`,
      });
    case 'ping':
      return reply(id, {});
    case 'tools/list':
      return reply(id, { tools: TOOLS });
    case 'tools/call': {
      const fn = handlers[params?.name];
      if (!fn) return replyError(id, -32602, `unknown tool: ${params?.name}`);
      try {
        return reply(id, { content: [{ type: 'text', text: fn(params.arguments || {}) }] });
      } catch (e) {
        return reply(id, { content: [{ type: 'text', text: e.message }], isError: true });
      }
    }
    default:
      if (isRequest) replyError(id, -32601, `method not found: ${method}`);
  }
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', (line) => {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return replyError(null, -32700, 'parse error'); }
  for (const m of Array.isArray(msg) ? msg : [msg]) handle(m);
});
rl.on('close', () => process.exit(0));
