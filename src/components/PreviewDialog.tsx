'use client';
import { useEffect, useRef, useState } from 'react';

export type PreviewSection = { title: string; body: string };

const STORE = 'midplot:preview';
type Prefs = { tate: boolean; size: 's' | 'm' | 'l' };
const SIZES: { key: Prefs['size']; label: string }[] = [{ key: 's', label: '小' }, { key: 'm', label: '中' }, { key: 'l', label: '大' }];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * 本文を読みやすい HTML にする（先に全部エスケープしてから、決まった書き方だけを変える）
 * - ｜漢字《かんじ》 / 漢字《かんじ》 → ルビ
 * - 縦書きのとき、1〜2けたの半角数字・!? を縦中横
 */
export function renderNovel(body: string, tate: boolean) {
  let h = esc(body);
  // ｜で始まりを指定したルビ
  h = h.replace(/[|｜]([^|｜《》\n]{1,20})《([^《》\n]{1,30})》/g, '<ruby>$1<rt>$2</rt></ruby>');
  // ｜なしは、直前の漢字のかたまりにルビ
  h = h.replace(/([一-鿿々〆ヶ]{1,20})《([^《》\n]{1,30})》/g, '<ruby>$1<rt>$2</rt></ruby>');
  if (tate) {
    h = h.replace(/(?<![0-9A-Za-z])([0-9]{1,2}|!!|!\?|\?!|[!?])(?![0-9A-Za-z])/g, '<span class="tcy">$1</span>');
  }
  return h.split(/\n/).map((line) => (line.trim() ? `<p>${line}</p>` : '<p class="blank"></p>')).join('');
}

/** プレビューのモーダル。縦書き・横書きと文字の大きさを切りかえられる */
export function PreviewDialog({ open, heading, sections, scope, onScope, onClose }: {
  open: boolean;
  heading: string;
  sections: PreviewSection[];
  scope: 'episode' | 'chapter';
  onScope: (s: 'episode' | 'chapter') => void;
  onClose: () => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const [prefs, setPrefs] = useState<Prefs>({ tate: true, size: 'm' });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 保存した値は描画のあとでしか読めない
      if (raw) setPrefs((p) => ({ ...p, ...JSON.parse(raw) }));
    } catch { /* 読めなければ縦書き・中 */ }
  }, []);
  const change = (p: Partial<Prefs>) => setPrefs((cur) => {
    const next = { ...cur, ...p };
    try { localStorage.setItem(STORE, JSON.stringify(next)); } catch { /* 無視 */ }
    return next;
  });

  useEffect(() => {
    if (open && !dlg.current?.open) dlg.current?.showModal();
    if (!open && dlg.current?.open) dlg.current.close();
  }, [open]);

  // 開いたとき・切りかえたときは、読みはじめの位置へ（縦書きは右はし）
  useEffect(() => {
    const el = page.current;
    if (!el || !open) return;
    el.scrollTop = 0;
    el.scrollLeft = prefs.tate ? el.scrollWidth : 0;
  }, [open, prefs.tate, sections]);

  // 縦書きのとき、ホイールの上下で横に送る
  const onWheel = (e: React.WheelEvent) => {
    const el = page.current;
    if (!el || !prefs.tate || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    el.scrollLeft -= e.deltaY;
  };

  const chars = sections.reduce((n, s) => n + [...s.body].length, 0);

  return (
    <dialog ref={dlg} className="preview" onClose={onClose} onCancel={onClose}>
      <div className="preview-bar">
        <b className="preview-heading">{heading}</b>
        <span className="muted" style={{ fontSize: 13 }}>{chars.toLocaleString()}字</span>
        <span style={{ flex: 1 }} />
        <div className="seg">
          <button className={scope === 'episode' ? 'on' : ''} onClick={() => onScope('episode')}>この話</button>
          <button className={scope === 'chapter' ? 'on' : ''} onClick={() => onScope('chapter')}>章まるごと</button>
        </div>
        <div className="seg">
          <button className={prefs.tate ? 'on' : ''} onClick={() => change({ tate: true })}>縦書き</button>
          <button className={!prefs.tate ? 'on' : ''} onClick={() => change({ tate: false })}>横書き</button>
        </div>
        <div className="seg">
          {SIZES.map((s) => <button key={s.key} className={prefs.size === s.key ? 'on' : ''} onClick={() => change({ size: s.key })}>{s.label}</button>)}
        </div>
        <button className="btn small" onClick={onClose}>閉じる</button>
      </div>
      <div ref={page} className={`preview-page ${prefs.tate ? 'tate' : 'yoko'} size-${prefs.size}`} onWheel={onWheel}>
        <div className="novel">
          {sections.map((s, i) => (
            <section key={i}>
              <h2>{s.title}</h2>
              {s.body.trim()
                ? <div dangerouslySetInnerHTML={{ __html: renderNovel(s.body, prefs.tate) }} />
                : <p className="muted">（本文はまだ空）</p>}
            </section>
          ))}
        </div>
      </div>
    </dialog>
  );
}
