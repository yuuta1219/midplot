'use client';
import Link from 'next/link';
import type { Side } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';

type F = PlotFull['foreshadows'][number];

/** 伏線の小さい印（● 張る / ◆ 回収 / ✓ 回収ずみ）。クリックで伏線の編集へ */
export function ForeshadowChips({ plotId, items }: { plotId: string; items: { f: F; side: Side }[] }) {
  if (!items.length) return null;
  return (
    <div className="fs-chips">
      {items.map(({ f, side }) => (
        <Link key={`${side}:${f.id}`} href={`/plots/${plotId}/foreshadows?f=${f.id}`}
          className={`fs-chip ${side}${f.status === 'resolved' ? ' resolved' : ''}`}
          title={`${side === 'plant' ? 'ここで張る' : 'ここで回収する'}伏線: ${f.title}${f.status === 'resolved' ? '（回収ずみ）' : ''}`}
          onClick={(e) => e.stopPropagation()} draggable={false}>
          <i />{side === 'plant' ? '張る' : '回収'}: {f.title}{f.status === 'resolved' ? ' ✓' : ''}
        </Link>
      ))}
    </div>
  );
}
