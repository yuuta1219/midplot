'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { PlotFull } from '@/lib/types';
import { usePlotSync } from './common';
import { EmotionGraph } from './EmotionGraph';
import { ForeshadowChart } from './ForeshadowChart';
import { TimelineList } from './TimelineList';

type Panel = 'foreshadows' | 'timeline' | 'emotion';
const PANELS: { key: Panel; label: string }[] = [
  { key: 'foreshadows', label: '伏線の工程表' },
  { key: 'timeline', label: '時系列' },
  { key: 'emotion', label: '感情グラフ' },
];
const STORE = 'midplot:dock';

/**
 * 15ビート・カード・本文の画面の下に出す「見るパネル」。
 * 書いている画面はそのままで、伏線・時系列・感情グラフを下から開いて見られる。最初は閉じている。
 */
export function ViewDock({ initial }: { initial: PlotFull }) {
  const plotId = initial.plot.id;
  const router = useRouter();
  const [data, setData] = useState(initial);
  const [open, setOpen] = useState<Panel | null>(null);

  // パネルのある画面だけ、下に余白をあける
  useEffect(() => {
    document.body.classList.add('has-dock');
    return () => document.body.classList.remove('has-dock');
  }, []);

  // 前に開いていたパネルを覚えておく（ブラウザごと）
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE) as Panel | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 保存した値は描画のあとでしか読めない
      if (v && PANELS.some((p) => p.key === v)) setOpen(v);
    } catch { /* 読めなくても閉じたままで動く */ }
  }, []);
  useEffect(() => {
    try { if (open) localStorage.setItem(STORE, open); else localStorage.removeItem(STORE); } catch { /* 無視 */ }
    document.body.classList.toggle('dock-open', Boolean(open));
    return () => document.body.classList.remove('dock-open');
  }, [open]);

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, setData);

  const go = (path: string) => router.push(`/plots/${plotId}${path}`);

  return (
    <aside className={`dock${open ? ' open' : ''}`} aria-label="見るパネル">
      <div className="dock-bar">
        {PANELS.map((p) => (
          <button key={p.key} className={`btn small${open === p.key ? ' on' : ''}`} onClick={() => setOpen(open === p.key ? null : p.key)}>
            {p.label}
          </button>
        ))}
        <span style={{ flex: 1 }} />
        {open && <button className="btn small ghost" onClick={() => setOpen(null)} aria-label="閉じる">閉じる ▾</button>}
      </div>
      {open && (
        <div className="dock-body">
          {open === 'foreshadows' && (
            data.foreshadows.length
              ? <ForeshadowChart list={data.foreshadows} chapters={data.chapters} scenes={data.scenes} onPick={(id) => go(`/foreshadows?f=${id}`)} />
              : <p className="muted">伏線はまだない。</p>
          )}
          {open === 'timeline' && <TimelineList compact scenes={data.scenes} onPick={() => go('/timeline')} />}
          {open === 'emotion' && <EmotionGraph scenes={data.scenes} onPick={() => go('/board')} />}
        </div>
      )}
    </aside>
  );
}
