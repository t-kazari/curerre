#!/usr/bin/env bash
# ==============================================================================
# Currere (クレレ) GCP Cloud Run 3コンテナ構成 本番デプロイスクリプト
# ==============================================================================
# 構成:
# 1. currere-backend  : FastAPI API ＆ Cloud SQL (PostgreSQL 16) ＆ GCS
# 2. currere-mcp      : 独立リモート FastMCP サーバ (Streamable HTTP / 下書き強制)
# 3. currere-frontend : Next.js Standalone ランタイムプロキシ
# ==============================================================================

set -euo pipefail

# ----------------- 設定項目 -----------------
PROJECT_ID="${GCP_PROJECT_ID:-your-gcp-project-id}"
REGION="${GCP_REGION:-asia-northeast1}"       # 東京リージョン
CLOUD_SQL_INSTANCE="${CLOUD_SQL_INSTANCE:-currere-db}"
GCS_BUCKET_NAME="${GCS_BUCKET_NAME:-currere-uploads-${PROJECT_ID}}"
BACKEND_SERVICE="currere-backend"
MCP_SERVICE="currere-mcp"
FRONTEND_SERVICE="currere-frontend"
CLOUD_SQL_CONNECTION="${PROJECT_ID}:${REGION}:${CLOUD_SQL_INSTANCE}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"

echo "=== Currere Cloud Run 3コンテナデプロイ開始 ==="
echo "Project:    ${PROJECT_ID}"
echo "Region:     ${REGION}"
echo "Cloud SQL:  ${CLOUD_SQL_CONNECTION}"
echo "GCS Bucket: ${GCS_BUCKET_NAME}"

# 1. バックエンドのビルド & Cloud Run デプロイ
echo ">> [1/3] バックエンド (FastAPI) をビルド & デプロイ中..."
gcloud run deploy "${BACKEND_SERVICE}" \
  --source "${ROOT_DIR}/backend" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 2 \
  --cpu 1 \
  --memory 512Mi \
  --cpu-throttling \
  --add-cloudsql-instances "${CLOUD_SQL_CONNECTION}" \
  --set-env-vars "ENVIRONMENT=production,ALLOW_ALL_ORIGINS=true,GCS_BUCKET_NAME=${GCS_BUCKET_NAME}" \
  --set-secrets "DATABASE_URL=currere-db-url:latest,CURRERE_SECRET_KEY=currere-jwt-secret:latest"

BACKEND_URL=$(gcloud run services describe "${BACKEND_SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format 'value(status.url)')
echo "Backend URL: ${BACKEND_URL}"

# 2. リモート MCP サーバ（独立コンテナ）のビルド & デプロイ
echo ">> [2/3] リモート FastMCP サーバ (currere-mcp) をビルド & デプロイ中..."
gcloud run deploy "${MCP_SERVICE}" \
  --source "${ROOT_DIR}/mcp_server" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 2 \
  --cpu 1 \
  --memory 512Mi \
  --cpu-throttling \
  --set-env-vars "CURRERE_BACKEND_URL=${BACKEND_URL}"

MCP_URL=$(gcloud run services describe "${MCP_SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format 'value(status.url)')
MCP_ENDPOINT_URL="${MCP_URL}/mcp"
echo "MCP Endpoint URL: ${MCP_ENDPOINT_URL}"

gcloud run services update "${BACKEND_SERVICE}" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --update-env-vars "MCP_PUBLIC_URL=${MCP_ENDPOINT_URL}" >/dev/null

# 3. フロントエンドのビルド & Cloud Run デプロイ
echo ">> [3/3] フロントエンド (Next.js Standalone) をビルド & デプロイ中..."
gcloud run deploy "${FRONTEND_SERVICE}" \
  --source "${ROOT_DIR}/frontend" \
  --project "${PROJECT_ID}" \
  --region "${REGION}" \
  --platform managed \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 2 \
  --cpu 1 \
  --memory 512Mi \
  --cpu-throttling \
  --set-env-vars "NODE_ENV=production,BACKEND_URL=${BACKEND_URL},NEXT_PUBLIC_API_URL=${BACKEND_URL},NEXT_PUBLIC_API_BASE=${BACKEND_URL}"

FRONTEND_URL=$(gcloud run services describe "${FRONTEND_SERVICE}" --project "${PROJECT_ID}" --region "${REGION}" --format 'value(status.url)')
echo "=== デプロイ完了 ==="
echo "Currere ポータル URL : ${FRONTEND_URL}"
echo "バックエンド API URL : ${BACKEND_URL}"
echo "リモート MCP URL     : ${MCP_ENDPOINT_URL}"
