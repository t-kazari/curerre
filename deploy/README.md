# Currere（クレレ）本番デプロイ ＆ コスト・セキュリティ運用ガイド

本ガイドは、Currere を **「機密情報を一切漏洩させず」「無駄なコストを極限まで削減して」** Google Cloud（Cloud Run + Cloud SQL PostgreSQL + Cloud Storage）へデプロイ・運用するための公式ガイドです。

---

## 1. 永続化アーキテクチャとコスト最適化

| コンポーネント | 採用構成 | コスト目安・特徴 |
|---|---|---|
| **フロントエンド / バックエンド** | Cloud Run (`512MiB / 1vCPU`, `--min-instances 0`, `--max-instances 2`, `--cpu-throttling`) | アクセスがない時間帯はコンテナ自動停止により**待機課金ゼロ**。 |
| **リモート FastMCP サーバ** (`currere-mcp`) | Cloud Run 独立コンテナ (`512MiB / 1vCPU`, `--min-instances 0`, `--max-instances 2`, `stateless_http=True`) | Antigravity / Claude Code 等から PAT (`currere_pat_...`) 認証で `/mcp` に接続。DB直結せず `CURRERE_BACKEND_URL` 経由で下書き作成・ナレッジ検索のみ実行（**公開・削除不可・待機課金ゼロ**）。 |
| **データベース** | **Cloud SQL for PostgreSQL 16 (Enterprise / `db-f1-micro` / シングルゾーン / SSD 10GB・上限20GB自動拡張)** | 東京リージョン (`asia-northeast1`) で常時稼働時の最安構成（**月額 約1,500〜2,200円前後**）。Cloud Run とは **Unix ソケット（`--add-cloudsql-instances`）** で接続するため、高額な VPC コネクタは不要。 |
| **アップロード画像 (`/uploads`)** | **Cloud Storage (GCS) 非公開バケット** (`--uniform-bucket-level-access`, `--public-access-prevention`) | バケットは完全非公開のまま、Cloud Run のサービスアカウントが読み書きし、バックエンド (`GET /uploads/{filename}`) 経由で配信。数GB未満なら月額数円〜ほぼ0円。 |
| **機密情報管理** | **GCP Secret Manager** (`currere-db-url`, `currere-jwt-secret`) | パスワードや秘密鍵をソースコードや環境変数定義に直書きせず実行時マウント。 |

> [!TIP]
> さらにコストを抑えたい場合（平日日中のみ利用など）は、Cloud Scheduler から Cloud SQL Admin API を呼び出して夜間・休日にインスタンスを停止・起動させることで、インスタンス料金を約半分〜1/3程度まで圧縮できます（その場合、停止中のアクセスはエラーになります）。

---

## 2. 初回セットアップ手順

### (1) 必要な API の有効化
```bash
gcloud services enable \
  sqladmin.googleapis.com \
  secretmanager.googleapis.com \
  storage.googleapis.com \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  --project="${GCP_PROJECT_ID}"
```

### (2) Cloud SQL (PostgreSQL 16 / `db-f1-micro`) 作成
```bash
gcloud sql instances create currere-db \
  --project="${GCP_PROJECT_ID}" \
  --database-version=POSTGRES_16 \
  --edition=ENTERPRISE \
  --tier=db-f1-micro \
  --region=asia-northeast1 \
  --availability-type=zonal \
  --storage-type=SSD \
  --storage-size=10GB \
  --storage-auto-increase \
  --storage-auto-increase-limit=20 \
  --backup-start-time=18:00

gcloud sql databases create currere_db --instance=currere-db --project="${GCP_PROJECT_ID}"
gcloud sql users create currere_user --instance=currere-db --password="<STRONG_PASSWORD>" --project="${GCP_PROJECT_ID}"
```

