# midplot

三幕構成（Save the Cat の15ビート）で小説を書く Web アプリ。Claude から MCP で直せる。

- Google でログイン → プロット一覧 → プロットのページ（タブ）
  - **15ビート**: 三幕を3列のカードで
  - **カード**: Save the Cat の「ボード」。4段（第一幕／第二幕前半／第二幕後半／第三幕）にシーンカード40枚を置く。ドラッグで並べかえ。感情の変化・対立・作中の日時を持てる
  - **時系列**: カードを作中の日時の順にならべた表。語られる順（#）も出して、回想・真相のように「あとで語られる」場面に印をつける
  - **本文**: 幕（第一幕〜第三幕）とメモ（物語の外）→ 章（フォルダ）→ 話（本文）。章も話もドラッグで動かせる。話にビートを付けられる。話が1つの章は「章＝本文」として使える。**プレビュー**は大きいモーダルで、縦書き／横書き・文字の大きさ・この話／章まるごとを切りかえ（`｜漢字《かんじ》` でルビ、縦書きでは2けたの数字を縦中横）
  - **伏線**: 張る・回収する場所を **ビート／カード／章** の単位でそれぞれ持てる。工程表は横軸を「15ビート（大まか）／カード（詳しく）／章」で切りかえ（● 張る → ◆ 回収、回収先が未定なら点線）。15ビートとカードの画面にも、その場所に印が出る
  - **人物**: 基本（読み・役割・色・ひとことで・年齢・職業）、内面（欲しいもの・本当に必要なもの・弱さ・秘密）、変化、話し方、背景、メモ。出てくるカード・ビートも出る。カードには出てくる人物と視点の人物、ビートには中心の人物を付けられる
  - **相関図**: 表向き・裏（真相）・だれかから見た図をいくつでも。人物をドラッグ、「線を引く」で関係（友好・敵対・恋愛・家族・仕事・秘密）。図のコピーもできる
  - **感情グラフ**: カードの「気持ち（−5〜+5）」を語り順につないだ線。Save the Cat の目安の形を薄く重ねる（時系列タブの下と、見るパネル）
- **表示の設定**: 15ビートとカードの画面の「表示 ▾」で、一覧に出すもの（伏線の印・人物・気持ち・日時…）を選べる
- **見るパネル**: 15ビート・カード・本文の画面の下から「伏線の工程表／時系列／感情グラフ」を開ける。書いている画面はそのまま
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
開発サーバーも DB もこの Mac の中（127.0.0.1）だけで待つので、同じ Wi-Fi のほかの機器からは開けない。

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
| `list_chapters` | 本文の目次（幕 → 章 → 話） |
| `create_chapter` / `update_chapter` | 章を作る（幕を指定。body で話も1つ作る） / 名前・幕を変える |
| `create_episode` / `read_episode` / `update_episode` | 話を作る / 読む / タイトル・本文まるごと・ビート・章を変える |
| `edit_episode` | 本文の一部を置きかえる（old_text → new_text） |
| `append_episode` | 本文のうしろに足す |
| `list_characters` / `read_character` / `add_character` / `update_character` | 人物 |
| `set_beat_characters` | ビートの中心の人物 |
| `list_maps` / `read_map` / `create_map` / `set_relation` | 相関図（表向き・裏・だれかから見た。コピーも） |
| `update_map` / `update_relation` / `place_on_map` | 相関図の設定・線・人物の位置を直す |
| `move_chapter` / `move_episode` | 章・話の並べかえ（1つ前・うしろ、または好きな幕・章の好きな位置へ） |
| `delete_plot` / `delete_chapter` / `delete_episode` / `delete_scene` / `delete_foreshadow` / `delete_character` / `delete_map` / `delete_relation` / `remove_from_map` | 削除（元に戻せない。プロットの削除は `confirm_title` にタイトルを入れる） |
| `list_foreshadows` / `add_foreshadow` / `update_foreshadow` | 伏線の一覧 / 登録 / 回収・直す |
| `list_scenes` | シーンカードの一覧（`order="time"` で時系列） |
| `add_scene` / `update_scene` / `move_scene` | カードを作る / 直す / ビートの中で動かす |

削除のツールには `destructiveHint` が付いているので、クライアントが実行前に確認を出せる。

## しくみ
- Next.js 16（App Router）・better-auth（Google）・Drizzle・Postgres（`pg` ドライバー）。CSS は `src/app/globals.css` だけ（Tailwind は使っていない）
- データの読み書きは `src/lib/data.ts` に集めて、画面（Server Action）と MCP の両方がそこを通る。どの関数も userId で持ち主を確かめる
- MCP のトークンは DB にハッシュだけ持つ

## テスト
```sh
npm test        # メモリ上の PGlite でデータ層と MCP を確かめる
npm run typecheck && npm run lint
```

## まだやっていないこと
- OAuth での MCP 接続（claude.ai / Desktop のコネクタからログインだけでつなぐ）

## 本番

- URL: https://midplot-iota.vercel.app （Vercel の midplot プロジェクト、地域は sin1）
- DB: Neon（Vercel の連携で作った midplot-db、無料プラン 0.5GB）。接続情報は Vercel の環境変数 `DATABASE_URL`
- ログイン: メールアドレス＋パスワード（メール確認なし）。開発用ログインは本番では出ない
- プラン: `user.plan` が `free`（プロット1つまで）か `pro`（無制限）。上限は `src/lib/data.ts` の `PLOT_LIMITS`
- スキーマを変えたら、デプロイの前に Neon にもマイグレーションを当てる:
  `vercel env pull /tmp/x.env --environment production` → `DATABASE_URL=<DATABASE_URL_UNPOOLED> npx drizzle-kit migrate`
- デプロイ: `vercel deploy --prod`（本人が言ったときだけ）
