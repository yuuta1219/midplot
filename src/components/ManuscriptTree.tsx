'use client';
import { useEffect, useRef, useState } from 'react';
import { BEATS, MEMO_ACT, SECTIONS } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';

type Ch = PlotFull['chapters'][number];
export type TreeSel = { type: 'episode'; id: string } | { type: 'chapter'; id: string } | null;
type Drag = { kind: 'chapter' | 'episode'; id: string } | null;
/** 落とす先。before が null なら、その幕／章のいちばんうしろ */
type Drop = { kind: 'chapter'; act: number; before: string | null } | { kind: 'episode'; chapterId: string; before: string | null } | null;

/** その場で名前を打つ入力欄。Enter で決定、Esc でやめる */
function InlineName({ initial, placeholder, onDone, onCancel }: { initial: string; placeholder: string; onDone: (v: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [v, setV] = useState(initial);
  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);
  return (
    <form className="inline-name" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onDone(v.trim()); }}>
      <input ref={ref} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Escape') onCancel(); }} onBlur={() => (v.trim() && v !== initial ? onDone(v.trim()) : onCancel())} />
      <span className="inline-hint">Enter で作る・Esc でやめる</span>
    </form>
  );
}

/**
 * 本文の木。幕（とメモ）→ 章 → 話。
 * 章も話もドラッグで動かせる。章・話の追加は、その場で名前を打つ。
 */
