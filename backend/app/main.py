from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import auth
from .core.config import get_cors_allow_origins, get_mcp_public_url as _get_mcp_public_url
from .core.database import Base, engine, get_db
from .core.migrations import (
    ensure_default_passwords,
    init_database,
    run_schema_migrations,
)
from .core.storage import (
    GCS_BUCKET_NAME,
    GCS_UPLOAD_PREFIX,
    UPLOAD_DIR,
    _get_gcs_bucket,
    save_uploaded_file,
)
from .routers import register_routers
from .seed import seed_database

# テーブル自動生成＆マイグレーション＆シード投入（モジュールロード時互換を維持）
init_database()

app = FastAPI(title="キャリア＆ナレッジハブ -Currere- API", version="1.1.0")


@app.middleware("http")
async def require_jwt_for_api(request: Request, call_next):
    """ログイン・MCPツール内部API以外の全 /api/* エンドポイントに対して Bearer JWT 認証を強制する"""
    path = request.url.path
    if (
        request.method == "OPTIONS"
        or not path.startswith("/api/")
        or (path == "/api/auth/login" and request.method == "POST")
        or path.startswith("/api/mcp/tools/")
    ):
        return await call_next(request)

    auth_header = request.headers.get("authorization") or ""
    parts = auth_header.split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer" or not parts[1].strip():
        return JSONResponse(
            status_code=401,
            content={"detail": "認証が必要です。ログインしてください。"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = parts[1].strip()
    try:
        payload = auth.jwt.decode(token, auth.SECRET_KEY, algorithms=[auth.ALGORITHM])
        user_id_str = payload.get("sub")
        if user_id_str is None:
            raise ValueError("missing sub")
        user_id = int(user_id_str)
    except (auth.JWTError, ValueError, TypeError):
        return JSONResponse(
            status_code=401,
            content={"detail": "認証トークンが無効または期限切れです。再ログインしてください。"},
            headers={"WWW-Authenticate": "Bearer"},
        )

    request.state.jwt_user_id = user_id
    return await call_next(request)


# CORS設定（ALLOW_ALL_ORIGINS / ALLOWED_ORIGINS 環境変数を参照、未設定・true時は互換のため "*"）
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_cors_allow_origins(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


@app.get("/")
def read_root():
    return {"message": "Skill Management Platform API is running."}


register_routers(app)

__all__ = [
    "Base",
    "GCS_BUCKET_NAME",
    "GCS_UPLOAD_PREFIX",
    "UPLOAD_DIR",
    "_get_gcs_bucket",
    "_get_mcp_public_url",
    "app",
    "engine",
    "ensure_default_passwords",
    "get_db",
    "init_database",
    "run_schema_migrations",
    "save_uploaded_file",
    "seed_database",
]
