# Currere（クレレ）本番デプロイ ＆ コスト・セキュリティ運用ガイド

本ガイドは、Currere を **「機密情報を一切漏洩させず」「無駄なコストを極限まで削減して」** Google Cloud（Cloud Run + Cloud SQL / PostgreSQL）へデプロイ・運用するための公式ガイドです。

---

## 1. コスト最適化の原則（アイドル時ゼロ円運用）

Cloud Run は正しく設定すれば **「使っていない時間帯（夜間・休日）の課金は完全ゼロ円」** に抑えることができます。

### (1) 適用しているコスト削減設定
| 設定項目 | 指定値 | 削減効果と理由 |
|---|---|---|
| **最小インスタンス数** | `--min-instances 0` | リクエストがない間はコンテナが自動停止し、**待機料金が完全 0 円**になります。 |
| **最大インスタンス数** | `--max-instances 2` | 誤ったループ処理や急なアクセスによる**想定外の高額請求を物理的に防止**します。 |
| **CPU割り当て方式** | `--cpu-throttling` | リクエストを処理している瞬間だけCPU料金が発生します（常時割り当てに比べ約90%安価）。 |
| **メモリ/CPU割り当て** | `512MiB / 1vCPU` | FastAPIとNext.js Standaloneに最適化された最小サイズ。無駄なメモリ料金をカット。 |
| **コンテナサイズ** | `Next.js standalone` | イメージサイズを 1GB超から 約120MB に圧縮。Cloud Run起動時間・ストレージ料金を削減。 |

### (2) データベース（PostgreSQL）の低コスト選定
1. **Cloud SQL (PostgreSQL) の場合**:
   - マシンタイプ: `db-f1-micro`（共有vCPU、0.6GBメモリ）または `db-g1-small`（1.7GBメモリ）。
   - ストレージ: 初期 10GB（自動拡張の上限を 20GB に設定）。
   - 夜間停止: 社内検証用であれば Cloud Scheduler で夜間にインスタンスを停止することで月額コストをさらに半減可能。
2. **外部マネージドDB（Supabase / Neon）の無料枠・格安枠を利用する場合**:
   - `DATABASE_URL` に接続文字列を指定するだけでそのまま接続可能（追加の固定月額コストなし）。

---

## 2. セキュリティ ＆ 機密情報の保護（ベタ書きの根絶）

### (1) 機密情報は GCP Secret Manager に登録する
パスワードや鍵情報をソースコード、Dockerfile、コミットログに一切含めず、GCP Secret Manager で一元管理します。

```bash
# 1. Secret Manager API の有効化
gcloud services enable secretmanager.googleapis.com

# 2. データベース接続文字列のシークレット作成
echo -n "postgresql://username:password@10.x.x.x:5432/currere_db" | \
  gcloud secrets create currere-db-url --data-file=-

# 3. JWT署名鍵のシークレット作成 (32バイトのランダム文字列)
openssl rand -hex 32 | tr -d '\n' | \
  gcloud secrets create currere-jwt-secret --data-file=-

# 4. Cloud Run のサービスアカウントにシークレット参照権限を付与
PROJECT_NUMBER=$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')
gcloud secrets add-iam-policy-binding currere-db-url \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
gcloud secrets add-iam-policy-binding currere-jwt-secret \
  --member="serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### (2) デプロイ時に Secret をコンテナ環境変数へ自動マウント
Cloud Run デプロイコマンドで `--set-secrets` を指定することで、コンテナ実行時にのみ安全に値が注入されます：
```bash
--set-secrets "DATABASE_URL=currere-db-url:latest,CURRERE_SECRET_KEY=currere-jwt-secret:latest"
```

---

## 3. デプロイ手順（ワンクリック実行）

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

---

## 4. SQLite から PostgreSQL への既存データ引き継ぎ

本番の PostgreSQL が準備できたら、ローカルの SQLite データを一発転送します：

```bash
cd backend
# 1. 移行レコード数を確認 (Dry Run)
python migrate_sqlite_to_pg.py --dry-run

# 2. 本番 PostgreSQL へデータ転送
python migrate_sqlite_to_pg.py --pg "postgresql://username:password@hostname:5432/currere_db"
```
