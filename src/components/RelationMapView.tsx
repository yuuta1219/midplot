'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  createMapAction, deleteEdgeAction, deleteMapAction, getMapAction, placeNodeAction, removeNodeAction,
  setRelationAction, updateEdgeAction, updateMapAction,
} from '@/app/actions';
import type { PlotFull } from '@/lib/types';
import { toast, usePlotSync } from './common';

type C = PlotFull['characters'][number];
type Kind = 'surface' | 'truth' | 'pov';
export type MapRow = { id: string; name: string; kind: Kind; povCharacterId: string | null; note: string; updatedAt: string };
type Node = { characterId: string; x: number; y: number };
type Edge = { id: string; fromId: string; toId: string; kind: string; label: string; mutual: boolean };
export type MapFull = { map: MapRow; nodes: Node[]; edges: Edge[] };

const W = 1000, H = 640, R = 30;
export const MAP_KINDS: { key: Kind; label: string }[] = [
  { key: 'surface', label: '表向き' },
  { key: 'truth', label: '裏（真相）' },
  { key: 'pov', label: 'だれかから見た' },
];
export const EDGE_KINDS: { key: string; label: string; color: string; dash?: boolean }[] = [
  { key: 'friend', label: '友好', color: 'var(--act1)' },
  { key: 'enemy', label: '敵対', color: 'var(--accent)' },
  { key: 'love', label: '恋愛', color: '#d0679d' },
  { key: 'family', label: '家族', color: '#b08a2e' },
  { key: 'work', label: '仕事', color: 'var(--act3)' },
  { key: 'secret', label: '秘密', color: '#8a4fa0', dash: true },
  { key: 'other', label: 'その他', color: 'var(--muted)' },
];
const kindOf = (k: string) => EDGE_KINDS.find((e) => e.key === k) ?? EDGE_KINDS.at(-1)!;
const json = <T,>(v: unknown) => JSON.parse(JSON.stringify(v)) as T;

type Sel = { type: 'node'; id: string } | { type: 'edge'; id: string } | null;