export function ManuscriptTree({ chapters, sel, onSelect, onCreateChapter, onCreateEpisode, onMoveChapter, onMoveEpisode }: {
  chapters: Ch[];
  sel: TreeSel;
  onSelect: (s: TreeSel) => void;
  onCreateChapter: (act: number, title: string) => void;
  onCreateEpisode: (chapterId: string, title: string) => void;
  onMoveChapter: (id: string, act: number, before: string | null) => void;
  onMoveEpisode: (id: string, chapterId: string, before: string | null) => void;
}) {
  const [drag, setDrag] = useState<Drag>(null);
  const [drop, setDrop] = useState<Drop>(null);
  const [adding, setAdding] = useState<{ kind: 'chapter'; act: number } | { kind: 'episode'; chapterId: string } | null>(null);
  const [closed, setClosed] = useState<Set<string>>(() => new Set()); // たたんだ章

  const end = () => { setDrag(null); setDrop(null); };
  const over = (target: Drop) => (e: React.DragEvent) => {
    if (!drag || !target || drag.kind !== target.kind) return;
    e.preventDefault(); e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDrop(target);
  };
  const doDrop = (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    if (drag && drop) {
      if (drag.kind === 'chapter' && drop.kind === 'chapter' && drop.before !== drag.id) onMoveChapter(drag.id, drop.act, drop.before);
      if (drag.kind === 'episode' && drop.kind === 'episode' && drop.before !== drag.id) onMoveEpisode(drag.id, drop.chapterId, drop.before);
    }
    end();
  };
  const isDrop = (t: NonNullable<Drop>) => JSON.stringify(drop) === JSON.stringify(t);
  const startDrag = (kind: 'chapter' | 'episode', id: string) => (e: React.DragEvent) => {
    e.stopPropagation();
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    setDrag({ kind, id });
  };

  const storyCount = chapters.filter((c) => c.act !== MEMO_ACT).length;

  return (
    <nav className="mtree" aria-label="本文の目次" onDragEnd={end}>
      {SECTIONS.map((a) => {
        const list = chapters.filter((c) => c.act === a.act);
        const memo = a.act === MEMO_ACT;
        const endTarget = { kind: 'chapter' as const, act: a.act, before: null };
        return (
          <section key={a.act} className={`mt-act a${a.act}${memo ? ' memo' : ''}${drag?.kind === 'chapter' && isDrop(endTarget) ? ' drop-end' : ''}`}
            onDragOver={over(endTarget)} onDrop={doDrop}>
            <header className="mt-act-head">
              <h3>{a.name}</h3>
              {memo && <span className="mt-act-note">物語の外（設定・資料・ボツ稿）</span>}
              <button className="mt-icon" title={memo ? 'メモのフォルダを作る' : `${a.name}に章を作る`} aria-label={memo ? 'フォルダを作る' : '章を作る'}
                onClick={() => setAdding({ kind: 'chapter', act: a.act })}>＋</button>
            </header>

            {list.map((c) => {
              const open = !closed.has(c.id);
              const chTarget = { kind: 'chapter' as const, act: a.act, before: c.id };
              const epEnd = { kind: 'episode' as const, chapterId: c.id, before: null };
              return (
                <div key={c.id} className={`mt-ch${drag?.id === c.id ? ' dragging' : ''}${isDrop(chTarget) ? ' drop-before' : ''}`}
                  onDragOver={over(chTarget)} onDrop={doDrop}>
                  <div className={`mt-row mt-ch-row${sel?.type === 'chapter' && sel.id === c.id ? ' on' : ''}${drag?.kind === 'episode' && isDrop(epEnd) ? ' drop-into' : ''}`}
                    draggable onDragStart={startDrag('chapter', c.id)}
                    onDragOver={drag?.kind === 'episode' ? over(epEnd) : undefined}>
                    <span className="mt-grip" aria-hidden>⠿</span>
                    <button className={`mt-fold${open ? '' : ' closed'}`} aria-label={open ? 'たたむ' : 'ひらく'} aria-expanded={open}
                      onClick={() => setClosed((s) => { const n = new Set(s); if (open) n.add(c.id); else n.delete(c.id); return n; })}>
                      <svg viewBox="0 0 12 12" aria-hidden><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                    <button className="mt-label" onClick={() => onSelect({ type: 'chapter', id: c.id })}>
                      <span className="mt-title">{c.title}</span>
                      <span className="mt-sub">{c.episodes.length}話・{c.chars.toLocaleString()}字</span>
                    </button>
                    <button className="mt-icon" title="この章に話を書く" aria-label="話を書く" onClick={() => { setClosed((s) => { const n = new Set(s); n.delete(c.id); return n; }); setAdding({ kind: 'episode', chapterId: c.id }); }}>＋</button>
                  </div>

                  {open && (
                    <ol className={`mt-eps${drag?.kind === 'episode' && isDrop(epEnd) ? ' drop-end' : ''}`} onDragOver={over(epEnd)} onDrop={doDrop}>
                      {c.episodes.map((e) => {
                        const epTarget = { kind: 'episode' as const, chapterId: c.id, before: e.id };
                        return (
                          <li key={e.id} className={`mt-row mt-ep${sel?.type === 'episode' && sel.id === e.id ? ' on' : ''}${drag?.id === e.id ? ' dragging' : ''}${isDrop(epTarget) ? ' drop-before' : ''}`}
                            draggable onDragStart={startDrag('episode', e.id)} onDragOver={over(epTarget)} onDrop={doDrop}>
                            <span className="mt-grip" aria-hidden>⠿</span>
                            <button className="mt-label" onClick={() => onSelect({ type: 'episode', id: e.id })}>
                              <span className="mt-title">{e.title}</span>
                              <span className="mt-sub">{e.beatNo ? `${e.beatNo}. ${BEATS[e.beatNo - 1].name}・` : ''}{e.chars.toLocaleString()}字</span>
                            </button>
                          </li>
                        );
                      })}
                      {adding?.kind === 'episode' && adding.chapterId === c.id ? (
                        <li className="mt-adding">
                          <InlineName initial={`第${c.episodes.length + 1}話`} placeholder="話の名前"
                            onDone={(v) => { setAdding(null); onCreateEpisode(c.id, v); }} onCancel={() => setAdding(null)} />
                        </li>
                      ) : (
                        <li><button className="mt-add ep" onClick={() => setAdding({ kind: 'episode', chapterId: c.id })}><i>＋</i>話を書く</button></li>
                      )}
                    </ol>
                  )}
                </div>
              );
            })}

            {adding?.kind === 'chapter' && adding.act === a.act ? (
              <div className="mt-adding">
                <InlineName initial={memo ? '設定メモ' : `第${storyCount + 1}章`} placeholder={memo ? 'フォルダの名前' : '章の名前'}
                  onDone={(v) => { setAdding(null); onCreateChapter(a.act, v); }} onCancel={() => setAdding(null)} />
              </div>
            ) : (
              <button className={`mt-add ch${list.length === 0 ? ' empty' : ''}`} onClick={() => setAdding({ kind: 'chapter', act: a.act })}>
                <i>＋</i>{memo ? 'メモのフォルダを作る' : `${a.name}に章を作る`}
              </button>
            )}
          </section>
        );
      })}
      <p className="mt-help">章も話も、ドラッグで並べかえ・移動できる</p>
    </nav>
  );
}
