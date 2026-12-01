'use client';
import { useState } from 'react';
import { moveSceneAction } from '@/app/actions';
import { BEATS } from '@/lib/beats';
import { placeBeat } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';
import { flash, toast, usePlotSync } from './common';
import { CharacterChips } from './CharacterBits';
import { ForeshadowChips } from './ForeshadowChips';
import { useViewPrefs, ViewMenu } from './view-prefs';
import { SceneEditor, sceneWhen, type EditTarget, type SceneData } from './SceneEditor';

// Save the Cat のボードは4段（だいたい10枚ずつ・合わせて40枚）
const LANES = [
  { label: '第一幕', act: 1, beats: [1, 2, 3, 4, 5] },
  { label: '第二幕 前半', act: 2, beats: [6, 7, 8, 9] },
  { label: '第二幕 後半', act: 2, beats: [10, 11, 12] },
  { label: '第三幕', act: 3, beats: [13, 14, 15] },
];

/** 語り順（ビート → 中の順番。未配置は最後）にならべる */
function inStoryOrder(list: SceneData[]) {
  return [...list].sort((a, b) => (a.beatNo ?? 99) - (b.beatNo ?? 99) || a.position - b.position);
}

export function SceneBoard({ initial }: { initial: PlotFull }) {
  const plotId = initial.plot.id;
  const [scenes, setScenes] = useState(initial.scenes);
  const [foreshadows, setForeshadows] = useState(initial.foreshadows);
  const [chapters, setChapters] = useState(initial.chapters);
  const [characters, setCharacters] = useState(initial.characters);
  const [prefs, togglePref] = useViewPrefs('board');
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropAt, setDropAt] = useState<string | null>(null); // "card:<id>" か "beat:<no>"

  const refresh = async () => {
    const fresh: PlotFull = await fetch(`/api/plots/${plotId}`, { cache: 'no-store' }).then((r) => r.json());
    setScenes(fresh.scenes);
  };

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    const old = new Map(scenes.map((s) => [s.id, s]));
    const changed = fresh.scenes.filter((s) => old.get(s.id)?.updatedAt !== s.updatedAt).map((s) => s.id);
    setScenes(fresh.scenes);
    setForeshadows(fresh.foreshadows);
    setChapters(fresh.chapters);
    setCharacters(fresh.characters);
    requestAnimationFrame(() => changed.forEach((id) => flash(document.querySelector(`[data-scene="${id}"]`))));
  });

  /** 画面の上ですぐ動かしてから保存する */
  const move = async (id: string, beat: number | null, beforeId: string | null) => {
    if (id === beforeId) return;
    setScenes((list) => {
      const moving = list.find((s) => s.id === id);
      if (!moving) return list;
      const lane = inStoryOrder(list.filter((s) => s.beatNo === beat && s.id !== id));
      let at = beforeId ? lane.findIndex((s) => s.id === beforeId) : lane.length;
      if (at < 0) at = lane.length;
      lane.splice(at, 0, { ...moving, beatNo: beat });
      const renumbered = new Map(lane.map((s, i) => [s.id, { ...s, position: i + 1 }]));
      return list.map((s) => renumbered.get(s.id) ?? s);
    });
    const r = await moveSceneAction(id, beat, beforeId);
    if (!r.ok) { toast(r.error); refresh(); }
  };

  const ordered = inStoryOrder(scenes);
  const storyNo = new Map(ordered.map((s, i) => [s.id, i + 1]));
  const placed = scenes.filter((s) => s.beatNo !== null).length;
  const loose = ordered.filter((s) => s.beatNo === null);

  const dropProps = (key: string, beat: number | null, beforeId: string | null) => ({
    onDragOver: (e: React.DragEvent) => { if (!dragId) return; e.preventDefault(); e.stopPropagation(); setDropAt(key); },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault(); e.stopPropagation();
      if (dragId) move(dragId, beat, beforeId);
      setDragId(null); setDropAt(null);
    },
  });

  const card = (s: SceneData) => {
    const showMeta = (prefs.mood && s.mood !== null) || (prefs.emotion && (s.emotion || s.conflict));
    return (
      <article key={s.id} data-scene={s.id} draggable
        className={`scard${dragId === s.id ? ' dragging' : ''}${dropAt === `card:${s.id}` ? ' drop-before' : ''}`}
        onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDragId(s.id); }}
        onDragEnd={() => { setDragId(null); setDropAt(null); }}
        onClick={() => setEditing({ scene: s })}
        {...dropProps(`card:${s.id}`, s.beatNo, s.id)}>
        <div className="scard-top">
          <span className="no">#{storyNo.get(s.id)}</span>
          {prefs.when && sceneWhen(s) && <span className="when">{sceneWhen(s)}</span>}
        </div>
        <div className="scard-title">{s.title}</div>
        {prefs.summary && s.summary && <div className="scard-sum">{s.summary}</div>}
        {prefs.characters && <CharacterChips plotId={plotId} ids={s.characterIds} povId={s.povCharacterId} characters={characters} />}
        {showMeta && (
          <div className="scard-meta">
            {prefs.mood && s.mood !== null && <span className={s.mood > 0 ? 'pos' : s.mood < 0 ? 'neg' : ''}>気持ち {s.mood > 0 ? '+' : ''}{s.mood}</span>}
            {prefs.emotion && s.emotion && <span>{s.emotion}</span>}
            {prefs.emotion && s.conflict && <span>{s.conflict}</span>}
          </div>
        )}
        {prefs.foreshadows && (
          <ForeshadowChips plotId={plotId} items={[
            ...foreshadows.filter((f) => f.plantSceneId === s.id).map((f) => ({ f, side: 'plant' as const })),
            ...foreshadows.filter((f) => f.payoffSceneId === s.id).map((f) => ({ f, side: 'payoff' as const })),
          ]} />
        )}
      </article>
    );
  };

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <div className="progress" style={{ marginTop: 0 }}>
        <div className="segs" style={{ maxWidth: 260 }}>
          {Array.from({ length: 40 }, (_, i) => <i key={i} className={i < placed ? 'on a2' : ''} />)}
        </div>
        <span>40枚中 {placed} 枚をボードに置いた</span>
        <span style={{ flex: 1 }} />
        <span className="muted board-hint" style={{ fontSize: 12 }}>ドラッグで動かす・クリックで直す</span>
        <ViewMenu view="board" prefs={prefs} toggle={togglePref} />
      </div>

      <div className="lanes">
        {LANES.map((lane) => (
          <section key={lane.label} className={`lane a${lane.act}`}>
            <h2>{lane.label}</h2>
            <div className="lane-cols" style={{ gridTemplateColumns: `repeat(${lane.beats.length}, minmax(150px, 1fr))` }}>
              {lane.beats.map((no) => {
                const b = BEATS[no - 1];
                const list = ordered.filter((s) => s.beatNo === no);
                return (
                  <div key={no} className={`beat-col${dropAt === `beat:${no}` ? ' drop-end' : ''}`} {...dropProps(`beat:${no}`, no, null)}>
                    <header title={b.hint}><span className="num">{no}</span>{b.name}</header>
                    {/* カードではなく、ビートや章に付けた伏線はビートの列の上に出す */}
                    {prefs.foreshadows && <ForeshadowChips plotId={plotId} items={[
                      ...foreshadows.filter((f) => !f.plantSceneId && placeBeat(f, 'plant', chapters, scenes) === no).map((f) => ({ f, side: 'plant' as const })),
                      ...foreshadows.filter((f) => !f.payoffSceneId && placeBeat(f, 'payoff', chapters, scenes) === no).map((f) => ({ f, side: 'payoff' as const })),
                    ]} />}
                    {list.map(card)}
                    <button className="add-card" onClick={() => setEditing({ newIn: no })}>＋</button>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <section className={`lane loose${dropAt === 'beat:none' ? ' drop-end' : ''}`} {...dropProps('beat:none', null, null)}>
          <h2>まだ置いていないカード <small className="muted">{loose.length}</small></h2>
          <div className="loose-row">
            {loose.map(card)}
            <button className="add-card" onClick={() => setEditing({ newIn: null })}>＋ カードを作る</button>
          </div>
        </section>
      </div>

      <SceneEditor plotId={plotId} characters={characters} target={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </main>
  );
}
