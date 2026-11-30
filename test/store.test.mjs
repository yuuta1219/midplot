import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'midplot-'));
process.env.MIDPLOT_DIR = dir;
const store = await import('../lib/store.mjs');
const { findBeat } = await import('../lib/beats.mjs');

test('ビートは番号・日本語名・英語名で見つかる', () => {
  assert.equal(findBeat(9).name, 'ミッドポイント');
  assert.equal(findBeat('ミッドポイント').id, 9);
  assert.equal(findBeat('bad guys close in').id, 10);
  assert.equal(findBeat('オープニングイメージ').id, 1);
  assert.equal(findBeat(16), null);
});

test('書いて読むと元にもどる（改行・コロン・引用符入り）', () => {
  const s = { title: 'A: "B"', logline: '一行目\n二行目', beats: store.emptyBeats() };
  s.beats[1] = '朝。\n\n- 箇条書き\n- もう一つ';
  s.beats[15] = '夜。';
  const back = store.parse(store.serialize(s));
  assert.equal(back.title, s.title);
  assert.equal(back.logline, s.logline);
  assert.equal(back.beats[1], s.beats[1]);
  assert.equal(back.beats[15], '夜。');
  assert.equal(back.beats[8], '');
});

test('本文の行頭の # は見出しにならない', () => {
  const s = { title: 't', logline: '', beats: store.emptyBeats() };
  s.beats[2] = '## まぎらわしい\n本文';
  const back = store.parse(store.serialize(s));
  assert.equal(back.beats[2], '＃# まぎらわしい\n本文');
  assert.equal(back.beats[3], '');
});

test('作る・1ビート直す・足す・一覧', () => {
  store.createStory('demo', 'デモ');
  assert.throws(() => store.createStory('demo', 'x'));
  store.updateBeat('demo', 'きっかけ', '手紙が届く');
  store.updateBeat('demo', 4, '差出人は死んだ父', 'append');
  store.updateBeat('demo', 'Midpoint', '偽りの勝利');
  const s = store.readStory('demo');
  assert.equal(s.beats[4], '手紙が届く\n\n差出人は死んだ父');
  assert.equal(s.filled, 2);
  assert.deepEqual(store.listStories(), [{ slug: 'demo', title: 'デモ', filled: 2 }]);
});

test('人が手で書いた Markdown も読める', () => {
  fs.writeFileSync(path.join(dir, 'hand.md'), '---\ntitle: 手書き\n---\n# 第一幕\n## きっかけ\n事件\n## Debate\n迷う\n');
  const s = store.readStory('hand');
  assert.equal(s.title, '手書き');
  assert.equal(s.beats[4], '事件');
  assert.equal(s.beats[5], '迷う');
});

test('へんなファイル名は断る', () => {
  assert.throws(() => store.readStory('../etc/passwd'));
  assert.throws(() => store.createStory('Bad Name', 'x'));
});
