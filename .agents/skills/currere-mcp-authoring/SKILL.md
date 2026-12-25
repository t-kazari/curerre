---
name: currere-mcp-authoring
metadata:
  category: Knowledge & Learning
description: >-
  キャリア＆ナレッジハブ -Currere- のリモート MCP サーバ（currere-mcp）を使って、
  社内ナレッジ（技術記事・コードスニペット・学習コース）の検索・要約や、新規・更新の
  下書き登録（記事・スニペット・コース/単元/確認テスト/修了クイズ・ラーニングトラック）を安全に行うためのスキル。
  ユーザーが「Currereに記事を投稿・下書き保存したい」「スニペットを登録したい」
  「学習コース案を作りたい」「ラーニングトラック案を作りたい」「社内ナレッジを検索して」と依頼したときに必ず使用する。
---

# Currere MCP 活用ガイド（ナレッジ検索 ＆ 下書き作成）

このスキルは、リモート MCP サーバ `currere-mcp` の全 18 ツールを使い、安全かつ統一された品質でナレッジの検索と下書き作成を行うための標準手順を定めます。

詳細リファレンス：
- 記事・クイズ・サニタイズのテンプレート: [templates.md](./references/templates.md)
- 全 18 MCP ツールの引数・戻り値仕様: [tools-reference.md](./references/tools-reference.md)

---

## 1. 絶対順守の安全・品質ルール

1. **公開安全ガードの前提を崩さない**
   - `currere-mcp` には本公開・削除ツールが存在せず、すべての作成・更新は強制的に **「下書き（非公開）」** として保存されます。
   - 本公開は承認者（`manager` / `admin`）または作成者が Web 画面から目視確認のうえ実施する運用のため、ユーザーには「下書きとして保存しました」と明示し、確認用パスを案内してください。
2. **送信前サニタイズ（機密・顧客情報の除外）**
   - タイトル・本文・タグ・コード・解説文のすべてにおいて、**社外秘情報・顧客の固有名詞・APIキー・パスワード・シークレット文字列・個人情報・本番接続文字列/内部IP** を含めないでください。
   - 作業ログやコードからナレッジを起こす場合は、必ず汎用プレースホルダ（例: `<PROJECT_ID>`, `example-service`, `YOUR_API_KEY`）へ置換してください（[置換ルール参照](./references/templates.md)）。
3. **書き込み前の事前確認（ID 整合性と重複防止）**
   - 新規作成の前に `list_skills` で正確な `skill_id` を取得してください（該当なしの場合は `None`）。
   - 同テーマの重複記事・重複コースを避けるため、作成前に `search_articles` / `search_snippets` / `search_courses` で既存コンテンツを確認してください。
   - 既存の下書きを更新したい場合は、必ず先に `list_my_drafts` で自分の未公開レコードの `id` を確認してください（**公開済みコンテンツや他人の下書きは MCP から更新不可**）。

---

## 2. 用途別ワークフロー

### A. 社内ナレッジを横断検索・参照する
1. テーマに合う `skill_id` を調べる必要があれば `list_skills` を呼ぶ。
2. `search_articles`（`query`, `skill_id`, `tag`）、`search_snippets`（`query`, `language`, `skill_id`）、`search_courses`（`query`, `skill_id`）を必要な範囲で呼び出す。
3. 有力な候補が見つかれば `get_article` / `get_snippet` / `get_course_detail` で全文・構成を取得し、出典（タイトル・ID・作成者）を添えて要約・回答する。

### B. 技術記事を下書き作成・更新する
1. `list_skills` で関連 `skill_id` を確認し、`search_articles` で類似記事の有無を確認する。
2. [記事テンプレート](./references/templates.md) に沿って Markdown 本文（背景・解決手順・コード例・注意点・まとめ）を構成し、機密情報をサニタイズする。
3. 新規なら `create_article_draft(title, content, skill_id, tags)`、自分の既存下書きの追記・修正なら `update_article_draft(article_id, ...)` を実行する。
4. 戻り値の `id`・`review_path`（`/knowledge/articles/{id}`）と「下書き（非公開）で保存済み・Web確認後に公開可能」である旨をユーザーへ報告する。

### C. コードスニペットを非公開登録・更新する
1. 汎用化チェック（環境依存の秘密値や業務固有IDを除去したか）を行う。
2. `list_skills` で関連 `skill_id` を確認する。
3. 新規なら `create_snippet_draft(title, filename, language, code_content, description, skill_id)`、自分の非公開スニペット修正なら `update_snippet_draft(snippet_id, ...)` を実行する。
4. 戻り値の `id`・`review_path`（`/admin/reviews`）と「非公開スニペットとして保存済み」である旨を報告する。

