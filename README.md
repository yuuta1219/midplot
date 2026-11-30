# midplot

三幕構成（Save the Cat の15ビート）で話を管理するツール。

- **本体はローカルの Markdown ファイル**（`stories/<名前>.md`）。手で直しても、git で差分を見てもいい
- **Claude から直せる**（MCP）。「ミッドポイントをもっと派手にして」と頼むと、そのビートだけ書きかわる
- **ブラウザで見る**（http://localhost:4545）。三幕を3列のカードで見せる。その場で書けて、Claude が直したらすぐ画面に出る

Node 22 以上だけで動く。`npm install` はいらない。

## 使い方

### ブラウザの画面
```sh
npm start        # → http://localhost:4545
```
MCP サーバーが動いているとき（Claude Code / Desktop を開いているとき）は、画面もいっしょに起動しているので、これはいらない。

### Claude Code
```sh
claude mcp add -s user midplot -- /opt/homebrew/bin/node /Users/sakiyamayuuta/workspace/midplot/mcp.mjs
```

### Claude Desktop
`~/Library/Application Support/Claude/claude_desktop_config.json` に足して、Desktop を再起動する。
```json
{
  "mcpServers": {
    "midplot": {
      "command": "/opt/homebrew/bin/node",
      "args": ["/Users/sakiyamayuuta/workspace/midplot/mcp.mjs"]
    }
  }
}
```
（Desktop は PATH を引きつがないので、node はフルパスで書く）

## MCP のツール
| ツール | すること |
|---|---|
| `list_stories` | 話の一覧（何ビート書いたか） |
| `read_story` | 1つの話をぜんぶ読む |
| `read_beat` | 1ビートだけ読む |
| `update_beat` | 1ビートを書きかえる／うしろに足す |
| `update_story_info` | タイトル・ログラインを変える |
| `create_story` | 新しい話を作る |
| `open_board` | ブラウザで画面を開く |

ビートは番号（1〜15）・日本語名（「ミッドポイント」）・英語名（「Midpoint」）のどれでも指定できる。

## 設定（環境変数）
| 名前 | 既定 | |
|---|---|---|
| `MIDPLOT_DIR` | `./stories` | 話のファイルを置く場所 |
| `MIDPLOT_PORT` | `4545` | 画面のポート |
| `MIDPLOT_NO_BOARD` | | `1` にすると MCP が画面を起動しない |

## ファイルの形
```md
---
title: "タイトル"
logline: "ひとことで"
---

# 第一幕

## 1. オープニング・イメージ

本文…

## 2. テーマの提示
…
```
見出し（`## きっかけ` など）でビートを見分ける。番号はなくてもいい。本文の行頭の `#` は全角の `＃` にして保存する。

## テスト
```sh
npm test
```
