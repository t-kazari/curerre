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

## 4. 学習コース 単元確認テスト・修了クイズ JSON 構造例

`upsert_lesson_quiz_draft` および `upsert_quiz_for_course_draft` の `questions` 引数は以下の形式で渡します（`question_type` は `"single"` 単一選択 / `"multiple"` 複数選択、省略時は `"single"`）。

```json
[
  {
    "question_text": "Cloud Run でアイドル時の待機料金をゼロにする設定はどれですか？",
    "question_type": "single",
    "explanation": "--min-instances 0 を指定すると、リクエストがない時間帯はコンテナが自動停止し待機課金が発生しません。",
    "sort_order": 1,
    "choices": [
      { "choice_text": "--min-instances 0", "is_correct": true, "sort_order": 1 },
      { "choice_text": "--min-instances 1", "is_correct": false, "sort_order": 2 },
      { "choice_text": "--no-cpu-throttling", "is_correct": false, "sort_order": 3 }
    ]
  },
  {
    "question_text": "Cloud Run のセキュリティ・機密管理のベストプラクティスをすべて選んでください。",
    "question_type": "multiple",
    "explanation": "機密値は Secret Manager で注入し、アップロード画像は公開アクセス防止の GCS バケットで保護します。",
    "sort_order": 2,
    "choices": [
      { "choice_text": "DB接続文字列は Secret Manager で注入する", "is_correct": true, "sort_order": 1 },
      { "choice_text": "画像は非公開 GCS バケットで保護する", "is_correct": true, "sort_order": 2 },
      { "choice_text": "APIキーを Dockerfile に直書きする", "is_correct": false, "sort_order": 3 }
    ]
  }
]
```

**品質基準**:
- 各設問に選択肢を **2〜4個** 用意し、`"single"` は正解（`"is_correct": true`）を **ちょうど1件**、`"multiple"` は正解を **1件以上** 設定する。
- 単元確認テストでは `is_required: true`（合格必須・既定）または `is_required: false`（任意・セルフチェック）を学習目的に合わせて指定する。
- 正誤フィードバック時に受講生へ表示されるため、`explanation`（解説）を必ず分かりやすく記載する。
- 設問（`question_text`）・選択肢（`choice_text`）・解説（`explanation`）でコードブロックを書く際は、1行にまとめず必ず `\n` で改行した標準 Markdown フェンス形式にする（例: `"コード例:\n```python\nprint(\"hello\")\n```"`）。

---

## 5. ラーニングトラック下書き作成のポイント（`manager` / `admin` 限定）

- `title`: 重複不可の明確なトラック名（例: `クラウドエンジニア基礎ロードマップ`）。既存トラックと同名の場合は `409` エラー。
- `description`: 対象者・到達目標・推奨受講順序の意図を 1〜3 文で記載。
- `icon_name`: 推奨アイコン識別子（`code`, `cloud`, `server`, `layout`, `database` 等、既定 `"code"`）。
- `course_ids`: 事前に `search_courses` または `list_my_drafts` で確認した `course_id` を学習順に配列指定（例: `[10, 12, 15]`）。重複IDは自動除去され、先頭から `sort_order = 1, 2, ...` で編成される。
- 作成・更新後は必ず非公開（`is_published = False`）で保存されるため、`/admin/courses?tab=tracks` での目視確認・公開を案内する。
