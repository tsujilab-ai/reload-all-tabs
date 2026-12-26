# Chrome ウェブストア 申請フォーム記入内容

デベロッパーダッシュボード（https://chrome.google.com/webstore/devconsole ）の各欄へ、以下をコピーして貼る。**まだ提出していない**（公開はオーナーが決める）。

## ストア掲載情報

**名前と概要**: zip の中の `manifest.json`（`name`・`description`）がそのまま使われる。変えるときは manifest を直して zip を作り直す。

**詳細説明**
```
ツールバーのアイコンを1回押すと、開いている全ウィンドウのタブをまとめて更新します。

■ こんなときに
・ダッシュボードや管理画面をたくさん開いていて、まとめて最新にしたい
・1枚ずつ F5 を押すのが面倒

■ 使い方
アイコンを押すだけです。設定はありません。
パズルのアイコンから「Reload All Tabs」をピン留めすると押しやすくなります。

■ 更新しないタブ
・設定や拡張機能など、Chrome の特殊なページ
・メモリ節約で休止中のタブ、まだ読み込んでいないタブ（一斉に読み込んで重くなるのを防ぐためです。開いたときに読み込まれます）

■ ご注意
・フォームに入力中のタブも更新されます。入力した内容が消えることがあります
・普通の更新です（キャッシュを無視する強制更新ではありません）

■ プライバシー
この拡張は外部と通信しません。タブの URL は、特殊なページかどうかを見分けるためだけに使い、保存も送信もしません。ページの中身を読む権限は持っていません。
```

**カテゴリ**: ツール
**言語**: 日本語（主）

**English description（言語追加時）**
```
Click the toolbar icon once to reload every tab in every window.

• Great for dashboards and admin pages you keep open all day
• No settings, just one click
• Skips special Chrome pages, tabs put to sleep by Memory Saver, and tabs that haven't loaded yet
• Normal reload (does not bypass the cache)
• No network requests of its own. Tab URLs are used only to recognize special pages, and are never saved or sent

Note: tabs with half-filled forms are reloaded too, so unsaved input may be lost.
```

## 画像

| 項目 | ファイル |
|---|---|
| アイコン 128×128 | `icons/icon128.png`（zip に同梱） |
| スクリーンショット 1280×800 | `store/screenshot-1-1280x800.png`・`store/screenshot-2-1280x800.png` |
| 小プロモタイル 440×280 | `store/promo-small-440x280.png` |

原本は `assets/`。headless Chrome で、`assets/screenshots.html#1`・`#2` は 1280×800、`assets/promo-small.html` は 440×280 で撮る。アイコンは `assets/icon.svg` の `<svg>` に各サイズの `width`・`height` を足し、背景を透明にして撮る。`icon.svg` の図形は他の 2 つの HTML にも写してあるので、直すときは揃える。

## プライバシー

**プライバシーポリシー URL**: 未定。`docs/privacy-policy.md` を誰でも開ける場所に置いて、その URL を書く（このリポが非公開の間、リポの URL は使えない）。

**単一目的の説明**
```
開いている全ウィンドウのタブを、1クリックでまとめて更新する。
```

**権限の理由**

| 権限 | 記入文 |
|---|---|
| tabs | 各タブの URL を読み、更新できない・すべきでない特殊なページ（chrome:// など）を対象から外すため。URL は判定にだけ使い、保存・送信しない。 |

**リモートコードの使用**: いいえ

**データ使用の開示**: 収集する項目は無し（URL はその場の判定だけに使い、保存も送信もしない。その旨をポリシーに明記してある）。確認の 3 項目にはチェックする。

## 配布

公開範囲: 公開 ／ 地域: すべて ／ 無料

## 提出前チェック

- [ ] `node --test` が緑
- [ ] `python scripts/package.py` で zip を作り、中身が `manifest.json`・`background.js`・`reload.js`・`icons/` だけ
- [ ] プライバシーポリシーの URL を、ログインしていないブラウザで開ける
