import os
from typing import List

# 環境判定・JWT設定
DEFAULT_DEV_SECRET = "currere-dev-secret-key-change-in-production"
SECRET_KEY = os.environ.get("CURRERE_SECRET_KEY", DEFAULT_DEV_SECRET)
ENVIRONMENT = os.environ.get("ENVIRONMENT", "development").lower()

if ENVIRONMENT == "production" and (not SECRET_KEY or SECRET_KEY == DEFAULT_DEV_SECRET):
    raise RuntimeError(
        "セキュリティエラー: 本番環境(ENVIRONMENT=production)では CURRERE_SECRET_KEY 環境変数の設定が必須です。"
        "GCP Secret Manager または環境変数から安全なシークレットキーを注入してください。"
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 * 24 * 7  # 7日間有効
PAT_PREFIX = "currere_pat_"

# 実行環境・DB設定
K_SERVICE = os.environ.get("K_SERVICE", "")
RAW_DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
DB_POOL_SIZE = int(os.environ.get("DB_POOL_SIZE", "5"))
DB_MAX_OVERFLOW = int(os.environ.get("DB_MAX_OVERFLOW", "5"))

# ストレージ設定（GCS バケット指定時は GCS、未指定時はローカルディレクトリを使用）
GCS_BUCKET_NAME = os.environ.get("GCS_BUCKET_NAME", "").strip()
GCS_UPLOAD_PREFIX = os.environ.get("GCS_UPLOAD_PREFIX", "uploads").strip("/")

if K_SERVICE:
    UPLOAD_DIR = "/tmp/uploads"
else:
    # backend/app/core/config.py -> backend/uploads
    UPLOAD_DIR = os.path.join(
        os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
        "uploads",
    )
os.makedirs(UPLOAD_DIR, exist_ok=True)


def get_cors_allow_origins() -> List[str]:
    """ALLOW_ALL_ORIGINS / ALLOWED_ORIGINS 環境変数から CORS 許可オリジンを解決する。
    未設定または true の場合は既存互換のため ["*"] を返す。
    """
    allow_all = os.environ.get("ALLOW_ALL_ORIGINS", "true").strip().lower()
    if allow_all in ("", "1", "true", "yes", "on"):
        return ["*"]

    raw_origins = os.environ.get("ALLOWED_ORIGINS", "").strip()
    if raw_origins:
        origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
        if origins:
            return origins
    return ["http://localhost:3000", "http://127.0.0.1:3000"]


def get_mcp_public_url() -> str:
    return os.environ.get("MCP_PUBLIC_URL", "").strip() or "http://127.0.0.1:8001/mcp"
