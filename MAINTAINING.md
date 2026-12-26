# 保守ガイド

このリポ（Chrome 拡張 reload-all-tabs）を AI を使わずに保守するための案内です。何をするものかは [README.md](README.md) を先に読んでください。仕様の正本は `docs/concept.md`、AI 向けの約束（検証コマンド・禁止事項）は `AGENTS.md` で、文書同士が食い違ったら `AGENTS.md` が現行です。

## ファイルの種類

| 種類 | 例 | 何か | 直すときの注意 |
|---|---|---|---|
| 普通のコード | `reload.js`・`background.js` | 拡張の本体。`reload.js` が判定とリロード、`background.js` はクリックを受けて呼ぶだけ | 直したら `node --test` を回す |
| テスト | `tests/reload.test.js`・`tests/manifest.test.js` | Node 標準のテスト。偽のタブ API で `reload.js` を確かめる | 仕様を変えたらテストも直す（テストが仕様の記録を兼ねる） |
| 実ブラウザ確認 | `tests/e2e/browser.mjs` | 本物の Chrome に拡張を読み込んで確かめる手動用スクリプト。CI では回さない | 使い捨てプロファイルで動く。Chrome が要る |
| 設定 | `manifest.json`・`package.json`・`.github/workflows/ci.yml` | 拡張の定義・Node の設定・CI | `manifest.json` の注意は下の表 |
| AI への指示書 | `AGENTS.md` | AI が読む作業ルール（検証コマンドと禁止事項）。このリポの動きには影響しない | 人が読んでも守るべきルールとして有効 |
| 文書 | `README.md`・`docs/concept.md`・`SECURITY.md` | 人向けの説明・仕様・決定記録 | 方針を変えたら `docs/concept.md` の「決定記録」に 1 件足す |

## よくある作業（逆引き）

| やりたいこと | 触るファイル | 確かめ方 |
|---|---|---|
| 飛ばす特殊ページ（`chrome://` など）を増減したい | `reload.js` の `SKIP_PREFIXES`。同時に `tests/reload.test.js` の「除外スキームはすべてリロードしない」の一覧、README の表、`docs/concept.md` の F3 | `node --test`（`reload.js` の `SKIP_PREFIXES` とテストの `samples`（`tests/reload.test.js` の「除外スキームはすべてリロードしない」内）が食い違うと落ちる。README の表と `docs/concept.md` の F3 は検出されないので目で合わせる） |
| 飛ばす条件（ID の無いタブ・破棄済みタブ）を変えたい | `reload.js` の `hasReloadableId`・`isUnloaded`。理由は `docs/concept.md` の ADR-0002 | `node --test` |
| 通常リロードを強制リロード（キャッシュ無視）にしたい | `reload.js` の `tabsApi.reload(tab.id)` に `bypassCache` を渡す。テストが「通常リロード」を固定しているので直す | `node --test` |
| 権限を増やしたい | `manifest.json` の `permissions`。`AGENTS.md` の禁止事項により、理由を決定記録に書いて人間の承認が要る | `node --test`（`tests/manifest.test.js` が権限を `tabs` だけに固定している） |
| ストアに出す zip を作りたい | 変更不要。`python scripts/package.py` で `dist/` にできる。実行に使うファイルを足したら `scripts/package.py` の `INCLUDE` にも足す | 出力の一覧を目で見る（manifest が指すファイルの漏れは止まるが、`import` だけで使うファイルの漏れは止まらない） |
| 実際のブラウザで読み込んで試したい | 変更不要。`AGENTS.md` の約束で、普段使いの Chrome プロファイルには読み込まない | 使い捨てのプロファイルで Chrome を起動する（例: `chrome --user-data-dir=<新しい空の一時フォルダ>`）。その Chrome の `chrome://extensions` で「デベロッパー モード」→「パッケージ化されていない拡張機能を読み込む」からこのフォルダを選ぶ。終わったら Chrome を閉じ、一時フォルダを削除する。自動で行う `tests/e2e/browser.mjs` は下の「直したあとの確認」を参照 |

## 直したあとの確認

1. `node --test` — 全テストが pass（fail 0）なら OK。依存のインストールは不要（Node.js 22 を使う）
2. 任意・動く保証なし: 実ブラウザでの通し確認 `node tests/e2e/browser.mjs`（`--scenario=fail` で「途中の 1 枚が閉じても続行」の確認もできる）。Chrome が必要で、未指定時の場所は Windows の標準パスなので、Mac/Linux は `BROWSER=<chrome の実行ファイル>` の指定が必須。手動用で CI では回さない。作成者の Windows 環境で 2026-10-30 に 2 分待っても終了しなかった（`PID chrome=<番号>` と最初の 2 件の PASS を表示したあと止まった。原因は未調査）。スクリプトの通信待ちにタイムアウトが無く、止まると後始末まで届かない。止まったら次の後始末をする: (1) 冒頭に出た `PID chrome=<番号>` を控えておき、Windows は `taskkill /PID <番号>`、macOS/Linux は `kill <番号>` で止める (2) OS の一時フォルダ（Windows は `%TEMP%`、macOS/Linux は `/tmp` か `$TMPDIR`）に `reload-all-tabs-e2e-` で始まる一時フォルダが残ることがあるので削除する（macOS/Linux の例: `rm -rf /tmp/reload-all-tabs-e2e-*`。必ず `reload-all-tabs-e2e-` で始まる名前に限り、`$TMPDIR` を使っている場合はそちらの下を探す）

## 壊れたとき

| 症状 | まず見る所 | よくある原因 |
|---|---|---|
| 拡張を読み込んでもアイコンを押して何も起きない | `chrome://extensions` の「Service Worker」リンクからコンソールを開く | `manifest.json` の `background.type: "module"` を外した（`import` が失敗して service worker が起動しない）／`action` に `default_popup` を足した（クリックのイベントが発火しなくなる） |
| 一部のタブだけ更新されない | README の「リロードしない特殊ページ」 | 特殊ページ・破棄済みタブ・読み込み前のタブは仕様で飛ばす |
| 更新に失敗した警告が出る | service worker のコンソールの警告 | 閉じかけのタブ。残りは続けて更新される（仕様） |
| 権限・service worker の形・`default_popup` の崩れ | まず `node --test` で気づける（`tests/manifest.test.js`） | 上の 1 行目の原因 |
| CI が赤い | `.github/workflows/ci.yml`（`node --test` を回しているだけ） | 手元と同じ `node --test` を回して再現する |

## AI なしでは保守できない所

なし。コードは小さな JavaScript で、テストは `node --test` だけで回ります。`AGENTS.md` は AI 向けですが、書かれている内容（検証コマンド・禁止事項）は人が守っても同じです。

## 用語集

| 言葉 | 意味 |
|---|---|
| Manifest V3（MV3） | Chrome 拡張の定義ファイル（`manifest.json`）の現行の書式 |
| service worker | 拡張の裏で動くプログラム。このリポでは `background.js`。アイコンのクリックを受ける |
| discard（破棄） | Chrome がメモリ節約のためにタブの中身を捨てること。このリポでは破棄済みタブを更新せず飛ばす |
| headless Chrome | 画面を出さずに動かす Chrome。`tests/e2e/browser.mjs` が使う |
| ADR | 決定記録。`docs/concept.md` にある「なぜそう決めたか」の記録 |
| idea-factory | 作者のリポ量産用の雛形・台帳。このリポの保守には不要 |
