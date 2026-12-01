'use client';
import { useState } from 'react';
import { beatLabel } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';
import { flash, usePlotSync } from './common';
import { SceneEditor, type EditTarget, type SceneData } from './SceneEditor';

function inStoryOrder(list: SceneData[]) {
  return [...list].sort((a, b) => (a.beatNo ?? 99) - (b.beatNo ?? 99) || a.position - b.position);
}
function inTimeOrder(list: SceneData[]) {
  return [...list].sort((a, b) =>
    (a.day ?? Infinity) - (b.day ?? Infinity) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
}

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

  const storyNo = new Map(inStoryOrder(scenes).map((s, i) => [s.id, i + 1]));
  const timed = inTimeOrder(scenes.filter((s) => s.day != null || s.time));
  const untimed = inStoryOrder(scenes.filter((s) => s.day == null && !s.time));

  // あとの時刻のカードに、自分より先に語られるものがある → このカードは「あとで語られる（回想）」
  const told = timed.map((s) => storyNo.get(s.id)!);
  const minAfter: number[] = [];
  for (let i = told.length - 1, m = Infinity; i >= 0; i--) { minAfter[i] = m; m = Math.min(m, told[i]); }
  const flashback = new Set(timed.filter((_, i) => told[i] > minAfter[i]).map((s) => s.id));

  const days = [...new Set(timed.map((s) => s.day))];

  return (
    <main className="page narrow" style={{ paddingTop: 20 }}>
      <p className="muted" style={{ margin: '0 0 20px', fontSize: 13 }}>
        カードを作中の日時の順にならべた表。<b style={{ color: 'var(--ink)' }}>#</b> は語られる順。<span className="chip">↺ あとで語られる</span> は、読者にはもっとあとで見せる場面（回想・真相）。
      </p>

      {timed.length === 0 && (
        <div className="empty panel"><p>日時のついたカードがまだない。「カード」タブでカードに「作中の日・時刻」を入れると、ここにならぶ。</p></div>
      )}

      {days.map((day) => (
        <section key={String(day)} className="tl-day">
          <h2>{day != null ? `${day}日目` : '日がわからない'}</h2>
          <ol className="tl">
            {timed.filter((s) => s.day === day).map((s) => (
              <li key={s.id} data-scene={s.id} className={flashback.has(s.id) ? 'fb' : ''} onClick={() => setEditing({ scene: s })}>
                <time>{s.time ?? '—'}</time>
                <div className="tl-body">
                  <div className="tl-title">
                    {s.title}
                    {flashback.has(s.id) && <span className="chip fb-chip">↺ あとで語られる</span>}
                  </div>
                  {s.summary && <div className="tl-sum">{s.summary}</div>}
                  <div className="tl-meta">
                    <span className="story-no">#{storyNo.get(s.id)}</span>
                    {s.beatNo ? <span>{beatLabel(s.beatNo)}</span> : <span>ボード未配置</span>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ))}

      {untimed.length > 0 && (
        <section className="tl-day">
          <h2 className="muted">日時がまだないカード</h2>
          <div className="untimed">
            {untimed.map((s) => (
              <button key={s.id} data-scene={s.id} className="chip" onClick={() => setEditing({ scene: s })}>#{storyNo.get(s.id)} {s.title}</button>
            ))}
          </div>
        </section>
      )}

      <SceneEditor plotId={plotId} target={editing} onClose={() => setEditing(null)} onSaved={refresh} />
    </main>
  );
}
