'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { createCharacterAction, deleteCharacterAction, updateCharacterAction } from '@/app/actions';
import { beatLabel } from '@/lib/beats';
import { inStoryOrder } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';
import { AutoTextarea, flash, toast, useDebounced, useLatest, usePlotSync } from './common';

type C = PlotFull['characters'][number];
type Field = keyof C & string;

const ROLES = ['主人公', '相棒', 'ヒロイン', 'ヒーロー', '敵', '犯人', '被害者', '容疑者', '師匠', '家族', '脇役'];

/** 項目のまとまり。open: 最初から開いているか */
const SECTIONS: { title: string; open: boolean; fields: { key: Field; label: string; long?: boolean; ph?: string }[] }[] = [
  {
    title: '内面', open: true, fields: [
      { key: 'want', label: '欲しいもの（表の目的）', long: true, ph: '本人が口にする目的' },
      { key: 'need', label: '本当に必要なもの', long: true, ph: '本人はまだ気づいていないもの' },
      { key: 'flaw', label: '弱さ・欠点', long: true },
      { key: 'secret', label: '秘密・裏の顔', long: true, ph: 'ほかの人物や読者に隠していること' },
    ],
  },
  {
    title: '変化（アーク）', open: false, fields: [
      { key: 'arcStart', label: '始まりの姿', long: true },
      { key: 'arcEnd', label: '終わりの姿', long: true },
    ],
  },
  {
    title: '話し方', open: false, fields: [
      { key: 'speech', label: '一人称・口調', long: true, ph: '例: 一人称は「わたし」。ていねいだが、追いつめられると早口になる' },
    ],
  },
  {
    title: '背景', open: false, fields: [
      { key: 'appearance', label: '見た目', long: true },
      { key: 'backstory', label: '過去', long: true },
    ],
  },
  { title: 'メモ', open: false, fields: [{ key: 'memo', label: 'メモ', long: true }] },
];

