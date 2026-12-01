'use client';
import { useEffect, useRef, useState } from 'react';
import { createSceneAction, deleteSceneAction, updateSceneAction } from '@/app/actions';
import { BEATS } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';
import { toast } from './common';

export type SceneData = PlotFull['scenes'][number];

/** 開く対象: 既存のカード、または新しく作るカード（ビートだけ決まっている） */
export type EditTarget = { scene: SceneData } | { newIn: number | null };

export const EMOTIONS = ['', '+→+', '+→−', '−→+', '−→−'];

/** カードを作る・直すダイアログ（ボードと時系列の両方で使う） */
export function SceneEditor({ plotId, target, onClose, onSaved, characters = [] }: {
  plotId: string;
  characters?: PlotFull['characters'];
  target: EditTarget | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState({ title: '', summary: '', emotion: '', conflict: '', mood: '', beat: '' as string, day: '', time: '', pov: '' });
  const [cast, setCast] = useState<string[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) { dlg.current?.close(); return; }
    const s = 'scene' in target ? target.scene : null;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 開くたびにフォームを入れなおす
    setF({
      title: s?.title ?? '', summary: s?.summary ?? '', emotion: s?.emotion ?? '', conflict: s?.conflict ?? '',
      mood: s?.mood != null ? String(s.mood) : '',
      pov: s?.povCharacterId ?? '',
      beat: String(s ? s.beatNo ?? '' : 'newIn' in target ? target.newIn ?? '' : ''),
      day: s?.day != null ? String(s.day) : '', time: s?.time ?? '',
    });
    setCast(s?.characterIds ?? []);
    setErr('');
    if (!dlg.current?.open) dlg.current?.showModal();
  }, [target]);

  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target) return;
    setBusy(true);
    const input = {
      title: f.title, summary: f.summary, emotion: f.emotion, conflict: f.conflict,
      mood: f.mood === '' ? null : Number(f.mood),
      characterIds: cast, povCharacterId: f.pov || null,
      day: f.day === '' ? null : Number(f.day), time: f.time || null,
    };
    const beat = f.beat === '' ? null : Number(f.beat);
    const r = 'scene' in target
      ? await updateSceneAction(target.scene.id, { ...input, ...(beat !== target.scene.beatNo ? { beat } : {}) })
      : await createSceneAction(plotId, { ...input, beat });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast('保存した');
    onSaved();
    onClose();
  };

  const remove = async () => {
    if (!target || !('scene' in target) || !confirm(`カード「${target.scene.title}」を消す？`)) return;
    await deleteSceneAction(target.scene.id);
    onSaved();
    onClose();
  };

  return (
    <dialog ref={dlg} className="panel scene-dialog" onClose={onClose} onCancel={onClose}>
      <form onSubmit={save} className="scene-form">
        <h2>{target && 'scene' in target ? 'カードを直す' : '新しいカード'}</h2>
        <label><span className="label">タイトル</span><input className="field" value={f.title} onChange={set('title')} required autoFocus /></label>
        <label><span className="label">何が起きるか</span><textarea className="field" rows={3} value={f.summary} onChange={set('summary')} /></label>
        <div className="row2">
          <label><span className="label">感情の変化</span>
            <select className="field" value={f.emotion} onChange={set('emotion')}>
              {EMOTIONS.map((x) => <option key={x} value={x}>{x || 'なし'}</option>)}
            </select>
          </label>
          <label><span className="label">対立（＞＜）</span><input className="field" value={f.conflict} onChange={set('conflict')} placeholder="氷室 ＞＜ やにかわ" /></label>
        </div>
        <label><span className="label">このシーンの終わりの気持ち（感情グラフ）</span>
          <div className="mood-pick">
            {[-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].map((v) => (
              <button type="button" key={v} className={`${String(v) === f.mood ? 'on' : ''}${v < 0 ? ' neg' : v > 0 ? ' pos' : ''}`}
                onClick={() => setF((x) => ({ ...x, mood: x.mood === String(v) ? '' : String(v) }))}>{v > 0 ? `+${v}` : v}</button>
            ))}
          </div>
        </label>
        {characters.length > 0 && (
          <div className="row2">
            <div><span className="label">出てくる人物</span>
              <div className="cast-pick">
                {characters.map((c) => (
                  <button type="button" key={c.id} className={cast.includes(c.id) ? 'on' : ''} style={{ '--cc': c.color || 'var(--muted)' } as React.CSSProperties}
                    onClick={() => setCast((x) => (x.includes(c.id) ? x.filter((y) => y !== c.id) : [...x, c.id]))}>
                    <i />{c.name}
                  </button>
                ))}
              </div>
            </div>
            <label><span className="label">視点の人物</span>
              <select className="field" value={f.pov} onChange={set('pov')}>
                <option value="">なし</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
        )}
        <label><span className="label">ビート</span>
          <select className="field" value={f.beat} onChange={set('beat')}>
            <option value="">まだ置かない</option>
            {BEATS.map((b) => <option key={b.no} value={b.no}>{b.no}. {b.name}</option>)}
          </select>
        </label>
        <div className="row2">
          <label><span className="label">作中の日（何日目）</span><input className="field" type="number" value={f.day} onChange={set('day')} placeholder="1" /></label>
          <label><span className="label">作中の時刻</span><input className="field" type="time" value={f.time} onChange={set('time')} /></label>
        </div>
        {err && <p className="err">{err}</p>}
        <div className="actions">
          {target && 'scene' in target && <button type="button" className="btn danger" onClick={remove}>消す</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
          <button className="btn primary" disabled={busy}>保存</button>
        </div>
      </form>
    </dialog>
  );
}

export function sceneWhen(s: { day: number | null; time: string | null }) {
  if (s.day == null && !s.time) return '';
  return `${s.day != null ? `${s.day}日目` : ''}${s.day != null && s.time ? ' ' : ''}${s.time ?? ''}`;
}
