// 画面に渡すときの形（Date は文字列になる）
import type { Character } from './characters';
import type { ChapterSummary, Foreshadow, Plot, SceneWithCast } from './data';

type Jsonify<T> = {
  [K in keyof T]: T[K] extends Date ? string
    : T[K] extends Date | null ? string | null
    : T[K] extends (infer U)[] ? (U extends object ? Jsonify<U>[] : U[])
    : T[K];
};

export type PlotFull = {
  plot: Jsonify<Plot>;
  beats: Record<number, string>;
  chapters: Jsonify<ChapterSummary>[];
  foreshadows: Jsonify<Foreshadow>[];
  scenes: Jsonify<SceneWithCast>[];
  characters: Jsonify<Character>[];
  beatCast: Record<number, string[]>;
};
