'use client';
import { useCallback, useEffect, useState } from 'react';
import {
  createChapterAction, createEpisodeAction, deleteChapterAction, deleteEpisodeAction, moveChapterAction, moveEpisodeAction,
  updateChapterAction, updateEpisodeAction,
} from '@/app/actions';
import { ACTS, BEATS } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';
import { AutoTextarea, flash, toast, useDebounced, useLatest, usePlotSync } from './common';

type Ch = PlotFull['chapters'][number];
type Episode = { id: string; chapterId: string; title: string; body: string; beatNo: number | null; updatedAt: string; act: number };
type Sel = { type: 'episode'; id: string } | { type: 'chapter'; id: string } | null;

/**
 * 本文の画面。左に 幕 → 章 → 話 の木、右に選んだ話の原稿（章を選ぶと章の設定）。
 * 幕（第一幕〜第三幕）は最初からあって、その下に章（フォルダ）を作り、章の中に話を入れる。
 */
export function ChaptersWriter({ initial, initialEpisodeId }: { initial: PlotFull; initialEpisodeId: string | null }) {
  const plotId = initial.plot.id;
  const [chapters, setChapters] = useState(initial.chapters);
  const [foreshadows, setForeshadows] = useState(initial.foreshadows);
  const firstEpisode = initial.chapters.flatMap((c) => c.episodes)[0]?.id ?? null;
  const [sel, setSel] = useState<Sel>(initialEpisodeId ?? firstEpisode ? { type: 'episode', id: (initialEpisodeId ?? firstEpisode)! } : null);
  const [loaded, setEp] = useState<Episode | null>(null);
  const [dirty] = useState(() => new Set<string>());
  const ep = sel?.type === 'episode' && loaded?.id === sel.id ? loaded : null;
  const epRef = useLatest(ep);

  const load = useCallback(async (id: string) => {
    const r = await fetch(`/api/episodes/${id}`, { cache: 'no-store' });
    return r.ok ? ((await r.json()) as Episode) : null;
  }, []);

  const refresh = useCallback(async () => {
    const fresh: PlotFull = await fetch(`/api/plots/${plotId}`, { cache: 'no-store' }).then((r) => r.json());
    setChapters(fresh.chapters);
  }, [plotId]);

  useEffect(() => {
    if (sel?.type !== 'episode') return;
    dirty.clear();
    load(sel.id).then(setEp);
    const url = new URL(location.href);
    url.searchParams.set('e', sel.id);
    history.replaceState(null, '', url);
  }, [sel, load, dirty]);

  const save = useDebounced(async (key: string) => {
    const cur = epRef.current;
    if (!cur) return;
    const r = await updateEpisodeAction(cur.id, key === 'title' ? { title: cur.title } : { body: cur.body });
    if (r.ok) {
      dirty.delete(key);
      setChapters((list) => list.map((c) => ({
        ...c,
        episodes: c.episodes.map((e) => (e.id === cur.id ? { ...e, title: cur.title, chars: [...cur.body].length } : e)),
      })));
      toast('保存した');
    } else toast(r.error);
  }, 800);

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, async (fresh) => {
    setChapters(fresh.chapters);
    setForeshadows(fresh.foreshadows);
    const cur = epRef.current;
    if (!cur) return;
    const summary = fresh.chapters.flatMap((c) => c.episodes).find((e) => e.id === cur.id);
    if (!summary) { setSel(null); return; }
    if (summary.updatedAt === cur.updatedAt) return;
    const latest = await load(cur.id);
    if (!latest) return;
    setEp((now) => (now && now.id === latest.id ? {
      ...latest,
      title: dirty.has('title') ? now.title : latest.title,
      body: dirty.has('body') ? now.body : latest.body,
    } : now));
    if (!dirty.has('body') && latest.body !== cur.body) requestAnimationFrame(() => flash(document.querySelector('.manuscript')));
  });

  const addChapter = async (act: number) => {
    const title = prompt(`${ACTS[act - 1].name}に作る章の名前`, `第${chapters.length + 1}章`);
    if (!title) return;
    const r = await createChapterAction(plotId, title, act);
    if (!r.ok) return toast(r.error);
    await refresh();
    setSel({ type: 'chapter', id: r.value });
  };

  const addEpisode = async (chapterId: string) => {
    const n = (chapters.find((c) => c.id === chapterId)?.episodes.length ?? 0) + 1;
    const title = prompt('話の名前', `第${n}話`);
    if (!title) return;
    const r = await createEpisodeAction(chapterId, title);
    if (!r.ok) return toast(r.error);
    await refresh();
    setSel({ type: 'episode', id: r.value });
  };

  const selChapter = sel?.type === 'chapter' ? chapters.find((c) => c.id === sel.id) ?? null : null;
  const epChapter = ep ? chapters.find((c) => c.id === ep.chapterId) ?? null : null;
  const here = ep ? foreshadows.filter((f) => f.plantChapterId === ep.chapterId || f.payoffChapterId === ep.chapterId) : [];

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <div className="writer">
        <aside className="toc tree">
          {ACTS.map((a) => {
            const list = chapters.filter((c) => c.act === a.act);
            return (
              <section key={a.act} className={`tree-act a${a.act}`}>
                <h3>{a.name}</h3>
                {list.map((c) => (
                  <div key={c.id} className="tree-ch">
                    <button className={`tree-ch-title${sel?.type === 'chapter' && sel.id === c.id ? ' on' : ''}`} onClick={() => setSel({ type: 'chapter', id: c.id })}>
                      <span className="folder">▾</span>{c.title}<small>{c.episodes.length}話・{c.chars.toLocaleString()}字</small>
                    </button>
                    <ol>
                      {c.episodes.map((e) => (
                        <li key={e.id}>
                          <button className={sel?.type === 'episode' && sel.id === e.id ? 'on' : ''} onClick={() => setSel({ type: 'episode', id: e.id })}>
                            {e.title}
                            <small>{e.beatNo ? `${e.beatNo}. ${BEATS[e.beatNo - 1].name}・` : ''}{e.chars.toLocaleString()}字</small>
                          </button>
                        </li>
                      ))}
                      <li><button className="add-ep" onClick={() => addEpisode(c.id)}>＋ 話</button></li>
                    </ol>
                  </div>
                ))}
                <button className="add-ch" onClick={() => addChapter(a.act)}>＋ 章</button>
              </section>
            );
          })}
        </aside>

        {ep && epChapter ? (
          <article className="manuscript">
            <div className="crumb" style={{ marginBottom: 4 }}>{ACTS[epChapter.act - 1].name} / {epChapter.title}</div>
            <input className="chapter-title" value={ep.title}
              onChange={(e) => { setEp({ ...ep, title: e.target.value }); dirty.add('title'); save('title'); }} />
            <div className="meta-row">
              <select className="mini" value={ep.beatNo ?? ''} aria-label="ビート"
                onChange={async (e) => {
                  const beat = e.target.value ? Number(e.target.value) : null;
                  setEp({ ...ep, beatNo: beat });
                  const r = await updateEpisodeAction(ep.id, { beat });
                  toast(r.ok ? '保存した' : r.error);
                  refresh();
                }}>
                <option value="">ビート: なし</option>
                {BEATS.map((b) => <option key={b.no} value={b.no}>{b.no}. {b.name}</option>)}
              </select>
              <select className="mini" value={ep.chapterId} aria-label="章"
                onChange={async (e) => {
                  const r = await updateEpisodeAction(ep.id, { chapterId: e.target.value });
                  if (!r.ok) return toast(r.error);
                  toast('章を移した');
                  setEp({ ...ep, chapterId: e.target.value });
                  refresh();
                }}>
                {ACTS.map((a) => (
                  <optgroup key={a.act} label={a.name}>
                    {chapters.filter((c) => c.act === a.act).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                  </optgroup>
                ))}
              </select>
              <span>{[...ep.body].length.toLocaleString()}字</span>
              {here.map((f) => <span key={f.id} className="chip">{f.plantChapterId === ep.chapterId ? '張る' : '回収'}: {f.title}</span>)}
              <span className="grow" />
              <button className="btn small ghost" onClick={async () => { await moveEpisodeAction(ep.id, 'up'); refresh(); }} aria-label="上へ">↑</button>
              <button className="btn small ghost" onClick={async () => { await moveEpisodeAction(ep.id, 'down'); refresh(); }} aria-label="下へ">↓</button>
              <button className="btn small danger" onClick={async () => {
                if (!confirm(`話「${ep.title}」を消す？ 本文も消えて、もとに戻せない`)) return;
                await deleteEpisodeAction(ep.id);
                setSel({ type: 'chapter', id: ep.chapterId });
                refresh();
              }}>消す</button>
            </div>
            <AutoTextarea className="autosize body" value={ep.body} placeholder="本文を書く"
              onChange={(e) => { setEp({ ...ep, body: e.target.value }); dirty.add('body'); save('body'); }} />
          </article>
        ) : selChapter ? (
          <article className="manuscript">
            <div className="crumb" style={{ marginBottom: 4 }}>章</div>
            <input className="chapter-title" value={selChapter.title} key={selChapter.id}
              onChange={(e) => setChapters((l) => l.map((c) => (c.id === selChapter.id ? { ...c, title: e.target.value } : c)))}
              onBlur={async (e) => { const r = await updateChapterAction(selChapter.id, { title: e.target.value }); toast(r.ok ? '保存した' : r.error); }} />
            <div className="meta-row">
              <select className="mini" value={selChapter.act} aria-label="幕"
                onChange={async (e) => { const r = await updateChapterAction(selChapter.id, { act: Number(e.target.value) }); toast(r.ok ? '幕を移した' : r.error); refresh(); }}>
                {ACTS.map((a) => <option key={a.act} value={a.act}>{a.name}</option>)}
              </select>
              <span>{selChapter.episodes.length}話・{selChapter.chars.toLocaleString()}字</span>
              <span className="grow" />
              <button className="btn small ghost" onClick={async () => { await moveChapterAction(selChapter.id, 'up'); refresh(); }} aria-label="上へ">↑</button>
              <button className="btn small ghost" onClick={async () => { await moveChapterAction(selChapter.id, 'down'); refresh(); }} aria-label="下へ">↓</button>
              <button className="btn small danger" onClick={async () => {
                if (!confirm(`章「${selChapter.title}」を消す？ 中の話（${selChapter.episodes.length}話）も消えて、もとに戻せない`)) return;
                await deleteChapterAction(selChapter.id);
                setSel(null);
                refresh();
              }}>章を消す</button>
            </div>
            <ol className="ep-list">
              {selChapter.episodes.map((e, i) => (
                <li key={e.id}><button onClick={() => setSel({ type: 'episode', id: e.id })}>第{i + 1}話　{e.title}<small>{e.chars.toLocaleString()}字</small></button></li>
              ))}
            </ol>
            <button className="btn small" onClick={() => addEpisode(selChapter.id)}>＋ この章に話を足す</button>
          </article>
        ) : (
          <div className="empty panel">
            <p>左の「＋ 章」で幕の下に章を作って、章の中に「＋ 話」で本文を書く。話が1つだけなら、章＝本文として使える。</p>
          </div>
        )}
      </div>
    </main>
  );
}
