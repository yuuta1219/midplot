'use client';
import { useEffect, useState } from 'react';
import { ACTS, BEATS } from '@/lib/beats';
import { inStoryOrder, placeColumn, placeName, type Grain } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';

type F = PlotFull['foreshadows'][number];
type Ch = PlotFull['chapters'][number];
type Sc = PlotFull['scenes'][number];
const beatName = (no: number) => `${no}. ${BEATS[no - 1].name}`;

const GRAINS: { key: Grain; label: string }[] = [
  { key: 'beat', label: '15ビート（大まか）' },
  { key: 'scene', label: 'カード（詳しく）' },
  { key: 'chapter', label: '章' },
];
const STORE = 'midplot:fs-grain';

type Col = { key: string; label: string; sub: string; act: number | null; actStart: boolean; title: string };

/** 横軸の列。15ビート / カードの語り順 / 章の順 */
function columnsFor(grain: Grain, chapters: Ch[], scenes: Sc[]): Col[] {
  if (grain === 'beat') {
    return BEATS.map((b) => ({ key: `b${b.no}`, label: String(b.no), sub: b.name, act: b.act, actStart: b.no === 6 || b.no === 13, title: beatName(b.no) }));
  }
  if (grain === 'scene') {
    const list = inStoryOrder(scenes);
    return list.map((s, i) => {
      const act = s.beatNo ? BEATS[s.beatNo - 1].act : null;
      const prevAct = i > 0 && list[i - 1].beatNo ? BEATS[list[i - 1].beatNo! - 1].act : null;
      return { key: s.id, label: `#${i + 1}`, sub: s.title, act, actStart: i > 0 && act !== null && prevAct !== null && act !== prevAct, title: `#${i + 1} ${s.title}` };
    });
  }
  const list = chapters.filter((c) => c.act !== 0).sort((a, b) => a.act - b.act || a.position - b.position); // メモは物語の外なので出さない
  return list.map((c, i) => ({
    key: c.id, label: String(i + 1), sub: c.title, act: c.act, actStart: i > 0 && list[i - 1].act !== c.act, title: c.title,
  }));
}

/**
 * 伏線の工程表。1行に1本。● 張る → ◆ 回収。回収先が決まっていないものは点線で右に流す（回収し忘れが見える）。
 * 横軸は 15ビート（大まか）／カード（詳しく）／章 を切りかえられる。
 */
