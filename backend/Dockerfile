FROM python:3.12-slim

WORKDIR /app

# PDF日本語出力用フォント（軽量なIPAゴシック）をインストール
RUN apt-get update && \
    apt-get install -y --no-install-recommends fonts-ipafont-gothic && \
    rm -rf /var/lib/apt/lists/*

# セキュリティ: 非rootユーザー・グループ作成
RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 --ingroup appgroup appuser

# 依存関係のインストール（キャッシュを作らずイメージサイズを最小化）
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ソースコードをコピーして権限設定
COPY --chown=appuser:appgroup . .

# アップロードディレクトリを事前作成＆/app全体をappuser書き込み可能に設定 (SQLiteジャーナル作成用)
RUN mkdir -p /app/uploads && chown -R appuser:appgroup /app && chmod -R 775 /app

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
USER appuser

ENV PORT=8000
EXPOSE 8000

# Cloud Run の $PORT 環境変数を尊重して uvicorn 起動
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --workers 1"]
