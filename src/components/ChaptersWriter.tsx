'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createChapterAction, deleteChapterAction, moveChapterAction, updateChapterAction } from '@/app/actions';
import { BEATS, beatLabel } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';
import { AutoTextarea, flash, toast, useDebounced, useLatest, usePlotSync } from './common';

type Chapter = { id: string; title: string; body: string; beatNo: number | null; updatedAt: string };

export function ChaptersWriter({ initial, initialChapterId }: { initial: PlotFull; initialChapterId: string | null }) {
  const plotId = initial.plot.id;
  const [chapters, setChapters] = useState(initial.chapters);
  const [foreshadows, setForeshadows] = useState(initial.foreshadows);
  const [selected, setSelected] = useState<string | null>(initialChapterId);
  const [loaded, setCh] = useState<Chapter | null>(null);
  const dirty = useRef(new Set<string>());
  const chRef = useLatest(loaded && loaded.id === selected ? loaded : null);

  const load = useCallback(async (id: string) => {
    const r = await fetch(`/api/chapters/${id}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()) as Chapter;
  }, []);

  useEffect(() => {
    if (!selected) return;
    dirty.current.clear();
    load(selected).then(setCh);
    const url = new URL(location.href);
    url.searchParams.set('c', selected);
    history.replaceState(null, '', url);
  }, [selected, load]);

  const save = useDebounced(async (key: string) => {
    const cur = chRef.current;
    if (!cur) return;
    const r = await updateChapterAction(cur.id, key === 'title' ? { title: cur.title } : { body: cur.body });
    if (r.ok) {
      dirty.current.delete(key);
      setChapters((list) => list.map((c) => (c.id === cur.id ? { ...c, title: cur.title, chars: [...cur.body].length } : c)));
      toast('保存した');
    } else toast(r.error);
  }, 800);

  // Claude が直したら、打っていない欄だけ取りこむ
  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, async (fresh) => {
    setChapters(fresh.chapters);
    setForeshadows(fresh.foreshadows);
    const cur = chRef.current;
    if (!cur) return;
    if (!fresh.chapters.some((c) => c.id === cur.id)) { setSelected(fresh.chapters[0]?.id ?? null); return; }
    const summary = fresh.chapters.find((c) => c.id === cur.id)!;
    if (summary.updatedAt === cur.updatedAt) return;
    const latest = await load(cur.id);
    if (!latest) return;
    setCh((now) => now && now.id === latest.id ? {
      ...latest,
      title: dirty.current.has('title') ? now.title : latest.title,
      body: dirty.current.has('body') ? now.body : latest.body,
    } : now);
    if (!dirty.current.has('body') && latest.body !== cur.body) requestAnimationFrame(() => flash(document.querySelector('.manuscript')));
  });

  const addChapter = async () => {
    const title = prompt('章のタイトル', `第${chapters.length + 1}章`);
    if (!title) return;
    const r = await createChapterAction(plotId, title, null);
    if (!r.ok) return toast(r.error);
    setChapters((l) => [...l, { id: r.value, title, position: (l.at(-1)?.position ?? 0) + 1, beatNo: null, chars: 0, plotId, createdAt: '', updatedAt: '' }]);
    setSelected(r.value);
  };

  const move = async (dir: 'up' | 'down') => {
    if (!ch) return;
    await moveChapterAction(ch.id, dir);
    setChapters((l) => {
      const i = l.findIndex((c) => c.id === ch.id);
      const j = dir === 'up' ? i - 1 : i + 1;
      if (j < 0 || j >= l.length) return l;
      const next = [...l];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const remove = async () => {
    if (!ch || !confirm(`「${ch.title}」を消す？ 本文も消えて、もとに戻せない`)) return;
    await deleteChapterAction(ch.id);
    const rest = chapters.filter((c) => c.id !== ch.id);
    setChapters(rest);
    setSelected(rest[0]?.id ?? null);
  };

  const ch = loaded && loaded.id === selected ? loaded : null;
  const here = ch ? foreshadows.filter((f) => f.plantChapterId === ch.id || f.payoffChapterId === ch.id) : [];

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <div className="writer">
        <aside className="toc">
          <ol>
            {chapters.map((c) => (
              <li key={c.id}>
                <button className={c.id === selected ? 'on' : ''} onClick={() => setSelected(c.id)}>
                  {c.title}
                  <small>{c.beatNo ? `${beatLabel(c.beatNo)}・` : ''}{c.chars.toLocaleString()}字</small>
                </button>
              </li>
            ))}
          </ol>
          <button className="btn small" onClick={addChapter}>＋ 章を足す</button>
        </aside>

        {ch ? (
          <article className="manuscript">
            <input className="chapter-title" value={ch.title}
              onChange={(e) => { setCh({ ...ch, title: e.target.value }); dirty.current.add('title'); save('title'); }} />
            <div className="meta-row">
              <select className="mini" value={ch.beatNo ?? ''} aria-label="ビート"
                onChange={async (e) => {
                  const beat = e.target.value ? Number(e.target.value) : null;
                  setCh({ ...ch, beatNo: beat });
                  setChapters((l) => l.map((c) => (c.id === ch.id ? { ...c, beatNo: beat } : c)));
                  const r = await updateChapterAction(ch.id, { beat });
                  toast(r.ok ? '保存した' : r.error);
                }}>
                <option value="">ビート: なし</option>
                {BEATS.map((b) => <option key={b.no} value={b.no}>{b.no}. {b.name}</option>)}
              </select>
              <span>{[...ch.body].length.toLocaleString()}字</span>
              {here.map((f) => (
                <span key={f.id} className="chip">{f.plantChapterId === ch.id ? '張る' : '回収'}: {f.title}</span>
              ))}
              <span className="grow" />
              <button className="btn small ghost" onClick={() => move('up')} aria-label="上へ">↑</button>
              <button className="btn small ghost" onClick={() => move('down')} aria-label="下へ">↓</button>
              <button className="btn small danger" onClick={remove}>消す</button>
            </div>
            <AutoTextarea className="autosize body" value={ch.body} placeholder="本文を書く"
              onChange={(e) => { setCh({ ...ch, body: e.target.value }); dirty.current.add('body'); save('body'); }} />
          </article>
        ) : (
          <div className="empty panel">
            <p>まだ章がない。「＋ 章を足す」から作るか、Claude に「1章を書いて」と頼んでね。</p>
          </div>
        )}
      </div>
    </main>
  );
}
