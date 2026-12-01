// Save the Cat の15ビート（ブレイク・スナイダー）。page はシナリオ110ページのときの目安

export const ACTS = [
  { act: 1, name: '第一幕' },
  { act: 2, name: '第二幕' },
  { act: 3, name: '第三幕' },
] as const;

/** 本文の木の置き場所。幕（1〜3）と、物語の外のメモ（0） */
export const MEMO_ACT = 0;
export const SECTIONS = [...ACTS, { act: MEMO_ACT, name: 'メモ' }] as const;
export const actName = (act: number) => SECTIONS.find((a) => a.act === act)?.name ?? `第${act}幕`;

export type Beat = { no: number; act: 1 | 2 | 3; name: string; en: string; page: string; hint: string };

export const BEATS: Beat[] = [
  { no: 1, act: 1, name: 'オープニング・イメージ', en: 'Opening Image', page: '1', hint: '始まる前の主人公と世界を1枚の絵で見せる' },
  { no: 2, act: 1, name: 'テーマの提示', en: 'Theme Stated', page: '5', hint: 'だれかが、この話のテーマをさりげなく口にする' },
  { no: 3, act: 1, name: 'セットアップ', en: 'Set-Up', page: '1-10', hint: '主人公の日常と、足りないものを見せる' },
  { no: 4, act: 1, name: 'きっかけ', en: 'Catalyst', page: '12', hint: '日常をこわす出来事が起きる' },
  { no: 5, act: 1, name: '悩みのとき', en: 'Debate', page: '12-25', hint: '行くか、やめるか。主人公が迷う' },
  { no: 6, act: 2, name: '第二幕への突入', en: 'Break into Two', page: '25', hint: '主人公が自分で選んで、新しい世界に入る' },
  { no: 7, act: 2, name: 'サブプロット', en: 'B Story', page: '30', hint: 'テーマを運ぶもう1本の話（恋・友情・師弟など）' },
  { no: 8, act: 2, name: 'お楽しみ', en: 'Fun and Games', page: '30-55', hint: 'この企画ならではの見せ場。予告編に入る場面' },
  { no: 9, act: 2, name: 'ミッドポイント', en: 'Midpoint', page: '55', hint: '偽りの勝利か、偽りの敗北。賭け金が上がる' },
  { no: 10, act: 2, name: '迫り来る悪い奴ら', en: 'Bad Guys Close In', page: '55-75', hint: '外の敵が強まり、内側の仲間割れも始まる' },
  { no: 11, act: 2, name: 'すべてを失って', en: 'All Is Lost', page: '75', hint: 'いちばん低いところ。何かが死ぬ（比喩でも）' },
  { no: 12, act: 2, name: '心の暗闇', en: 'Dark Night of the Soul', page: '75-85', hint: '主人公が打ちのめされ、本当の答えに近づく' },
  { no: 13, act: 3, name: '第三幕への突入', en: 'Break into Three', page: '85', hint: 'A と B の話が合わさって、解き方がわかる' },
  { no: 14, act: 3, name: 'フィナーレ', en: 'Finale', page: '85-110', hint: '学んだことで敵に勝つ。古い世界をつくりかえる' },
  { no: 15, act: 3, name: 'ファイナル・イメージ', en: 'Final Image', page: '110', hint: 'オープニングと対になる1枚。変わったことを見せる' },
];

const norm = (s: string) => s.toLowerCase().replace(/[\s・\-_.]/g, '');

/** 番号・日本語名・英語名のどれでもビートを探す */
export function findBeat(ref: string | number | null | undefined): Beat | null {
  if (ref === undefined || ref === null || ref === '') return null;
  const s = String(ref).trim();
  if (/^\d+$/.test(s)) return BEATS.find((b) => b.no === Number(s)) ?? null;
  const n = norm(s);
  return BEATS.find((b) => norm(b.name) === n || norm(b.en) === n) ?? null;
}

export const beatLabel = (no: number | null | undefined) => {
  const b = no ? BEATS.find((x) => x.no === no) : null;
  return b ? `${b.no}. ${b.name}` : '';
};
