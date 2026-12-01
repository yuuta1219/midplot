'use client';
import { useRef, useState } from 'react';
import { setBeatCastAction, updateBeatAction, updatePlotInfoAction } from '@/app/actions';
import { ACTS, BEATS } from '@/lib/beats';
import { placeBeat } from '@/lib/story-view';
import type { PlotFull } from '@/lib/types';
import { CharacterChips, CharacterPicker } from './CharacterBits';
import { ForeshadowChips } from './ForeshadowChips';
import { useViewPrefs, ViewMenu } from './view-prefs';
import { AutoTextarea, flash, toast, useDebounced, useLatest, usePlotSync } from './common';

export function BeatsBoard({ initial }: { initial: PlotFull }) {
  const plotId = initial.plot.id;
  const [title, setTitle] = useState(initial.plot.title);
  const [logline, setLogline] = useState(initial.plot.logline);
  const [beats, setBeats] = useState(initial.beats);
  const [foreshadows, setForeshadows] = useState(initial.foreshadows);
  const [chapters, setChapters] = useState(initial.chapters);
  const [scenes, setScenes] = useState(initial.scenes);
  const [characters, setCharacters] = useState(initial.characters);
  const [beatCast, setBeatCast] = useState(initial.beatCast);
  const [prefs, togglePref] = useViewPrefs('beats');

  const saveCast = async (no: number, ids: string[]) => {
    setBeatCast((m) => ({ ...m, [no]: ids }));
    const r = await setBeatCastAction(plotId, no, ids);
    toast(r.ok ? '保存した' : r.error);
  };
  const dirty = useRef(new Set<string>()); // 打っている途中の欄（外の変更で上書きしない）
  const saved = useRef({ title: initial.plot.title, logline: initial.plot.logline, beats: { ...initial.beats } });

  // 保存のときに最新の値を読むため
  const titleRef = useLatest(title);
  const loglineRef = useLatest(logline);
  const beatsRef = useLatest(beats);

  const save = useDebounced(async (key: string) => {
    let r;
    if (key === 'info') {
      const t = titleRef.current, l = loglineRef.current;
      r = await updatePlotInfoAction(plotId, { title: t, logline: l });
      if (r.ok) saved.current = { ...saved.current, title: t, logline: l };
    } else {
      const no = Number(key);
      const text = beatsRef.current[no];
      r = await updateBeatAction(plotId, no, text);
      if (r.ok) saved.current.beats[no] = text;
    }
    if (r.ok) { dirty.current.delete(key); toast('保存した'); } else toast(r.error);
  });

  usePlotSync<PlotFull>(plotId, initial.plot.updatedAt, (fresh) => {
    setForeshadows(fresh.foreshadows);
    setChapters(fresh.chapters);
    setScenes(fresh.scenes);
    setCharacters(fresh.characters);
    setBeatCast(fresh.beatCast);
    if (!dirty.current.has('info')) {
      if (fresh.plot.title !== saved.current.title) setTitle(fresh.plot.title);
      if (fresh.plot.logline !== saved.current.logline) setLogline(fresh.plot.logline);
      saved.current.title = fresh.plot.title;
      saved.current.logline = fresh.plot.logline;
    }
    const changed: number[] = [];
    const next = { ...beatsRef.current };
    for (const b of BEATS) {
      const v = fresh.beats[b.no] ?? '';
      if (dirty.current.has(String(b.no)) || v === saved.current.beats[b.no]) continue;
      next[b.no] = v;
      saved.current.beats[b.no] = v;
      changed.push(b.no);
    }
    if (changed.length) {
      setBeats(next);
      requestAnimationFrame(() => changed.forEach((no) => flash(document.querySelector(`[data-beat="${no}"]`))));
    }
  });

  const filled = BEATS.filter((b) => beats[b.no]?.trim()).length;

  return (
    <main className="page" style={{ paddingTop: 20 }}>
      <input className="title-input" value={title} placeholder="タイトル"
        onChange={(e) => { setTitle(e.target.value); dirty.current.add('info'); save('info'); }} />
      <AutoTextarea className="logline-input" value={logline} placeholder="ログライン（この話をひとことで）"
        onChange={(e) => { setLogline(e.target.value); dirty.current.add('info'); save('info'); }} />

      <div className="progress">
        <div className="segs">
          {BEATS.map((b) => <i key={b.no} className={`a${b.act}${beats[b.no]?.trim() ? ' on' : ''}`} title={`${b.no}. ${b.name}`} />)}
        </div>
        <span>15ビート中 {filled} 書いた</span>
        <span style={{ flex: 1 }} />
        <ViewMenu view="beats" prefs={prefs} toggle={togglePref} />
      </div>

      <section className="board">
        {ACTS.map((a) => {
          const list = BEATS.filter((b) => b.act === a.act);
          return (
            <div key={a.act} className={`act a${a.act}`}>
              <h2>{a.name}<small>p.{list[0].page.split('-')[0]}–{list.at(-1)!.page.split('-').at(-1)}</small></h2>
              {list.map((b) => {
                // カードや章に付けた伏線も、そのビートのところに出す
                const marks = [
                  ...foreshadows.filter((f) => placeBeat(f, 'plant', chapters, scenes) === b.no).map((f) => ({ f, side: 'plant' as const })),
                  ...foreshadows.filter((f) => placeBeat(f, 'payoff', chapters, scenes) === b.no).map((f) => ({ f, side: 'payoff' as const })),
                ];
                return (
                  <article key={b.no} data-beat={b.no} className={`card${beats[b.no]?.trim() ? ' filled' : ''}`}>
                    <header><span className="num">{b.no}</span><span className="name">{b.name}</span><span className="en">{b.en}</span></header>
                    {prefs.hint && <div className="hint">{b.hint}</div>}
                    <AutoTextarea className="autosize" placeholder="ここに書く" value={beats[b.no] ?? ''}
                      onChange={(e) => {
                        setBeats((s) => ({ ...s, [b.no]: e.target.value }));
                        dirty.current.add(String(b.no));
                        save(String(b.no));
                      }} />
                    {prefs.characters && (
                      <div className="beat-cast">
                        <CharacterChips plotId={plotId} ids={beatCast[b.no] ?? []} characters={characters} />
                        <CharacterPicker characters={characters} value={beatCast[b.no] ?? []} onChange={(ids) => saveCast(b.no, ids)} />
                      </div>
                    )}
                    {prefs.foreshadows && <ForeshadowChips plotId={plotId} items={marks} />}
                  </article>
                );
              })}
            </div>
          );
        })}
      </section>
    </main>
  );
}