### (3) Cloud Storage 非公開バケット作成 ＆ 画像移行
```bash
gcloud storage buckets create "gs://currere-uploads-${GCP_PROJECT_ID}" \
  --project="${GCP_PROJECT_ID}" \
  --location=asia-northeast1 \
  --default-storage-class=STANDARD \
  --uniform-bucket-level-access \
  --public-access-prevention

# ローカルの既存アップロード画像を移行する場合
gcloud storage cp backend/uploads/*.png backend/uploads/*.jpg "gs://currere-uploads-${GCP_PROJECT_ID}/uploads/"
```

### (4) Secret Manager 登録 ＆ IAM 権限付与
Unix ソケット接続用の `DATABASE_URL`（末尾改行なし）および JWT 秘密鍵を Secret Manager に登録します。

```bash
# データベース接続文字列（Unix ソケット接続形式）
printf 'postgresql+psycopg2://currere_user:%s@/currere_db?host=/cloudsql/%s:asia-northeast1:currere-db' \
  "<STRONG_PASSWORD>" "${GCP_PROJECT_ID}" | \
  gcloud secrets create currere-db-url --data-file=- --project="${GCP_PROJECT_ID}"

# JWT 署名鍵
openssl rand -hex 32 | tr -d '\n' | \
  gcloud secrets create currere-jwt-secret --data-file=- --project="${GCP_PROJECT_ID}"

# Cloud Run サービスアカウントへ権限付与
PROJECT_NUMBER=$(gcloud projects describe "${GCP_PROJECT_ID}" --format='value(projectNumber)')
SA="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com"

gcloud projects add-iam-policy-binding "${GCP_PROJECT_ID}" \
  --member="${SA}" --role="roles/cloudsql.client"

gcloud secrets add-iam-policy-binding currere-db-url \
  --member="${SA}" --role="roles/secretmanager.secretAccessor" --project="${GCP_PROJECT_ID}"
gcloud secrets add-iam-policy-binding currere-jwt-secret \
  --member="${SA}" --role="roles/secretmanager.secretAccessor" --project="${GCP_PROJECT_ID}"

gcloud storage buckets add-iam-policy-binding "gs://currere-uploads-${GCP_PROJECT_ID}" \
  --member="${SA}" --role="roles/storage.objectAdmin"
```

---

## 3. SQLite から Cloud SQL (PostgreSQL) への既存データ移行

ローカルの `skill_platform.db` を移行する場合は、作業中のみ自分のグローバルIPを許可し、移行完了後すぐに遮断します。

```bash
# 1. 作業用グローバルIPを一時許可
MY_IP=$(curl -s https://api.ipify.org)
gcloud sql instances patch currere-db --authorized-networks="${MY_IP}/32" --project="${GCP_PROJECT_ID}"

# 2. Cloud SQL パブリックIPを取得してデータ移行
SQL_IP=$(gcloud sql instances describe currere-db --project="${GCP_PROJECT_ID}" --format="value(ipAddresses[0].ipAddress)")
cd backend
python migrate_sqlite_to_pg.py --sqlite sqlite:///../skill_platform.db --dry-run
python migrate_sqlite_to_pg.py --sqlite sqlite:///../skill_platform.db --pg "postgresql+psycopg2://currere_user:<STRONG_PASSWORD>@${SQL_IP}:5432/currere_db?sslmode=require"

# 3. 移行完了後、ただちに外部ネットワーク許可を削除（セキュリティ確保）
gcloud sql instances patch currere-db --clear-authorized-networks --project="${GCP_PROJECT_ID}"
```

---

## 4. デプロイ手順（ワンクリック実行）

### 手順 A: bash / Cloud Shell を使用する場合
```bash
export GCP_PROJECT_ID="your-project-id"
export GCP_REGION="asia-northeast1"
cd deploy
bash cloudrun-deploy.sh
```

### 手順 B: Windows (PowerShell) を使用する場合
```powershell
cd deploy
.\cloudrun-deploy.ps1 -ProjectId "your-project-id"
```
