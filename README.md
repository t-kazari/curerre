# キャリア＆ナレッジハブ -Currere-
> **「会社に走らされるのではなく、従業員自らが自律的にキャリアの轍（わだち）を刻む」**  
> スキル可視化・業務経歴書管理・**アカウント＆案件・現場参画管理**・実践的LMS・社内ナレッジ＆スニペット共有・勉強会イベント・AIエージェント連携（リモートFastMCP）を統合した、全職種対応のキャリア＆ナレッジハブ。

---

## 🌟 デモ・検証環境とクラウド構成

本システムは、ローカル環境ですぐに起動できるほか、Google Cloud Run 上で **3コンテナ構成（Frontend / Backend / MCP）＋ Cloud SQL (PostgreSQL 16) ＋ Cloud Storage** として永続化運用できます。検証向けの「SQLite内包・待機時完全0円モード」も利用可能です。

* **ローカル開発URL**:
  * Webポータル: `http://localhost:3000`
  * バックエンド API (Swagger UI): `http://localhost:8000/docs`
  * リモート MCP サーバ: `http://127.0.0.1:8001/mcp`
* **クラウド公開時のURL例**: `https://currere-frontend-<PROJECT_HASH>.run.app`

### ログイン用初期シードアカウント（パスワードはすべて `password123`）
| 役割 | 氏名 | メールアドレス | 体験できる主な機能 |
| :--- | :--- | :--- | :--- |
| **一般社員** | 佐藤 開発 | `sato@example.com` | スキル自己評価、業務経歴書（Excel/PDF出力・参画案件取り込み）、自画面での参画状況確認・メモ編集、コース受講、バッジ獲得、ナレッジ・スニペット投稿、PAT発行 |
| **管理職** | 山田 課長 | `yamada@example.com` | 部下のスキルマップ・業務経歴書（全階層上長）閲覧、1on1履歴確認、アカウント＆案件(1:N)・メンバー稼働管理 (`/projects`)、下書き承認レビュー (`/admin/reviews`) |
| **営業担当** | 営業アカウント | `sales@example.com` | 全社員の業務経歴書閲覧・イニシャルマスキング Excel/PDF 出力、アカウント＆案件(1:N)・稼働率・リリース予定管理 (`/projects`)、スキル＆空き状況別タレント検索 |
| **作成者** | 小林 クリエイター | `creator@example.com` | コース作成・編集CMS、単元Markdown執筆、修了クイズビルダー |
| **管理者** | 高橋 管理者 | `admin@example.com` | 全社受講マトリクス、統合アナリティクス、アカウント＆案件全権管理、N:N上長管理、スキル定義、他社員の業務経歴書代理編集、下書き承認公開 |
| **新入社員（初回体験用）** | 新人アカウント | `newcomer@example.com` | 初回ログイン時の **3ステップ・オンボーディング**（目標設定 ➔ 重点スキル ➔ 資格・メンター希望）を実体験可能 |

---

## 📚 体系的ドキュメント一式（用途別ガイド）

プロジェクトの詳細仕様・利用手引きは、`docs/` 配下の各ドキュメントをご参照ください。

