// 画面に渡すときの形（Date は文字列になる）
import type { ChapterSummary, Foreshadow, Plot, Scene } from './data';

type Jsonify<T> = { [K in keyof T]: T[K] extends Date ? string : T[K] extends Date | null ? string | null : T[K] };

export type PlotFull = {
  plot: Jsonify<Plot>;
  beats: Record<number, string>;
  chapters: Jsonify<ChapterSummary>[];
  foreshadows: Jsonify<Foreshadow>[];
  scenes: Jsonify<Scene>[];
};
