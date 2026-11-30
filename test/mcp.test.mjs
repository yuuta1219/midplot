import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

test('MCP: initialize → tools/list → 作る → 直す → 読む', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midplot-mcp-'));
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '..', 'mcp.mjs')], {
    env: { ...process.env, MIDPLOT_DIR: dir, MIDPLOT_NO_BOARD: '1' },
  });
  const rl = readline.createInterface({ input: p.stdout });
  const waiting = new Map();
  rl.on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m); });
  let n = 0;
  const call = (method, params) => new Promise((res) => {
    const id = ++n;
    waiting.set(id, res);
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
  });
  const tool = async (name, args) => (await call('tools/call', { name, arguments: args })).result;

  const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } });
  assert.equal(init.result.serverInfo.name, 'midplot');
  p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n');

  const list = await call('tools/list', {});
  assert.ok(list.result.tools.some((t) => t.name === 'update_beat'));

  await tool('create_story', { slug: 'x', title: 'テスト' });
  const up = await tool('update_beat', { slug: 'x', beat: 'ミッドポイント', text: '偽りの勝利' });
  assert.ok(!up.isError);
  const read = await tool('read_story', { slug: 'x' });
  assert.match(read.content[0].text, /9\. ミッドポイント[\s\S]*偽りの勝利/);
  const bad = await tool('update_beat', { slug: 'x', beat: 99, text: 'a' });
  assert.equal(bad.isError, true);

  p.stdin.end();
  await new Promise((r) => p.on('exit', r));
});