| ドキュメント | 対象読者 | 主な内容 |
| :--- | :--- | :--- |
| 📄 **[第1部: 概要・導入提案書](docs/01_executive_proposal.md)** | 経営層・役員・上司 | 課題解決ストーリー、コア価値、業務経歴書＆アカウント・案件稼働管理＆AI連携による業務効率化、2つのクラウド運用モード（PoC 0円／本番永続化）、15分実演シナリオ |
| 📘 **[第2部: 操作・利用マニュアル](docs/02_user_manual.md)** | 全社員・営業・管理職・管理者 | ロール別（一般社員／営業／管理職／作成者／管理者）操作手順、初回オンボーディング、業務経歴書出力、アカウント＆案件・稼働管理、PAT発行、承認レビュー手順、FAQ |
| 🛠 **[第3部: 技術設計・運用保守書](docs/03_technical_specification.md)** | 開発者・インフラ運用者 | 3コンテナ＋Cloud SQL＋GCS アーキテクチャ（Mermaid）、**モジュラーコード構成（BE層別分割・FE Vertical Slice）**、全53テーブル設計、主要API、5ロールRBAC＋再帰上長・**JWT DI統一＆IDOR対策**、単元確認テスト＆複数選択採点、監査ログ、成長支援、マスタ管理API |
| 🤖 **[第4部: リモートMCP ＆ スキル活用ガイド](docs/04_mcp_and_skills_guide.md)** | 開発者・AI利用者・承認者 | Antigravity / Claude Code からの PAT 接続手順、全18 MCPツール仕様、公開安全ガード、`/admin/reviews`・`/admin/courses?tab=tracks` 承認運用、公式スキルの配布方法 |
| ⚡ **[公式AIスキル: `currere-mcp-authoring`](.agents/skills/currere-mcp-authoring/SKILL.md)** | AIエージェント利用者 | 社外秘サニタイズルールの強制と、技術記事・スニペット・学習コース/単元確認テスト/トラック案の安全な下書き作成標準手順 |
| 📊 **[導入提案スライド (PowerPoint)](docs/Currere_Executive_Presentation.pptx)** | 経営層・役員・上司 | **全17スライド Ver 2.5.0（16:9ワイド画面・2026年12月改訂）**。4課題、自律循環サイクル、オンボーディング＆4タブUX、業務経歴書（自動同期・提案バンドル出力）、アカウント＆案件・要員マッチング、1on1・目標・上長スキル承認、単元確認テスト＆トラックCMS統合＆MCP 18ツール、**Ver 2.5.0 UX・UI・アクセシビリティ全面刷新** |
| 📗 **[Webアプリケーション仕様書 (Excel)](docs/Currere_Web_Application_Specification.xlsx)** | 社内展開・情シス・開発受託 | **全7シート Ver 2.5.0（Meiryo UI・2026年12月改訂）**。表紙・改訂履歴、3コンテナ＆モジュラーアーキテクチャ概要、全機能一覧、画面一覧（全25画面）、DB定義書（全53テーブル一覧＋物理定義）、API/MCP仕様書（全18ツール）、5ロール権限マトリクス（RBAC） |

---

## 🚀 主要機能サマリー

### (1) 初回オンボーディング ＆ マイダッシュボード（4タブ＋ネクストアクション）
- **3ステップ・オンボーディング (`/onboarding`)**: 初回ログイン時に自動表示。「① 目標職種・志向の設定」➔「② 重点スキルチェック」➔「③ 保有資格・メンター受付設定」をガイド形式で設定できます（「後から設定する」スキップ対応・未設定時はダッシュボードに再開バナー表示）。
- **4タブ構成のマイダッシュボード (`/`)**: 「概要・ネクストアクション」「スキルチェック」「資格・バッジ・履歴」「業務経歴書」に整理し、画面の迷いを解消。
- **ネクストアクション自動提案**: 現在の達成状況に応じて「目標設定」「コース受講」「業務経歴書更新」「承認待ちレビュー」などの次の一手を提示します。

### (2) スキル可視化 ＆ 自律型LMS・コース作成CMS
- **多軸レーダーチャート ⇄ バーマトリクス切り替え**: カテゴリ別タブ（5〜8軸最適化）と横棒一覧を切り替え可能。目標職種適合率ゲージや重点ギャップTOP3を自動算出します。
- **3階層LMS ＆ 単元確認テスト・単一/複数選択両対応 (`/courses`, `/courses/[courseId]`)**: 大コース（トラック）➔ コース ➔ 単元（Markdown・動画・スライド）➔ **各単元確認テスト（任意作成・必須/任意切替・インライン受験）** ➔ コース修了テスト（任意作成・飛び級可・削除可）。単一選択（ラジオ）＋複数選択（チェックボックス・完全一致採点）に両対応し、必須/任意とも合格時は単元自動完了、左シラバスに状態バッジと最高スコア/受験回数を表示します。
- **コース作成・編集CMS (`/admin/courses`, `/admin/courses/[courseId]/edit`)**: 左右プレビュー付きコース設定、Markdown単元エディタ、`[教材本文 / 確認テスト]` サブ切替、単元・修了共通の `QuizEditorForm`（単一/複数切替・必須/任意トグル・テスト削除）、単元確認テストサマリ＆ジャンプ導線、**ラーニングトラック直接管理タブ（`manager`/`admin` 限定・コース編成・ワンクリック公開/非公開切替・`?tab=tracks`）**、履歴保護アーカイブ管理を搭載。

