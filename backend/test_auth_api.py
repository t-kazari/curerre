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
