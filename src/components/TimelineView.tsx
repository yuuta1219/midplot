'use client';
import { useState } from 'react';
import type { PlotFull } from '@/lib/types';
import { flash, usePlotSync } from './common';
import { EmotionGraph } from './EmotionGraph';
import { SceneEditor, type EditTarget } from './SceneEditor';
import { TimelineList } from './TimelineList';

export function TimelineView({ initial }: { initial: PlotFull }) {
  const plotId = initial.plot.id;
  const [scenes, setScenes] = useState(initial.scenes);
  const [editing, setEditing] = useState<EditTarget | null>(null);

  const refresh = async () => {
    const fresh: PlotFull = await fetch(`/api/plots/${plotId}`, { cache: 'no-store' }).then((r) => r.json());
    setScenes(fresh.scenes);
  };
  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    const old = new Map(scenes.map((s) => [s.id, s.updatedAt]));
    const changed = fresh.scenes.filter((s) => old.get(s.id) !== s.updatedAt).map((s) => s.id);
    setScenes(fresh.scenes);
    requestAnimationFrame(() => changed.forEach((id) => flash(document.querySelector(`[data-scene="${id}"]`))));
  });

  const pick = (id: string) => { const s = scenes.find((x) => x.id === id); if (s) setEditing({ scene: s }); };

  return (
    <main className="page narrow" style={{ paddingTop: 20 }}>
      <p className="muted" style={{ margin: '0 0 20px', fontSize: 13 }}>
        カードを作中の日時の順にならべた表。<b style={{ color: 'var(--ink)' }}>#</b> は語られる順。<span className="chip">↺ あとで語られる</span> は、読者にはもっとあとで見せる場面（回想・真相）。
      </p>
      <TimelineList scenes={scenes} onPick={(s) => setEditing({ scene: s })} />

      <section className="tl-day" style={{ marginTop: 36 }}>
        <h2>感情グラフ</h2>
        <div className="panel" style={{ padding: 14 }}><EmotionGraph scenes={scenes} onPick={pick} /></div>
      </section>

      <SceneEditor plotId={plotId} characters={initial.characters} target={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </main>
  );
}