### D. 学習コース案（コース＋単元＋単元確認テスト＋修了クイズ）を一括下書き作成する
> **前提権限**: コース作成系ツール（`create_course_draft`, `add_lesson_to_course_draft`, `upsert_lesson_quiz_draft`, `upsert_quiz_for_course_draft`）は `creator` / `manager` / `admin` / メンター（`is_mentor=True`）のみ利用可能です。`403` が返った場合は、記事・スニペットの下書き作成に切り替えるか権限付与を案内してください。

1. `search_courses` で公開トラック一覧（`tracks`）と既存コースを確認し、`list_skills` で `skill_id` を特定する。
2. `create_course_draft(title, description, skill_id, difficulty_level, estimated_minutes, track_id)` を呼び、下書きコース `course_id` を作成する（`difficulty_level` は `beginner` / `intermediate` / `advanced`）。
3. カリキュラムに沿って `add_lesson_to_course_draft(course_id, title, content_body, content_type, media_url, sort_order)` を単元数ぶん順番に呼ぶ（`sort_order` は `1, 2, 3...` を推奨）。
4. 単元ごとの確認テスト（任意）が必要な場合は `upsert_lesson_quiz_draft(lesson_id, title, questions, passing_percentage, is_required)` を呼ぶ。`is_required=True`（既定）で合格必須、`is_required=False` で任意（セルフチェック）を設定できる。
5. コース末尾の理解度チェック（任意）が必要な場合は `upsert_quiz_for_course_draft(course_id, title, questions, passing_percentage)` を呼ぶ。各設問は `question_type`（`"single"` 単一選択 / `"multiple"` 複数選択、既定 `"single"`）、選択肢 2 つ以上、正解（単一＝ちょうど 1 件・複数＝1 件以上）、`explanation` 解説文付きを推奨（[クイズ構造例](./references/templates.md) 参照）。
6. 最後に `get_course_detail(course_id)` で単元順序・単元確認テスト・設問数を検算し、`course_id`・`review_path`（`/admin/courses/{id}/edit` および `/admin/reviews`）を報告する。

### E. ラーニングトラック案を下書き作成・更新する（`manager` / `admin` 限定）
> **前提権限**: トラック作成・更新ツール（`create_track_draft`, `update_track_draft`）は Web 側トラックマスタ管理（`/api/admin/masters/tracks`）と同様に **`manager` / `admin` のみ利用可能** です（`creator` / `general` / `sales` は `403`）。

1. `search_courses` で既存の公開トラックとコース一覧（`course_id`）を確認する。更新時は `list_my_drafts` の `tracks` 配列から未公開トラック `track_id` を確認する（公開済みトラックは MCP から更新不可）。
2. 新規なら `create_track_draft(title, description, icon_name, target_job_type_id, sort_order, course_ids)`、未公開トラックの修正・順序入れ替えなら `update_track_draft(track_id, ...)` を実行する。`course_ids` を渡すと重複除去の上、指定した順序で配下コースが編成される。
3. 戻り値の `id`・`courses_count`・`review_path`（`/admin/courses?tab=tracks`）と「下書き（非公開）で保存済み・Web画面で確認後に公開可能」である旨を報告する。

---

## 3. 完了報告テンプレート ＆ エラー時案内

- **作成・更新成功時の報告必須項目**:
  - 作成した種別（下書き記事 / 非公開スニペット / 下書きコース / 下書きトラック）とタイトル・ID
  - 必ず非公開（下書き）状態で保存された旨（MCP からは本公開されないこと）
  - 確認・承認用パス（例: `/knowledge/articles/{id}`, `/admin/reviews`, `/admin/courses/{id}/edit`, `/admin/courses?tab=tracks`）
- **認証エラー（401 / トークン未設定・失効・期限切れ）時**:
  - Currere の Web 画面右上メニュー →「**AI連携 (MCP / APIトークン)**」（`/settings/mcp`）で PAT（`currere_pat_...`）を発行し、表示される Antigravity / Claude Code 用設定スニペットを更新するよう案内する。
- **権限エラー（403）時**:
  - 公開済み記事/スニペット/トラック・他者の下書き・他者のコースは MCP から編集できないため、Web 画面で編集するか、自分の新しい下書きとして作り直す選択肢を提案する。
  - トラック作成・更新系で `403` が返った場合は `manager` / `admin` 権限が必要である旨を案内する。
