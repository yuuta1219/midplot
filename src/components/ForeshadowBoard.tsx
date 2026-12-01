'use client';
import { useEffect, useRef, useState } from 'react';
import { addForeshadowAction, deleteForeshadowAction, updateForeshadowAction } from '@/app/actions';
import { ACTS, BEATS } from '@/lib/beats';
import { inStoryOrder, type Side } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';
import { AutoTextarea, flash, toast, useDebounced, useLatest, usePlotSync } from './common';
import { ForeshadowChart } from './ForeshadowChart';

type F = PlotFull['foreshadows'][number];
type Filter = 'all' | 'open' | 'resolved';

/** 張る／回収する場所を、ビート・カード・章の3つの単位でそれぞれ選ぶ */
function PlaceRow({ f, side, chapters, scenes, onChange }: {
  f: F; side: Side; chapters: PlotFull['chapters']; scenes: PlotFull['scenes'];
  onChange: (p: Partial<F>) => void;
}) {
  const beat = side === 'plant' ? f.plantBeat : f.payoffBeat;
  const sceneId = side === 'plant' ? f.plantSceneId : f.payoffSceneId;
  const chapterId = side === 'plant' ? f.plantChapterId : f.payoffChapterId;
  const ordered = inStoryOrder(scenes);
  return (
    <div className="place-row">
      <span className={`place-side ${side}`}><i />{side === 'plant' ? '張る' : '回収'}</span>
      <select className="mini" value={beat ?? ''} aria-label={`${side === 'plant' ? '張る' : '回収する'}ビート`}
        onChange={(e) => onChange({ [`${side}Beat`]: e.target.value ? Number(e.target.value) : null })}>
        <option value="">ビート: 未定</option>
        {BEATS.map((b) => <option key={b.no} value={b.no}>{b.no}. {b.name}</option>)}
      </select>
      <select className="mini" value={sceneId ?? ''} aria-label={`${side === 'plant' ? '張る' : '回収する'}カード`}
        onChange={(e) => onChange({ [`${side}SceneId`]: e.target.value || null })}>
        <option value="">カード: 未定</option>
        {ordered.map((c, i) => <option key={c.id} value={c.id}>#{i + 1} {c.title}</option>)}
      </select>
      <select className="mini" value={chapterId ?? ''} aria-label={`${side === 'plant' ? '張る' : '回収する'}章`}
        onChange={(e) => onChange({ [`${side}ChapterId`]: e.target.value || null })}>
        <option value="">章: 未定</option>
        {ACTS.map((a) => (
          <optgroup key={a.act} label={a.name}>
            {chapters.filter((c) => c.act === a.act).map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </optgroup>
        ))}
      </select>
    </div>
  );
}

export function ForeshadowBoard({ initial }: { initial: PlotFull }) {
  const plotId = initial.plot.id;
  const [list, setList] = useState(initial.foreshadows);
  const [chapters, setChapters] = useState(initial.chapters);
  const [scenes, setScenes] = useState(initial.scenes);
  const [filter, setFilter] = useState<Filter>('all');
  const [newTitle, setNewTitle] = useState('');
  const [view, setView] = useState<'chart' | 'list'>('chart');
  const [editingId, setEditingId] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  // 下のパネルの工程表から来たとき（?f=<id>）は、その伏線の編集を開く
  useEffect(() => {
    const f = new URLSearchParams(location.search).get('f');
    // eslint-disable-next-line react-hooks/set-state-in-effect -- URL は描画のあとでしか読めない
    if (f) setEditingId(f);
  }, []);
  useEffect(() => {
    if (editingId && !dlg.current?.open) dlg.current?.showModal();
    if (!editingId && dlg.current?.open) dlg.current.close();
  }, [editingId]);
  const [dirty] = useState(() => new Set<string>()); // 打っている途中の伏線（外の変更で上書きしない）
  const listRef = useLatest(list);

  const patch = (id: string, p: Partial<F>) => setList((l) => l.map((f) => (f.id === id ? { ...f, ...p } : f)));

  const saveText = useDebounced(async (id: string) => {
    const f = listRef.current.find((x) => x.id === id);
    if (!f) return;
    const r = await updateForeshadowAction(id, { title: f.title, detail: f.detail });
    if (r.ok) { dirty.delete(id); toast('保存した'); } else toast(r.error);
  });

  const saveNow = async (id: string, input: Parameters<typeof updateForeshadowAction>[1]) => {
    const r = await updateForeshadowAction(id, input);
    toast(r.ok ? '保存した' : r.error);
  };

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    setChapters(fresh.chapters);
    setScenes(fresh.scenes);
    const old = new Map(listRef.current.map((f) => [f.id, f]));
    const changed: string[] = [];
    setList(fresh.foreshadows.map((f) => {
      const o = old.get(f.id);
      if (o && dirty.has(f.id)) return { ...f, title: o.title, detail: o.detail };
      if (!o || o.updatedAt !== f.updatedAt) changed.push(f.id);
      return f;
    }));
    requestAnimationFrame(() => changed.forEach((id) => flash(document.querySelector(`[data-fs="${id}"]`))));
  });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const r = await addForeshadowAction(plotId, { title: newTitle });
    if (!r.ok) return toast(r.error);
    const now = new Date().toISOString();
    setList((l) => [...l, { id: r.value, plotId, title: newTitle.trim(), detail: '', plantChapterId: null, plantBeat: null, plantSceneId: null, payoffChapterId: null, payoffBeat: null, payoffSceneId: null, status: 'open', createdAt: now, updatedAt: now }]);
    setNewTitle('');
  };

  const open = list.filter((f) => f.status === 'open').length;
  const shown = list.filter((f) => filter === 'all' || f.status === filter);
  const editingF = list.find((f) => f.id === editingId) ?? null;

  /** 1本の伏線の編集欄（一覧と、工程表のダイアログの両方で使う） */
  const item = (f: F) => (
    <div key={f.id} data-fs={f.id} className={`fs${f.status === 'resolved' ? ' resolved' : ''}`}>
      <button className="check" title={f.status === 'resolved' ? '未回収にもどす' : '回収した'}
        onClick={() => { const status = f.status === 'resolved' ? 'open' : 'resolved'; patch(f.id, { status }); saveNow(f.id, { status }); }}>
        {f.status === 'resolved' ? '✓' : ''}
      </button>
      <div>
        <input className="t" value={f.title}
          onChange={(e) => { patch(f.id, { title: e.target.value }); dirty.add(f.id); saveText(f.id); }} />
        <AutoTextarea className="autosize d" style={{ minHeight: '1.5em' }} value={f.detail} placeholder="メモ（どう張って、どう回収するか）"
          onChange={(e) => { patch(f.id, { detail: e.target.value }); dirty.add(f.id); saveText(f.id); }} />
        <div className="places">
          <PlaceRow f={f} side="plant" chapters={chapters} scenes={scenes} onChange={(p) => { patch(f.id, p); saveNow(f.id, p); }} />
          <PlaceRow f={f} side="payoff" chapters={chapters} scenes={scenes} onChange={(p) => { patch(f.id, p); saveNow(f.id, p); }} />
        </div>
      </div>
      <button className="btn small danger" onClick={async () => {
        if (!confirm(`伏線「${f.title}」を消す？`)) return;
        await deleteForeshadowAction(f.id);
        setList((l) => l.filter((x) => x.id !== f.id));
        setEditingId(null);
      }}>消す</button>
    </div>
  );

  return (
    <main className={`page${view === 'list' ? ' narrow' : ''}`} style={{ paddingTop: 20 }}>
      <div className="fs-toolbar">
        <div className="filter" style={{ margin: 0 }}>
          {(['chart', 'list'] as const).map((v) => (
            <button key={v} className={`btn small${view === v ? ' on' : ''}`} onClick={() => setView(v)}>{v === 'chart' ? '工程表' : '一覧'}</button>
          ))}
        </div>
        <form onSubmit={add} style={{ display: 'flex', gap: 8, flex: 1, maxWidth: 560 }}>
          <input className="field" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="新しい伏線（例: 氷室の靴の白い砂）" />
          <button className="btn primary">足す</button>
        </form>
      </div>

      <div className="filter">
        {([['all', `すべて ${list.length}`], ['open', `未回収 ${open}`], ['resolved', `回収ずみ ${list.length - open}`]] as const).map(([k, label]) => (
          <button key={k} className={`btn small${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="empty panel"><p>{list.length ? 'ここに出る伏線はない' : 'まだ伏線がない。上から足すか、Claude に「この章の伏線を登録して」と頼んでね。'}</p></div>
      ) : view === 'chart' ? (
        <ForeshadowChart list={shown} chapters={chapters} scenes={scenes} onPick={setEditingId} />
      ) : (
        <div className="fs-list">{shown.map(item)}</div>
      )}

      <dialog ref={dlg} className="panel fs-dialog" onClose={() => setEditingId(null)}>
        {editingF && item(editingF)}
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="btn" onClick={() => setEditingId(null)}>閉じる</button>
        </div>
      </dialog>
    </main>
  );
}
