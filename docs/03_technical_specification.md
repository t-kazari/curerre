# Currere（クレレ） システム技術仕様書・アーキテクチャ運用保守ハンドブック
## Technical Architecture & Operations Guide

---

## 目次
1. [システムアーキテクチャ概要](#1-システムアーキテクチャ概要)
2. [技術スタック詳細](#2-技術スタック詳細)
3. [データベース物理設計（ER図・テーブル定義）](#3-データベース物理設計er図テーブル定義)
4. [主要APIエンドポイント仕様](#4-主要apiエンドポイント仕様)
5. [セキュリティ・認証認可設計（RBAC）](#5-セキュリティ認証認可設計rbac)
6. [開発環境構築ハンドブック（ローカル開発）](#6-開発環境構築ハンドブックローカル開発)
7. [Google Cloud Run 完全0円運用の仕組みと運用保守手順](#7-google-cloud-run-完全0円運用の仕組みと運用保守手順)
8. [将来のスケールアップ・PostgreSQL移行計画](#8-将来のスケールアップpostgresql移行計画)

---

## 1. システムアーキテクチャ概要

### 1-1. 全体システム構成図
本システムは、クライアント（Webブラウザ）、フロントエンド（Next.js Standalone）、バックエンドAPI（FastAPI）、および組み込みリレーショナルデータベース（SQLite）から構成される。デモおよび社内検証運用においては、すべてのコンポーネントが Google Cloud Run 上でサーバーレスかつ完全0円（アイドル時課金ゼロ）で自律稼働する。

```mermaid
flowchart TB
    subgraph Client ["Client Layer (Web Browser)"]
        Browser["End-User Browser\n(PC / Tablet / Smartphone)"]
    end

    subgraph GoogleCloud ["Google Cloud (Region: asia-northeast1)"]
        subgraph FrontendService ["Cloud Run Service: currere-frontend"]
            NextServer["Next.js Standalone Server\n(Node.js 20 / Port 3000)"]
            NextRewrites["Reverse Proxy / Rewrites\n(/api/* -> Backend)"]
            StaticAssets["Static Assets & JS Chunks\n(Turbopack Build)"]
        end

        subgraph BackendService ["Cloud Run Service: currere-backend"]
            FastAPIApp["FastAPI Application\n(Python 3.11 / Uvicorn)"]
            AuthModule["JWT Auth & Security\n(bcrypt / python-jose)"]
            ORM["SQLAlchemy 2.0 ORM\n(Engine & Connection Pool)"]
            AutoMigrate["Auto Migration & Seeder\n(Run on startup)"]
            
            subgraph ContainerStorage ["In-Memory / Controllable Scratch Disk"]
                SQLiteDB[("SQLite Database\n/tmp/skill_platform.db")]
            end
        end
    end

    Browser -->|"HTTPS (Port 443)"| NextServer
    Browser -.->|"Direct API Fetch (CORS allowed)"| FastAPIApp
    NextServer --> StaticAssets
    NextServer --> NextRewrites
    NextRewrites -->|"Internal HTTPS Proxy"| FastAPIApp

    FastAPIApp --> AuthModule
    FastAPIApp --> ORM
    ORM --> SQLiteDB
    FastAPIApp -.->|"Startup Copy /app -> /tmp"| AutoMigrate
```

### 1-2. データフローとリクエストライフサイクル
1. **静的リソース配信**: ブラウザからの初回リクエストに対し、`currere-frontend` が Next.js Standalone により最小限の HTML/CSS/JS バンドルを高速配信する。
2. **APIリクエスト処理**: ブラウザから送信されたリクエストは、Next.js サーバーの Rewrites プロキシ、または直接の CORS 許可通信によって `currere-backend`（FastAPI）に到達する。
3. **認証・認可検証**: FastAPI の `HTTPBearer` 依存関係がリクエストヘッダーの `Authorization: Bearer <JWT>` を検証し、ロールベースアクセス制御（RBAC）を実行する。
4. **データアクセス**: SQLAlchemy ORM が `/tmp/skill_platform.db`（SQLite）に対してセッション管理・クエリ発行を行う。トランザクション完了後、Pydantic スキーマに基づき JSON シリアライズされてレスポンスされる。

---

## 2. 技術スタック詳細

| レイヤー | 技術 / ライブラリ | バージョン | 採用理由・役割 |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | **Next.js (App Router)** | `16.3.4` | 最新の React 19 対応、Turbopack による高速ビルド、Standalone 出力による極小コンテナ化。 |
| **UI Library** | **React** | `19.0.0` | 宣言的UI、最新のフックと状態管理。 |
| **Styling** | **Tailwind CSS** | `v4` | デザイントークン統合、高速なビルド、ダークモード完全対応。 |
| **Icons & Visual** | **Lucide React** | 最新版 | 視認性に優れたエンタープライズSVGアイコン。絵文字を完全排除した洗練されたデザイン。 |
| **Micro-Interactions** | **canvas-confetti** | `1.9.4` | バッジ獲得時・レベルアップ時の祝福紙吹雪演出。 |
| **Backend Framework** | **FastAPI** | `0.115+` | 高速な非同期処理、型ヒント（Pydantic v2）によるスキーマ自動検証、OpenAPI自動生成。 |
| **ORM / DB Access** | **SQLAlchemy** | `2.0+` | 宣言的モデル定義、リレーションシップ管理、将来のPostgreSQLへの完全互換性。 |
| **Authentication** | **python-jose & passlib** | 最新版 | JWT（HS256アルゴリズム）の発行・検証、bcrypt によるセキュアなパスワードハッシュ化。 |
| **Database** | **SQLite 3** | 内蔵 | デモ・検証時の外部コスト完全0円化、起動時自動プロビジョニング。 |
| **Container / Cloud** | **Google Cloud Run** | サーバーレス | Dockerfile マルチステージビルド、アイドル時インスタンス0による完全無料待機。 |

---

## 3. データベース物理設計（ER図・テーブル定義）

### 3-1. エンティティ関連図 (Mermaid ERD)

```mermaid
erDiagram
    app_user ||--o{ user_skill : "保有"
    app_user ||--o{ user_skill_item : "チェック"
    app_user ||--o{ user_supervisor : "上司/部下"
    app_user ||--o{ user_course_progress : "コース受講"
    app_user ||--o{ user_lesson_progress : "単元進捗"
    app_user ||--o{ user_badge : "獲得"
    app_user ||--o{ article : "執筆"
    app_user ||--o{ study_event_participant : "参加"

    track ||--o{ course : "包含"
    course ||--o{ lesson : "カリキュラム"
    course ||--o{ quiz_question : "修了テスト"
    quiz_question ||--o{ quiz_option : "選択肢"
    course ||--o| badge : "授与"
    badge ||--o{ user_badge : "保有者"

    skill_category ||--o{ skill_item : "分類"
    skill_item ||--o{ user_skill_item : "判定"
    course }o--o| skill_item : "連動スキル"

    app_user {
        int id PK
        string email UK
        string name
        string role
        string department
        string hashed_password
        boolean is_mentor
    }

    course {
        int id PK
        int track_id FK
        string title
        string difficulty
        int estimated_minutes
        boolean is_published
        int target_skill_item_id FK
    }

    lesson {
        int id PK
        int course_id FK
        string title
        text content_markdown
        string video_url
        int order_num
    }

    badge {
        int id PK
        string name
        string tier
        string icon_type
    }
```

### 3-2. 主要テーブル物理定義一覧

#### (1) `app_user` (社員・アカウント)
システム利用者の基本情報および権限ロールを管理する。PostgreSQL予約語との競合を防ぐため物理名は `app_user` を採用している。
| カラム名 | 物理型 | NULL制約 | キー/初期値 | 説明 |
| :--- | :--- | :--- | :--- | :--- |
| `id` | INTEGER | NOT NULL | PK | 社員一意ID |
| `name` | VARCHAR(100) | NOT NULL | - | 氏名 |
| `email` | VARCHAR(120) | NOT NULL | UK, INDEX | 社内メールアドレス（ログインID） |
| `role` | VARCHAR(50) | NOT NULL | 'general' | 権限ロール (`admin`, `manager`, `creator`, `general`) |
| `department` | VARCHAR(100) | NULL | - | 所属部署名 |
| `target_job_type_id` | INTEGER | NULL | FK (job_type.id) | 目標設定している職種ID |
| `is_mentor` | BOOLEAN | NOT NULL | FALSE | 社内公認メンターフラグ |
| `hashed_password` | VARCHAR(255) | NULL | - | bcryptハッシュ化済みパスワード |
| `created_at` | DATETIME | NOT NULL | UTC現在時刻 | アカウント作成日時 |

#### (2) `track` / `course` / `lesson` (LMSカリキュラム3階層)
大コース・コース・単元の3階層シラバスを構成する。
* **`course` テーブル**:
  - `id` (PK), `track_id` (FK: `track.id`), `title` (VARCHAR(150)), `description` (TEXT)
  - `difficulty` (VARCHAR(20): `beginner`, `intermediate`, `advanced`)
  - `estimated_minutes` (INTEGER), `is_published` (BOOLEAN), `is_archived` (BOOLEAN)
  - `creator_id` (FK: `app_user.id` 作成者), `target_skill_item_id` (FK: `skill_item.id` 修了時連動スキル)
* **`lesson` テーブル**:
  - `id` (PK), `course_id` (FK: `course.id`), `title` (VARCHAR(150))
  - `content_markdown` (TEXT マークダウン教材本文), `video_url` (VARCHAR(255) 外部動画URL)
  - `order_num` (INTEGER 並び順), `skill_points` (INTEGER 読了時加算素点)

#### (3) `quiz_question` / `quiz_option` (選択式修了クイズ)
コース修了認定のための試験設問および選択肢。
* **`quiz_question` テーブル**:
  - `id` (PK), `course_id` (FK: `course.id`), `question_text` (TEXT 設問文)
  - `explanation` (TEXT 正誤判定時の解説文), `order_num` (INTEGER)
* **`quiz_option` テーブル**:
  - `id` (PK), `question_id` (FK: `quiz_question.id`), `option_text` (VARCHAR(255))
  - `is_correct` (BOOLEAN 正解フラグ)

#### (4) `badge` / `user_badge` (社内認定バッジ)
コース合格時等に自動授与されるデジタルバッジ。
* **`badge` テーブル**:
  - `id` (PK), `name` (VARCHAR(100)), `tier` (VARCHAR(20): `bronze`, `silver`, `gold`)
  - `icon_type` (VARCHAR(50): `medal`, `trophy`, `award`, `shield`, `star`)
  - `course_id` (FK: `course.id` 発行元コース)
* **`user_badge` テーブル**:
  - `id` (PK), `user_id` (FK: `app_user.id`), `badge_id` (FK: `badge.id`), `awarded_at` (DATETIME)

#### (5) `article` / `article_like` (社内ナレッジハブ)
社員が自発的に投稿する実務ノウハウ・Tips。
* **`article` テーブル**:
  - `id` (PK), `author_id` (FK: `app_user.id`), `title` (VARCHAR(200)), `content_markdown` (TEXT)
  - `category` (VARCHAR(50)), `tags_csv` (VARCHAR(255)), `views_count` (INTEGER)

#### (6) `study_event` / `study_event_participant` (勉強会・イベント)
社内勉強会やLT会の募集・参加管理。
* **`study_event` テーブル**:
  - `id` (PK), `organizer_id` (FK: `app_user.id`), `title` (VARCHAR(150)), `event_date` (DATETIME)
  - `meeting_url` (VARCHAR(255)), `capacity` (INTEGER)

---

## 4. 主要APIエンドポイント仕様

FastAPIにより提供される主要なRESTful API一覧である。全エンドポイントはOpenAPI仕様（Swagger UI: `/docs`）に準拠している。

### (1) 認証系 (`/api/auth/*`)
| メソッド | パス | 説明 | 認証 |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | メールアドレス・パスワードを検証し、JWTトークンを返却 | 不要 |
| `GET` | `/api/auth/me` | 現在のログインユーザー情報（ロール・所属・メンター属性）を取得 | 要 |

### (2) LMS学習・受講系 (`/api/tracks/*`, `/api/courses/*`, `/api/lessons/*`)
| メソッド | パス | 説明 | 認証 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/tracks` | 大コース一覧（配下の公開コース含む）を取得 | 任意 |
| `GET` | `/api/courses/{id}` | コース詳細、シラバス、受講進捗を取得 | 任意 |
| `POST` | `/api/lessons/{id}/complete` | 単元読了をマークし、スキル素点を加算 | 要 |
| `GET` | `/api/courses/{id}/quiz` | コースの修了クイズ設問一覧を取得 | 要 |
| `POST` | `/api/courses/{id}/quiz/submit` | クイズ解答を採点し、合格時にバッジ授与＆スキル昇格を実行 | 要 |

### (3) コース作成CMS系 (`/api/creator/*`, `/api/admin/courses/*`)
| メソッド | パス | 説明 | 権限 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/creator/courses` | 作成者が所有するコース一覧を取得 | `creator`, `manager`, `admin` |
| `POST` | `/api/creator/courses` | 新規コースを作成（下書き） | `creator`, `manager`, `admin` |
| `PUT` | `/api/creator/courses/{id}` | コース基本情報・バッジ設定・単元・クイズを一括更新 | 所有者 or `admin` |
| `PATCH`| `/api/creator/courses/{id}/publish` | コースの公開 / 非公開（下書き）をトグル切り替え | 所有者 or `admin` |

### (4) スキル・マトリクス・分析系 (`/api/users/*`, `/api/matrix/*`)
| メソッド | パス | 説明 | 権限 |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/users/{id}/skills` | 指定ユーザーのスキル得点、レーダーチャート用データ取得 | 任意 |
| `POST` | `/api/users/{id}/skills/check` | スキル項目の自己評価チェックを更新（即時再計算） | 本人 or `admin` |
| `GET` | `/api/matrix/progress` | 全社員 × 全コースの受講進捗マトリクスを取得 | `manager`, `admin` |
| `GET` | `/api/matrix/export-csv` | 受講進捗マトリクスのCSVファイルをダウンロード | `manager`, `admin` |

---

## 5. セキュリティ・認証認可設計（RBAC）

### 5-1. ロールベースアクセス制御 (RBAC) マトリクス

| 機能 / リソース | 一般社員 (`general`) | 管理職 (`manager`) | 作成者 (`creator`) | 人事管理者 (`admin`) |
| :--- | :---: | :---: | :---: | :---: |
| 自身のスキル自己評価・LMS受講・クイズ | ✅ | ✅ | ✅ | ✅ |
| ナレッジ記事投稿・イベント参加 | ✅ | ✅ | ✅ | ✅ |
| 他社員のスキル詳細・履歴閲覧 (1on1用) | 閲覧不可 | ✅ (部下) | 閲覧不可 | ✅ (全社) |
| 自作コースの作成・編集CMS | ❌ | ✅ | ✅ | ✅ |
| 他者作成コースの承認・編集統制 | ❌ | ✅ | ❌ (自身のみ) | ✅ (全社) |
| 全社受講進捗マトリクス閲覧・CSV出力 | ❌ | ✅ | ❌ | ✅ |
| スキル基準マスタ・システム設定 | ❌ | ❌ | ❌ | ✅ |

### 5-2. JWTトークン仕様
* **アルゴリズム**: `HMAC-SHA256 (HS256)`
* **署名鍵**: 環境変数 `CURRERE_SECRET_KEY`（本番環境では32文字以上の強固なランダム文字列を指定）
* **有効期限**: デフォルト7日間（`ACCESS_TOKEN_EXPIRE_MINUTES = 10080`）
* **ペイロード構造**:
  ```json
  {
    "sub": "5",
    "exp": 1789795137
  }
  ```

---

## 6. 開発環境構築ハンドブック（ローカル開発）

開発者がローカルPC上で迅速に環境を構築し、開発・テストを行うための手順である。

### 6-1. 前提要件
* **Node.js**: `v20.x` 以上 (`npm v10+`)
* **Python**: `3.11.x` 以上
* **Git**

### 6-2. バックエンド起動手順
```bash
# 1. バックエンドディレクトリへ移動
cd backend

# 2. 仮想環境の作成と有効化 (Windows PowerShell)
python -m venv venv
.\venv\Scripts\Activate.ps1

# 3. 依存ライブラリのインストール
pip install -r requirements.txt

# 4. FastAPI サーバーの起動 (ホットリロード有効)
uvicorn app.main:app --reload --port 8000
```
* **起動確認**: ブラウザで `http://127.0.0.1:8000/docs` を開き、Swagger UI が表示されることを確認する。

### 6-3. フロントエンド起動手順
```bash
# 1. フロントエンドディレクトリへ移動
cd frontend

# 2. 依存パッケージのインストール
npm install

# 3. 開発サーバーの起動 (Turbopack)
npm run dev
```
* **起動確認**: ブラウザで `http://localhost:3000` を開く。自動的にローカルバックエンド（`127.0.0.1:8000`）へ接続される。

---

## 7. Google Cloud Run 完全0円運用の仕組みと運用保守手順

### 7-1. 完全0円運用（待機課金ゼロ）を実現するメカニズム

```mermaid
stateDiagram-v2
    [*] --> アイドル状態_停止中 : アクセスなし
    note right of アイドル状態_停止中
        ・min-instances: 0
        ・CPU割り当て: 0
        ・メモリ消費: 0
        ★ 課金ゼロ (0円)
    end note

    アイドル状態_停止中 --> コンテナ起動_コールドスタート : ユーザーがURLを開く
    コンテナ起動_コールドスタート --> リクエスト処理中 : 1〜2秒で起動完了
    note right of リクエスト処理中
        ・FastAPI / Next.js が応答
        ・秒単位の微小課金 (無料枠内)
    end note

    リクエスト処理中 --> アイドル待機 : 操作完了
    アイドル待機 --> アイドル状態_停止中 : 10〜15分アクセスなし
```

1. **`--min-instances 0` の設定**:
   リクエストが存在しない時間帯は、コンテナインスタンスが自動的に「0台」までスケールダウンする。この間、Google Cloud からのインフラ課金は1円も発生しない。
2. **`--cpu-throttling`（CPUアイドル時停止）**:
   リクエスト処理時のみCPUを割り当て、待機中のCPU消費課金を遮断する。
3. **Google Cloud 毎月無料枠の活用**:
   Cloud Run には毎月「200万リクエスト」「36万GB秒のメモリ」「18万vCPU秒」の無料利用枠（Always Free）が付与されており、社内デモや検証運用のトラフィックはこの範囲内に完全に収まる。

### 7-2. Cloud Run Read-Onlyファイルシステム対策（SQLite内包の技術的要点）
* **課題**: Cloud Run コンテナの `/app` ディレクトリは実行時に読み取り専用（Read-Only）としてマウントされるため、SQLiteのジャーナルファイル作成時に `unable to open database file` エラーが発生する。
* **解決策**:
  1. `backend/app/main.py` のライフスパンイベント（起動フック）にて、コンテナ同梱の `/app/skill_platform.db` を書き込み可能な一時領域 `/tmp/skill_platform.db` へ自動複製する。
  2. データベース接続URLを `sqlite:////tmp/skill_platform.db` に固定し、完全な読み書きトランザクションを保証する。
  3. 起動時に `run_migrations()` を実行し、未適用のカラム追加（`hashed_password` 等）や初期パスワードのハッシュ自動投入を完全自動で行う。

### 7-3. ワンクリック再デプロイ手順
ソースコードを修正した後、最新状態を Cloud Run へ再デプロイする手順である。

#### Windows (PowerShell) の場合
```powershell
# deploy ディレクトリでスクリプトを実行
.\deploy\cloudrun-demo-deploy.ps1 -ProjectId "YOUR_GCP_PROJECT_ID"
```

#### Linux / macOS / Cloud Shell (Bash) の場合
```bash
chmod +x ./deploy/cloudrun-demo-deploy.sh
./deploy/cloudrun-demo-deploy.sh YOUR_GCP_PROJECT_ID
```

### 7-4. ログ監視とトラブルシューティング
Cloud Run サービスの実行ログは、Google Cloud Logging に自動集約される。

```bash
# バックエンドの直近エラーログを確認
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="currere-backend" AND severity>=WARNING' --limit 20

# フロントエンドのアクセスログをリアルタイム追跡
gcloud run services logs tail currere-frontend --region asia-northeast1
```

---

## 8. 将来のスケールアップ・PostgreSQL移行計画

本システムは、PoC・デモ運用の段階ではSQLite内包により0円運用を実現しているが、全社本格導入（数百〜数千名規模での恒常的な並行書き込み）へ移行する際にも、アプリケーションコードの改修なしでシームレスにスケールアップ可能な設計となっている。

### 移行ステップ（わずか3ステップで完了）
1. **Cloud SQL (PostgreSQL) インスタンスの作成**:
   Google Cloud コンソールまたは gcloud CLI にて PostgreSQL 15+ インスタンスをプロビジョニングする。
2. **接続文字列の環境変数切り替え**:
   Cloud Run バックエンド（`currere-backend`）の環境変数 `DATABASE_URL` を差し替える。
   ```bash
   gcloud run services update currere-backend \
     --set-env-vars "DATABASE_URL=postgresql+psycopg2://user:password@/dbname?host=/cloudsql/project:region:instance"
   ```
3. **データの移行（pgloader / dump）**:
   `skill_platform.db` のデータを `pgloader` 等で PostgreSQL へ1コマンドで一括インポートする。

本設計により、「初期は完全0円でリスクなく開始し、成果が実証された段階でエンタープライズ本番DBへ無停止移行する」という理想的なプロダクトライフサイクルを実現している。

---

*以上、本システムは高機能性、堅牢性、および優れたコストパフォーマンスを兼ね備えた技術仕様となっている。*
