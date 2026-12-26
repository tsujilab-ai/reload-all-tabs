# Security Policy ／ セキュリティポリシー

reload-all-tabs の脆弱性や不正利用に気づいたら、内容に応じて次の窓口へ知らせてください。個人の連絡先は公開していません。

| 内容 | 窓口 |
|---|---|
| 秘密にする必要のない不具合・質問 | GitHub Issue（`https://github.com/tsujilab-ai/reload-all-tabs/issues`） |
| 脆弱性（悪用につながる詳細を含むもの） | GitHub の Private Vulnerability Reporting（`https://github.com/tsujilab-ai/reload-all-tabs/security/advisories/new`） |
| スパム・なりすまし・悪用目的のコンテンツ | GitHub への通報（`https://github.com/contact/report-abuse`） |

- 脆弱性の詳細は公開の Issue / PR に書かないでください。

## この拡張が扱うもの

- 権限は `tabs` だけです。各タブの URL を読むのは、特殊ページ（`chrome://` など）を飛ばす判定のためだけで、保存・送信はしません。
- ホスト権限・コンテンツスクリプトを持たず、ページの中身を読み書きしません。ネットワーク通信をするコードはありません。

## English

Please do not post vulnerability details in public issues. Use GitHub Private Vulnerability Reporting for security issues, regular Issues for non-sensitive bugs, and GitHub's report-abuse form for abusive content. No personal contact address is published. The extension requests only the `tabs` permission (to read tab URLs so special pages can be skipped); it stores and sends nothing.
