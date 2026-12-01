'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react';

/** 右下に一瞬だけ出すお知らせ */
export function toast(msg: string) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout((el as unknown as { t?: number }).t);
  (el as unknown as { t?: number }).t = window.setTimeout(() => el.classList.remove('show'), 1400);
}

/** 光らせて「Claude が直した」ことを見せる */
export function flash(el: Element | null | undefined) {
  if (!el) return;
  el.classList.add('flash');
  setTimeout(() => el.classList.remove('flash'), 60);
}

/** いつも最新の値を持つ ref（保存などのコールバックの中で読む用） */
export function useLatest<T>(value: T) {
  const ref = useRef(value);
  useLayoutEffect(() => { ref.current = value; });
  return ref;
}

/** 中身に合わせて高さが伸びる textarea */
export function AutoTextarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => {
    const el = ref.current;
    if (!el) return;
    // 高さを一度 auto にすると、ページが一瞬ちぢんでスクロール位置が上に飛ぶ。
    // 親のスクロール位置を覚えておいて、高さを決めたあとに戻す
    const saved: [Element, number][] = [];
    for (let p = el.parentElement; p; p = p.parentElement) if (p.scrollTop) saved.push([p, p.scrollTop]);
    const winY = window.scrollY;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
    for (const [p, top] of saved) p.scrollTop = top;
    if (window.scrollY !== winY) window.scrollTo({ top: winY });
  };
  useLayoutEffect(fit, [props.value]);
  useEffect(() => {
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return <textarea ref={ref} rows={1} {...props} />;
}

/** 打つのが止まってから ms 後に保存する。key ごとに別々に待つ */
export function useDebounced<T extends unknown[]>(fn: (key: string, ...args: T) => void, ms = 600) {
  const timers = useRef(new Map<string, number>());
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  return useCallback((key: string, ...args: T) => {
    clearTimeout(timers.current.get(key));
    timers.current.set(key, window.setTimeout(() => {
      timers.current.delete(key);
      fnRef.current(key, ...args);
    }, ms));
  }, [ms]);
}

/**
 * プロットの中身が外で（Claude の MCP などで）変わったら onFresh を呼ぶ。
 * 3秒ごとに「最後に変わった時刻」だけを聞いて、変わっていたら全部を取りなおす。
 */
export function usePlotSync<T>(plotId: string, initialVersion: string, onFresh: (data: T) => void) {
  const version = useRef(initialVersion);
  const cb = useRef(onFresh);
  useEffect(() => { cb.current = onFresh; });
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (document.hidden) return;
      try {
        const v = await fetch(`/api/plots/${plotId}?v`, { cache: 'no-store' }).then((r) => r.json());
        if (stop || !v.version || v.version === version.current) return;
        version.current = v.version;
        const data = await fetch(`/api/plots/${plotId}`, { cache: 'no-store' }).then((r) => r.json());
        if (!stop) cb.current(data);
      } catch { /* つぎのときにまた聞く */ }
    };
    const id = window.setInterval(tick, 3000);
    document.addEventListener('visibilitychange', tick);
    return () => { stop = true; clearInterval(id); document.removeEventListener('visibilitychange', tick); };
  }, [plotId]);
}
