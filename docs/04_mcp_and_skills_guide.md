# キャリア＆ナレッジハブ -Currere- リモート MCP ＆ 公式スキル活用ガイド
## AIエージェント連携（Antigravity / Claude Code）と公開安全ガード運用

---

## 目次
1. [概要とアーキテクチャ（公開安全ガードの仕組み）](#1-概要とアーキテクチャ公開安全ガードの仕組み)
2. [クイックセットアップ（30秒接続手順）](#2-クイックセットアップ30秒接続手順)
3. [全 18 MCP ツールリファレンス](#3-全-18-mcp-ツールリファレンス)
4. [承認レビュー・公開運用フロー（/admin/reviews）](#4-承認レビュー公開運用フローadminreviews)
5. [公式スキル `currere-mcp-authoring` の活用と社内展開](#5-公式スキル-currere-mcp-authoring-の活用と社内展開)
6. [セキュリティ・トラブルシューティング（FAQ）](#6-セキュリティトラブルシューティングfaq)

---

## 1. 概要とアーキテクチャ（公開安全ガードの仕組み）

**キャリア＆ナレッジハブ -Currere-** は、業務中に得られた知見・汎用コード・教育用カリキュラム案を、開発や実務で普段使いしている AI エージェント（**Antigravity** や **Claude Code** 等）からそのまま社内資産として登録できる **リモート FastMCP サーバ（`currere-mcp`）** を標準搭載しています。

一方で、AI が生成した内容をそのまま全社公開してしまうと、**「社外秘・顧客固有情報の誤公開」「誤った手順の拡散」「既存教材の意図しない上書き・削除」** といったリスクが生じます。そのため Currere では、**公開安全ガード（二重ロック）** をアーキテクチャレベルで組み込んでいます。

```mermaid
sequenceDiagram
    autonumber
    actor User as 社員・エンジニア
    participant AI as AIエージェント<br/>(Antigravity / Claude Code)
    participant MCP as currere-mcp<br/>(FastMCP 4.2.7 / Streamable HTTP)
    participant API as currere-backend<br/>(FastAPI / PAT検証・下書き強制)
    participant DB as Cloud SQL<br/>(PostgreSQL 16)
    actor Reviewer as 承認者<br/>(管理職 / 管理者)

    User->>AI: 「今の解決ノウハウを下書き登録して」
    AI->>MCP: POST /mcp (Authorization: Bearer currere_pat_...)
    MCP->>API: GET /api/mcp/tools/verify (PAT有効性・失効チェック)
    API->>DB: SHA-256ハッシュ照合・ユーザー特定
    DB-->>API: 認証OK
    MCP->>API: POST /api/mcp/tools/articles/draft
    Note over API: バックエンド側でも<br/>is_published=False をハードコード強制
    API->>DB: 下書き保存
    DB-->>AI: article_id + review_path 返却
    AI-->>User: 「下書きとして保存しました（非公開）」

    Reviewer->>API: Web画面 /admin/reviews で未公開下書きを目視確認
    Reviewer->>API: 「承認して公開」をクリック
    API->>DB: is_published=True 更新 + UserNotification 通知
```

### 公開安全ガード（3つの鉄壁ルール）
1. **MCP サーバ側に公開・削除ツールが存在しない**  
   `currere-mcp` には検索・参照系 8 ツールと下書き作成/更新系 10 ツールの計 18 ツールのみを登録しています。本公開ツールや削除ツールは定義自体が存在しません。
2. **バックエンド API 側でもハードコードで非公開強制**  
   万が一クライアントや経路が変わっても、`/api/mcp/tools/*` の登録・更新処理はコード上で `is_published = False` / `is_public = False` を強制します。
3. **公開済みコンテンツ・他者の下書きは編集不可（403 遮断）**  
   たとえ管理者（`admin`）が発行した PAT であっても、MCP 経由では「他人が作成した下書き」や「すでに公開済みの記事・スニペット・コース・トラック」を更新することはできません。

---

## 2. クイックセットアップ（30秒接続手順）

### Step 1: Currere 画面から API トークン（PAT）を発行する
1. Currere にログインし、画面右上ナビゲーションの **ユーザー名メニュー**（またはモバイルメニュー）から **「AI連携 (MCP / APIトークン)」**（`/settings/mcp`）を開きます。
2. **トークン名**（例：`Antigravity用 社用PC`）と **有効期限**（`30日` / `90日（推奨）` / `180日` / `365日` ※最大365日・無期限発行不可）を選択し、**「トークンを発行」** をクリックします。
3. 発行直後に表示される `currere_pat_...` トークンをコピーします。
   > [!IMPORTANT]
   > セキュリティ保護のため、データベースにはトークンの **SHA-256 ハッシュ値** のみが保存されます。平文トークンは **発行直後の1回限り** 表示され、再表示はできません（1アカウントにつき有効トークンは **最大 5 本** まで）。

> [!TIP]
> `/settings/mcp` 画面の「接続設定ガイド」には、ご利用環境の本番（またはローカル）MCP エンドポイント URL と発行直後の PAT を自動埋め込みした JSON / CLI スニペットが表示され、**1クリックでコピー**できます。

---

### Step 2: Antigravity で接続する
Antigravity の MCP 設定ファイル（`mcp_config.json`）に以下を追記します。`<MCP_ENDPOINT_URL>` には `/settings/mcp` 画面に表示されている実環境の URL（例: `https://currere-mcp-<PROJECT_HASH>.run.app/mcp`、ローカル検証時は `http://127.0.0.1:8001/mcp`）を指定してください。

```json
{
  "mcpServers": {
    "currere": {
      "serverUrl": "https://currere-mcp-<PROJECT_HASH>.run.app/mcp",
      "headers": {
        "Authorization": "Bearer <YOUR_CURRERE_PAT>"
      }
    }
  }
}
```

---

### Step 3: Claude Code で接続する
ターミナルから CLI コマンド 1 行で登録できます。

```bash
claude mcp add --transport http currere "https://currere-mcp-<PROJECT_HASH>.run.app/mcp" \
  --header "Authorization: Bearer <YOUR_CURRERE_PAT>"
```

チームプロジェクト等で共有する `.mcp.json` に記述する場合は以下の形式を使用します（PAT 本体は環境変数や個人設定に分ける運用を推奨します）。

```json
{
  "mcpServers": {
    "currere": {
      "type": "http",
      "url": "https://currere-mcp-<PROJECT_HASH>.run.app/mcp",
      "headers": {
        "Authorization": "Bearer ${CURRERE_PAT}"
      }
    }
  }
}
```

---

## 3. 全 18 MCP ツールリファレンス

### 3-1. 検索・参照系（8ツール：読み取り専用・全ロール利用可）

| ツール名 | 主な引数（型 / 既定値） | 機能・セキュリティ制約 |
|---|---|---|
| `list_skills` | なし | スキルカテゴリとスキル一覧（`skill_id`, `name`, `description`）を取得。記事・スニペット・コース作成時の `skill_id` 特定に使用。 |
| `search_articles` | `query` (str\|None), `skill_id` (int\|None), `tag` (str\|None), `limit` (int=10, 最大50) | **公開済み**の技術記事のみ検索（他者の下書き記事は一切返却されません）。 |
| `get_article` | `article_id` (int) | 技術記事の詳細本文を取得。公開記事、または本人が作成した下書き記事のみ閲覧可（他者下書きは 403）。 |
| `search_snippets` | `query` (str\|None), `skill_id` (int\|None), `language` (str\|None), `limit` (int=10, 最大50) | **公開済み**のコードスニペットのみ検索。 |
| `get_snippet` | `snippet_id` (int) | コードスニペットのコード全文を取得。公開済み、または本人の非公開スニペットのみ閲覧可（他者非公開は 403）。 |
| `search_courses` | `query` (str\|None), `skill_id` (int\|None), `limit` (int=10, 最大50) | 公開中のラーニングトラック（`tracks`）および公開学習コース一覧を検索。`track_id` の特定にも使用。 |
| `get_course_detail` | `course_id` (int) | コースの単元一覧（確認テスト有無・必須/任意・設問数）・修了クイズ概要を取得。公開コース、または本人の下書きコースのみ閲覧可（自分の下書き時のみ修了クイズ・単元確認テストの設問・正解も返却）。 |
| `list_my_drafts` | なし | 認証中ユーザー本人が作成した未公開下書き（技術記事・コードスニペット・学習コース）の一覧を取得。`manager` / `admin` の場合は未公開ラーニングトラック一覧（`tracks`）も返却。 |

### 3-2. 下書き作成・更新系（10ツール：強制非公開・公開不可）

| ツール名 | 必要権限 | 主な引数（型 / 既定値） | 安全ガード・制約 |
|---|---|---|---|
| `create_article_draft` | 全ロール | `title`, `content`, `skill_id` (任意), `tags` (List[str]\|None) | `is_published=False` 固定で新規作成。戻り値に `id` と `review_path`（`/knowledge/articles/{id}`）を返却。 |
| `update_article_draft` | 本人のみ | `article_id`, `title`, `content`, `skill_id`, `tags` | 本人が作成した未公開下書きのみ更新可。公開済み・他者記事は 403。 |
| `create_snippet_draft` | 全ロール | `title`, `filename`, `language`, `code_content`, `description` (任意), `skill_id` (任意) | `is_public=False` 固定で新規作成。戻り値に `id` と `review_path`（`/admin/reviews`）を返却。 |
| `update_snippet_draft` | 本人のみ | `snippet_id`, `title`, `description`, `filename`, `language`, `code_content`, `skill_id` | 本人の非公開スニペットのみ更新可。公開済み・他者ものは 403。 |
| `create_course_draft` | `creator` / `manager` / `admin` / `is_mentor` | `title`, `description`, `skill_id`, `difficulty_level` (`beginner`/`intermediate`/`advanced`), `estimated_minutes` (既定30), `track_id` | `is_published=False` 固定で下書きコース作成。一般社員・営業担当（非メンター）は 403。 |
| `add_lesson_to_course_draft` | 本人＋CMS権限 | `course_id`, `title`, `content_body`, `content_type` (`markdown`/`video`/`slide`), `media_url`, `sort_order` | 本人の未公開・非アーカイブコースのみ単元を追加可。 |
| `upsert_quiz_for_course_draft` | 本人＋CMS権限 | `course_id`, `title`, `questions` (List[dict]), `passing_percentage` (既定80) | 本人の未公開・非アーカイブコースの修了クイズを設定・置換更新（`question_type: "single"\|"multiple"` 対応。設問1問以上・選択肢2つ以上・単一は正解1件・複数は正解1件以上）。 |
| `upsert_lesson_quiz_draft` | 本人＋CMS権限 | `lesson_id`, `title`, `questions` (List[dict]), `passing_percentage` (既定80), `is_required` (既定True) | 本人の未公開・非アーカイブコース配下単元の確認テストを設定・置換更新（`is_required=True` で合格必須 / `False` で任意、単一・複数選択両対応）。 |
| `create_track_draft` | `manager` / `admin` のみ | `title`, `description`, `icon_name` (既定`"code"`), `target_job_type_id`, `sort_order` (既定0), `course_ids` (List[int]\|None) | `is_published=False` 固定で下書きラーニングトラックを作成。重複タイトル 409、存在しない職種/コース 404、`creator`/`general`/`sales` は 403。確認用パス `/admin/courses?tab=tracks` を返却。 |
| `update_track_draft` | `manager` / `admin` のみ | `track_id`, `title`, `description`, `icon_name`, `target_job_type_id`, `sort_order`, `course_ids` | 未公開トラックのみ更新可（公開済みトラックは 403 遮断）。`course_ids` 指定時は全存在チェック後に順序付き置換。確認用パス `/admin/courses?tab=tracks` を返却。 |

---

## 4. 承認レビュー・公開運用フロー（`/admin/reviews`）

AI エージェントから保存された下書きは、以下のいずれかのルートで目視確認のうえ社内公開します。

### ルート A：作成者本人が Web 画面で仕上げて確認する
1. AI の完了報告に記載されたリンク（例：`/knowledge/articles/{id}` または `/admin/courses/{id}/edit`）を開きます。
2. 本文・コード例・単元構成に社外秘情報や誤りがないか最終確認します。
3. 権限がある場合は記事編集画面やコース管理画面から公開、または承認者へレビューを依頼します。

### ルート B：承認者（`manager` / `admin`）が統合レビュー画面で承認公開する（推奨）
1. ナビゲーションバーの **「管理」** ➔ **「下書きレビュー・承認」**（`/admin/reviews`）を開きます。
   * ナビゲーションのベル通知やダッシュボードのネクストアクションからも未承認件数を確認できます。
2. 画面上で **技術記事 / コードスニペット / 学習コース** のすべての未公開下書きを横断一覧表示できます（キーワード検索・種別タブ切替対応）。
3. コードスニペットは画面内でコード全文を開いて即座にインスペクション可能です。
4. 内容に問題がなければ **「承認して公開」** をクリックします。確認ダイアログ承認後に公開ステータスへ切り替わり、**作成者本人へアプリ内通知（`UserNotification`）が自動送信** されます。

### ルート C：ラーニングトラック下書きの確認・公開（`manager` / `admin`）
1. 下書き保存時の戻り値に案内される **「管理」** ➔ **「学習コース管理」** ➔ **トラック管理タブ**（`/admin/courses?tab=tracks`）を開きます。
2. 配下コースの順序・対象職種・説明文・アイコンを確認し、問題なければ公開状態へ切り替えます。

---

## 5. 公式スキル `currere-mcp-authoring` の活用と社内展開

本リポジトリには、Currere MCP を迷わず安全に使いこなすための公式スキル **`currere-mcp-authoring`** が同梱されています。

### スキルのディレクトリ構成
```text
.agents/skills/currere-mcp-authoring/
├── SKILL.md                      # 絶対順守ルール（公開安全ガード・送信前サニタイズ）・用途別ワークフロー
└── references/
    ├── templates.md              # 記事・スニペット・クイズ構造の標準テンプレート＆機密置換ルール
    └── tools-reference.md        # 全 18 MCP ツールの引数・制約クイックリファレンス
```

### よくある自然言語プロンプト例
* **技術記事の下書き作成**:
  > 「今回のトラブルシューティングで得られた知見を、Currere に技術記事の下書きとして保存して。顧客固有情報や環境変数の実値は汎用化すること。」
* **コードスニペットの非公開登録**:
  > 「この日付フォーマット変換ユーティリティを、Currere のコードスニペットとして下書き登録して。」
* **学習コース案の一括作成（CMS権限者向け）**:
  > 「新入社員向けの Docker 基礎コース案（概要＋単元2本＋修了クイズ3問）を Currere に下書き作成して。」
* **社内ナレッジ横断検索**:
  > 「Currere 内の社内ナレッジから Cloud Run デプロイ手順に関する記事とスニペットを探して要約して。」

### スキルが自動で担保する品質ルール
* 作成前に `list_skills` と `search_articles` / `search_courses` を呼び出し、**正確な `skill_id` の紐付け** と **重複投稿の防止** を行います。
* 顧客名・案件名・API キー・シークレット文字列・本番接続文字列・プライベート IP を検出し、汎用プレースホルダ（`<PROJECT_ID>`, `<YOUR_API_KEY>` 等）へ自動サニタイズしてから送信します。

### 他のリポジトリ・チームメンバーへの展開方法
`.agents/skills/currere-mcp-authoring/` フォルダ一式をそのまま各開発者のグローバルスキルディレクトリ、または別プロジェクトの `.agents/skills/` 配下にコピーするだけで即座に利用できます。

---

## 6. セキュリティ・トラブルシューティング（FAQ）

#### Q1. `401 Unauthorized`（認証エラー）になります
* **原因**: `Authorization: Bearer currere_pat_...` ヘッダーが未設定、タイポ、トークンの有効期限切れ、または失効済みです。
* **対処**: Currere の `/settings/mcp` 画面を開き、該当トークンのステータスが「有効」か確認してください。期限切れ・失効の場合は新しい PAT を発行し、AI ツール側の設定を更新してください。

#### Q2. `403 Forbidden` で更新やコース作成が拒否されました
* **ケース1（記事・スニペットの更新失敗）**: すでに公開済みのコンテンツ、または他者が作成した下書きを更新しようとしています。MCP 経由で更新できるのは「**本人の未公開下書きのみ**」です。Web 画面から編集するか、新しい下書きとして作成してください。
* **ケース2（コース・単元・クイズの作成失敗）**: コース作成系 4 ツールは `creator` / `manager` / `admin` または社内メンター（`is_mentor=True`）権限が必要です。一般社員・営業担当の方は技術記事またはコードスニペットの下書き作成をご利用ください。
* **ケース3（トラックの作成・更新失敗）**: トラック作成・更新系 2 ツールは `manager` / `admin` 権限が必要です。また、公開済みトラックは MCP からは更新できません（`/admin/courses?tab=tracks` から編集してください）。

#### Q3. PAT を誤ってチャットや画面共有に出してしまいました
* 直ちに `/settings/mcp` 画面のトークン一覧から該当トークンの **「失効」** ボタンをクリックしてください。バックエンドが即座に `revoked_at` を記録し、ミリ秒単位でその PAT による接続を遮断します。

#### Q4. トークン発行上限（5本）に達しました
* 1 ユーザーあたり同時に有効にできる PAT は最大 5 本です。不要になった端末用トークンを「失効」させた後、新しいトークンを発行してください。
