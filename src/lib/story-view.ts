// 画面で使う並べかえ・計算（サーバーにもブラウザにも置ける純粋な関数だけ）

type SceneLike = { id: string; beatNo: number | null; position: number; day: number | null; time: string | null };

/** 語り順（ビート → 中の順番。ボードに置いていないカードは最後） */
export function inStoryOrder<T extends SceneLike>(list: T[]): T[] {
  return [...list].sort((a, b) => (a.beatNo ?? 99) - (b.beatNo ?? 99) || a.position - b.position);
}

/** 作中の時刻の順（日 → 時刻。時刻がないものはその日の最後、日がないものは最後） */
export function inTimeOrder<T extends SceneLike>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    (a.day ?? Infinity) - (b.day ?? Infinity) || (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
}

/**
 * 時系列表の行。storyNo は語り順の番号。
 * flashback: あとの時刻の場面のほうが先に語られている → この場面は「あとで語られる」（回想・真相）
 */
export function timelineRows<T extends SceneLike>(scenes: T[]) {
  const storyNo = new Map(inStoryOrder(scenes).map((s, i) => [s.id, i + 1]));
  const timed = inTimeOrder(scenes.filter((s) => s.day != null || s.time));
  const told = timed.map((s) => storyNo.get(s.id)!);
  const minAfter: number[] = [];
  for (let i = told.length - 1, m = Infinity; i >= 0; i--) { minAfter[i] = m; m = Math.min(m, told[i]); }
  return {
    storyNo,
    timed: timed.map((s, i) => ({ scene: s, storyNo: told[i], flashback: told[i] > minAfter[i] })),
    untimed: inStoryOrder(scenes.filter((s) => s.day == null && !s.time)),
  };
}

/** カードの気持ち（−5〜+5）。mood がなければ「感情の変化」の終わりの記号から ±3。どちらもなければ null */
export function moodOf(s: { mood: number | null; emotion: string }): number | null {
  if (s.mood !== null && s.mood !== undefined) return s.mood;
  const end = s.emotion.split('→')[1]?.trim();
  if (end === '+') return 3;
  if (end === '−' || end === '-') return -3;
  return null;
}

/**
 * Save the Cat の目安の形（ビートごとの気持ち −5〜+5）。
 * ミッドポイントで偽りの勝利、すべてを失ってで一番下、フィナーレで上がる
 */
export const STC_GUIDE: Record<number, number> = {
  1: 0, 2: 0, 3: -1, 4: -2, 5: -1, 6: 1, 7: 1, 8: 2, 9: 4, 10: 1, 11: -4, 12: -5, 13: -1, 14: 3, 15: 4,
};
