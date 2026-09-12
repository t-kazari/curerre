# ==============================================================================
# Currere (クレレ) GCP Cloud Run 最小コスト ＆ 機密保護デプロイスクリプト (PowerShell)
# ==============================================================================
# 運用方針:
# 1. 機密情報はベタ書きせず、GCP Secret Manager から注入 (--set-secrets)
# 2. アイドル時は min-instances=0 により完全ゼロ円課金 (Zero Idle Cost)
# 3. リクエスト処理時のみ CPU を割り当て (--cpu-throttling)
# ==============================================================================

param(
    [string]$ProjectId = $env:GCP_PROJECT_ID,
    [string]$Region = "asia-northeast1"
)

if (-not $ProjectId) {
    Write-Error "エラー: プロジェクトIDが指定されていません。例: .\cloudrun-deploy.ps1 -ProjectId your-project-id"
    exit 1
}

$BackendService = "currere-backend"
$FrontendService = "currere-frontend"

Write-Host "=== Currere Cloud Run デプロイ開始 ===" -ForegroundColor Cyan
Write-Host "Project: $ProjectId"
Write-Host "Region:  $Region"

# 1. バックエンドのビルド & デプロイ
Write-Host "`n>> [1/2] バックエンド (FastAPI) をビルド & デプロイ中..." -ForegroundColor Yellow
gcloud run deploy $BackendService `
  --source ../backend `
  --project $ProjectId `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --cpu 1 `
  --memory 512Mi `
  --cpu-throttling `
  --set-env-vars "ENVIRONMENT=production" `
  --set-secrets "DATABASE_URL=currere-db-url:latest,CURRERE_SECRET_KEY=currere-jwt-secret:latest"

if ($LASTEXITCODE -ne 0) {
    Write-Error "バックエンドのデプロイに失敗しました"
    exit 1
}

$BackendUrl = (gcloud run services describe $BackendService --project $ProjectId --region $Region --format 'value(status.url)').Trim()
Write-Host "Backend URL: $BackendUrl" -ForegroundColor Green

# 2. フロントエンドのビルド & デプロイ
Write-Host "`n>> [2/2] フロントエンド (Next.js Standalone) をビルド & デプロイ中..." -ForegroundColor Yellow
gcloud run deploy $FrontendService `
  --source ../frontend `
  --project $ProjectId `
  --region $Region `
  --platform managed `
  --allow-unauthenticated `
  --min-instances 0 `
  --max-instances 2 `
  --cpu 1 `
  --memory 512Mi `
  --cpu-throttling `
  --set-env-vars "NODE_ENV=production,NEXT_PUBLIC_API_URL=$BackendUrl"

if ($LASTEXITCODE -ne 0) {
    Write-Error "フロントエンドのデプロイに失敗しました"
    exit 1
}

$FrontendUrl = (gcloud run services describe $FrontendService --project $ProjectId --region $Region --format 'value(status.url)').Trim()
Write-Host "`n=== デプロイ完了 ===" -ForegroundColor Cyan
Write-Host "Currere ポータル URL: $FrontendUrl" -ForegroundColor Green
