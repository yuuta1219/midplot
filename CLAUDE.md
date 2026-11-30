# midplot

三幕構成（Save the Cat の15ビート）の管理ツール。依存なしの Node（ESM）。

- `lib/beats.mjs` 15ビートの定義（名前・幕・ページの目安・ひとこと説明）
- `lib/store.mjs` Markdown の読み書き。ファイルが本体。書くときは一時ファイル→rename
- `lib/server.mjs` ブラウザ用の HTTP（127.0.0.1 だけ）と、ファイル監視→SSE
- `mcp.mjs` MCP サーバー（stdio の JSON-RPC を手書き）。起動時に画面も立ち上げる
- `board.mjs` 画面だけ起動
- `web/` 画面（素の HTML/CSS/JS）

## ルール
- 返事は日本語
- npm の依存は増やさない（`npm install` なしで動かす）
- MCP の stdout には JSON-RPC 以外を書かない（ログは stderr）
- 直したら `npm test`。画面を変えたらスクショで見てから「できた」と言う
