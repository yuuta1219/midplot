'use client';
import { useActionState, useRef } from 'react';
import { createPlotAction } from '@/app/actions';

export function NewPlotForm() {
  const dlg = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(createPlotAction, null);
  return (
    <>
      <button className="btn primary" onClick={() => dlg.current?.showModal()}>＋ 新しいプロット</button>
      <dialog ref={dlg} className="panel" style={{ width: 'min(440px, calc(100vw - 32px))', color: 'var(--ink)' }}>
        <form action={action} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 18 }}>新しいプロット</h2>
          <label><span className="label">タイトル</span><input name="title" className="field" required autoComplete="off" /></label>
          <label><span className="label">ログライン（ひとことで。あとでいい）</span><input name="logline" className="field" autoComplete="off" /></label>
          {state && !state.ok && <p className="err">{state.error}</p>}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn ghost" onClick={() => dlg.current?.close()}>やめる</button>
            <button className="btn primary" disabled={pending}>作る</button>
          </div>
        </form>
      </dialog>
    </>
  );
}