export function CharactersView({ initial, initialId }: { initial: PlotFull; initialId: string | null }) {
  const plotId = initial.plot.id;
  const [list, setList] = useState(initial.characters);
  const [scenes, setScenes] = useState(initial.scenes);
  const [beatCast, setBeatCast] = useState(initial.beatCast);
  const [selected, setSelected] = useState<string | null>(initialId ?? initial.characters[0]?.id ?? null);
  const [newName, setNewName] = useState('');
  const [dirty] = useState(() => new Set<string>()); // "id:field"
  const listRef = useLatest(list);

  useEffect(() => {
    if (!selected) return;
    const url = new URL(location.href);
    url.searchParams.set('c', selected);
    history.replaceState(null, '', url);
  }, [selected]);

  const save = useDebounced(async (key: string) => {
    const [id, field] = key.split(':') as [string, Field];
    const c = listRef.current.find((x) => x.id === id);
    if (!c) return;
    const r = await updateCharacterAction(id, { [field]: c[field] });
    if (r.ok) { dirty.delete(key); toast('保存した'); } else toast(r.error);
  });

  const edit = (id: string, field: Field, value: string) => {
    setList((l) => l.map((c) => (c.id === id ? { ...c, [field]: value } : c)));
    dirty.add(`${id}:${field}`);
    save(`${id}:${field}`);
  };

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    setScenes(fresh.scenes);
    setBeatCast(fresh.beatCast);
    const old = new Map(listRef.current.map((c) => [c.id, c]));
    const changed: string[] = [];
    setList(fresh.characters.map((c) => {
      const o = old.get(c.id);
      if (!o || o.updatedAt !== c.updatedAt) changed.push(c.id);
      if (!o) return c;
      // 打っている途中の欄は、こちらの値を残す
      const keep = Object.fromEntries([...dirty].filter((k) => k.startsWith(`${c.id}:`)).map((k) => { const f = k.split(':')[1] as Field; return [f, o[f]]; }));
      return { ...c, ...keep };
    }));
    requestAnimationFrame(() => changed.forEach((id) => flash(document.querySelector(`[data-char="${id}"]`))));
  });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const r = await createCharacterAction(plotId, { name: newName });
    if (!r.ok) return toast(r.error);
    setList((l) => [...l, JSON.parse(JSON.stringify(r.value))]);
    setSelected(r.value.id);
    setNewName('');
  };

  const remove = async (c: C) => {
    if (!confirm(`「${c.name}」を消す？ カード・ビート・相関図からも外れる`)) return;
    await deleteCharacterAction(c.id);
    const rest = list.filter((x) => x.id !== c.id);
    setList(rest);
    setSelected(rest[0]?.id ?? null);
  };

  const c = list.find((x) => x.id === selected) ?? null;
  const ordered = inStoryOrder(scenes);
  const inScenes = c ? ordered.map((s, i) => ({ s, no: i + 1 })).filter(({ s }) => s.characterIds.includes(c.id) || s.povCharacterId === c.id) : [];
  const inBeats = c ? Object.entries(beatCast).filter(([, ids]) => ids.includes(c.id)).map(([no]) => Number(no)) : [];

  const input = (field: Field, label: string, ph = '', long = false) => (
    <label key={field} className={long ? 'cf long' : 'cf'}>
      <span className="label">{label}</span>
      {long
        ? <AutoTextarea className="field autosize-field" value={String(c![field] ?? '')} placeholder={ph} onChange={(e) => edit(c!.id, field, e.target.value)} />
        : <input className="field" value={String(c![field] ?? '')} placeholder={ph} onChange={(e) => edit(c!.id, field, e.target.value)} list={field === 'role' ? 'roles' : undefined} />}
    </label>
  );

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <div className="writer">
        <aside className="toc">
          <ol>
            {list.map((x) => (
              <li key={x.id} data-char={x.id}>
                <button className={x.id === selected ? 'on' : ''} onClick={() => setSelected(x.id)}>
                  <span className="dot-c" style={{ background: x.color || 'var(--muted)' }} />{x.name}
                  <small>{x.role || '役割はまだ'}</small>
                </button>
              </li>
            ))}
          </ol>
          <form onSubmit={add} style={{ display: 'flex', gap: 6 }}>
            <input className="field" value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="名前" style={{ padding: '4px 8px' }} />
            <button className="btn small primary">足す</button>
          </form>
        </aside>

        {c ? (
          <article className="manuscript char-sheet" data-char={c.id}>
            <div className="char-head">
              <input type="color" className="char-color" value={c.color || '#888888'} onChange={(e) => edit(c.id, 'color', e.target.value)} aria-label="色" />
              <input className="chapter-title" value={c.name} onChange={(e) => edit(c.id, 'name', e.target.value)} aria-label="名前" />
              <button className="btn small danger" onClick={() => remove(c)}>消す</button>
            </div>
            <datalist id="roles">{ROLES.map((r) => <option key={r} value={r} />)}</datalist>

            <section className="cs">
              <div className="cf-grid">
                {input('reading', '読み')}
                {input('role', '役割', '主人公・敵・犯人…')}
                {input('age', '年齢')}
                {input('occupation', '職業・立場')}
              </div>
              {input('oneLine', 'ひとことで', 'どんな人か、ひとことで')}
            </section>

            {SECTIONS.map((sec) => (
              <details key={sec.title} className="cs" open={sec.open || sec.fields.some((f) => c[f.key])}>
                <summary>{sec.title}</summary>
                {sec.fields.map((f) => input(f.key, f.label, f.ph, f.long))}
              </details>
            ))}

            <section className="cs appears">
              <h3>出てくるところ</h3>
              <div className="muted" style={{ fontSize: 12, marginBottom: 6 }}>カード（{inScenes.length}）</div>
              <div className="untimed">
                {inScenes.length === 0 && <span className="muted" style={{ fontSize: 13 }}>カードで「人物」に入れると、ここに出る</span>}
                {inScenes.map(({ s, no }) => (
                  <Link key={s.id} href={`/plots/${plotId}/board`} className="chip">#{no} {s.title}{s.povCharacterId === c.id ? '（視点）' : ''}</Link>
                ))}
              </div>
              <div className="muted" style={{ fontSize: 12, margin: '10px 0 6px' }}>中心になるビート（{inBeats.length}）</div>
              <div className="untimed">
                {inBeats.length === 0 && <span className="muted" style={{ fontSize: 13 }}>15ビートの画面で人物を付けると、ここに出る</span>}
                {inBeats.map((no) => <Link key={no} href={`/plots/${plotId}`} className="chip">{beatLabel(no)}</Link>)}
              </div>
            </section>
          </article>
        ) : (
          <div className="empty panel"><p>まだ人物がいない。左の欄に名前を入れて足すか、Claude に「登場人物を作って」と頼んでね。</p></div>
        )}
      </div>
    </main>
  );
}
