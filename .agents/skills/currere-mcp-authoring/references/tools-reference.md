# Currere MCP ツールリファレンス（全 18 ツール）

`mcp_server/app.py` で提供されている全ツールの仕様です。公開ツール・削除ツールは安全のため提供されていません。

---

## 1. 検索・参照系（8ツール：読み取り専用・全ロール利用可）

| ツール名 | 主な引数（型 / 既定値） | 機能・制約 |
|---|---|---|
| `list_skills` | なし | スキルカテゴリとスキル一覧（`skill_id`, `name`, `description`）を取得。記事・スニペット・コース作成時の `skill_id` 特定に使用。 |
| `search_articles` | `query` (str\|None), `skill_id` (int\|None), `tag` (str\|None), `limit` (int=10, 最大50) | **公開済み**の技術記事のみ検索（他者の下書きは非表示）。 |
| `get_article` | `article_id` (int) | 記事の全文を取得。公開記事、または自分が作成した下書き記事のみ閲覧可（他者下書きは 403）。 |
| `search_snippets` | `query` (str\|None), `skill_id` (int\|None), `language` (str\|None), `limit` (int=10, 最大50) | **公開済み**のコードスニペットのみ検索。 |
| `get_snippet` | `snippet_id` (int) | コードスニペット全文を取得。公開済み、または自分の非公開スニペットのみ閲覧可（他者非公開は 403）。 |
| `search_courses` | `query` (str\|None), `skill_id` (int\|None), `limit` (int=10, 最大50) | 公開中のラーニングトラック（`tracks`）および公開学習コース（`courses`）を検索。`track_id` 特定にも使用。 |
| `get_course_detail` | `course_id` (int) | コースの単元一覧（各単元の確認テスト有無・必須/任意・設問数）・修了クイズ概要を取得。公開コース、または自分の下書きコースのみ閲覧可（自分の下書き時のみ修了クイズ・単元確認テストの設問・正解も返却）。 |
| `list_my_drafts` | なし | 認証中ユーザー本人が作成した未公開下書き（`articles`, `snippets`, `courses`）一覧を取得。`manager` / `admin` の場合は未公開トラック一覧（`tracks`）も返却（他ロールは `[]`）。 |

---

## 2. 下書き作成・更新系（10ツール：強制非公開・公開不可）

| ツール名 | 必要権限 | 主な引数（型 / 既定値） | 安全ガード・制約 |
|---|---|---|---|
| `create_article_draft` | 全ロール | `title` (str), `content` (str), `skill_id` (int\|None), `tags` (List[str]\|None) | `is_published=False` 固定で新規作成。戻り値: `id`, `review_path` (`/knowledge/articles/{id}`)。 |
| `update_article_draft` | 本人のみ | `article_id` (int), `title` (str\|None), `content` (str\|None), `skill_id` (int\|None), `tags` (List[str]\|None) | 本人が作成した未公開下書きのみ更新可。公開済・他者記事は `admin` の PAT でも 403。 |
| `create_snippet_draft` | 全ロール | `title` (str), `filename` (str), `language` (str), `code_content` (str), `description` (str\|None), `skill_id` (int\|None) | `is_public=False` 固定で新規作成。戻り値: `id`, `review_path` (`/admin/reviews`)。 |
| `update_snippet_draft` | 本人のみ | `snippet_id` (int), `title`, `description`, `filename`, `language`, `code_content`, `skill_id` (すべて Optional) | 本人の非公開スニペットのみ更新可。公開済・他者ものは 403。 |
| `create_course_draft` | `creator` / `manager` / `admin` / `is_mentor` | `title` (str), `description` (str\|None), `skill_id` (int\|None), `difficulty_level` (`"beginner"\|"intermediate"\|"advanced"`="intermediate"), `estimated_minutes` (int=30), `track_id` (int\|None) | `is_published=False` 固定で下書きコース作成。`general`/`sales`（非メンター）は 403。戻り値: `id`, `review_path` (`/admin/courses/{id}/edit`)。 |
| `add_lesson_to_course_draft` | 本人＋CMS権限 | `course_id` (int), `title` (str), `content_body` (str), `content_type` (`"markdown"\|"video"\|"slide"`="markdown"), `media_url` (str\|None), `sort_order` (int\|None) | 本人の未公開・非アーカイブコースのみ追加可。公開済・他者コースは 403。 |
| `upsert_quiz_for_course_draft` | 本人＋CMS権限 | `course_id` (int), `title` (str), `questions` (List[dict]), `passing_percentage` (int=80) | 本人の未公開・非アーカイブコースの修了クイズを作成・置換更新。各設問は `question_type` (`"single"\|"multiple"`, 既定 `"single"`) 対応。設問1問以上、選択肢2つ以上、単一＝正解1件・複数＝正解1件以上。 |
| `upsert_lesson_quiz_draft` | 本人＋CMS権限 | `lesson_id` (int), `title` (str), `questions` (List[dict]), `passing_percentage` (int=80), `is_required` (bool=True) | 本人の未公開・非アーカイブコース配下単元の確認テストを作成・置換更新。`is_required=True` で合格必須、`False` で任意。単一/複数選択両対応・既存履歴保持のため親ID維持更新。 |
| `create_track_draft` | `manager` / `admin` のみ | `title` (str), `description` (str\|None), `icon_name` (str="code"), `target_job_type_id` (int\|None), `sort_order` (int=0), `course_ids` (List[int]\|None) | `is_published=False` 固定で下書きラーニングトラックを作成。重複タイトルは 409、存在しない職種/コースは 404、`creator`/`general`/`sales` は 403。`course_ids` 指定時は重複除去＆順序付き編成。戻り値: `id`, `courses_count`, `course_ids`, `review_path` (`/admin/courses?tab=tracks`)。 |
| `update_track_draft` | `manager` / `admin` のみ | `track_id` (int), `title`, `description`, `icon_name`, `target_job_type_id`, `sort_order`, `course_ids` (すべて Optional) | 未公開トラックのみ更新可（公開済みトラックは 403 で遮断）。`course_ids` 指定時は全存在チェック後に順序付き置換。戻り値: `id`, `courses_count`, `course_ids`, `review_path` (`/admin/courses?tab=tracks`)。 |
