# AGENTS.md — reload-all-tabs

AI エージェント（Claude Code・Codex 等）がこのリポで作業するときの約束。人向けの説明は README.md と docs/ にある。

## 検証コマンド（これが緑になるまで「完了」と言わない）

```bash
node --test
```

- CI（`.github/workflows/ci.yml` のジョブ `test`）も同じコマンドを回す。main のマージ条件になっている。
- ロジックの追加・修正はテストを先に書く。バグ修正は失敗するテストで再現してから直す。
- 新しいテストは、実装を一度壊して赤になることを確かめてから緑にする。
- ロジックは `reload.js` に置き、`chrome.*` を直接参照しない（tabs API を引数で受け取る）。`background.js` はリスナー登録だけにする。
- `manifest.json` の `background.type: "module"` を外さない（外すと `import` で service worker の登録が失敗する。headless Chrome で確認済み）。
- 実ブラウザで確かめるときは使い捨てのプロファイル（`--user-data-dir` に一時ディレクトリ）を使う。利用者の Chrome プロファイルに読み込まない。`node tests/e2e/browser.mjs`（と `--scenario=fail`）がその形で回す（手動・CI では回さない）。

## 禁止事項

- 権限を増やさない（ホスト権限・`scripting`・コンテンツスクリプト・`<all_urls>` など）。増やすなら理由を docs/concept.md の決定記録に書いて人間の承認を取る。
- タブの URL・タイトルを保存・送信するコードを足さない。外部へ通信しない。
- 依存ライブラリを追加しない（`package.json` に dependencies を足さない）。
- 秘密値・実データ・個人情報・個人メールアドレスをコミットしない。
- `main` へ直接 push しない。force push しない。feature ブランチ → PR で進める。
- リポを public にしない・ウェブストアに公開しない（公開はオーナーが決める）。
- `.gitignore` 済みの内部メモ（memory.md / knowledge.md / todo.md / HANDOVER.md / HANDOFF_*.md / REFACTORING_*.md / CODE_REVIEW_*.md / CTO-AUDIT-REPORT.md / .team/）をコミットしない。

## 仕様の置き場

- 構想・要件（受け入れ基準）・設計・決定記録・ロードマップ: docs/concept.md
- 方針を変えたら docs/concept.md の決定記録に1件追記する