export function RelationMapView({ initial, maps: initialMaps, current: initialCurrent }: { initial: PlotFull; maps: MapRow[]; current: MapFull | null }) {
  const plotId = initial.plot.id;
  const [characters, setCharacters] = useState(initial.characters);
  const [maps, setMaps] = useState(initialMaps);
  const [cur, setCur] = useState<MapFull | null>(initialCurrent);
  const [sel, setSel] = useState<Sel>(null);
  const [linkFrom, setLinkFrom] = useState<string | null | undefined>(undefined); // undefined=線を引くモードでない / null=1人目を待っている
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const [creating, setCreating] = useState(false);
  const svg = useRef<SVGSVGElement>(null);

  const load = async (id: string) => {
    const r = await getMapAction(id);
    if (!r.ok) return toast(r.error);
    setCur(json<MapFull>(r.value));
    const url = new URL(location.href);
    url.searchParams.set('map', id);
    history.replaceState(null, '', url);
  };

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    setCharacters(fresh.characters);
    if (cur && !drag) load(cur.map.id); // Claude が線を引いたときなど
  });

  // 画面の座標 → 図の座標
  const toMap = (e: { clientX: number; clientY: number }) => {
    const m = svg.current?.getScreenCTM();
    if (!m) return { x: 0, y: 0 };
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };

  const name = (id: string) => characters.find((c) => c.id === id)?.name ?? '?';
  const color = (id: string) => characters.find((c) => c.id === id)?.color || '#888';
  const nodeOf = (id: string) => cur?.nodes.find((n) => n.characterId === id);

  const clickNode = async (id: string) => {
    if (!cur) return;
    if (linkFrom === undefined) return setSel({ type: 'node', id });
    if (linkFrom === null) return setLinkFrom(id);
    if (linkFrom === id) return setLinkFrom(null);
    const r = await setRelationAction(cur.map.id, linkFrom, id, {});
    setLinkFrom(undefined);
    if (!r.ok) return toast(r.error);
    await load(cur.map.id);
    setSel({ type: 'edge', id: r.value.id });
  };

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    const n = nodeOf(id);
    if (!n) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    const p = toMap(e);
    setDrag({ id, dx: p.x - n.x, dy: p.y - n.y, moved: false });
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!drag || !cur) return;
    const p = toMap(e);
    const x = Math.max(R + 10, Math.min(W - R - 10, p.x - drag.dx));
    const y = Math.max(R + 10, Math.min(H - R - 20, p.y - drag.dy));
    setCur({ ...cur, nodes: cur.nodes.map((n) => (n.characterId === drag.id ? { ...n, x, y } : n)) });
    if (!drag.moved) setDrag({ ...drag, moved: true });
  };
  const onPointerUp = async () => {
    if (!drag || !cur) return;
    const d = drag;
    setDrag(null);
    if (!d.moved) return clickNode(d.id);
    const n = nodeOf(d.id);
    if (n) {
      const r = await placeNodeAction(cur.map.id, d.id, n.x, n.y);
      if (!r.ok) toast(r.error);
    }
  };

  const place = async (id: string) => {
    if (!cur) return;
    const r = await placeNodeAction(cur.map.id, id);
    if (!r.ok) return toast(r.error);
    setCur({ ...cur, nodes: [...cur.nodes, r.value] });
  };

  const patchEdge = async (id: string, p: Partial<Edge>) => {
    if (!cur) return;
    setCur({ ...cur, edges: cur.edges.map((e) => (e.id === id ? { ...e, ...p } : e)) });
    const r = await updateEdgeAction(id, p);
    if (!r.ok) toast(r.error);
  };

  const patchMap = async (p: Partial<MapRow>) => {
    if (!cur) return;
    const next = { ...cur.map, ...p };
    setCur({ ...cur, map: next });
    setMaps((l) => l.map((m) => (m.id === next.id ? { ...m, ...p } : m)));
    const r = await updateMapAction(next.id, p);
    if (!r.ok) toast(r.error);
  };

  const removeMap = async () => {
    if (!cur || !confirm(`相関図「${cur.map.name}」を消す？`)) return;
    await deleteMapAction(cur.map.id);
    const rest = maps.filter((m) => m.id !== cur.map.id);
    setMaps(rest);
    setSel(null);
    if (rest[0]) load(rest[0].id); else setCur(null);
  };

  const notPlaced = characters.filter((c) => !cur?.nodes.some((n) => n.characterId === c.id));
  const selEdge = sel?.type === 'edge' ? cur?.edges.find((e) => e.id === sel.id) : null;
  const selNode = sel?.type === 'node' ? characters.find((c) => c.id === sel.id) : null;

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <div className="map-tabs">
        {maps.map((m) => (
          <button key={m.id} className={`btn small${cur?.map.id === m.id ? ' on' : ''}`} onClick={() => { setSel(null); load(m.id); }}>
            {m.name}<span className="kind-badge">{MAP_KINDS.find((k) => k.key === m.kind)?.label}{m.kind === 'pov' && m.povCharacterId ? `: ${name(m.povCharacterId)}` : ''}</span>
          </button>
        ))}
        <button className="btn small primary" onClick={() => setCreating(true)}>＋ 新しい図</button>
      </div>

      {!cur ? (
        <div className="empty panel">
          <p>相関図がまだない。「＋ 新しい図」で作る。表向きの図・裏（真相）の図・だれかから見た図を、いくつでも作れる。</p>
          {characters.length === 0 && <p>先に「人物」タブで人物を作っておくと置ける。</p>}
        </div>
      ) : (
        <div className="map-layout">
          <div className="map-main">
            <div className="map-meta">
              <input className="chapter-title" value={cur.map.name} onChange={(e) => patchMap({ name: e.target.value })} aria-label="図の名前" style={{ fontSize: 18 }} />
              <select className="mini" value={cur.map.kind} onChange={(e) => patchMap({ kind: e.target.value as Kind })}>
                {MAP_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
              </select>
              {cur.map.kind === 'pov' && (
                <select className="mini" value={cur.map.povCharacterId ?? ''} onChange={(e) => patchMap({ povCharacterId: e.target.value || null })}>
                  <option value="">だれから見た？</option>
                  {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              <span style={{ flex: 1 }} />
              <button className={`btn small${linkFrom !== undefined ? ' on' : ''}`} onClick={() => { setSel(null); setLinkFrom(linkFrom === undefined ? null : undefined); }}>
                {linkFrom === undefined ? '線を引く' : 'やめる'}
              </button>
              <button className="btn small" onClick={() => setCreating(true)}>この図をコピー</button>
              <button className="btn small danger" onClick={removeMap}>図を消す</button>
            </div>
            {linkFrom !== undefined && (
              <p className="map-hint">{linkFrom === null ? '線を引く: 1人目をクリック' : `線を引く: ${name(linkFrom)} → 2人目をクリック`}</p>
            )}

            <div className="map-canvas">
              <svg ref={svg} viewBox={`0 0 ${W} ${H}`} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
                onClick={(e) => { if (e.target === svg.current) setSel(null); }}>
                <defs>
                  {EDGE_KINDS.map((k) => (
                    <marker key={k.key} id={`arrow-${k.key}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                      <path d="M0,0 L10,5 L0,10 z" style={{ fill: k.color }} />
                    </marker>
                  ))}
                </defs>
                {cur.edges.map((e) => {
                  const a = nodeOf(e.fromId), b = nodeOf(e.toId);
                  if (!a || !b) return null;
                  const k = kindOf(e.kind);
                  // 逆向きの線もあれば、ふくらませて重ならないように
                  const both = cur.edges.some((o) => o.fromId === e.toId && o.toId === e.fromId);
                  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
                  const ux = dx / len, uy = dy / len;
                  const bend = both ? 40 : 0;
                  const sx = a.x + ux * (R + 2), sy = a.y + uy * (R + 2);
                  const ex = b.x - ux * (R + 6), ey = b.y - uy * (R + 6);
                  const cx = (sx + ex) / 2 - uy * bend, cy = (sy + ey) / 2 + ux * bend;
                  const lx = (sx + 2 * cx + ex) / 4, ly = (sy + 2 * cy + ey) / 4;
                  const on = sel?.type === 'edge' && sel.id === e.id;
                  return (
                    <g key={e.id} className={`edge${on ? ' on' : ''}`} onClick={(ev) => { ev.stopPropagation(); setLinkFrom(undefined); setSel({ type: 'edge', id: e.id }); }}>
                      <path d={`M${sx},${sy} Q${cx},${cy} ${ex},${ey}`} className="edge-hit" />
                      <path d={`M${sx},${sy} Q${cx},${cy} ${ex},${ey}`} className="edge-line"
                        style={{ stroke: k.color, strokeDasharray: k.dash ? '7 5' : undefined }}
                        markerEnd={`url(#arrow-${k.key})`} markerStart={e.mutual ? `url(#arrow-${k.key})` : undefined} />
                      {e.label && (
                        <text x={lx} y={ly} className="edge-label" textAnchor="middle" dominantBaseline="middle">{e.label}</text>
                      )}
                    </g>
                  );
                })}
                {cur.nodes.map((n) => {
                  const on = (sel?.type === 'node' && sel.id === n.characterId) || linkFrom === n.characterId;
                  return (
                    <g key={n.characterId} className={`node${on ? ' on' : ''}${linkFrom !== undefined ? ' linking' : ''}`} transform={`translate(${n.x},${n.y})`}
                      onPointerDown={(e) => onPointerDown(e, n.characterId)}>
                      <circle r={R} style={{ fill: color(n.characterId) }} />
                      <text y={5} textAnchor="middle" className="node-initial">{name(n.characterId).slice(0, 2)}</text>
                      <text y={R + 18} textAnchor="middle" className="node-name">{name(n.characterId)}</text>
                    </g>
                  );
                })}
              </svg>
            </div>
            <div className="g-legend">
              {EDGE_KINDS.map((k) => (
                <span key={k.key}><i className="edge-key" style={{ borderColor: k.color, borderTopStyle: k.dash ? 'dashed' : 'solid' }} />{k.label}</span>
              ))}
              <span className="muted">人物はドラッグで動かせる。線をクリックすると関係を直せる。</span>
            </div>
          </div>

          <aside className="map-side">
            {selEdge ? (
              <section className="panel">
                <h3>{name(selEdge.fromId)} {selEdge.mutual ? '⇄' : '→'} {name(selEdge.toId)}</h3>
                <label><span className="label">関係の種類</span>
                  <select className="field" value={selEdge.kind} onChange={(e) => patchEdge(selEdge.id, { kind: e.target.value })}>
                    {EDGE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                  </select>
                </label>
                <label><span className="label">ひとことで</span>
                  <input className="field" value={selEdge.label} placeholder="雇い主・恨んでいる…" autoFocus
                    onChange={(e) => setCur({ ...cur, edges: cur.edges.map((x) => (x.id === selEdge.id ? { ...x, label: e.target.value } : x)) })}
                    onBlur={(e) => patchEdge(selEdge.id, { label: e.target.value })} />
                </label>
                <label className="menu-item" style={{ padding: 0 }}>
                  <input type="checkbox" checked={selEdge.mutual} onChange={(e) => patchEdge(selEdge.id, { mutual: e.target.checked })} />両方向
                </label>
                <button className="btn small danger" style={{ marginTop: 8 }} onClick={async () => {
                  await deleteEdgeAction(selEdge.id);
                  setCur({ ...cur, edges: cur.edges.filter((x) => x.id !== selEdge.id) });
                  setSel(null);
                }}>この線を消す</button>
              </section>
            ) : selNode ? (
              <section className="panel">
                <h3><span className="dot-c" style={{ background: selNode.color }} />{selNode.name}</h3>
                {selNode.oneLine && <p className="muted" style={{ fontSize: 13 }}>{selNode.oneLine}</p>}
                <p style={{ fontSize: 13 }}>
                  {cur.edges.filter((e) => e.fromId === selNode.id || e.toId === selNode.id).map((e) => (
                    <span key={e.id} className="rel-line" onClick={() => setSel({ type: 'edge', id: e.id })}>
                      {name(e.fromId)} {e.mutual ? '⇄' : '→'} {name(e.toId)}：{e.label || kindOf(e.kind).label}
                    </span>
                  ))}
                </p>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Link className="btn small" href={`/plots/${plotId}/characters?c=${selNode.id}`}>人物の設定へ</Link>
                  <button className="btn small danger" onClick={async () => {
                    await removeNodeAction(cur.map.id, selNode.id);
                    setCur({ ...cur, nodes: cur.nodes.filter((n) => n.characterId !== selNode.id), edges: cur.edges.filter((e) => e.fromId !== selNode.id && e.toId !== selNode.id) });
                    setSel(null);
                  }}>図から外す</button>
                </div>
              </section>
            ) : (
              <section className="panel">
                <h3>図に置く</h3>
                {characters.length === 0 && <p className="muted" style={{ fontSize: 13 }}>人物がまだいない。<Link href={`/plots/${plotId}/characters`}>「人物」タブ</Link>で作る。</p>}
                {characters.length > 0 && notPlaced.length === 0 && <p className="muted" style={{ fontSize: 13 }}>全員置いた</p>}
                <div className="untimed">
                  {notPlaced.map((c) => (
                    <button key={c.id} className="chip" onClick={() => place(c.id)}><span className="dot-c" style={{ background: c.color }} />{c.name} ＋</button>
                  ))}
                </div>
                <label style={{ display: 'block', marginTop: 14 }}><span className="label">この図のメモ</span>
                  <textarea className="field" rows={3} defaultValue={cur.map.note} key={cur.map.id} onBlur={(e) => patchMap({ note: e.target.value })} />
                </label>
              </section>
            )}
          </aside>
        </div>
      )}

      {creating && (
        <NewMapDialog plotId={plotId} characters={characters} maps={maps} copyFrom={cur?.map.id ?? null}
          onClose={() => setCreating(false)}
          onCreated={(m) => { setMaps((l) => [...l, m]); setCreating(false); setSel(null); load(m.id); }} />
      )}
    </main>
  );
}

function NewMapDialog({ plotId, characters, maps, copyFrom, onClose, onCreated }: {
  plotId: string; characters: C[]; maps: MapRow[]; copyFrom: string | null;
  onClose: () => void; onCreated: (m: MapRow) => void;
}) {
  const dlg = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>(maps.length ? 'truth' : 'surface');
  const [pov, setPov] = useState('');
  const [copy, setCopy] = useState(copyFrom ?? '');
  const [err, setErr] = useState('');
  useEffect(() => { dlg.current?.showModal(); }, []);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = await createMapAction(plotId, { name, kind, povCharacterId: kind === 'pov' ? pov || null : null }, copy || null);
    if (!r.ok) return setErr(r.error);
    onCreated(json<MapRow>(r.value));
  };
  return (
    <dialog ref={dlg} className="panel scene-dialog" onClose={onClose}>
      <form onSubmit={submit} className="scene-form">
        <h2>新しい相関図</h2>
        <label><span className="label">名前</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="例: 表向きの関係 / 真相 / 黒田から見た" /></label>
        <label><span className="label">種類</span>
          <select className="field" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            {MAP_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
          </select>
        </label>
        {kind === 'pov' && (
          <label><span className="label">だれから見た図？</span>
            <select className="field" value={pov} onChange={(e) => setPov(e.target.value)}>
              <option value="">あとで決める</option>
              {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        )}
        {maps.length > 0 && (
          <label><span className="label">もとにする図（人物と線をコピーする）</span>
            <select className="field" value={copy} onChange={(e) => setCopy(e.target.value)}>
              <option value="">なし（からっぽから）</option>
              {maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </label>
        )}
        {err && <p className="err">{err}</p>}
        <div className="actions">
          <span style={{ flex: 1 }} />
          <button type="button" className="btn ghost" onClick={onClose}>やめる</button>
          <button className="btn primary">作る</button>
        </div>
      </form>
    </dialog>
  );
}