export function ForeshadowChart({ list, chapters, scenes, onPick }: { list: F[]; chapters: Ch[]; scenes: Sc[]; onPick: (id: string) => void }) {
  const [grain, setGrain] = useState<Grain>('beat');
  useEffect(() => {
    try {
      const v = localStorage.getItem(STORE) as Grain | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 保存した値は描画のあとでしか読めない
      if (v && GRAINS.some((g) => g.key === v)) setGrain(v);
    } catch { /* 読めなければ 15ビート */ }
  }, []);
  const choose = (g: Grain) => { setGrain(g); try { localStorage.setItem(STORE, g); } catch { /* 無視 */ } };

  const cols = columnsFor(grain, chapters, scenes);
  const n = cols.length;
  const rows = list
    .map((f) => ({ f, from: placeColumn(f, 'plant', grain, chapters, scenes), to: placeColumn(f, 'payoff', grain, chapters, scenes) }))
    .sort((a, b) => (a.from ?? a.to ?? 9999) - (b.from ?? b.to ?? 9999));
  const unitName = grain === 'beat' ? 'ビート' : grain === 'scene' ? 'カード' : '章';
  const COL = 2; // 1列目は伏線の名前

  // 幕の見出し（ビートとカードのとき。続いている同じ幕をまとめる）
  const actSpans: { act: number; from: number; to: number }[] = [];
  {
    cols.forEach((c, i) => {
      const last = actSpans.at(-1);
      if (c.act !== null && last && last.act === c.act && last.to === i) last.to = i + 1;
      else if (c.act !== null) actSpans.push({ act: c.act, from: i + 1, to: i + 1 });
    });
  }

  return (
    <div className="gantt-wrap">
      <div className="filter grain">
        {GRAINS.map((g) => (
          <button key={g.key} className={`btn small${grain === g.key ? ' on' : ''}`} onClick={() => choose(g.key)}>{g.label}</button>
        ))}
      </div>

      {n === 0 ? (
        <p className="muted" style={{ margin: '8px 0' }}>{grain === 'scene' ? 'カードがまだない。「カード」タブで作ると、ここに列がならぶ。' : '章がまだない。「本文」タブで作ると、ここに列がならぶ。'}</p>
      ) : (
        <div className="gantt" style={{ gridTemplateColumns: `minmax(150px, 220px) repeat(${n}, minmax(${grain === 'beat' ? 44 : 56}px, 1fr))`, minWidth: 220 + n * (grain === 'beat' ? 44 : 56) }}>
          <div className="g-corner" style={{ gridRow: '1 / 3' }} />
          {actSpans.map((a, i) => (
            <div key={i} className={`g-act a${a.act}`} style={{ gridColumn: `${a.from + COL - 1} / ${a.to + COL}` }}>{ACTS[a.act - 1].name}</div>
          ))}
          {cols.map((c, i) => (
            <div key={c.key} className={`g-beat${c.act ? ` a${c.act}` : ''}${c.actStart ? ' act-start' : ''}`} style={{ gridColumn: i + COL }} title={c.title}>
              <b>{c.label}</b><span>{c.sub}</span>
            </div>
          ))}

          {rows.map(({ f, from, to }, i) => {
            const row = i + 3;
            const resolved = f.status === 'resolved';
            const start = from ?? to;
            const open = to === null;
            const backwards = from !== null && to !== null && to < from;
            return (
              <div key={f.id} style={{ display: 'contents' }}>
                <button className={`g-label${resolved ? ' resolved' : ''}`} style={{ gridRow: row }} onClick={() => onPick(f.id)}
                  title={`張る: ${placeName(f, 'plant', chapters, scenes, beatName)} → 回収: ${placeName(f, 'payoff', chapters, scenes, beatName)}`}>
                  {resolved && <span className="ok">✓</span>}{f.title}
                </button>
                {cols.map((c, j) => (
                  <div key={c.key} className={`g-cell${c.actStart ? ' act-start' : ''}`} style={{ gridRow: row, gridColumn: j + COL }} />
                ))}
                {start === null ? (
                  <button className="g-unplaced" style={{ gridRow: row, gridColumn: `${COL} / span ${n}` }} onClick={() => onPick(f.id)}>
                    {unitName}ではまだ決まっていない
                  </button>
                ) : (
                  <button
                    className={`g-bar${resolved ? ' resolved' : ''}${open ? ' open' : ''}${from === null ? ' no-plant' : ''}${backwards ? ' backwards' : ''}`}
                    style={{ gridRow: row, gridColumn: `${Math.min(start, to ?? start) + COL - 1} / ${(open ? n : Math.max(start, to!)) + COL}` }}
                    onClick={() => onPick(f.id)}
                    title={backwards ? '回収が張るより前になっている' : undefined}
                  >
                    {from !== null && <i className="dot plant" />}
                    <span className="line" />
                    {open ? <i className="q">?</i> : <i className="dot payoff" />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="g-legend">
        <span><i className="dot plant" /> 張る</span>
        <span><i className="dot payoff" /> 回収</span>
        <span><i className="dash" /> 回収先が未定</span>
        <span className="muted">
          {grain === 'beat' ? 'ビートを決めていない伏線は、カードか章のビートの位置に出る。' : `${unitName}で場所を決めた伏線だけが棒になる。`}名前か棒をクリックすると直せる。
        </span>
      </div>
    </div>
  );
}
