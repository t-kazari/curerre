# キャリア＆ナレッジハブ -Currere- システム技術仕様書・アーキテクチャ運用保守ハンドブック
## Technical Architecture & Operations Guide

---

## 目次
1. [システムアーキテクチャ概要](#1-システムアーキテクチャ概要)
   - [1-4. モジュラーコード構成 ＆ 新機能追加規約](#1-4-モジュラーコード構成--新機能追加規約)
2. [技術スタック詳細](#2-技術スタック詳細)
3. [データベース物理設計（全53テーブル・マイグレーション）](#3-データベース物理設計全53テーブルマイグレーション)
4. [画面ルート（全25画面）＆ 主要APIエンドポイント仕様](#4-画面ルート全25画面--主要apiエンドポイント仕様)
5. [セキュリティ・認証認可設計（RBAC・再帰上長・PAT・公開安全ガード）](#5-セキュリティ認証認可設計rbac再帰上長pat公開安全ガード)
6. [開発環境構築 ＆ テスト実行ハンドブック（ローカル開発）](#6-開発環境構築--テスト実行ハンドブックローカル開発)
7. [Google Cloud Run 3コンテナ本番運用 ＆ 保守手順](#7-google-cloud-run-3コンテナ本番運用--保守手順)

---

## 1. システムアーキテクチャ概要

### 1-1. 全体システム構成図（3コンテナ ＋ 永続化マネージド基盤）
本システムは、**フロントエンド (`currere-frontend`)**、**バックエンドAPI (`currere-backend`)**、**リモート FastMCP サーバ (`currere-mcp`)** の 3 つのコンテナと、永続化層である **Cloud SQL (PostgreSQL 16)**、**Cloud Storage (GCS 非公開バケット)**、**Secret Manager** から構成される。

```mermaid
flowchart TB
    subgraph Client ["Client Layer"]
        Browser["End-User Browser<br/>(PC / Tablet / Smartphone)"]
        AI["AI Agent Client<br/>(Antigravity / Claude Code)"]
    end

    subgraph GoogleCloud ["Google Cloud (Region: asia-northeast1)"]
        subgraph FrontendService ["Cloud Run: currere-frontend"]
            NextServer["Next.js 16 Standalone<br/>(Node.js / Port 3000)"]
            RouteProxy["Runtime Route Handler Proxy<br/>(/api/[...path], /uploads/[filename])"]
        end

        subgraph McpService ["Cloud Run: currere-mcp"]
            FastMcpApp["FastMCP 4.2.7 Server<br/>(Streamable HTTP / Port 8001)"]
            PatGuard["PatAuthMiddleware +<br/>公開安全ガード (18 Tools Only)"]
        end

        subgraph BackendService ["Cloud Run: currere-backend"]
            FastAPIApp["FastAPI Application<br/>(Python 3.12 / Uvicorn)"]
            AuthModule["JWT (HS256) / PAT (SHA-256)<br/>RBAC & 再帰上長判定"]
            ORM["SQLAlchemy 2.0 ORM<br/>& 冪等Schema Migration"]
            ExportEngine["業務経歴書出力<br/>(openpyxl / reportlab + IPA Gothic)"]
        end

        CloudSQL[("Cloud SQL PostgreSQL 16<br/>(db-f1-micro / Unix Socket)")]
        GCS[("Cloud Storage<br/>非公開画像バケット")]
        Secrets["Secret Manager<br/>(currere-db-url / currere-jwt-secret)"]
    end

    Browser -->|"HTTPS"| NextServer
    NextServer --> RouteProxy
    RouteProxy -->|"BACKEND_URL 実行時プロキシ"| FastAPIApp

    AI -->|"POST /mcp (Bearer PAT)"| FastMcpApp
    FastMcpApp --> PatGuard
    PatGuard -->|"CURRERE_BACKEND_URL<br/>(/api/mcp/tools/*)"| FastAPIApp

    FastAPIApp --> AuthModule
    FastAPIApp --> ORM
    FastAPIApp --> ExportEngine
    ORM -->|"--add-cloudsql-instances"| CloudSQL
    FastAPIApp -->|"画像読み書き / 配信"| GCS
    Secrets -.->|"実行時環境変数マウント"| FastAPIApp
```

### 1-2. 実行時プロキシ方式（Next.js `rewrites()` 廃止の技術的理由）
* **背景**: Next.js の `next.config.ts` における `rewrites()` はコンテナイメージのビルド時に接続先 URL が焼き込まれるため、デプロイ環境ごとに `BACKEND_URL` 環境変数を差し替える Cloud Run 構成では `127.0.0.1:8000` への接続失敗を引き起こす場合がある。
* **実装**: `rewrites()` を廃止し、App Router の動的 Route Handler（`frontend/src/app/api/[...path]/route.ts` および `frontend/src/app/uploads/[filename]/route.ts`、`export const dynamic = "force-dynamic"`, `runtime = "nodejs"`）にて実行時環境変数 `BACKEND_URL` を動的に解決し、`currere-backend` へ中継している。

### 1-3. MCP 分離構成（`currere-mcp` 独立コンテナ）
* `currere-mcp` はデータベースや Secret Manager（DB接続文字列・JWT鍵）を直接保持しない。
* `PatAuthMiddleware` がリクエストごとに `Authorization: Bearer currere_pat_...` を受け取り、`currere-backend` の `/api/mcp/tools/verify` へ検証依頼するステートレス HTTP（`stateless_http=True`）設計のため、Cloud Run のオートスケール・複数インスタンス起動時でもセッション不整合が起きない。

### 1-4. モジュラーコード構成 ＆ 新機能追加規約
保守性と機能追加のしやすさを高めるため、バックエンドは **層別×ドメイン分割（Layered by Tech, Sliced by Domain）**、フロントエンドは **ドメイン別 Vertical Slice（`features/`）＋共通基盤** 構成を採用している。

#### (1) バックエンド構成（`backend/app/`）
| ディレクトリ / ファイル | 役割・分割内容 |
| :--- | :--- |
| `main.py` | FastAPI アプリ生成、`require_jwt_for_api`、CORS、`register_routers(app)`、既存互換 re-export |
| `core/` (7モジュール) | `config.py`（環境変数・CORS）, `database.py`, `security.py`（bcrypt/JWT/PAT）, `deps.py`（認証・RBAC DI）, `migrations.py`, `storage.py`, `time.py`（`utc_now`） |
| `models/` (11ドメイン) | `user`, `master`, `skill`, `lms`, `knowledge`, `engagement`, `event`, `career`, `mcp`, `project`, `growth`（全53テーブルを `__init__.py` で固定順ロード） |
| `schemas/` (19ドメイン) | Pydantic v2 `ConfigDict(from_attributes=True)` 準拠の入出力スキーマ（`__init__.py` 互換維持、`admin`/`growth`/`master` 含む） |
| `services/shared/` (6モジュール) | `audit`, `notifications`, `permissions`, `badges`, `formatting`, `quiz`（他ドメインサービス参照禁止のDAG共通層） |
| `services/` (19ドメイン) | `admin`, `analytics`, `bookmarks`, `career`, `career_export`, `cms`, `events`, `growth`, `knowledge`, `lms`, `master`, `matrix`, `mcp`, `notifications`, `onboarding`, `projects`, `skills`, `skill_cms`, `users` |
| `routers/` (20ドメイン) | ドメイン別 `APIRouter`（静的パス優先登録：`admin`, `growth`, `master` 含む。ルーター内直接DB操作を排除しサービス層へ委譲） |
| `seeds/` (9ドメイン) | `base`, `masters`, `lms`, `knowledge`, `notifications`, `events`, `career`, `projects`, `growth`（`__init__.py` で統合投入） |
| 互換シム（5ファイル） | `crud.py`, `seed.py`, `career_export.py`, `database.py`, `auth.py`（既存インポートとの後方互換を維持） |

#### (2) フロントエンド構成（`frontend/src/`）
| ディレクトリ / ファイル | 役割・分割内容 |
| :--- | :--- |
| `lib/api/` (19ファイル) | `client.ts`（204/205対応・Blob/FormData・401通知）、`types/common.ts`、16ドメインモジュール（`admin`, `growth`, `masters` 等）、`index.ts`（互換バレル） |
| `lib/auth/rbac.ts` / `errors.ts` / `server/backendProxy.ts` | 5ロール型・`ROLE_GROUPS`・権限ヘルパ、`getErrorMessage`、Route Handler 共通の `BACKEND_URL` 解決 |
| `context/` | `UserContext.tsx`（401自動ログアウト購読）, `ThemeContext.tsx`（テーマ単一管理）, `ToastContext.tsx`（トースト通知） |
| `components/ui/` | 汎用UIプリミティブ（`Button`, `Modal`［ARIA・参照カウント式スクロール抑止・フォーカストラップ/復帰・最前面`Escape`スタック］, `ConfirmDialog`, `Tabs`［`pill`/`underline`・矢印/Home/Endキー操作］, `LoadingState`［`role="status"`・スケルトン］, `ErrorState`［再試行対応］, `FormField`［`useId` `htmlFor`］, `EmptyState`, `PageHeader`, `RoleBadge`, `Card`, `Badge` 等） |
| `hooks/` | `useDebounce`, `useBeforeUnloadGuard`（未保存離脱防止：`ArticleForm` / `useCourseEditor` / `CareerSheetTab`）, `useUrlQueryState`（SSR安全なURLクエリ同期：8画面展開） |
| `components/shared/` | `RoleGuard.tsx`, `MarkdownRenderer.tsx`（テーブル内インライン修飾対応）, `MarkdownEditor.tsx`（Paste/Drop画像アップロード共通化） |
| `components/layout/` & `Navbar.tsx` | `navItems.ts`（`lg:` 切替＋4グループ管理メニュー＋`shortLabel`）, `DesktopNav.tsx`（未処理件数バッジ・`Escape`/ARIA）, `MobileDrawer.tsx`, `UserMenu.tsx`（`Escape`/ARIA）, `OnboardingHeader.tsx` |
| `AuthGuard.tsx` | 全ルート共通認証ガード兼 `max-w-7xl` 単一レイアウトシェル（配下画面の二重コンテナ撤去済み） |
| `features/` (13ドメイン) | `admin-audit`, `admin-masters`, `admin-skills`, `admin-users`, `analytics`, `article-detail`, `course-editor`, `course-tracks`, `events`, `growth`, `knowledge`, `projects`, `talent`（各 `hooks/` + `components/` + 薄い `app/*/page.tsx`） |

#### (3) 新機能を追加する際の標準手順
* **Backend**: `models/<domain>.py` → `schemas/<domain>.py` → `services/<domain>.py`（横断処理は `services/shared/` のみ参照）→ `routers/<domain>.py`（`Depends(get_current_user / require_roles)` 使用）→ `routers/__init__.py` 登録 → `test_<domain>_api.py`（`conftest.py` の分離DB使用）。
* **Frontend**: `lib/api/<domain>.ts`（`lib/api/index.ts` 再公開）→ `features/<domain>/hooks/`（`useToast()`・`getErrorMessage` 利用、`alert`/`confirm` 禁止）→ `features/<domain>/components/`（`components/ui/` 再利用）→ 薄い `app/<route>/page.tsx`（`<RoleGuard>` 利用）。

---

## 2. 技術スタック詳細

| レイヤー | 技術 / ライブラリ | 主なバージョン・仕様 | 採用理由・役割 |
| :--- | :--- | :--- | :--- |
| **Frontend** | **Next.js (App Router)** / **React** | `Next.js 16` / `React 19` | Standalone 出力による軽量コンテナ化、実行時環境変数対応 Route Handler プロキシ。 |
| **Styling / UI** | **Tailwind CSS v4** / **Lucide React** / **Recharts** | Tailwind v4 | ライト・ダークモード両対応、SVG統一アイコン、多軸レーダーチャート描画。 |
| **Micro-Interaction** | **canvas-confetti** | `1.9.4` | 修了バッジ獲得時・スキルレベルアップ時の紙吹雪演出。 |
| **Backend API** | **FastAPI** / **Pydantic v2** / **Uvicorn** | Python `3.12` | 高速API、型検証、OpenAPI（`/docs`）自動生成。 |
| **ORM / Migration** | **SQLAlchemy 2.0** | `sqlalchemy.inspect` | SQLite / PostgreSQL 16 両対応の冪等スキーママイグレーション (`run_schema_migrations`)。 |
| **Export Engine** | **openpyxl** / **reportlab** | `3.1.5` / `5.1.3` | 業務経歴書 Excel（2シート）・PDF（コンテナ内 `fonts-ipafont-gothic` 同梱）生成。 |
| **MCP Server** | **FastMCP** / **httpx** / **Starlette** | `fastmcp 4.2.7` / `httpx 0.28.1` | `mcp.http_app(path="/mcp", stateless_http=True, transport="http")` によるリモート Streamable HTTP 提供。 |
| **Auth / Crypto** | **python-jose** / **bcrypt** / `hashlib` | HS256 / SHA-256 | JWT（Web認証）および PAT（MCP認証：SHA-256 ハッシュ永続化）。 |
| **Database** | **PostgreSQL 16** / **SQLite 3** | Cloud SQL (`db-f1-micro`) | 本番永続化（Unixソケット接続）とローカル/PoC用SQLiteの両方を `DATABASE_URL` で自動切替。 |
| **Storage / Secrets** | **Google Cloud Storage** / **Secret Manager** | 非公開バケット | 画像アップロード先（本番はGCS、ローカルは `backend/uploads/`）と機密値マウント。 |

---

## 3. データベース物理設計（全53テーブル・マイグレーション）

`backend/app/models/`（11ドメイン分割、`__init__.py` で一括登録）および `backend/migrate_sqlite_to_pg.py`（`TABLE_ORDER`）に定義された **全 53 テーブル** の構成である（PostgreSQL 予約語との衝突回避のため `app_user` 等を採用）。

### 3-1. ドメイン別テーブル一覧（全 53 テーブル）

| ドメイン | テーブル物理名（`TABLE_ORDER` 準拠） | テーブル数 | 主な役割 |
| :--- | :--- | :---: | :--- |
| **ユーザー・組織・通知** | `app_user`, `user_supervisor`, `audit_log`, `mentor_gratitude`, `user_notification`, `user_bookmark` | 6 | 社員アカウント（5ロール・`name_kana`・`is_active`/`deactivated_at`・オンボーディング状態・ログイン回数）、N:N上長関係、監査ログ、感謝バッジ、通知、お気に入り |
| **マスタ管理** | `department`, `master_option` | 2 | 部署マスタ（並び順・有効状態・社員一括リネーム）、汎用選択肢マスタ（`project_phase`［グループ付］/`industry`/`project_role`） |
| **職種・スキル体系・履歴** | `job_type`, `skill_category`, `skill`, `job_type_skill`, `skill_item`, `skill_threshold`, `user_skill_item`, `user_skill`, `certification`, `user_certification`, `user_skill_history` | 11 | 職種目標水準、スキル階層・チェック項目・Lv閾値、自己評価＋上長承認(`endorsed_*`)、保有資格、変動タイムライン履歴 |
| **LMS・クイズ・バッジ** | `learning_track`, `course`, `learning_track_course`, `lesson`, `lesson_quiz`, `lesson_quiz_question`, `lesson_quiz_choice`, `user_lesson_quiz_attempt`, `course_quiz`, `quiz_question`, `quiz_choice`, `user_lesson_progress`, `user_course_progress`, `user_quiz_attempt`, `badge`, `user_badge` | 16 | 大コース・コース・単元、**単元確認テスト（`is_required`・`question_type`・受験履歴）**、修了クイズ（`question_type` 拡張）、受講/受験進捗、社内認定バッジ |
| **ナレッジ・勉強会** | `article`, `article_like`, `code_snippet`, `study_group`, `study_group_member`, `study_event`, `study_event_participant` | 7 | Markdown技術記事（`is_published` 下書き管理）、いいね、コードスニペット（`is_public` 非公開管理）、勉強会グループ＆イベント |
| **業務経歴書** | `user_career_profile`, `user_career_skill`, `user_project_history` | 3 | 基本プロフィール・自己PR、経験年数付きスキルセット、参画プロジェクト履歴（`source_assignment_id` 自動差分同期元） |
| **MCP 認証** | `user_api_token` | 1 | AIエージェント用 Personal Access Token（`token_prefix`, `token_hash` SHA-256一意制約, `expires_at`, `last_used_at`, `revoked_at`） |
| **現場・案件管理** | `client_account`, `project`, `project_skill`, `project_assignment` | 4 | 顧客/自社アカウント（独立重要度S/A/B/C）、配下案件（1:N・必須`account_id`・重要度）、案件使用スキル関連（`required_level`・`is_mandatory`）、N:Nアサイン・稼働率・単価/原価 |
| **成長支援（1on1・目標・承認）** | `user_goal`, `one_on_one_log`, `skill_endorsement_request` | 3 | OKR風目標設定＆進捗管理、1on1面談ログ、上長スキル承認ワークフロー申請 |

### 3-2. 主要拡張テーブルの物理カラム定義

#### (1) `app_user` 追加カラム（オンボーディング・ログイン追跡・5ロール）
| カラム名 | 物理型 | NULL制約 | 初期値 | 説明 |
| :--- | :--- | :--- | :--- | :--- |
| `role` | `VARCHAR(50)` | NOT NULL | `'general'` | 権限ロール（`general`, `sales`, `creator`, `manager`, `admin`） |
| `onboarding_status` | `VARCHAR(30)` | NOT NULL | `'not_started'` | オンボーディング状態（`not_started`, `skipped`, `completed`） |
| `onboarding_completed_at` | `DATETIME` | NULL | - | オンボーディング完了日時 |
| `login_count` | `INTEGER` | NOT NULL | `0` | 累計ログイン回数 |
| `last_login_at` | `DATETIME` | NULL | - | 最終ログイン日時 |

#### (2) `user_api_token`（PAT ハッシュ管理）
| カラム名 | 物理型 | 制約 | 説明 |
| :--- | :--- | :--- | :--- |
| `id` | `INTEGER` | PK | トークンID |
| `user_id` | `INTEGER` | FK (`app_user.id`), NOT NULL | 発行ユーザーID |
| `name` | `VARCHAR(100)` | NOT NULL | 識別ラベル（例：`Antigravity用`） |
| `token_prefix` | `VARCHAR(24)` | NOT NULL | 先頭識別子（UI表示用。平文は保存しない） |
| `token_hash` | `VARCHAR(64)` | UK, INDEX, NOT NULL | SHA-256 ハッシュ値（照合用） |
| `expires_at` | `DATETIME` | NULL | 有効期限（発行 API 側で 1〜365 日を強制） |
| `last_used_at` | `DATETIME` | NULL | 最終利用日時 |
| `revoked_at` | `DATETIME` | NULL | 失効日時（NULL = 有効） |
| `created_at` | `DATETIME` | NOT NULL | 作成日時 |

#### (3) `client_account` / `project` / `project_assignment`（アカウント 1:N 案件 1:N アサイン）
| テーブル | 主要カラム | 物理型 / 制約 | 説明 |
| :--- | :--- | :--- | :--- |
| `client_account` | `name`, `importance`, `is_inhouse`, `sales_owner_id` | `VARCHAR(150)` UK / `VARCHAR(10)` `'B'` / `BOOLEAN` | 顧客企業または `自社（社内）` アカウント。独立4段階重要度（`S`/`A`/`B`/`C`）と社内メモを保持 |
| `project` | `account_id`, `client_name`, `importance`, `status`, `contract_type`, `work_style`, `contract_amount`, `custom_technologies` | `INTEGER` FK(`client_account.id`) NOT NULL / `VARCHAR(10)` `'B'` | 必須 `account_id` でアカウントに1対多帰属。契約形態（`ses`/`dispatch`/`contract`/`inhouse`/`other`）、勤務形態、予算/受注額、JSON技術タグを保持 |
| `project_skill` | `project_id`, `skill_id` | UK(`project_id`, `skill_id`) | 案件とスキルマスタのN:N関連 |
| `project_assignment` | `project_id`, `user_id`, `status`, `allocation_percentage`, `phases`, `billing_unit_price`, `cost_unit_price`, `work_memo` | `INTEGER` FK / `INTEGER` `100` / `INTEGER` | N:N兼務アサイン。稼働率(%)合算により100%超過負荷・0%待機・60日以内リリース予定を算出。単価/原価は管理系ロールのみ閲覧可 |

### 3-3. データベース接続 ＆ 冪等マイグレーション
* `backend/app/core/database.py`（互換シム：`backend/app/database.py`）: 環境変数 `DATABASE_URL` が `postgresql` / `postgres://` で始まる場合は PostgreSQL 用コネクションプール設定（`pool_size=5`, `max_overflow=5`, `pool_pre_ping=True`, `pool_recycle=300`）を使用。未設定時は Cloud Run 上なら `/tmp/skill_platform.db`、ローカルなら `./skill_platform.db` にフォールバックする。
* `run_schema_migrations()`（`backend/app/core/migrations.py`、起動時自動実行）: `sqlalchemy.inspect` で既存カラムを検証し、SQLite・PostgreSQL 16 の双方に対して不足カラムの `ALTER TABLE`（`project.account_id` 追加やレガシー `project` 行の `client_account` 自動生成・バックフィルを含む）や初期デフォルト補完（`ensure_default_passwords()` は未設定行が 0 件の場合 bcrypt 計算をスキップ）を冪等に実行する。

---

## 4. 画面ルート（全25画面）＆ 主要APIエンドポイント仕様

### 4-1. フロントエンド画面構成（`frontend/src/app` 全25ルート）
| カテゴリ | パス | 機能概要 |
| :--- | :--- | :--- |
| **認証・導入** | `/login`, `/onboarding` | ログイン画面、3ステップ初回オンボーディングウィザード |
| **ホーム** | `/` | マイダッシュボード（4タブ：概要・キャリア［参画中案件カード含む］ / スキル棚卸し / 資格・実績・つながり / 業務経歴書） |
| **成長支援** | `/growth` | 1on1ログ・OKR目標設定・上長スキル承認ワークフロー（本人 / 再帰上長 / 管理者のみ） |
| **現場・案件管理** | `/projects` | 管理系ロール向け4タブ画面＋**要員マッチングモーダル**、一般社員向け自参画確認＆メモ編集 |
| **業務経歴書** | `/career/[userId]` | メンバー別業務経歴書（閲覧・参画案件自動差分同期・マスキングExcel/PDF出力・管理者代理編集） |
| **LMS学習** | `/courses`, `/courses/[courseId]` | 学習トラック＆コース一覧、単元ビューア＆修了クイズ |
| **ナレッジ** | `/knowledge`, `/knowledge/articles/new`, `/knowledge/articles/[articleId]`, `/knowledge/articles/[articleId]/edit` | 技術記事（テンプレート/汎用タグ対応）・コードスニペット一覧、記事執筆・詳細・編集 |
| **勉強会・検索** | `/events`, `/talent` | 勉強会イベント（交流会・その他含む）＆グループ管理、スキル・ヨミガナ・空き状況別タレント検索＆**提案ZIPバンドル一括出力** |
| **AI連携設定** | `/settings/mcp` | AI連携キー (PAT) 発行・失効、Antigravity / Claude Code 接続ガイド |
| **管理・分析** | `/admin/courses`, `/admin/courses/[courseId]/edit`, `/admin/reviews`, `/admin/matrix`, `/admin/skills`, `/admin/masters`, `/admin/users`, `/admin/audit-logs`, `/analytics`, `/supervisors` | コースCMS、下書き承認レビュー、全社マトリクス、スキル定義、**統一マスタ管理**、**社員ライフサイクル管理**、**監査ログ**、統合アナリティクス、N:N上長管理 |

### 4-2. 主要バックエンド API（`backend/app/routers/` 全20ドメインルーター）
| 機能領域 | メソッド & エンドポイント | 説明 |
| :--- | :--- | :--- |
| **認証・アカウント** | `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password` | JWT発行、ログイン中ユーザー取得（ロール・未承認件数サマリ含む）、パスワード変更（8文字以上） |
| **オンボーディング・導線** | `POST /api/users/me/onboarding`, `GET /api/users/me/next-actions` | 3ステップ設定一括保存/スキップ、現在の状況に応じたネクストアクション提案取得（Ver 2.5.0: `NextActionRoleSummary` に承認待ち・過負荷・60日以内終了予定・上司未割当件数を後方互換追加） |
| **スキル・プロフィール** | `GET /api/users/departments`, `GET /api/users/{id}`, `PUT /api/users/{id}/profile`, `POST /api/users/{id}/skills/check`, `GET /api/users/{id}/history`, `GET /api/talent` | 部署一覧（マスタ順＋既存補完）、ユーザー詳細・プロファイル更新・即時スキルチェック・変動履歴・タレント検索（`availability` / `project_id` フィルタは管理系ロールのみ適用） |
| **業務経歴書・同期・束出力** | `GET/PUT /api/users/{id}/career-sheet`, `GET /api/users/{id}/career-sheet/export`, `GET /api/users/{id}/career-sheet/sync-preview`, `POST /api/users/{id}/career-sheet/sync-assignments`, `POST /api/users/{id}/career-sheet/generate-pr-draft`, `POST /api/users/{id}/career-sheet/import-assignment/{aid}`, `POST /api/career-sheets/export-bundle` | 経歴書データ取得・更新、Excel/PDF出力、参画案件との自動差分同期、自己PRドラフト生成、複数候補者マスク済みZIPバンドル一括出力 |
| **アカウント＆案件・マッチング** | `GET/POST/PUT/DELETE /api/accounts*`, `GET/POST/PUT/DELETE /api/projects*`, `GET /api/projects/my`, `GET /api/projects/{id}/candidates`, `POST/PUT/DELETE /api/projects/*/assignments*`, `PATCH /api/projects/assignments/{id}/self-note` | アカウント(1)➔案件(N)➔アサイン(N:N) CRUD、100点スコア要員マッチング＋推奨LMSコース、稼働率集計＆リリース予定、社員自身のメモ更新（機密秘匿） |
| **成長支援 (1on1・目標・承認)** | `GET /api/growth/accessible-members`, `GET /api/growth/members/{id}/summary`, `GET/POST/PUT/DELETE /api/growth/goals*`, `GET/POST/PUT/DELETE /api/growth/one-on-ones*`, `GET/POST /api/growth/skill-endorsements`, `POST /api/growth/skill-endorsements/{id}/review` | アクセス可能メンバー一覧（本人・再帰上長・admin、Ver 2.5.0: 承認待ち/進行中目標/コンディションを一括返却）、サマリ（参画中案件・合算稼働率・終了間近フラグ追加）、OKR目標管理、1on1ログ管理、上長スキル承認申請＆審査 |
| **社員管理・監査ログ** | `GET/POST/PUT /api/admin/users*`, `POST /api/admin/users/{id}/deactivate`, `/reactivate`, `/reset-password`, `GET /api/admin/audit-logs`, `GET /api/admin/audit-logs/export-csv` | 社員登録・編集（`name_kana`含む）、退職無効化（PAT即時失効＋アサイン自動終了）、パスワードリセット、監査ログ閲覧＆CSV出力（`admin`限定） |
| **マスタ管理** | `GET /api/masters/options`, `/api/admin/masters/departments*`, `/api/admin/masters/certifications*`, `/api/admin/masters/tracks*` (`PUT .../courses`), `/api/admin/masters/study-groups*`, `/api/admin/masters/options*` | 認証済み向け選択肢マスタ参照、および `manager`/`admin` 向け6領域マスタCRUD（部署リネーム一括反映・409削除ガード・監査ログ） |
| **組織・分析・マトリクス** | `GET /api/supervisors/relations`, `POST /api/supervisors/assign`, `POST /api/supervisors/unassign`, `GET /api/analytics/summary`, `GET /api/analytics/dashboard`, `GET /api/matrix/skills`, `GET /api/matrix/department-heatmap`, `GET /api/matrix/export-csv` | N:N上長割当、組織アナリティクス（Ver 2.5.0: 公開記事の実効いいね数 `max(likes_count, len(likes))` でKPI・MVP・ランキング・人気記事を完全整合）、全社マトリクス＆部署ヒートマップ＆UTF-8 BOM CSV出力 |
| **LMS・コースCMS** | `GET /api/tracks`, `GET /api/courses/{id}`, `GET/POST /api/lessons/{id}/quiz*`, `POST /api/lessons/{id}/complete`（必須未合格409）, `POST /api/courses/{id}/quiz/submit`, `/api/cms/courses*` (`DELETE .../quiz`), `GET/PUT/DELETE /api/cms/lessons/{id}/quiz`, `/api/cms/skills*`, `/api/cms/job-types*` | コース受講・単元確認テスト＆修了テスト（単一/複数完全一致採点）・クイズ削除・バッジ付与、CMS管理、スキル定義マスタ管理 |
| **ナレッジ・勉強会・画像** | `/api/articles*`, `/api/snippets*`, `POST /api/uploads/image`, `GET /uploads/{filename}`, `/api/study-groups*`, `/api/study-events*`, `/api/notifications*`, `/api/bookmarks*` | 技術記事（下書きフィルタ・いいね・ランキング）、コードスニペット、GCS/ローカル画像アップロード＆配信、勉強会・通知・ブックマーク |
| **PAT管理・承認レビュー** | `GET/POST /api/mcp/tokens`, `DELETE /api/mcp/tokens/{token_id}`, `GET /api/admin/drafts`, `PATCH /api/articles/{id}/publish`, `PATCH /api/snippets/{id}/publish` | PAT一覧・発行・失効、全社未公開下書き（記事/スニペット/コース）取得、記事・スニペット承認公開（作成者へ通知送信） |
| **MCP専用内部API** | `GET /api/mcp/tools/verify`, `/api/mcp/tools/skills`, `/api/mcp/tools/articles*`, `/api/mcp/tools/snippets*`, `/api/mcp/tools/courses*`, `PUT /api/mcp/tools/lessons/{id}/quiz/draft`, `POST /api/mcp/tools/tracks/draft`, `PUT /api/mcp/tools/tracks/{id}/draft`, `/api/mcp/tools/my-drafts` | `currere-mcp` からのみ PAT 認証で呼び出す専用API群（19ルート・書き込みは全件非公開ハードコード） |

---

## 5. セキュリティ・認証認可設計（RBAC・再帰上長・PAT・公開安全ガード）

### 5-1. 5ロール RBAC マトリクス
| 機能 / リソース | 一般社員 (`general`) | 営業担当 (`sales`) | 作成者 (`creator`) | 管理職 (`manager`) | 管理者 (`admin`) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 自分のスキル管理・LMS受講・ナレッジ投稿 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 自分の業務経歴書 編集・出力 | ✅ | ✅ | ✅ | ✅ | ✅ |
| 他社員の業務経歴書 閲覧・出力 | ❌ | ✅ (全社員) | ❌ | ✅ (全階層部下) | ✅ (全社員) |
| 他社員の業務経歴書 代理編集 | ❌ | ❌ | ❌ | ❌ | ✅ |
| 1on1ログ・目標(OKR)・上長スキル承認 (`/growth`) | ○ *(自目標/承認申請)* | ○ *(自目標のみ)* | ○ *(自目標のみ)* | ✅ *(＋全階層部下)* | ✅ *(全社)* |
| 自分の参画案件確認・メモ編集・経歴取込 | ✅ | ✅ | ✅ | ✅ | ✅ |
| アカウント・案件・要員マッチング・ZIP出力 | ❌ | ✅ | ❌ | ✅ | ✅ |
| 自作コース作成・編集CMS | ❌ *(メンターは可)* | ❌ *(メンターは可)* | ✅ (自作のみ) | ✅ | ✅ |
| 下書き承認レビュー (`/admin/reviews`)・公開 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 全社マトリクス・統合アナリティクス・上長設定 | ❌ | ❌ | ❌ | ✅ | ✅ |
| 統一マスタ管理 (`/admin/masters`) | ❌ | ❌ | ❌ | ✅ | ✅ |
| スキル定義・社員アカウント・監査ログ (`/admin/skills`, `/users`, `/audit-logs`) | ❌ | ❌ | ❌ | ❌ | ✅ |
| PAT発行・MCPナレッジ検索・記事/スニペット下書き | ✅ | ✅ | ✅ | ✅ | ✅ |
| MCP コース・単元・クイズ下書き作成 | ❌ *(メンターは可)* | ❌ *(メンターは可)* | ✅ | ✅ | ✅ |

* 営業機密・個人情報保護のため、非管理職（`general` / `creator`）に対しては `GET /api/projects/my` 上で `account_name` のみを返却し、`account_importance`・`project_importance`・`billing_unit_price`・`cost_unit_price`・`internal_notes` はすべて `None` にマスクして返却する（`/api/accounts`, `/api/projects`, `/api/projects/{id}` 自体は `403 Forbidden`）。

### 5-2. 再帰的全階層上長判定（循環対策付き BFS）
* `user_supervisor` テーブル（N:N）をもとに、対象ユーザーから上長方向へ幅優先探索（BFS、`visited` セットによる循環参照防止）を実行し、直属上長だけでなく部門長・本部長などの上位上長も部下の業務経歴書・スキル詳細を閲覧可能にしている。

### 5-3. 認証トークン・全画面ガード ＆ MCP 公開安全ガード
1. **JWT（Webセッション）・RBAC DI 統一 ＆ IDOR（なりすまし）対策**:
   * `HS256`、有効期限 7 日間（`ACCESS_TOKEN_EXPIRE_MINUTES = 10080`）、パスワードは `bcrypt` でハッシュ化。CORS は `ALLOW_ALL_ORIGINS` / `ALLOWED_ORIGINS` 環境変数で制御する。
   * HTTP ミドルウェア `require_jwt_for_api` が `POST /api/auth/login`・`/api/mcp/tools/*`・非 `/api/` パス・`OPTIONS` を除く **全 `/api/*` エンドポイントで Bearer JWT を検証して `request.state.jwt_user_id` をセット**し、各ルーターの FastAPI 依存性注入（`app/core/deps.py` の `get_current_user` / `require_roles` / `require_cms_editor`）が 1 リクエスト 1 DB セッション・1 クエリでユーザー実在確認と権限判定を行う。
   * クエリ/フォーム引数の `viewer_id` / `sender_id` は互換のため一時受理しつつ、内部処理では常に認証済み `current_user.id` を正（Single Source of Truth）として使用し、他者ID指定によるなりすましを無効化している。
   * 全社スキルマトリクスの CSV 出力（`/api/matrix/export-csv`）も、`downloadSkillMatrixCsv` による `Authorization: Bearer` ヘッダ付き Blob ダウンロード方式を採用している。
2. **フロントエンド共通認証ガード (`AuthGuard`)・RBAC (`RoleGuard`)・UX 統一**:
   * `layout.tsx` 配下に `ThemeProvider`・`UserProvider`・`ToastProvider`・`AuthGuard` を配置。未認証時はヘッダ (`Navbar`)・ページ本体を一切描画せず `/login?redirect=...` へ即時リダイレクトし、`UserContext` でも 401 失効時の自動ログアウト購読と未認証時の保護 API 呼び出し抑止を行う。
   * 各管理画面の権限ガードは `lib/auth/rbac.ts` と `<RoleGuard>` に統一し、操作通知・確認は `useToast()` と `<ConfirmDialog>` へ集約している（ブラウザ標準 `alert` / `confirm` 排除）。
   * `/login` 画面では `Navbar` を非表示とし、右上にライト／ダークモード切替ボタンのみを配置する。
3. **PAT（`currere_pat_...`）**:
   * 発行上限：1ユーザーにつき有効トークン最大 5 本、有効期限：1〜365日（無期限発行不可）。
   * 保存形式：SHA-256 ハッシュのみ DB 保存（平文は発行レスポンス1回のみ返却）。
4. **公開安全ガード（二重ロック）**:
   * `mcp_server/app.py` には全 18 ツールのみを定義し、公開・削除ツールを持たない。
   * バックエンド `/api/mcp/tools/*` は下書き新規作成時に `is_published=False` / `is_public=False` を強制し、更新時は「本人の未公開レコード」以外は `403 Forbidden` で拒否する。
   * 既存 Web API 側（`GET /api/articles/{id}`, `GET /api/snippets` 等）でも未公開下書きは本人・`manager`・`admin` 以外に露出しない。
5. **GCS 非公開バケット ＆ Secret Manager**:
   * Cloud Storage は `--uniform-bucket-level-access --public-access-prevention` で完全非公開とし、`currere-backend` がサービスアカウント権限で読み出して `/uploads/{filename}` 経由で配信する。DB接続文字列・JWT署名鍵は Secret Manager から実行時注入する。

---

## 6. 開発環境構築 ＆ テスト実行ハンドブック（ローカル開発）

### 6-1. ローカル起動手順（3サービス）
```powershell
# 1. バックエンド (http://127.0.0.1:8000 / Swagger: /docs)
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 2. リモート FastMCP サーバ (http://127.0.0.1:8001/mcp) ※任意
cd ..\mcp_server
pip install -r requirements.txt
..\backend\venv\Scripts\uvicorn.exe app:app --host 127.0.0.1 --port 8001

# 3. フロントエンド (http://localhost:3000)
cd ..\frontend
npm install
npm run dev
```

### 6-2. 自動テスト・ビルド・静的解析コマンド
```powershell
# バックエンド単体・統合テスト (104 tests: OpenAPIスナップショット・RBAC/IDOR・単元確認テスト/複数選択・トラックMCP・全API。conftest.py により一時DBへ分離)
cd backend
.\venv\Scripts\python.exe -m pytest -v

# DB移行スクリプト ドライラン (全53テーブル・順序検証)
.\venv\Scripts\python.exe migrate_sqlite_to_pg.py --dry-run

# リモート MCP サーバ単体テスト (FastMCP ツール・認証ミドルウェア: 3 tests)
cd ..\mcp_server
..\backend\venv\Scripts\python.exe -m pytest -v

# フロントエンド 本番ビルド ＆ ESLint 検証 (0 errors / 0 warnings)
cd ..\frontend
npm run build
npm run lint
```

---

## 7. Google Cloud Run 3コンテナ本番運用 ＆ 保守手順

### 7-1. 3コンテナ本番デプロイ手順（`deploy/cloudrun-deploy.ps1` / `.sh`）
事前セットアップ（API有効化・Cloud SQL `currere-db` 作成・GCSバケット作成・Secret Manager登録・IAM権限付与）の詳細は [deploy/README.md](../deploy/README.md) を参照。

```powershell
# Windows PowerShell（3コンテナ連続デプロイ＋MCP_PUBLIC_URL自動同期）
.\deploy\cloudrun-deploy.ps1 -ProjectId "YOUR_GCP_PROJECT_ID"
```

デプロイの実行順序は以下の通り：
1. **`currere-backend`** をデプロイ（`--add-cloudsql-instances` Unixソケット接続、`GCS_BUCKET_NAME`、Secret Manager `currere-db-url` / `currere-jwt-secret`、`--min-instances 0`）。
2. **`currere-mcp`** をデプロイ（`CURRERE_BACKEND_URL=$BackendUrl`、`--min-instances 0`）。
3. **`currere-backend` の `MCP_PUBLIC_URL` を更新**（`${McpUrl}/mcp` を自動注入し、`/settings/mcp` 画面のガイドへ反映）。
4. **`currere-frontend`** をデプロイ（`BACKEND_URL=$BackendUrl`、`--min-instances 0`）。

### 7-2. SQLite ➔ Cloud SQL データ移行（`backend/migrate_sqlite_to_pg.py`）
ローカル SQLite（`skill_platform.db`）から Cloud SQL PostgreSQL 16 へ全 53 テーブルのデータを移行する場合は、`deploy/README.md` の手順に従い**作業中のみ自分のグローバルIPを許可し、移行完了後直ちに `--clear-authorized-networks` で遮断**する。主キーの PostgreSQL シーケンスも自動で同期される。

### 7-3. コスト構造 ＆ ログ監視
* **コスト最適化**: 3つの Cloud Run コンテナはいずれも `--min-instances 0 --cpu-throttling` のため待機課金ゼロ。Cloud SQL は東京リージョン（`asia-northeast1`）の `db-f1-micro`（シングルゾーン / SSD 10GB・上限20GB自動拡張）で月額約 1,500〜2,200 円、GCS 非公開バケットは数円〜の軽量運用が可能。
* **ログ監視コマンド**:
  ```bash
  gcloud run services logs read currere-backend --project "${GCP_PROJECT_ID}" --region asia-northeast1 --limit 20
  gcloud run services logs read currere-mcp --project "${GCP_PROJECT_ID}" --region asia-northeast1 --limit 20
  gcloud run services logs read currere-frontend --project "${GCP_PROJECT_ID}" --region asia-northeast1 --limit 20
  ```
