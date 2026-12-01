'use client';
import { ACTS, BEATS } from '@/lib/beats';
import type { PlotFull } from '@/lib/types';

type F = PlotFull['foreshadows'][number];
type Ch = PlotFull['chapters'][number];

/** 張る・回収する場所をビートの番号にする（章ならその章のビート）。わからなければ null */
function beatOf(chapterId: string | null, beat: number | null, chapters: Ch[]) {
  if (beat) return beat;
  if (chapterId) return chapters.find((c) => c.id === chapterId)?.beatNo ?? null;
  return null;
}

function placeName(chapterId: string | null, beat: number | null, chapters: Ch[]) {
  if (chapterId) return `章「${chapters.find((c) => c.id === chapterId)?.title ?? '?'}」`;
  if (beat) return `${beat}. ${BEATS[beat - 1].name}`;
  return '未定';
}

/**
 * 伏線の工程表。横軸は15ビート、1行に1本。● 張る → ◆ 回収。
 * 回収先が決まっていないものは、点線で右に流す（回収し忘れが見える）。
 */
export function ForeshadowChart({ list, chapters, onPick }: { list: F[]; chapters: Ch[]; onPick: (id: string) => void }) {
  const rows = list
    .map((f) => ({ f, from: beatOf(f.plantChapterId, f.plantBeat, chapters), to: beatOf(f.payoffChapterId, f.payoffBeat, chapters) }))
    .sort((a, b) => (a.from ?? a.to ?? 99) - (b.from ?? b.to ?? 99));

  const COL = 2; // 1列目は伏線の名前

  return (
    <div className="gantt-wrap">
      <div className="gantt">
        {/* 幕の見出し */}
        <div className="g-corner" style={{ gridRow: '1 / 3' }} />
        {ACTS.map((a) => {
          const bs = BEATS.filter((b) => b.act === a.act);
          return (
            <div key={a.act} className={`g-act a${a.act}`} style={{ gridColumn: `${bs[0].no + COL - 1} / ${bs.at(-1)!.no + COL}` }}>{a.name}</div>
          );
        })}
        {BEATS.map((b) => (
          <div key={b.no} className={`g-beat a${b.act}${b.no === 6 || b.no === 13 ? ' act-start' : ''}`} style={{ gridColumn: b.no + COL - 1 }} title={`${b.no}. ${b.name}`}>
            <b>{b.no}</b><span>{b.name}</span>
          </div>
        ))}

        {rows.map(({ f, from, to }, i) => {
          const row = i + 3;
          const resolved = f.status === 'resolved';
          const start = from ?? to;
          const open = to === null; // 回収先が決まっていない
          const backwards = from !== null && to !== null && to < from;
          return (
            <div key={f.id} className="g-row" style={{ display: 'contents' }}>
              <button className={`g-label${resolved ? ' resolved' : ''}`} style={{ gridRow: row }} onClick={() => onPick(f.id)}
                title={`張る: ${placeName(f.plantChapterId, f.plantBeat, chapters)} → 回収: ${placeName(f.payoffChapterId, f.payoffBeat, chapters)}`}>
                {resolved && <span className="ok">✓</span>}{f.title}
              </button>
              {/* 縦の目盛り（幕の区切りを太く） */}
              {BEATS.map((b) => (
                <div key={b.no} className={`g-cell${b.no === 6 || b.no === 13 ? ' act-start' : ''}`} style={{ gridRow: row, gridColumn: b.no + COL - 1 }} />
              ))}
              {start === null ? (
                <button className="g-unplaced" style={{ gridRow: row, gridColumn: `${COL} / span 15` }} onClick={() => onPick(f.id)}>
                  張る場所も回収する場所もまだ決まっていない
                </button>
              ) : (
                <button
                  className={`g-bar${resolved ? ' resolved' : ''}${open ? ' open' : ''}${from === null ? ' no-plant' : ''}${backwards ? ' backwards' : ''}`}
                  style={{
                    gridRow: row,
                    gridColumn: `${Math.min(start, to ?? start) + COL - 1} / ${(open ? 15 : Math.max(start, to!)) + COL}`,
                  }}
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
      <div className="g-legend">
        <span><i className="dot plant" /> 張る</span>
        <span><i className="dot payoff" /> 回収</span>
        <span><i className="dash" /> 回収先が未定</span>
        <span className="muted">章で指定した場所は、その章のビートの位置に出る。名前か棒をクリックすると直せる。</span>
      </div>
    </div>
  );
}
