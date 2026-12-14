import hashlib
import os
import secrets
import bcrypt
from datetime import datetime, timedelta
from typing import Optional, Tuple
from fastapi import Depends, HTTPException, Request, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from sqlalchemy.orm import Session
from app.database import get_db
from app import models

# JWT設定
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

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8")[:72],
            hashed_password.encode("utf-8")
        )
    except Exception:
        return False


def get_password_hash(password: str) -> str:
    pwd_bytes = password.encode("utf-8")[:72]
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pwd_bytes, salt).decode("utf-8")


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def get_current_user_optional(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> Optional[models.User]:
    if not token:
        return None
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id_str: str = payload.get("sub")
        if user_id_str is None:
            return None
        user_id = int(user_id_str)
    except (JWTError, ValueError):
        return None
    user = db.query(models.User).filter(models.User.id == user_id).first()
    return user


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
) -> models.User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="認証トークンが無効または期限切れです。再ログインしてください。",
        headers={"WWW-Authenticate": "Bearer"},
    )
    if not token:
        raise credentials_exception
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id_str: str = payload.get("sub")
        if user_id_str is None:
            raise credentials_exception
        user_id = int(user_id_str)
    except (JWTError, ValueError):
        raise credentials_exception
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise credentials_exception
    return user


# ==========================================
# Phase 14: Personal Access Token (PAT) 認証（MCP サーバ用）
# ==========================================

PAT_PREFIX = "currere_pat_"


def generate_pat_token() -> Tuple[str, str, str]:
    """平文 PAT、表示用プレフィックス、SHA-256 ハッシュを生成"""
    plain = f"{PAT_PREFIX}{secrets.token_urlsafe(32)}"
    prefix = plain[:20]  # 例: currere_pat_AbCdEf12
    token_hash = hash_pat_token(plain)
    return plain, prefix, token_hash


def hash_pat_token(plain_token: str) -> str:
    return hashlib.sha256(plain_token.encode("utf-8")).hexdigest()


def get_mcp_pat_context(
    request: Request,
    db: Session = Depends(get_db),
) -> Tuple[models.User, models.UserApiToken]:
    """Authorization: Bearer currere_pat_... を検証して (User, UserApiToken) を返す"""
    auth_header = request.headers.get("authorization") or request.headers.get("Authorization") or ""
    if not auth_header.lower().startswith("bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="MCP APIトークン（Authorization: Bearer currere_pat_...）が必要です。",
            headers={"WWW-Authenticate": "Bearer"},
        )
    raw_token = auth_header.split(" ", 1)[1].strip()
    if not raw_token.startswith(PAT_PREFIX):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="無効なAPIトークン形式です。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_hash = hash_pat_token(raw_token)
    token_row = (
        db.query(models.UserApiToken)
        .filter(models.UserApiToken.token_hash == token_hash)
        .first()
    )
    if not token_row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="APIトークンが無効です。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if token_row.revoked_at is not None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="このAPIトークンは失効しています。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    now_utc = datetime.utcnow()
    if token_row.expires_at is not None and token_row.expires_at <= now_utc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="このAPIトークンの有効期限が切れています。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(models.User).filter(models.User.id == token_row.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="トークンに紐づくユーザーが見つかりません。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_row.last_used_at = now_utc
    db.commit()
    return user, token_row
