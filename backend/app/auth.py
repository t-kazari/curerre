"""後方互換シム: 実体は app.core.security / app.core.deps に移行済み"""

from app.core.deps import (
    get_current_user,
    get_current_user_optional,
    get_mcp_pat_context,
    require_cms_editor,
    require_roles,
)
from app.core.security import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALGORITHM,
    DEFAULT_DEV_SECRET,
    ENVIRONMENT,
    JWTError,
    PAT_PREFIX,
    SECRET_KEY,
    create_access_token,
    generate_pat_token,
    get_password_hash,
    hash_pat_token,
    jwt,
    oauth2_scheme,
    verify_password,
)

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
    "get_current_user_optional",
    "get_current_user",
    "require_roles",
    "require_cms_editor",
    "generate_pat_token",
    "hash_pat_token",
    "get_mcp_pat_context",
]
