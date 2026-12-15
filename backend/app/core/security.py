import hashlib
import secrets
from datetime import timedelta
from typing import Optional, Tuple

import bcrypt
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt

from app.core.config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALGORITHM,
    DEFAULT_DEV_SECRET,
    ENVIRONMENT,
    PAT_PREFIX,
    SECRET_KEY,
)
from app.core.time import utc_now

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    if not hashed_password:
        return False
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8")[:72],
            hashed_password.encode("utf-8"),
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
        expire = utc_now() + expires_delta
    else:
        expire = utc_now() + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def generate_pat_token() -> Tuple[str, str, str]:
    """平文 PAT、表示用プレフィックス、SHA-256 ハッシュを生成"""
    plain = f"{PAT_PREFIX}{secrets.token_urlsafe(32)}"
    prefix = plain[:20]  # 例: currere_pat_AbCdEf12
    token_hash = hash_pat_token(plain)
    return plain, prefix, token_hash


def hash_pat_token(plain_token: str) -> str:
    return hashlib.sha256(plain_token.encode("utf-8")).hexdigest()


__all__ = [
    "DEFAULT_DEV_SECRET",
    "SECRET_KEY",
    "ENVIRONMENT",
    "ALGORITHM",
    "ACCESS_TOKEN_EXPIRE_MINUTES",
    "PAT_PREFIX",
    "JWTError",
    "jwt",
    "oauth2_scheme",
    "verify_password",
    "get_password_hash",
    "create_access_token",
    "generate_pat_token",
    "hash_pat_token",
]
