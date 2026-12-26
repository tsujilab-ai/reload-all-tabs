# 構想・要件・設計 — reload-all-tabs

> 出典 ID: P117（idea-factory 台帳）。小さな拡張なので、雛形の docs 5本（構想・要件・設計・ロードマップ・決定記録）を1本にまとめた。

## 構想

| ID | 名前 | 概要 |
|---|---|---|
| P117 | reload-all-tabs | ブラウザの全タブを一括再読み込みする拡張 |

- 困りごと: 多数のタブを開いたまま作業していて、まとめて更新したい（1枚ずつ F5 を押すのが面倒）
- やらないこと: ページの中身を読み書きすること、外部への通信、タブの URL の保存

## 要件と受け入れ基準

| ID | 要件 | 受け入れ基準（`tests/reload.test.js`） |
|---|---|---|
| F1 | アイコンのクリックで全ウィンドウの全タブを対象にする | `chrome.tabs.query({})`（絞り込みなし）で取得する／background.js がクリックのリスナーを登録し、押すとリロードが呼ばれる |
| F2 | 通常リロードにする | `chrome.tabs.reload(tabId)` を第2引数なしで呼ぶ |
| F3 | 特殊ページ（`chrome://`・`chrome-untrusted://`・`edge://`・`about:`・`devtools://`）を飛ばす。大文字小文字は区別しない。先頭以外に現れた場合は飛ばさない | 5スキームすべてと大文字・先頭以外のケース |
| F4 | ID の無いタブ（`TAB_ID_NONE` = -1 を含む）を飛ばす | `reload` が呼ばれない |
| F5 | 1つのタブで失敗しても残りを続ける | 失敗を数えて警告を1件出し、後続のタブもリロードする |

非機能: 権限は `tabs` だけ（URL を読んで特殊ページを見分けるため）。ホスト権限・コンテンツスクリプト・通信なし。依存なし。

## 設計

```
アイコンをクリック
  └─ background.js（service worker, ES Modules）
       └─ reloadAllTabs(chrome.tabs)   … reload.js
            ├─ chrome.tabs.query({}) で全タブ取得
            ├─ hasReloadableId(tab) && isReloadable(tab.url || tab.pendingUrl) && !isUnloaded(tab) のものだけ
            └─ chrome.tabs.reload(tab.id) を順に await（失敗は warn して続行）
```

- `reload.js` は `chrome.*` を直接参照せず、tabs API を引数で受け取る。Node の `node --test` で偽の tabs API を渡して確かめられるようにするため。
- `background.js` はリスナー登録の1行だけにして、ロジックを持たせない（登録するのは `makeClickHandler(chrome.tabs)`。実行中の連打を無視し、タブ一覧の取得の失敗を警告にする）。テストでは `globalThis.chrome` を差し替えて読み込み、配線を確かめる。

## 決定記録

### ADR-0001 判定ロジックを純粋なモジュールに分け、service worker を ES Modules にする（2026-10-25・採用）

- 背景: 元の background.js は判定とリロードがリスナーの中にあり、テストできなかった。
- 決定: 判定とリロードを `reload.js` に分け、`manifest.json` の `background.type` を `"module"` にして `import` する。Node 側は `package.json` の `"type": "module"` で同じファイルを読む。
- 合わせて直したこと: ID の無いタブで `chrome.tabs.reload(undefined)` を呼ぶと今のタブが二重にリロードされるので飛ばすようにした。スキームの判定を大文字小文字を区別しない形にした。
- 影響: headless Chrome 155 で読み込み・service worker の起動・リスナー登録を確認済み（`"type": "module"` を外すと service worker が起動しないことも確認）。古い Chrome での動作は確かめていない。

### ADR-0002 破棄済み・未読み込みのタブはリロードしない（2026-10-25・採用）

- 背景: 破棄（discard）済みタブはリロードに「失敗して飛ぶ」と考えていたが確かめていなかった。実 Chrome で `chrome.tabs.discard` したタブに `chrome.tabs.reload` を送ると、実際に読み込み直した（`tests/e2e/browser.mjs` で判定を外すと破棄済みの /b に +1 のアクセス）。Memory Saver で破棄された数十枚が1クリックで一斉に読み込まれると、低スペックの PC が固まる。
- 決定: `tab.discarded === true` と `tab.status === "unloaded"` のタブは飛ばす（開いたときに読み込まれる）。
- 影響: 破棄済みタブは「最新の状態」にはならないが、開けばその時点の内容が読み込まれるので困らない。

### ADR-0003 MIT License・著作者「つじラボ」で公開する（2026-12-26・採用）

- 決定: リポを MIT License で公開する。著作者表記は「つじラボ」（オーナーの決定）。公開用のリポには、開発中の履歴を持ち込まず 1 コミットで出す。
- 理由: `tabs` 権限で何をしているかを、誰でもコードで確かめられるようにする。

## ロードマップ

| 段階 | 中身 | 完了の条件 |
|---|---|---|
| 0. 試作 | manifest.json と background.js だけの拡張（2026-06） | 手元の Chrome で動く |
| 1. 整備 | 判定の分離・テスト・CI・README（2026-10-25） | `node --test` と CI が緑 |
| 2. 公開 | MIT License でリポを公開し、ウェブストアに出す（ADR-0003） | アイコン・ライセンス・プライバシー記述を公開向けに整える |
| 3. 拡張（案） | 強制リロードの切り替え、今のウィンドウだけ、除外ドメインの設定 | 選んだものごとに ADR |
