'use client';
import { useState } from 'react';
import { ACTS, BEATS } from '@/lib/beats';
import { STC_GUIDE, inStoryOrder, moodOf } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';

type S = PlotFull['scenes'][number];

const W = 1000;
const H = 280;
const PAD = { l: 34, r: 12, t: 22, b: 34 };
const colW = (W - PAD.l - PAD.r) / 15;
const y = (v: number) => PAD.t + ((5 - v) / 10) * (H - PAD.t - PAD.b);
const beatX = (no: number) => PAD.l + colW * (no - 0.5);

/**
 * 感情グラフ。横軸は15ビート（工程表とそろえる）、縦は気持ち −5〜+5。
 * カードを語り順につなぐ。同じビートに何枚もあれば、その列の中で左から右へ並べる。
 */
export function EmotionGraph({ scenes, onPick }: { scenes: S[]; onPick?: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const placed = inStoryOrder(scenes).filter((s) => s.beatNo !== null);
  const points = BEATS.flatMap((b) => {
    const inBeat = placed.filter((s) => s.beatNo === b.no);
    return inBeat.map((s, i) => ({ s, x: PAD.l + colW * (b.no - 1) + (colW * (i + 1)) / (inBeat.length + 1), v: moodOf(s) }));
  });
  const drawn = points.filter((p) => p.v !== null) as { s: S; x: number; v: number }[];
  const guide = BEATS.map((b) => `${beatX(b.no)},${y(STC_GUIDE[b.no])}`).join(' ');
  const hovered = drawn.find((p) => p.s.id === hover);

  return (
    <div className="emo">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="感情グラフ">
        {/* 幕の帯 */}
        {ACTS.map((a) => {
          const bs = BEATS.filter((b) => b.act === a.act);
          const x0 = PAD.l + colW * (bs[0].no - 1);
          return (
            <g key={a.act} className={`a${a.act}`}>
              <rect x={x0} y={PAD.t} width={colW * bs.length} height={H - PAD.t - PAD.b} className="emo-band" />
              <text x={x0 + 6} y={PAD.t - 7} className="emo-act">{a.name}</text>
            </g>
          );
        })}
        {/* 目盛り */}
        {[5, 0, -5].map((v) => (
          <g key={v}>
            <line x1={PAD.l} x2={W - PAD.r} y1={y(v)} y2={y(v)} className={v === 0 ? 'emo-zero' : 'emo-grid'} />
            <text x={PAD.l - 8} y={y(v) + 4} className="emo-tick" textAnchor="end">{v > 0 ? `+${v}` : v}</text>
          </g>
        ))}
        {BEATS.map((b) => (
          <text key={b.no} x={beatX(b.no)} y={H - PAD.b + 16} className="emo-tick" textAnchor="middle">{b.no}</text>
        ))}
        {/* Save the Cat の目安 */}
        <polyline points={guide} className="emo-guide" />
        {/* この話の線 */}
        {drawn.length > 1 && <polyline points={drawn.map((p) => `${p.x},${y(p.v)}`).join(' ')} className="emo-line" />}
        {drawn.map((p) => (
          <circle key={p.s.id} cx={p.x} cy={y(p.v)} r={hover === p.s.id ? 8 : 6}
            className={`emo-dot${p.s.mood === null ? ' derived' : ''}`}
            onMouseEnter={() => setHover(p.s.id)} onMouseLeave={() => setHover(null)}
            onClick={() => onPick?.(p.s.id)} style={{ cursor: onPick ? 'pointer' : 'default' }}>
            <title>{`${p.s.title}（気持ち ${p.v > 0 ? '+' : ''}${p.v}）`}</title>
          </circle>
        ))}
        {hovered && (
          <text x={Math.min(Math.max(hovered.x, 90), W - 90)} y={y(hovered.v) - 14} className="emo-label" textAnchor="middle">{hovered.s.title}</text>
        )}
      </svg>
      <div className="g-legend">
        <span><i className="emo-key line" /> この話</span>
        <span><i className="emo-key guide" /> Save the Cat の目安</span>
        <span><i className="emo-key hollow" /> 「感情の変化」から出した点</span>
        {drawn.length === 0 && <span className="muted">カードに「気持ち」か「感情の変化」を入れると線になる</span>}
        {drawn.length > 0 && points.length > drawn.length && <span className="muted">気持ちのないカード {points.length - drawn.length} 枚は線に入っていない</span>}
      </div>
    </div>
  );
}
