import pytest
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_login_success():
    payload = {
        "email": "yamada@example.com",
        "password": "password123"
    }
    res = client.post("/api/auth/login", json=payload)
    assert res.status_code == 200
    data = res.json()
    assert "access_token" in data
    assert data["token_type"] == "bearer"
    assert data["user"]["email"] == "yamada@example.com"
    assert data["user"]["role"] == "manager"
    print("\n[SUCCESS] Login succeeded, access token generated.")

def test_login_wrong_password():
    payload = {
        "email": "yamada@example.com",
        "password": "wrongpassword"
    }
    res = client.post("/api/auth/login", json=payload)
    assert res.status_code == 401
    assert "メールアドレスまたはパスワードが正しくありません" in res.json()["detail"]

def test_login_user_not_found():
    payload = {
        "email": "nonexistent@example.com",
        "password": "password123"
    }
    res = client.post("/api/auth/login", json=payload)
    assert res.status_code == 401
    assert "メールアドレスまたはパスワードが正しくありません" in res.json()["detail"]

def test_get_me_with_valid_token():
    # 1. ログインしてトークン取得
    login_res = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "password123"})
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    # 2. トークンで /api/auth/me にアクセス
    headers = {"Authorization": f"Bearer {token}"}
    me_res = client.get("/api/auth/me", headers=headers)
    assert me_res.status_code == 200
    me = me_res.json()
    assert me["email"] == "admin@example.com"
    assert me["role"] == "admin"
    print(f"[SUCCESS] /api/auth/me succeeded: {me['name']} ({me['role']})")

def test_get_me_with_invalid_token():
    headers = {"Authorization": "Bearer invalid.fake.token"}
    res = client.get("/api/auth/me", headers=headers)
    assert res.status_code == 401


def test_unauthenticated_api_endpoints_blocked():
    """未ログイン(JWT未設定)および不正トークンでの全/api/*アクセスが401で遮断されること"""
    protected_paths = [
        "/api/users",
        "/api/tracks",
        "/api/articles",
        "/api/study-events",
        "/api/talent?viewer_id=1",
        "/api/matrix/export-csv?viewer_id=1",
        "/api/accounts",
        "/api/projects",
    ]
    for path in protected_paths:
        res = client.get(path)
        assert res.status_code == 401, f"Expected 401 for {path}, got {res.status_code}"

    # 不正 Bearer トークンも 401
    bad_res = client.get("/api/users", headers={"Authorization": "Bearer invalid.jwt.token"})
    assert bad_res.status_code == 401

    # ヘルスチェック(/) と ログイン(POST /api/auth/login) は未認証でも 200 で利用可能
    root_res = client.get("/")
    assert root_res.status_code == 200

    # 有効な JWT Bearer 付きなら /api/users にアクセス可能
    login_res = client.post("/api/auth/login", json={"email": "sato@example.com", "password": "password123"})
    assert login_res.status_code == 200
    valid_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
    ok_res = client.get("/api/users", headers=valid_headers)
    assert ok_res.status_code == 200
