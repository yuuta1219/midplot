'use client';
import { beatLabel } from '@/lib/beats';
import { timelineRows } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';

type S = PlotFull['scenes'][number];

/** 時系列の表（時系列タブと、下のパネルの両方で使う） */
export function TimelineList({ scenes, onPick, compact = false }: { scenes: S[]; onPick: (s: S) => void; compact?: boolean }) {
  const { timed, untimed, storyNo } = timelineRows(scenes);
  const days = [...new Set(timed.map((r) => r.scene.day))];

  if (timed.length === 0 && untimed.length === 0) {
    return <p className="muted" style={{ margin: 0 }}>カードがまだない。</p>;
  }
  return (
    <div className={compact ? 'tl-compact' : ''}>
      {timed.length === 0 && <p className="muted">日時のついたカードがまだない。カードに「作中の日・時刻」を入れると、ここにならぶ。</p>}
      {days.map((day) => (
        <section key={String(day)} className="tl-day">
          <h2>{day != null ? `${day}日目` : '日がわからない'}</h2>
          <ol className="tl">
            {timed.filter((r) => r.scene.day === day).map(({ scene: s, storyNo: no, flashback }) => (
              <li key={s.id} data-scene={s.id} className={flashback ? 'fb' : ''} onClick={() => onPick(s)}>
                <time>{s.time ?? '—'}</time>
                <div className="tl-body">
                  <div className="tl-title">
                    {s.title}
                    {flashback && <span className="chip fb-chip">↺ あとで語られる</span>}
                  </div>
                  {!compact && s.summary && <div className="tl-sum">{s.summary}</div>}
                  <div className="tl-meta">
                    <span className="story-no">#{no}</span>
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
              <button key={s.id} data-scene={s.id} className="chip" onClick={() => onPick(s)}>#{storyNo.get(s.id)} {s.title}</button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
