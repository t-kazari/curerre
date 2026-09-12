---
name: currere-cloudrun-demo
metadata:
  category: Deployment
description: >-
  Cloud SQLを使わずにSQLite内包でCloud RunへCurrere（クレレ）をデプロイするスキル。
  上司へのデモ・社内検証向けに、完全0円運用（アイドル時料金ゼロ）でNext.jsとFastAPIを安全・迅速にCloud Runへデプロイする手順と自動スクリプトを提供する。
---

# Currere Cloud Run デモ用デプロイスキル (Cloud SQL不要・完全0円)

本スキルは、**「Cloud SQL を一切使わず、Cloud Run だけで完結させ、極力予算を抑えて上司へのデモを行う」** ための実戦デプロイスキルです。

---

## 1. アーキテクチャの概要

- **データベース**: Cloud SQL 等の有料外部DBは使わず、既存のシードデータやコース教材、ナレッジ記事が入った **SQLite (`skill_platform.db`) をバックエンドコンテナ内に同梱**します。
- **コスト設計（待機時完全 0 円）**:
  - `--min-instances 0`: アクセスがない時間帯（夜間・休日・デモ前）はコンテナが自動停止し、**待機料金は完全0円**。
  - `--max-instances 1`: 単一インスタンス制限により、複数コンテナ間でのSQLite競合を防ぎ、誤った大量リクエストによる想定外課金も物理的にシャットアウト。
  - `--cpu-throttling`: リクエスト処理中のみCPU料金が発生（Cloud Run は毎月200万リクエストまで無料枠があるため、実質0円）。
- **構成**:
  1. `currere-backend` (FastAPI + SQLite内包, 512MiB / 1vCPU)
  2. `currere-frontend` (Next.js Standalone, 512MiB / 1vCPU)

---

## 2. 前提条件と準備

1. **Google Cloud CLI (`gcloud`) のインストールとログイン**:
   ```bash
   gcloud auth login
   ```

2. **対象プロジェクトの設定**:
   ```bash
   gcloud config set project YOUR_PROJECT_ID
   ```

3. **必要な GCP API の有効化（初回のみ）**:
   ```bash
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com --quiet
   ```

---

## 3. デプロイ手順

### ステップ 1: SQLite データベースの同梱準備
ルートにある最新の `skill_platform.db` を `backend/` にコピーします。
```powershell
Copy-Item "skill_platform.db" -Destination "backend\skill_platform.db" -Force
```

### ステップ 2: バックエンド (FastAPI) のデプロイ
Google Cloud Build を利用して直接ソースからビルド＆デプロイします。
```bash
gcloud run deploy currere-backend \
  --source ./backend \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 1 \
  --memory 512Mi \
  --cpu 1 \
  --cpu-throttling \
  --set-env-vars "DATABASE_URL=sqlite:///./skill_platform.db,ENVIRONMENT=production,ALLOW_ALL_ORIGINS=true" \
  --quiet
```

デプロイ完了後、バックエンドの公開URLを取得します：
```bash
BACKEND_URL=$(gcloud run services describe currere-backend --region asia-northeast1 --format 'value(status.url)')
echo "Backend URL: $BACKEND_URL"
```

### ステップ 3: フロントエンド (Next.js) のデプロイ
取得した `BACKEND_URL` をビルド引数に渡してデプロイします。
```bash
gcloud run deploy currere-frontend \
  --source ./frontend \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --min-instances 0 \
  --max-instances 1 \
  --memory 512Mi \
  --cpu 1 \
  --cpu-throttling \
  --set-build-env-vars "NEXT_PUBLIC_API_URL=$BACKEND_URL" \
  --quiet
```

デプロイ完了後、フロントエンドの公開URLを取得します：
```bash
FRONTEND_URL=$(gcloud run services describe currere-frontend --region asia-northeast1 --format 'value(status.url)')
echo "Frontend URL: $FRONTEND_URL"
```

---

## 4. ワンクリック自動化スクリプト (PowerShell)

上記の全手順を1コマンドで安全に一括実行できるスクリプトが `deploy/cloudrun-demo-deploy.ps1` に用意されています。

```powershell
cd deploy
.\cloudrun-demo-deploy.ps1 -ProjectId "YOUR_PROJECT_ID"
```

---

## 5. 上司デモ時のチェックポイント

1. **アクセスとログイン**:
   - 発行された `FRONTEND_URL` をブラウザで開く。
   - デモユーザーでワンクリックまたはログイン（例: `demo@currere.jp` / `password123`）。
2. **主要機能の確認**:
   - **ダッシュボード**: スキルレーダーチャート、上司・部下の関係性、バッジ一覧。
   - **コース学習 (LMS)**: 単元一覧、テキスト・動画・スライド教材、クイズ解答と合否判定、認定バッジ獲得モーダル。
   - **コース管理 (CMS)**: ドラッグ＆ドロップによる教材作成、クイズ編集、公開/下書き切り替え。
   - **ナレッジ・コードストレージ**: 人気タグクラウド、ランキングTOP 5、自動TOC目次、コードスニペットコピー。
   - **イベント勉強会**: カレンダー表示、参加登録、開催完了＆スキル加点確定の祝賀モーダル。
   - **ダークモード切り替え**: 右上のテーマ切り替えで、洗練されたダークモードとライトモードの比較を実演。

---

## 6. デモ終了後のお片付け（任意）

`--min-instances 0` のため、アクセスがなければ**放置しても課金はゼロ**ですが、万全を期してサービスを完全に削除したい場合は以下を実行します：

```bash
gcloud run services delete currere-frontend --region asia-northeast1 --quiet
gcloud run services delete currere-backend --region asia-northeast1 --quiet
```
