FROM python:3.12-slim

WORKDIR /app

# セキュリティ: 非rootユーザー・グループ作成
RUN addgroup --system --gid 1001 mcpgroup && \
    adduser --system --uid 1001 --ingroup mcpgroup mcpuser

# 依存関係のインストール
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# ソースコードをコピーして権限設定
COPY --chown=mcpuser:mcpgroup . .

ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
USER mcpuser

ENV PORT=8001
EXPOSE 8001

# Cloud Run の $PORT 環境変数を尊重して uvicorn 起動
CMD ["sh", "-c", "uvicorn app:app --host 0.0.0.0 --port ${PORT:-8001} --workers 1"]
