from typing import Callable, Optional, Tuple

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app import models
from app.core.database import get_db
from app.core.time import utc_now
from app.core.security import (
    ALGORITHM,
    JWTError,
    PAT_PREFIX,
    SECRET_KEY,
    hash_pat_token,
    jwt,
    oauth2_scheme,
)


def _resolve_jwt_user_id(
    request: Optional[Request],
    token: Optional[str],
) -> Optional[int]:
    """ミドルウェアが設定した request.state.jwt_user_id を優先利用し、未設定時のみ JWT をデコードする"""
    if request is not None:
        jwt_user_id = getattr(getattr(request, "state", None), "jwt_user_id", None)
        if jwt_user_id is not None:
            return int(jwt_user_id)
    if not token:
        return None
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    user_id_str = payload.get("sub")
    if user_id_str is None:
        return None
    return int(user_id_str)


def get_current_user_optional(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    request: Request = None,
) -> Optional[models.User]:
    try:
        user_id = _resolve_jwt_user_id(request, token)
    except (JWTError, ValueError, TypeError):
        return None
    if user_id is None:
        return None
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None or not user.is_active:
        return None
    return user


def get_current_user(
    token: Optional[str] = Depends(oauth2_scheme),
    db: Session = Depends(get_db),
    request: Request = None,
) -> models.User:
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="認証トークンが無効または期限切れです。再ログインしてください。",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        user_id = _resolve_jwt_user_id(request, token)
    except (JWTError, ValueError, TypeError):
        raise credentials_exception
    if user_id is None:
        raise credentials_exception
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="認証ユーザーが見つかりません。再ログインしてください。",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="このアカウントは無効化されています。",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user


def require_roles(
    *allowed_roles: str,
    detail: str = "この操作を実行する権限がありません。",
) -> Callable[..., models.User]:
    """指定ロールのいずれかを要求する宣言的 RBAC 依存性ファクトリ"""
    def _checker(current_user: models.User = Depends(get_current_user)) -> models.User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=detail,
            )
        return current_user

    return _checker


def require_cms_editor(current_user: models.User = Depends(get_current_user)) -> models.User:
    """CMS 編集権限（admin / manager / creator / is_mentor）を要求する依存性"""
    if current_user.role not in ("admin", "manager", "creator") and not current_user.is_mentor:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CMS 編集権限がありません。",
        )
    return current_user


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

    now_utc = utc_now()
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
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="このアカウントは無効化されています。",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token_row.last_used_at = now_utc
    db.commit()
    return user, token_row
