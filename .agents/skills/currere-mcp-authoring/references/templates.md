# Currere コンテンツ作成テンプレート ＆ サニタイズ基準

## 1. 機密情報サニタイズ置換早見表（送信前チェック）

MCP へ送信する前に、以下の情報が本文・コード・説明に含まれていないか必ず確認して置き換えてください。

| 対象情報 | NG例（送信禁止） | OK例（置換後） |
|---|---|---|
| APIキー / PAT / トークン | `currere_pat_abc123...`, `AIza...`, `sk-...` | `<YOUR_CURRERE_PAT>`, `<API_KEY>` |
| 顧客名・案件固有ID | `〇〇株式会社様向け案件`, `proj-client-123` | `業務システム開発プロジェクト`, `<CLIENT_NAME>` |
| データベース接続文字列 | `postgresql://user:RealPass@10.0.0.5:5432/db` | `postgresql://<USER>:<PASSWORD>@<HOST>:5432/<DB_NAME>` |
| 社内IP / 個人情報 | `192.168.10.25`, 実名メールアドレス | `<INTERNAL_HOST>`, `user@example.com` |

---

## 2. 技術記事 Markdown テンプレート

```markdown
## 背景・課題
- 何が起きたか、どのような開発・業務上の課題を解決する記事か（1〜3行）

## 環境・前提条件
- 対象技術 / バージョン / 前提知識

## 手順・解決策
1. 具体的な手順や設計方針
2. コマンド例やコードブロック（汎用化・マスク済み）

```python
# ここに汎用コード例
```

## ハマりポイント・注意点
- 実務で気をつけるべき制約やトラブル回避策

## まとめ
- この知見で得られる効果や関連ドキュメント
```

---

## 3. コードスニペット作成のポイント

- `filename`: 役割が一目で分かる拡張子付きファイル名（例: `cloudrun_healthcheck.py`, `useDebounce.ts`）
- `language`: 小文字の言語識別子（`python`, `typescript`, `bash`, `powershell`, `sql`, `yaml`, `dockerfile` 等）
- `description`: 「いつ・どの場面でコピペして使えるか」を 1〜2 文で簡潔に記載
- `code_content`: そのままコピペして動く最小限かつ安全なコード（秘密値・環境固有URLは環境変数やプレースホルダ化）

---

## 4. 学習コース 修了クイズ JSON 構造例

`upsert_quiz_for_course_draft` の `questions` 引数は以下の形式で渡します。

```json
[
  {
    "question_text": "Cloud Run でアイドル時の待機料金をゼロにする設定はどれですか？",
    "explanation": "--min-instances 0 を指定すると、リクエストがない時間帯はコンテナが自動停止し待機課金が発生しません。",
    "sort_order": 1,
    "choices": [
      { "choice_text": "--min-instances 0", "is_correct": true, "sort_order": 1 },
      { "choice_text": "--min-instances 1", "is_correct": false, "sort_order": 2 },
      { "choice_text": "--no-cpu-throttling", "is_correct": false, "sort_order": 3 }
    ]
  }
]
```

**品質基準**:
- 各設問に選択肢を **2〜4個** 用意し、正解（`"is_correct": true`）を少なくとも1つ設定する。
- 正誤フィードバック時に受講生へ表示されるため、`explanation`（解説）を必ず分かりやすく記載する。
