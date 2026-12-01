# midplot

三幕構成（Save the Cat の15ビート）で小説を書く Web アプリ。Claude から MCP で直せる。

- Google でログイン → プロット一覧 → プロットのページ（**15ビート / 本文 / 伏線** のタブ）
- **MCP**（`/api/mcp`）: Claude Code / Desktop から、自分のプロットのビート・本文・伏線を読み書きできる
- Claude が直した内容は、開いている画面に3秒以内に出る（変わった欄が一瞬光る）

## はじめかた（ローカル）
```sh
npm install
cp .env.example .env.local   # BETTER_AUTH_SECRET を入れる
npm run dev                  # → http://localhost:3000
```
`npm run dev` は、DB（PGlite を Postgres サーバーとして 127.0.0.1:5433 で）→ マイグレーション → Next の順に起動する。
DB のデータは `.data/pglite`。Google の設定がなくても、ローカルでは「開発用ログイン」で入れる。

### Google ログイン
Google Cloud Console で OAuth クライアント（ウェブアプリ）を作って、`.env.local` に入れる。
- 承認済みのリダイレクト URI: `http://localhost:3000/api/auth/callback/google`
```
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
```

## Claude とつなぐ
画面右上の「Claude とつなぐ」でトークンを作ると、登録コマンドが出る。
```sh
claude mcp add --transport http --scope user midplot http://localhost:3000/api/mcp \
  --header "Authorization: Bearer mp_..."
```
Claude Desktop は `mcp-remote` 経由（設定画面に JSON が出る）。

### MCP のツール
| ツール | すること |
|---|---|
| `list_plots` / `read_plot` | プロットの一覧 / 全体（ビート・章の一覧・伏線） |
| `create_plot` / `update_plot_info` | プロットを作る / タイトル・ログラインを変える |
| `update_beat` | 15ビートの1つを書きかえる・足す |
| `list_chapters` / `read_chapter` | 章の一覧 / 本文 |
| `create_chapter` / `update_chapter` | 章を作る / タイトル・本文まるごと・ビートを変える |
| `edit_chapter` | 本文の一部を置きかえる（old_text → new_text） |
| `append_chapter` | 本文のうしろに足す |
| `list_foreshadows` / `add_foreshadow` / `update_foreshadow` | 伏線の一覧 / 登録 / 回収・直す |

削除は MCP からはできない（画面からだけ）。

## しくみ
- Next.js 16（App Router）・better-auth（Google）・Drizzle・Postgres（`pg` ドライバー）
- データの読み書きは `src/lib/data.ts` に集めて、画面（Server Action）と MCP の両方がそこを通る。どの関数も userId で持ち主を確かめる
- MCP のトークンは DB にハッシュだけ持つ

## テスト
```sh
npm test        # メモリ上の PGlite でデータ層と MCP を確かめる
npm run typecheck && npm run lint
```

## まだやっていないこと
- 本番公開（Vercel ＋ Neon）。`DATABASE_URL` を Neon の接続文字列にすれば同じコードで動く想定
- OAuth での MCP 接続（claude.ai / Desktop のコネクタからログインだけでつなぐ）
