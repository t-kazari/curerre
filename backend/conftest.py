"""
Backend pytest 共通ヘルパー・フィクスチャ（BE-0 / BE-6）
- 共有 skill_platform.db を破壊しないよう、DATABASE_URL 未指定時は一時コピー SQLite DB を使用する
- 既存テストの TestClient(app) 互換を維持しつつ、共通認証ヘルパーを提供する
"""

import atexit
import os
import shutil
import sqlite3
import tempfile
from typing import Callable, Dict, Tuple

import pytest
from fastapi.testclient import TestClient

_BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
_SOURCE_SQLITE_DB = os.path.join(_BACKEND_DIR, "skill_platform.db")
_TEMP_DB_DIR = None

if not os.environ.get("DATABASE_URL", "").strip():
    _TEMP_DB_DIR = tempfile.mkdtemp(prefix="currere_pytest_db_")
    _TEMP_DB_PATH = os.path.join(_TEMP_DB_DIR, "test_skill_platform.db")
    if os.path.exists(_SOURCE_SQLITE_DB):
        shutil.copy2(_SOURCE_SQLITE_DB, _TEMP_DB_PATH)
        # ローカル手動確認で変更されたシード社員のロール・有効状態をテスト用一時コピー内でのみ正規化
        try:
            _conn = sqlite3.connect(_TEMP_DB_PATH)
            _cols = {row[1] for row in _conn.execute("PRAGMA table_info(app_user)").fetchall()}
            _seed_roles = [
                ("sato@example.com", "general"),
                ("suzuki@example.com", "general"),
                ("tanaka@example.com", "general"),
                ("yamada@example.com", "manager"),
                ("admin@example.com", "admin"),
                ("creator@example.com", "creator"),
                ("newcomer@example.com", "general"),
                ("sales@example.com", "sales"),
            ]
            for _email, _role in _seed_roles:
                if "is_active" in _cols:
                    _conn.execute(
                        "UPDATE app_user SET role = ?, is_active = 1, deactivated_at = NULL WHERE email = ?",
                        (_role, _email),
                    )
                else:
                    _conn.execute(
                        "UPDATE app_user SET role = ? WHERE email = ?",
                        (_role, _email),
                    )
            _conn.commit()
            _conn.close()
        except Exception:
            pass
    os.environ["DATABASE_URL"] = f"sqlite:///{_TEMP_DB_PATH.replace(os.sep, '/')}"


from app import auth  # noqa: E402
from app.core.database import engine  # noqa: E402
from app.main import app  # noqa: E402


def _cleanup_temp_db_dir() -> None:
    if _TEMP_DB_DIR and os.path.exists(_TEMP_DB_DIR):
        try:
            engine.dispose()
        except Exception:
            pass
        shutil.rmtree(_TEMP_DB_DIR, ignore_errors=True)


atexit.register(_cleanup_temp_db_dir)


def pytest_sessionfinish(session, exitstatus):
    _cleanup_temp_db_dir()


def make_auth_headers(user_id: int = 1) -> Dict[str, str]:
    """指定 user_id の Bearer JWT ヘッダーを生成する共通ヘルパー"""
    token = auth.create_access_token(data={"sub": str(user_id)})
    return {"Authorization": f"Bearer {token}"}


def login_as(
    client: TestClient,
    email: str,
    password: str = "password123",
) -> Tuple[Dict[str, str], dict]:
    """/api/auth/login を呼び出して (Authorizationヘッダー辞書, user辞書) を返す共通ヘルパー"""
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, f"Login failed for {email}: {res.text}"
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


@pytest.fixture(scope="session")
def api_client() -> TestClient:
    """共有 TestClient フィクスチャ"""
    return TestClient(app)


@pytest.fixture
def auth_headers_factory() -> Callable[[int], Dict[str, str]]:
    """任意 user_id の JWT ヘッダーを生成するファクトリフィクスチャ"""
    return make_auth_headers