### (3) 業務経歴書管理 ＆ 自動差分同期・提案バンドル出力（全階層上長・営業連携）
- **マイダッシュボード第4タブ (`/?tab=career`) ＆ メンバー別経歴書 (`/career/[userId]`)**: 自己PR（自動ドラフト生成機能付き）、スキル別経験年数、参画プロジェクト実績を一元管理し、Currere のスキル・資格データと連動（2.5秒デバウンス自動保存）。
- **参画案件 × 経歴書 自動差分同期 (`sync-preview` / `sync-assignments`)**:Currere でアサインされている案件の期間・担当工程・使用技術との差分を自動検出し、ワンクリック同期が可能（顧客実名・アカウント名は非転記）。
- **イニシャルマスキング ＆ 個別/ZIPバンドル出力**: 顧客提案向けにワンクリックでイニシャルマスキングを切り替え（氏名→イニシャル、住所→都道府県のみ、生年月日非表示、学歴・最寄り駅維持、DLファイル名から実名排除）。**Excel（2シート）/ PDF** の単体出力に加え、`/talent` から複数候補者をカートに選んで **提案用 ZIP バンドル** を一括ダウンロードできます。
- **厳格な閲覧範囲・編集権限**: 本人・再帰的全階層上長（循環対策BFS）・管理者（`admin`）・営業担当（`sales`）が閲覧でき、編集は本人と `admin` 代理編集のみ許可されます（他メンバー閲覧時は誤送信防止のためマスキングONを初期値）。

### (4) リモート FastMCP サーバ連携 ＆ 公開安全ガード・統合承認レビュー
- **独立リモート MCP コンテナ (`currere-mcp`)**: Antigravity や Claude Code などから PAT（`currere_pat_...`）認証で接続し、社内ナレッジ（記事・スニペット・コース・単元確認テスト・ラーニングトラック）の横断検索と下書き作成を実行可能（全18ツール・`stateless_http=True`）。
- **公開安全ガード（二重ロック）**: MCP サーバ側に本公開・削除ツールを置かず、バックエンド API 側でもハードコードで非公開（`is_published=False` / `is_public=False`）を強制。公開済みや他者下書きの更新も遮断します。
- **AI連携キー (PAT) 管理 (`/settings/mcp`) ＆ 統合承認レビュー (`/admin/reviews`)**: 1人最大5本・有効期限1〜365日（無期限不可・SHA-256ハッシュ保存）のPAT発行と接続スニペットコピーに対応。承認者（`manager` / `admin`）は未公開下書きを横断確認して1クリック公開でき、承認時は作成者へアプリ内通知が自動送信されます。

### (5) アカウント ＆ 案件・要員マッチング・現場参画管理（1:N階層・稼働率） ★NEW
- **アカウント (1) ➔ 案件 (N) ➔ アサイン (N:N) 階層管理 (`/projects`)**: 顧客企業および `自社（社内）` をアカウント管理し、配下案件を1対多で管理。双方に独立した **4段階重要度（`S` / `A` / `B` / `C`）**、必須スキル水準（`required_level`・`is_mandatory`）、カスタム技術タグ、契約形態別金額を設定できます。
- **要員マッチングエンジン (`/projects` 候補者検索モーダル)**: 案件の必要スキル・稼働空き状況をもとに全社員を **100点満点でスコアリング** し、適合候補者と不足スキルを補う推奨 LMS コースを自動提示します。
- **N:N 兼務稼働率 ＆ リリース予定アラート**: 複数案件への並行アサインと稼働率（%）合算を行い、100%超の高負荷（過負荷）アラート、0%待機、60日以内リリース予定を一覧化。営業・管理職・管理者は `/talent` の空き状況フィルタからも要員探索できます。
- **厳格な権限境界**: 一般社員・作成者はマイダッシュボード「参画中の案件」カードおよび `/projects` で自身の参画先アカウント名と作業メモ・担当フェーズのみ編集でき、重要度・単価・社内向けメモはバックエンドAPIレベルで秘匿されます。

### (6) 1on1ログ・OKR目標設定・上長スキル承認 ＆ 統制機能（ライフサイクル・監査・マスタ管理） ★NEW
- **成長支援ハブ (`/growth`)**:
  - **目標管理（OKR風）**: 四半期・年度等の目標と進捗率(%)、連動スキルを管理。
  - **1on1ログ**: 定期面談の日時・アジェンダ・アクションアイテムを本人と再帰的上長・`admin` 間で記録共有（**営業担当を含む他者には一切非開示**）。
  - **上長スキル承認ワークフロー**: 自己評価とは別に「上長承認済み（`endorsed`）」ステータスを付与し、人材評価・提案時の信頼性を向上。
