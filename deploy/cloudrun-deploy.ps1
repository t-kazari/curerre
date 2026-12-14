# ==============================================================================
# Currere (クレレ) GCP Cloud Run 3コンテナ構成 本番デプロイスクリプト (PowerShell)
# ==============================================================================
# 構成:
# 1. currere-backend  : FastAPI API ＆ Cloud SQL (PostgreSQL 16) ＆ GCS
# 2. currere-mcp      : 独立リモート FastMCP サーバ (Streamable HTTP / 下書き強制)
# 3. currere-frontend : Next.js Standalone ランタイムプロキシ
# ==============================================================================

param(
    [string]$ProjectId = $env:GCP_PROJECT_ID,
    [string]$Region = "asia-northeast1",
    [string]$CloudSqlInstance = "currere-db",
    [string]$GcsBucketName = ""
)

if (-not $ProjectId) {
    Write-Error "エラー: プロジェクトIDが指定されていません。例: .\cloudrun-deploy.ps1 -ProjectId your-project-id"
    exit 1
}

if ([string]::IsNullOrWhiteSpace($GcsBucketName)) {
    $GcsBucketName = "currere-uploads-$ProjectId"
}

$BackendService = "currere-backend"
$McpService = "currere-mcp"
$FrontendService = "currere-frontend"
$CloudSqlConnectionName = "${ProjectId}:${Region}:${CloudSqlInstance}"
$RootDir = (Get-Item $PSScriptRoot).Parent.FullName
$BackendDir = Join-Path $RootDir "backend"
$McpDir = Join-Path $RootDir "mcp_server"
$FrontendDir = Join-Path $RootDir "frontend"

Write-Host "=== Currere Cloud Run 3コンテナデプロイ開始 ===" -ForegroundColor Cyan
Write-Host "Project:    $ProjectId"
Write-Host "Region:     $Region"
Write-Host "Cloud SQL:  $CloudSqlConnectionName"
Write-Host "GCS Bucket: $GcsBucketName"

# 1. バックエンドのビルド & デプロイ
Write-Host "`n>> [1/3] バックエンド (FastAPI) をビルド & デプロイ中..." -ForegroundColor Yellow
gcloud run deploy $BackendService `
  --source $BackendDir `
  --project $ProjectId `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --cpu 1 `
  --memory 512Mi `
  --cpu-throttling `
  --add-cloudsql-instances $CloudSqlConnectionName `
  --set-env-vars "ENVIRONMENT=production,ALLOW_ALL_ORIGINS=true,GCS_BUCKET_NAME=$GcsBucketName" `
  --set-secrets "DATABASE_URL=currere-db-url:latest,CURRERE_SECRET_KEY=currere-jwt-secret:latest"

if ($LASTEXITCODE -ne 0) {
    Write-Error "バックエンドのデプロイに失敗しました"
    exit 1
}

$BackendUrl = (gcloud run services describe $BackendService --project $ProjectId --region $Region --format 'value(status.url)').Trim()
Write-Host "Backend URL: $BackendUrl" -ForegroundColor Green

# 2. リモート MCP サーバ（独立コンテナ）のビルド & デプロイ
Write-Host "`n>> [2/3] リモート FastMCP サーバ (currere-mcp) をビルド & デプロイ中..." -ForegroundColor Yellow
gcloud run deploy $McpService `
  --source $McpDir `
  --project $ProjectId `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --cpu 1 `
  --memory 512Mi `
  --cpu-throttling `
  --set-env-vars "CURRERE_BACKEND_URL=$BackendUrl"

if ($LASTEXITCODE -ne 0) {
    Write-Error "MCP サーバのデプロイに失敗しました"
    exit 1
}

$McpUrl = (gcloud run services describe $McpService --project $ProjectId --region $Region --format 'value(status.url)').Trim()
$McpEndpointUrl = "$McpUrl/mcp"
Write-Host "MCP Endpoint URL: $McpEndpointUrl" -ForegroundColor Green

# バックエンドの /settings/mcp ガイドが返す公開 MCP URL を同期
Write-Host ">> バックエンドの MCP_PUBLIC_URL 環境変数を同期中..." -ForegroundColor DarkGray
gcloud run services update $BackendService `
  --project $ProjectId `
  --region $Region `
  --update-env-vars "MCP_PUBLIC_URL=$McpEndpointUrl" | Out-Null

# 3. フロントエンドのビルド & デプロイ
Write-Host "`n>> [3/3] フロントエンド (Next.js Standalone) をビルド & デプロイ中..." -ForegroundColor Yellow
gcloud run deploy $FrontendService `
  --source $FrontendDir `
  --project $ProjectId `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --cpu 1 `
  --memory 512Mi `
  --cpu-throttling `
  --set-env-vars "NODE_ENV=production,BACKEND_URL=$BackendUrl,NEXT_PUBLIC_API_URL=$BackendUrl,NEXT_PUBLIC_API_BASE=$BackendUrl"

if ($LASTEXITCODE -ne 0) {
    Write-Error "フロントエンドのデプロイに失敗しました"
    exit 1
}

$FrontendUrl = (gcloud run services describe $FrontendService --project $ProjectId --region $Region --format 'value(status.url)').Trim()
Write-Host "`n=== デプロイ完了 ===" -ForegroundColor Cyan
Write-Host "Currere ポータル URL : $FrontendUrl" -ForegroundColor Green
Write-Host "バックエンド API URL : $BackendUrl" -ForegroundColor Gray
Write-Host "リモート MCP URL     : $McpEndpointUrl" -ForegroundColor Yellow
