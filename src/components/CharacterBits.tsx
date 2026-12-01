'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { PlotFull } from '@/lib/types';

type C = PlotFull['characters'][number];

/** 人物の小さい印（色の点＋名前）。クリックで人物の画面へ */
export function CharacterChips({ plotId, ids, characters, povId }: { plotId: string; ids: string[]; characters: C[]; povId?: string | null }) {
  const list = characters.filter((c) => ids.includes(c.id) || c.id === povId);
  if (!list.length) return null;
  return (
    <div className="cast-chips">
      {list.map((c) => (
        <Link key={c.id} href={`/plots/${plotId}/characters?c=${c.id}`} className="cast-chip" style={{ '--cc': c.color || 'var(--muted)' } as React.CSSProperties}
          onClick={(e) => e.stopPropagation()} draggable={false} title={`${c.name}${c.role ? `（${c.role}）` : ''}${c.id === povId ? '・視点' : ''}`}>
          <i />{c.name}{c.id === povId && <b>視点</b>}
        </Link>
      ))}
    </div>
  );
}

/** 人物を何人でも選ぶ（チェックのメニュー） */
export function CharacterPicker({ characters, value, onChange, label = '人物' }: {
  characters: C[]; value: string[]; onChange: (ids: string[]) => void; label?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref}>
      <button type="button" className="btn small ghost" onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        {label} {value.length ? `${value.length}人` : '＋'}
      </button>
      {open && (
        <div className="menu-pop" onClick={(e) => e.stopPropagation()}>
          {characters.length === 0 && <div className="menu-title">人物がまだいない。「人物」タブで作る</div>}
          {characters.map((c) => (
            <label key={c.id} className="menu-item">
              <input type="checkbox" checked={value.includes(c.id)}
                onChange={() => onChange(value.includes(c.id) ? value.filter((x) => x !== c.id) : [...value, c.id])} />
              <i className="dot-c" style={{ background: c.color || 'var(--muted)' }} />{c.name}
              {c.role && <span className="muted" style={{ fontSize: 11 }}>{c.role}</span>}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
