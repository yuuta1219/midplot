// 話（story）を Markdown ファイルとして読み書きする。ファイルが本体。
import fs from 'node:fs';
import path from 'node:path';
import { ACTS, BEATS, findBeat } from './beats.mjs';

export function storiesDir() {
  return path.resolve(process.env.MIDPLOT_DIR || path.join(import.meta.dirname, '..', 'stories'));
}

const SLUG = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function checkSlug(slug) {
  if (!SLUG.test(String(slug))) {
    throw new Error(`ファイル名は英小文字・数字・ハイフンだけ（例: my-story）: ${slug}`);
  }
  return String(slug);
}

const fileOf = (slug) => path.join(storiesDir(), `${checkSlug(slug)}.md`);

function unquote(v) {
  v = v.trim();
  if (v.startsWith('"')) {
    try { return JSON.parse(v); } catch { /* そのまま */ }
  }
  return v;
}

export function emptyBeats() {
  return Object.fromEntries(BEATS.map((b) => [b.id, '']));
}

/** Markdown → { title, logline, beats: {1: '...', ...} } */
export function parse(md) {
  let title = '';
  let logline = '';
  const beats = emptyBeats();
  let body = String(md).replace(/\r\n/g, '\n');

  const fm = body.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fm) {
    for (const line of fm[1].split('\n')) {
      const m = line.match(/^(\w+):\s*(.*)$/);
      if (!m) continue;
      if (m[1] === 'title') title = unquote(m[2]);
      if (m[1] === 'logline') logline = unquote(m[2]);
    }
    body = body.slice(fm[0].length);
  }

  let cur = null;
  const buf = {};
  for (const line of body.split('\n')) {
    const h = line.match(/^##\s+(?:\d+\.\s*)?(.+?)\s*$/);
    if (h) {
      const b = findBeat(h[1]);
      cur = b ? b.id : null;
      if (b) buf[b.id] = [];
      continue;
    }
    if (/^#\s/.test(line)) { cur = null; continue; }
    if (cur) buf[cur].push(line);
  }
  for (const id of Object.keys(buf)) beats[id] = buf[id].join('\n').trim();
  return { title, logline, beats };
}

// 本文の行頭の # は見出しとして読まれてしまうので、全角の ＃ にしておく
const safeText = (t) => String(t ?? '').replace(/\r\n/g, '\n').trim().replace(/^#/gm, '＃');

/** { title, logline, beats } → Markdown */
export function serialize({ title, logline, beats }) {
  const out = ['---', `title: ${JSON.stringify(title ?? '')}`, `logline: ${JSON.stringify(logline ?? '')}`, '---', ''];
  for (const a of ACTS) {
    out.push(`# ${a.name}`, '');
    for (const b of BEATS.filter((x) => x.act === a.act)) {
      out.push(`## ${b.id}. ${b.name}`, '');
      const t = safeText(beats?.[b.id]);
      if (t) out.push(t, '');
    }
  }
  return out.join('\n');
}

function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

export function listStories() {
  const dir = storiesDir();
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md') && SLUG.test(f.slice(0, -3)))
    .map((f) => {
      const slug = f.slice(0, -3);
      const s = readStory(slug);
      return { slug, title: s.title || slug, filled: s.filled };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

export function storyExists(slug) {
  return fs.existsSync(fileOf(slug));
}

export function readStory(slug) {
  const file = fileOf(slug);
  if (!fs.existsSync(file)) throw new Error(`話が見つからない: ${slug}`);
  const s = parse(fs.readFileSync(file, 'utf8'));
  const filled = BEATS.filter((b) => s.beats[b.id]).length;
  return { slug, ...s, filled };
}

export function createStory(slug, title, logline = '') {
  const file = fileOf(slug);
  if (fs.existsSync(file)) throw new Error(`もうある: ${slug}`);
  writeAtomic(file, serialize({ title: title || slug, logline, beats: emptyBeats() }));
  return readStory(slug);
}

export function updateInfo(slug, { title, logline } = {}) {
  const s = readStory(slug);
  if (title !== undefined) s.title = String(title);
  if (logline !== undefined) s.logline = String(logline);
  writeAtomic(fileOf(slug), serialize(s));
  return readStory(slug);
}

/** mode: 'replace'（書きかえ）| 'append'（うしろに足す） */
export function updateBeat(slug, ref, text, mode = 'replace') {
  const b = findBeat(ref);
  if (!b) throw new Error(`ビートが見つからない: ${ref}（1〜15 の番号か名前）`);
  const s = readStory(slug);
  const prev = s.beats[b.id];
  s.beats[b.id] = mode === 'append' && prev ? `${prev}\n\n${String(text ?? '').trim()}` : String(text ?? '');
  writeAtomic(fileOf(slug), serialize(s));
  return { beat: b, text: readStory(slug).beats[b.id] };
}