- **社員ライフサイクル ＆ 監査ログ (`/admin/users`, `/admin/audit-logs`)**:
  - 社員新規登録（ヨミガナ `name_kana` 対応）・ロール/部署変更・有効化、および退職時の **PAT 自動即時失効＆参画アサイン自動終了** を一括処理。各種管理操作は監査ログへ記録され、フィルタ・CSV 出力できます。
- **統一マスタ管理 (`/admin/masters`)**:
  - **部署**（名称変更時の社員部署一括更新対応）・**保有資格**・**ラーニングトラック**（配下コース順序編集）・**勉強会グループ**・**担当工程/業種/現場役割名** の5タブ6領域をノーコードで CRUD 管理し、各登録フォームの候補へ即時反映します（`manager` / `admin` 保護）。

### (7) 社内ナレッジ＆スニペット・勉強会・組織分析（全職種対応）
- **ナレッジハブ (`/knowledge`)**: 非IT職種（営業・バックオフィス等）向けテンプレートや汎用カテゴリ/タグを含む Markdown 技術記事（いいね・ランキング・画像アップロード）、コードスニペット共有（`javascript` / `html` / `json` 等対応）、ブックマーク。
- **勉強会イベント＆グループ (`/events`)**: 有志勉強会・LT会・交流会（`other`）等の企画、参加登録、グループコミュニティ管理。
- **タレント検索 (`/talent`) ＆ 組織分析 (`/analytics`, `/admin/matrix`, `/supervisors`, `/admin/skills`)**: 300msデバウンス検索、ヨミガナ検索、空き状況・参画案件フィルタ、提案用経歴書ZIPバンドル出力、メンター感謝バッジ（ピアボーナス）、動的カテゴリ別部署スキル平均テーブル、全社受講進捗マトリクス＆CSV出力、N:N上長リレーション設定、スキル定義マスタ管理。

### (8) Ver 2.5.0 UX・UI・アクセシビリティ全面刷新（パックA/B/C） ★NEW
- **ナビゲーション ＆ 要対応アラート一元化**: 管理メニューを4グループ（営業・案件／人材・評価・分析／学習・ナレッジ運用／システム管理）に整理し、ヘッダー「管理」ボタンに未処理件数バッジ、`NextActionCard` に異常・滞留アラートバー（承認待ち・過負荷・終了間近・部下初期設定未完・上司未割当）を追加。
- **業務導線の双方向化 ＆ 学習体験改善**: `/projects`（KPIクリック遷移・ツリー初期折りたたみ・詳細フィルタ開閉）・`/talent`（提案カート対象案件セレクタ）・`/growth`（参画案件＆稼働状況サイドバー）・`/admin/matrix`・`/analytics`（ドリルダウン）を相互接続。`/courses` に検索/難易度/状態/スキルフィルタ・トラック目次・コーストップ概要ページ・サイドバー追従・クイズ Markdown コードブロック描画対応・修了モーダル次コース遷移を実装。
- **用語の平易化 ＆ 共通UI・アクセシビリティ基盤**: 英語生値や開発表記（`v2.3`/`Phase 4`/`NEW`）を除去し、`いいね`・`スキル充足率`・`感謝バッジ`・`勉強会チーム`・`コース編集・管理` へ統一。共通 `Modal`（フォーカストラップ・スクロール抑止・最前面 `Escape` スタック）へ独自13モーダルを完全統合し、`Tabs`（矢印キー対応）・`LoadingState`（スケルトン＆`role="status"`）・`ErrorState`・`FormField`・`useUrlQueryState`・`useBeforeUnloadGuard`（未保存離脱防止）・`<label htmlFor>` 関連付けを整備。

---

## 🏗 アーキテクチャ ＆ データベース設計

- **フロントエンド (`currere-frontend`)**: Next.js 16 (App Router, Standalone), React 19, TypeScript, Tailwind CSS v4, Recharts, Canvas-Confetti, Lucide React（実行時 `BACKEND_URL` 参照の Route Handler プロキシ経由で API・画像を中継）
  - モジュラー構成：`src/lib/api/`（`client.ts`＋`types/common.ts`＋ドメインモジュール計19ファイル＋互換バレル）、`src/lib/auth/rbac.ts`、`src/context/{User,Theme,Toast}Context.tsx`、`src/components/{ui,shared,layout}/`、`src/features/`（13ドメインの Vertical Slice、`course-tracks` / `admin-masters` / `admin-users` / `admin-audit` / `growth` 含む）
