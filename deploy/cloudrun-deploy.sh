#!/usr/bin/env bash
# ==============================================================================
# Currere (クレレ) GCP Cloud Run 最小コスト ＆ 機密保護デプロイスクリプト
# ==============================================================================
# 運用方針:
# 1. 機密情報はベタ書きせず、GCP Secret Manager から注入 (--set-secrets)
# 2. アイドル時は min-instances=0 により完全ゼロ円課金 (Zero Idle Cost)
# 3. リクエスト処理時のみ CPU を割り当て (--cpu-throttling)
# ==============================================================================

set -euo pipefail

# ----------------- 設定項目 -----------------
PROJECT_ID="${GCP_PROJECT_ID:-your-gcp-project-id}"
REGION="${GCP_REGION:-asia-northeast1}"       # 東京リージョン
BACKEND_SERVICE="currere-backend"
FRONTEND_SERVICE="currere-frontend"

echo "=== Currere Cloud Run デプロイ開始 ==="
echo "Project: ${PROJECT_ID}"
echo "Region:  ${REGION}"

# 1. バックエンドのビルド & Cloud Run デプロイ (最小コスト構成: 512MiB, 1vCPU, min-0, max-2)
echo ">> [1/2] バックエンド (FastAPI) をビルド & デプロイ中..."
gcloud run deploy "${BACKEND_SERVICE}" \
  --source ./backend \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 2 \
  --cpu 1 \
  --memory 512Mi \
  --cpu-throttling \
  --set-env-vars "ENVIRONMENT=production" \
  --set-secrets "DATABASE_URL=currere-db-url:latest,CURRERE_SECRET_KEY=currere-jwt-secret:latest"

# バックエンドの公開URLを取得
BACKEND_URL=$(gcloud run services describe "${BACKEND_SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format 'value(status.url)')
echo "Backend URL: ${BACKEND_URL}"

# 2. フロントエンドのビルド & Cloud Run デプロイ (Next.js Standalone, 512MiB〜1GiB, min-0, max-2)
echo ">> [2/2] フロントエンド (Next.js) をビルド & デプロイ中..."
gcloud run deploy "${FRONTEND_SERVICE}" \
  --source ./frontend \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 2 \
  --cpu 1 \
  --memory 512Mi \
  --cpu-throttling \
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_API_URL=${BACKEND_URL}"

FRONTEND_URL=$(gcloud run services describe "${FRONTEND_SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format 'value(status.url)')
echo "=== デプロイ完了 ==="
echo "Currere ポータル URL: ${FRONTEND_URL}"
