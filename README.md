# reload-all-tabs — 全タブ一括リロード拡張

> **English summary.** `reload-all-tabs` is a tiny Chrome extension (Manifest V3). Clicking its toolbar icon performs a normal reload of every tab in every window, skipping special pages such as `chrome://`, `edge://`, `about:` and `devtools://`. It has no host permissions, no content scripts and makes no network requests of its own; the only permission is `tabs`, used to read each tab's URL so special pages can be skipped. Load it unpacked from this folder. MIT licensed. See `AGENTS.md` for how to verify changes.

ツールバーのアイコンを1回クリックすると、**全ウィンドウの全タブを通常リロード**する Chrome 拡張です（Manifest V3）。

## 誰の何の困りごとか

ダッシュボードや管理画面など、たくさんのタブを開いたまま作業していて、まとめて最新の状態にしたい人向けです。1枚ずつ F5 を押す手間をなくします。

## 導入手順（パッケージ化されていない拡張として読み込む）

1. このフォルダ（`manifest.json` がある場所）を手元に置く
2. Chrome で `chrome://extensions` を開く
3. 右上の「デベロッパー モード」をオンにする
4. 「パッケージ化されていない拡張機能を読み込む」でこのフォルダを選ぶ
5. ツールバーのパズルアイコンから「Reload All Tabs」をピン留めすると押しやすい

Chromium 系の Edge でも `edge://extensions` から同じ手順で読み込めるはずです（Edge での動作は未確認）。Chrome ウェブストアには公開していません。

## 使い方

ツールバーのアイコン（ホバーすると「全ウィンドウの全タブを更新」）をクリックするだけです。

- **通常リロード**です（キャッシュを無視する強制リロードではありません）。
- 全ウィンドウが対象です（通常ウィンドウ・ポップアップなど、ウィンドウの種類で絞りません）。
- フォームに入力途中のタブもリロードされます。入力内容が消えることがあるので注意してください。

### リロードしない特殊ページ

次のスキームで始まるタブは飛ばします（大文字小文字は区別しません）。ブラウザの設定画面や開発者ツールなど、リロードすべきでない・できないページです。

| スキーム | 例 |
|---|---|
| `chrome://` | 設定・拡張機能・新しいタブ |
| `chrome-untrusted://` | Chrome 内部の一部ページ |
| `edge://` | Edge の設定画面 |
| `about:` | `about:blank` など |
| `devtools://` | 開発者ツール |

- タブ ID が取れないタブも飛ばします（`chrome.tabs.reload` は ID を省略すると今のタブをリロードするので、二重リロードを防ぐため）。
- メモリ節約（Memory Saver 等）で**破棄（discard）済みのタブと、まだ読み込んでいないタブ（`status: "unloaded"`）は飛ばします**。Chrome は破棄済みタブにリロードを送ると実際に読み込み直すため（実 Chrome で確認）、数十枚が1クリックで一斉に読み込まれて低スペックの PC が固まるのを防ぎます。開いたときに読み込まれます。
- 閉じかけのタブなどでリロードに失敗しても、残りのタブは続けてリロードします。失敗は拡張の service worker のコンソールに警告として出ます。
- Chrome ウェブストアのページなど、上の表に無い特殊なページは飛ばしません（リロードに失敗しても続行するだけです）。
- `data:`・`view-source:`・`chrome-extension://`（拡張のページ）は**意図して飛ばしません**。中身を再表示するだけで害が無く、利用者が開いているページなので、ほかのタブと同じく最新にします（テストで固定）。
- 読み込み中で URL がまだ決まっていないタブは、行き先（`pendingUrl`）で特殊ページかを判定します。
- リロードの途中でアイコンをもう一度押しても、二重には実行しません（終わってから押せば動きます）。タブ一覧の取得に失敗したときは警告を出すだけで、次のクリックは動きます。

## `tabs` 権限が要る理由

`manifest.json` の権限は `tabs` だけです。