- **バックエンド (`currere-backend`)**: FastAPI (Python 3.12), SQLAlchemy 2.0, Pydantic v2, Uvicorn, `openpyxl`, `reportlab`
  - 層別ドメイン分割：`app/main.py`＋`app/core/`（7モジュール）＋`app/models/`（11ドメイン・53テーブル）＋`app/schemas/`（19ドメイン）＋`app/services/shared/`（循環排除共通層6モジュール）＋`app/services/`（19ドメイン）＋`app/routers/`（20ドメイン）＋`app/seeds/`（9ドメイン）
- **リモート MCP (`currere-mcp`)**: FastMCP 4.2.7 (`streamable-http` / `stateless_http=True`), `httpx`, Starlette PAT認証ミドルウェア
- **データベース ＆ ストレージ**:
  - 本番：Cloud SQL for PostgreSQL 16（`db-f1-micro` / Unixソケット接続）＋ Cloud Storage 非公開バケット ＋ Secret Manager
  - ローカル・PoC：SQLite 3 ＋ ローカルファイルシステム
- **テーブル構成（全 53 テーブル・PostgreSQL予約語回避済み）**:
  - **ユーザー・組織・通知**: `app_user`, `user_supervisor`, `audit_log`, `mentor_gratitude`, `user_notification`, `user_bookmark`
  - **マスタ管理**: `department`, `master_option`（担当工程・業種・役割名）
  - **スキル・職種・資格・履歴**: `job_type`, `job_type_skill`, `skill_category`, `skill`, `skill_item`, `skill_threshold`, `user_skill_item`, `user_skill`, `user_skill_history`, `certification`, `user_certification`
  - **LMS・バッジ**: `learning_track`, `learning_track_course`, `course`, `lesson`, `lesson_quiz`, `lesson_quiz_question`, `lesson_quiz_choice`, `user_lesson_quiz_attempt`, `course_quiz`, `quiz_question`, `quiz_choice`, `user_lesson_progress`, `user_course_progress`, `user_quiz_attempt`, `badge`, `user_badge`
  - **ナレッジ・勉強会**: `article`, `article_like`, `code_snippet`, `study_group`, `study_group_member`, `study_event`, `study_event_participant`
  - **業務経歴書**: `user_career_profile`, `user_career_skill`, `user_project_history`
  - **MCP 認証**: `user_api_token`
  - **現場・案件管理**: `client_account`, `project`, `project_skill`, `project_assignment`
  - **成長支援（1on1・目標・スキル承認）**: `user_goal`, `one_on_one_log`, `skill_endorsement_request`

---

## 🚀 クイックスタート（ローカル起動）

1. **バックエンド (`http://localhost:8000`)**:
   ```powershell
   cd backend
   .\venv\Scripts\Activate.ps1
   uvicorn app.main:app --reload --port 8000
   ```
2. **リモート MCP サーバ (`http://127.0.0.1:8001/mcp`)** ※AI連携をローカルで試す場合:
   ```powershell
   cd mcp_server
   ..\backend\venv\Scripts\uvicorn.exe app:app --host 127.0.0.1 --port 8001
   ```
3. **フロントエンド (`http://localhost:3000`)**:
   ```powershell
   cd frontend
   npm run dev
   ```
   ※ Windows では一括起動スクリプト `.\start-dev.ps1` も利用できます。

---

## ☁️ Google Cloud Run デプロイ

### モード A：本番永続化 3コンテナ構成（Cloud SQL + GCS + Secret Manager + MCP）
```powershell
# Windows PowerShell
.\deploy\cloudrun-deploy.ps1 -ProjectId "YOUR_GCP_PROJECT_ID"
```
```bash
# Linux / macOS / Cloud Shell
export GCP_PROJECT_ID="YOUR_GCP_PROJECT_ID"
bash ./deploy/cloudrun-deploy.sh
```
- `currere-backend` ➔ `currere-mcp` ➔ `currere-backend`（`MCP_PUBLIC_URL` 自動同期）➔ `currere-frontend` の順にデプロイします。詳細は [deploy/README.md](deploy/README.md) と [docs/03_technical_specification.md](docs/03_technical_specification.md) をご参照ください。

### モード B：検証・PoC 向け完全0円モード（SQLite内包・待機時課金ゼロ）
```powershell
.\deploy\cloudrun-demo-deploy.ps1 -ProjectId "YOUR_GCP_PROJECT_ID"
```
- `--min-instances 0` のため、アクセスがない時間帯は待機料金が一切発生しません。
