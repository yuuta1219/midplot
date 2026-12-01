'use client';
import { useEffect, useRef, useState } from 'react';

/** 一覧の画面で「何を出すか」。画面ごとに項目と最初の値を決める */
export const VIEW_ITEMS = {
  beats: [
    { key: 'hint', label: 'ビートの説明', on: true },
    { key: 'characters', label: '中心の人物', on: true },
    { key: 'foreshadows', label: '伏線の印', on: true },
  ],
  board: [
    { key: 'summary', label: 'あらすじ', on: true },
    { key: 'when', label: '作中の日時', on: true },
    { key: 'characters', label: '人物', on: true },
    { key: 'mood', label: '気持ち', on: true },
    { key: 'emotion', label: '感情の変化・対立', on: false },
    { key: 'foreshadows', label: '伏線の印', on: true },
  ],
} as const;

export type ViewName = keyof typeof VIEW_ITEMS;
type Prefs<V extends ViewName> = Record<(typeof VIEW_ITEMS)[V][number]['key'], boolean>;

const defaults = <V extends ViewName>(view: V) =>
  Object.fromEntries(VIEW_ITEMS[view].map((i) => [i.key, i.on])) as Prefs<V>;

/** 表示の設定（ブラウザごとに覚える） */
export function useViewPrefs<V extends ViewName>(view: V) {
  const [prefs, setPrefs] = useState<Prefs<V>>(() => defaults(view));
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`midplot:view:${view}`);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 保存した値は描画のあとでしか読めない
      if (raw) setPrefs({ ...defaults(view), ...JSON.parse(raw) });
    } catch { /* 読めなければ最初の値 */ }
  }, [view]);
  const toggle = (key: keyof Prefs<V>) => setPrefs((p) => {
    const next = { ...p, [key]: !p[key] };
    try { localStorage.setItem(`midplot:view:${view}`, JSON.stringify(next)); } catch { /* 無視 */ }
    return next;
  });
  return [prefs, toggle] as const;
}

/** 「表示 ▾」のメニュー */
export function ViewMenu<V extends ViewName>({ view, prefs, toggle }: { view: V; prefs: Prefs<V>; toggle: (k: keyof Prefs<V>) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const shown = VIEW_ITEMS[view].filter((i) => prefs[i.key as keyof Prefs<V>]).length;
  return (
    <div className="menu" ref={ref}>
      <button className="btn small" onClick={() => setOpen((o) => !o)} aria-expanded={open}>表示 ▾ <span className="muted">{shown}/{VIEW_ITEMS[view].length}</span></button>
      {open && (
        <div className="menu-pop">
          <div className="menu-title">一覧に出すもの</div>
          {VIEW_ITEMS[view].map((i) => (
            <label key={i.key} className="menu-item">
              <input type="checkbox" checked={prefs[i.key as keyof Prefs<V>]} onChange={() => toggle(i.key as keyof Prefs<V>)} />
              {i.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