- `tabs` 権限が無いと、拡張からは各タブの **URL が見えません**。URL が見えないと `chrome://` などの特殊ページを見分けられず、飛ばせません。
- Chrome の権限警告では「閲覧履歴の読み取り」に当たる権限です。この拡張が URL を使うのは**特殊ページかどうかの判定だけ**で、保存も送信もしません（ネットワーク通信をするコードはありません）。
- ページの中身を読み書きする権限（ホスト権限・`scripting`・コンテンツスクリプト）は持っていません。

## 現状できること／まだできないこと

できること:

- アイコンのクリックで全ウィンドウの全タブを通常リロード（特殊ページと ID の無いタブは飛ばす）
- テスト 22 件（特殊ページの判定・通常リロードであること・失敗時の続行・ID の無いタブ・破棄済みタブ・pendingUrl・連打・manifest の権限と形・アイコン・background.js の配線）
- headless Chrome 155 に読み込み、service worker（ES Modules）が起動してクリックのリスナーを登録することを確認済み（2026-10-25）

まだできないこと・確かめていないこと:

- 実際にアイコンを押した経路は CI では確かめていません。手動の `node tests/e2e/browser.mjs` で、headless Chrome の `Extensions.triggerAction`（本物の onClicked 経路）を通して確かめます（通常の4ページは各1回だけ通常リロード・破棄済みタブは読み込まない・特殊ページは動かない・途中の1枚が閉じても続行）。人が実際のツールバーを押す操作そのものは再現していません。ロジックは偽の tabs API を使ったテストで確かめています
- 強制リロード（キャッシュ無視）や、今のウィンドウだけ・特定のタブだけといった切り替えはありません
- Edge・Brave など他の Chromium 系ブラウザでの動作は未確認

## 開発

Node.js 22 で、追加のインストールなしにテストできます。

```bash
node --test
```

| ファイル | 役割 |
|---|---|
| `manifest.json` | 拡張の定義（MV3・service worker は `"type": "module"`） |
| `background.js` | アイコンのクリックを受けて `reloadAllTabs(chrome.tabs)` を呼ぶだけ |
| `reload.js` | 特殊ページの判定とリロードの本体（`chrome.*` に直接触らない純粋なモジュール） |
| `icons/`・`assets/` | 同梱する PNG アイコンと、アイコン・ストア画像の原本 |
| `store/` | ウェブストアの掲載文（`listing.md`）と画像 |
| `scripts/package.py` | ウェブストアに出す zip を作る（Python の標準ライブラリだけ） |
| `tests/reload.test.js` | `node --test` のテスト（判定・リロード・クリックの処理・background.js の配線） |
| `tests/manifest.test.js` | `manifest.json` の権限（`tabs` だけ）・service worker の形・`default_popup` が無いこと |
| `tests/e2e/browser.mjs` | 実 Chrome での通し確認（手動・CI では回さない。使い捨てプロファイルで読み込み、終わると Chrome を止めて PID を表示） |
| `package.json` | Node に ES Modules として読ませるためと `npm test` 用（依存は無い） |

## ドキュメント

| 文書 | 中身 |
|---|---|
| [MAINTAINING.md](MAINTAINING.md) | 保守する人向け: ファイルの種類・逆引き・確認手順・壊れたとき・用語集（`AGENTS.md` と食い違ったら `AGENTS.md` が現行の約束） |
| [docs/concept.md](docs/concept.md) | 構想・要件・設計・決定（短くまとめて1本） |
| [store/listing.md](store/listing.md) | ウェブストアの申請フォームに貼る文面と提出前チェック（未提出） |
| [docs/privacy-policy.md](docs/privacy-policy.md) | プライバシーポリシー（日英） |
| [AGENTS.md](AGENTS.md) | AI エージェント向けの検証コマンドと禁止事項 |
| [SECURITY.md](SECURITY.md) | 脆弱性の報告窓口 |

## ライセンス

[MIT License](LICENSE)。著作者表記は「つじラボ」です。
