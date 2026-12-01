@AGENTS.md

# midplot

三幕構成（Save the Cat の15ビート）で小説を書く Web アプリ＋MCP。README に全体。

## ルール
- 返事は日本語
- Next.js 16。書く前に `node_modules/next/dist/docs/` を読む（AGENTS.md）
- データの読み書きは必ず `src/lib/data.ts` を通す（持ち主のチェックがここにある）。画面と MCP の両方から使う
- 中身が変わる関数は `touch(plotId)` で plots.updatedAt を進める（画面の自動反映がこれを見ている）
- スキーマを変えたら `npm run db:generate` でマイグレーションを作る
- PGlite をアプリの中で直接開かない（Next の開発サーバーのワーカーが同じフォルダを開いて DB が壊れた）。ローカルも `pg` で `npm run dev` が立てる PGlite サーバーにつなぐ
- MCP からも削除・編集は全部できる。削除のツールは destructiveHint を付ける（プロットの削除は confirm_title でタイトルを確かめる）
- 直したら `npm test` `npm run typecheck` `npm run lint`。画面を変えたら開いて目で見てから「できた」と言う
- 開発サーバーは 127.0.0.1 だけで待つ（`next dev -H 127.0.0.1`）。開発用ログインがあるので、LAN に出すと同じ Wi-Fi の人が入れてしまう
- 公開（デプロイ）は本人が言ったときだけ
