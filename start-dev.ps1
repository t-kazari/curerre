# Currere（クレレ）ローカル開発環境 起動スクリプト (PowerShell)
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   Currere (クレレ) 開発サーバー起動中   " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

# 1. バックエンドを別ウィンドウで起動
Write-Host "[1/2] FastAPIバックエンド (http://localhost:8000) を起動中..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd backend; .\venv\Scripts\Activate.ps1; uvicorn app.main:app --reload --port 8000"

# 2. フロントエンドを起動
Write-Host "[2/2] Next.jsフロントエンド (http://localhost:3000) を起動中..." -ForegroundColor Green
cd frontend
npm run dev
