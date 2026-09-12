#!/usr/bin/env bash
# ==============================================================================
# Currere（クレレ）上司向けデモ用 Cloud Run デプロイスクリプト (Cloud SQL不要・完全0円)
# ==============================================================================

set -euo pipefail

PROJECT_ID="${1:-${GCP_PROJECT_ID:-}}"
REGION="${2:-${GCP_REGION:-asia-northeast1}}"

if [ -z "$PROJECT_ID" ]; then
    echo "使用方法: bash cloudrun-demo-deploy.sh <PROJECT_ID> [REGION]"
    echo "または環境変数 GCP_PROJECT_ID を設定してください。"
    exit 1
fi

echo "============================================================"
echo "  Currere 上司デモ用 Cloud Run デプロイ (完全0円運用)"
echo "============================================================"
echo "プロジェクトID : $PROJECT_ID"
echo "リージョン     : $REGION"
echo "データベース   : SQLite同梱 (Cloud SQL不使用・待機時0円)"
echo "------------------------------------------------------------"

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# 1. プロジェクト設定
echo "[1/5] GCPプロジェクトを設定中..."
gcloud config set project "$PROJECT_ID" --quiet

# 2. API有効化
echo "[2/5] Cloud Run & Cloud Build API を有効化中..."
gcloud services enable run.googleapis.com cloudbuild.googleapis.com --quiet

# 3. DBコピー
echo "[3/5] 最新のデモデータ (skill_platform.db) をバックエンドへ同期中..."
if [ -f "$ROOT_DIR/skill_platform.db" ]; then
    cp "$ROOT_DIR/skill_platform.db" "$ROOT_DIR/backend/skill_platform.db"
fi

SECRET_KEY="${SECRET_KEY:-$(openssl rand -hex 16 2>/dev/null || date +%s%N | md5sum | head -c 32)}"

# 4. バックエンドデプロイ
echo "[4/5] バックエンド (FastAPI) を Cloud Run へデプロイ中..."
gcloud run deploy currere-backend \
    --source "$ROOT_DIR/backend" \
    --region "$REGION" \
    --allow-unauthenticated \
    --min-instances 0 \
    --max-instances 1 \
    --memory 512Mi \
    --cpu 1 \
    --cpu-throttling \
    --set-env-vars "DATABASE_URL=sqlite:////tmp/skill_platform.db,ENVIRONMENT=production,ALLOW_ALL_ORIGINS=true,CURRERE_SECRET_KEY=$SECRET_KEY" \
    --quiet

BACKEND_URL=$(gcloud run services describe currere-backend --region "$REGION" --format 'value(status.url)')
echo "  -> バックエンドデプロイ完了: $BACKEND_URL"

# 5. フロントエンドデプロイ
echo "[5/5] フロントエンド (Next.js) を Cloud Run へデプロイ中..."
gcloud run deploy currere-frontend \
    --source "$ROOT_DIR/frontend" \
    --region "$REGION" \
    --allow-unauthenticated \
    --min-instances 0 \
    --max-instances 1 \
    --memory 512Mi \
    --cpu 1 \
    --cpu-throttling \
    --set-env-vars "BACKEND_URL=$BACKEND_URL,NEXT_PUBLIC_API_URL=$BACKEND_URL,NEXT_PUBLIC_API_BASE=$BACKEND_URL" \
    --quiet

FRONTEND_URL=$(gcloud run services describe currere-frontend --region "$REGION" --format 'value(status.url)')

echo "============================================================"
echo "  祝・デプロイ完了！ 上司デモ用アクセスURL"
echo "============================================================"
echo "  アプリ公開URL (フロントエンド): $FRONTEND_URL"
echo "  API URL (バックエンド):         $BACKEND_URL"
echo ""
echo "【コスト情報】"
echo "- min-instances: 0 のため待機時完全0円です。"
echo "- Cloud SQL は使用していません。"
echo "============================================================"
