<#
.SYNOPSIS
    Currere（クレレ）上司向けデモ用 Cloud Run ワンクリックデプロイスクリプト (Cloud SQL不要・完全0円)

.DESCRIPTION
    Cloud SQL を一切使わず、SQLite (skill_platform.db) をコンテナ内に同梱して Cloud Run へデプロイします。
    アクセスがない時間帯はコンテナが自動停止 (--min-instances 0) するため、待機料金は完全0円です。

.PARAMETER ProjectId
    デプロイ先の Google Cloud プロジェクトID

.PARAMETER Region
    デプロイ先リージョン (デフォルト: asia-northeast1 / 東京)

.EXAMPLE
    .\cloudrun-demo-deploy.ps1 -ProjectId "your-gcp-project-id"
#>

[CmdletBinding()]
param (
    [Parameter(Mandatory = $true, HelpMessage = "Google Cloud プロジェクトIDを入力してください")]
    [string]$ProjectId,

    [Parameter(Mandatory = $false)]
    [string]$Region = "asia-northeast1",

    [Parameter(Mandatory = $false)]
    [string]$SecretKey = ""
)

if ([string]::IsNullOrWhiteSpace($SecretKey)) {
    $SecretKey = "currere_" + [System.Guid]::NewGuid().ToString("N")
}

$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Currere 上司デモ用 Cloud Run デプロイ (完全0円運用)" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "プロジェクトID : $ProjectId" -ForegroundColor Yellow
Write-Host "リージョン     : $Region" -ForegroundColor Yellow
Write-Host "データベース   : SQLite同梱 (Cloud SQL不使用・待機時0円)" -ForegroundColor Yellow
Write-Host "------------------------------------------------------------"

# 1. gcloud コマンド確認 (未PATH時は自動補完)
$gcloudDefaultBin = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin"
if (Test-Path "$gcloudDefaultBin\gcloud.cmd") {
    if ($env:PATH -notlike "*$gcloudDefaultBin*") {
        $env:PATH = "$gcloudDefaultBin;$env:PATH"
    }
}

if (-not (Get-Command gcloud -ErrorAction SilentlyContinue)) {
    Write-Error "Google Cloud SDK (gcloud) が見つかりません。インストールしてPATHを通してください。"
    exit 1
}

# 2. プロジェクト設定
Write-Host "[1/6] GCPプロジェクトを設定中..." -ForegroundColor Green
gcloud config set project $ProjectId --quiet

# 3. 必要な API の有効化
Write-Host "[2/6] Cloud Run & Cloud Build API を有効化中..." -ForegroundColor Green
gcloud services enable run.googleapis.com cloudbuild.googleapis.com --quiet

# 4. SQLite DB の同梱コピー
Write-Host "[3/6] 最新のデモデータ (skill_platform.db) をバックエンドへ同期中..." -ForegroundColor Green
$rootDir = (Get-Item $PSScriptRoot).Parent.FullName
$dbSource = Join-Path $rootDir "skill_platform.db"
$dbDest = Join-Path $rootDir "backend\skill_platform.db"

if (Test-Path $dbSource) {
    Copy-Item -Path $dbSource -Destination $dbDest -Force
    Write-Host "  -> skill_platform.db を backend/ にコピーしました。" -ForegroundColor Gray
} else {
    Write-Warning "ルートに skill_platform.db が見つかりませんでした。既存の backend/ 配下のDBを使用します。"
}

# 5. バックエンド (FastAPI) のデプロイ
Write-Host "[4/6] バックエンド (FastAPI) を Cloud Run へデプロイ中 (2〜3分)..." -ForegroundColor Green
$backendDir = Join-Path $rootDir "backend"

gcloud run deploy currere-backend `
    --source $backendDir `
    --region $Region `
    --allow-unauthenticated `
    --min-instances 0 `
    --max-instances 1 `
    --memory 512Mi `
    --cpu 1 `
    --cpu-throttling `
    --set-env-vars "DATABASE_URL=sqlite:////tmp/skill_platform.db,ENVIRONMENT=production,ALLOW_ALL_ORIGINS=true,CURRERE_SECRET_KEY=$SecretKey" `
    --quiet

$backendUrl = (gcloud run services describe currere-backend --region $Region --format "value(status.url)").Trim()
Write-Host "  -> バックエンドデプロイ完了: $backendUrl" -ForegroundColor Cyan

# 6. フロントエンド (Next.js) のデプロイ
Write-Host "[5/6] フロントエンド (Next.js) を Cloud Run へデプロイ中 (3〜4分)..." -ForegroundColor Green
$frontendDir = Join-Path $rootDir "frontend"

gcloud run deploy currere-frontend `
    --source $frontendDir `
    --region $Region `
    --allow-unauthenticated `
    --min-instances 0 `
    --max-instances 1 `
    --memory 512Mi `
    --cpu 1 `
    --cpu-throttling `
    --set-env-vars "BACKEND_URL=$backendUrl,NEXT_PUBLIC_API_URL=$backendUrl,NEXT_PUBLIC_API_BASE=$backendUrl" `
    --quiet

$frontendUrl = (gcloud run services describe currere-frontend --region $Region --format "value(status.url)").Trim()

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  祝・デプロイ完了！ 上司デモ用アクセスURL" -ForegroundColor Green
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "  アプリ公開URL (フロントエンド): " -NoNewline
Write-Host "$frontendUrl" -ForegroundColor Yellow -Bold
Write-Host "  API URL (バックエンド):         $backendUrl" -ForegroundColor Gray
Write-Host ""
Write-Host "【重要: コスト情報】" -ForegroundColor Yellow
Write-Host "- min-instances: 0 に設定されているため、アクセスがない間は完全0円です。"
Write-Host "- Cloud SQL は使用しておらず、外部課金も一切発生しません。"
Write-Host ""
Write-Host "【上司デモの手順】" -ForegroundColor Cyan
Write-Host "1. 上記の アプリ公開URL をブラウザで開く"
Write-Host "2. ログイン画面からデモアカウントでログインする"
Write-Host "3. コース学習(LMS)、クイズ、ナレッジ記事、勉強会イベントなどの全機能を実演する"
Write-Host "------------------------------------------------------------"
