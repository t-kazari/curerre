"""
BE-5: 認証・RBAC DI 統一 / viewer_id・sender_id なりすまし (IDOR) 無効化 /
      二重 JWT デコード・二重 DB セッション解消 の検証テスト
"""

from fastapi.testclient import TestClient

from app import auth, models
from app.core.deps import get_current_user, get_current_user_optional
from app.database import SessionLocal
from app.main import app
from conftest import login_as, make_auth_headers

client = TestClient(app)


def test_nonexistent_jwt_user_blocked_with_401_across_all_routes():
    """存在しないユーザーIDを含む有効署名JWTでも、全 /api/* ルートが get_current_user で 401 になること"""
    ghost_headers = make_auth_headers(999999)
    for path in (
        "/api/users",
        "/api/skills",
        "/api/skills/categories",
        "/api/job-types",
        "/api/certifications",
        "/api/articles/ranking",
        "/api/articles/tags",
        "/api/articles/badge/1",
        "/api/tracks",
        "/api/courses/1/quiz",
        "/api/users/1/badges",
        "/api/analytics/dashboard",
        "/api/cms/dashboard",
    ):
        res = client.get(path, headers=ghost_headers)
        assert res.status_code == 401, f"Expected 401 for ghost user on {path}, got {res.status_code}"


def test_viewer_id_and_sender_id_idor_spoofing_neutralized():
    """一般社員がクエリの viewer_id / sender_id に管理者・他者IDを指定しても current_user.id が正として扱われること"""
    sato_headers, sato = login_as(client, "sato@example.com")
    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(models.User.email == "admin@example.com").first()
        yamada = db.query(models.User).filter(models.User.email == "yamada@example.com").first()
        tanaka = db.query(models.User).filter(models.User.email == "tanaka@example.com").first()
        suzuki = db.query(models.User).filter(models.User.email == "suzuki@example.com").first()
        assert admin and yamada and tanaka and suzuki
        admin_id = admin.id
        yamada_id = yamada.id
        tanaka_id = tanaka.id
        suzuki_id = suzuki.id
    finally:
        db.close()

    # 1. RBAC 保護ルートへ ?viewer_id=<admin_id> を付けても 403 で遮断される
    assert client.get(f"/api/analytics/dashboard?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert client.get(f"/api/analytics/summary?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert client.get(f"/api/cms/dashboard?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert (
        client.post(
            f"/api/cms/courses?viewer_id={admin_id}",
            json={"title": "なりすましコース"},
            headers=sato_headers,
        ).status_code
        == 403
    )
    assert client.get(f"/api/matrix/skills?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert (
        client.post(
            f"/api/cms/skill-categories?viewer_id={admin_id}",
            json={"name": "なりすましカテゴリ", "sort_order": 999},
            headers=sato_headers,
        ).status_code
        == 403
    )
    assert client.get(f"/api/projects?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert client.get(f"/api/admin/drafts?viewer_id={admin_id}", headers=sato_headers).status_code == 403
    assert client.get(f"/api/supervisors/relations?viewer_id={admin_id}", headers=sato_headers).status_code == 403

    # 2. 他者プロフィール・権限境界でも ?viewer_id=<admin_id> による昇格・操作ができない
    prof_res = client.get(f"/api/users/{suzuki_id}?viewer_id={admin_id}", headers=sato_headers)
    assert prof_res.status_code == 200
    assert prof_res.json()["has_full_access"] is False
    assert prof_res.json()["assignment_summary"] is None

    talent_res = client.get(f"/api/talent?viewer_id={admin_id}", headers=sato_headers)
    assert talent_res.status_code == 200
    for u in talent_res.json():
        if u["id"] != sato["id"]:
            assert u["assignment_summary"] is None

    assert (
        client.put(
            f"/api/users/{admin_id}/profile?viewer_id={admin_id}",
            json={"target_career_notes": "spoof"},
            headers=sato_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/{admin_id}/skills/check?viewer_id={admin_id}",
            json={"skill_id": 1, "checked_item_ids": []},
            headers=sato_headers,
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/users/{admin_id}/certifications?viewer_id={admin_id}",
            json={"certification_id": 1},
            headers=sato_headers,
        ).status_code
        == 403
    )

    # 3. /api/mentors/gratitude の sender_id なりすましが無効化され、実送信者が sato.id になる
    grat_res = client.post(
        f"/api/mentors/gratitude?sender_id={tanaka_id}",
        json={"mentor_id": suzuki_id, "badge_type": "kind", "message": "IDOR検証テスト"},
        headers=sato_headers,
    )
    assert grat_res.status_code == 200
    assert grat_res.json()["sender_id"] == sato["id"]

    # 4. ナレッジ作成の viewer_id なりすましが無効化され、author_id が sato.id になる
    art_res = client.post(
        f"/api/articles?viewer_id={admin_id}",
        json={"title": "IDOR検証記事", "content": "本文", "is_published": False},
        headers=sato_headers,
    )
    assert art_res.status_code == 200
    art_id = art_res.json()["id"]
    assert art_res.json()["author_id"] == sato["id"]

    snp_res = client.post(
        f"/api/snippets?viewer_id={admin_id}",
        json={
            "title": "IDOR検証スニペット",
            "filename": "idor.py",
            "language": "python",
            "code_content": "print(1)",
            "is_public": False,
        },
        headers=sato_headers,
    )
    assert snp_res.status_code == 200
    snp_id = snp_res.json()["id"]
    assert snp_res.json()["author_id"] == sato["id"]

    # 5. 通知一覧も ?viewer_id=<yamada_id> ではなく sato 本人の通知のみ取得
    notif_res = client.get(f"/api/notifications?viewer_id={yamada_id}", headers=sato_headers)
    assert notif_res.status_code == 200
    for n in notif_res.json()["notifications"]:
        assert n["user_id"] == sato["id"]

    # クリーンアップ
    client.delete(f"/api/articles/{art_id}", headers=sato_headers)
    client.delete(f"/api/snippets/{snp_id}", headers=sato_headers)
    db = SessionLocal()
    try:
        g_row = db.query(models.MentorGratitude).filter(models.MentorGratitude.id == grat_res.json()["id"]).first()
        if g_row:
            db.delete(g_row)
        notif_row = (
            db.query(models.UserNotification)
            .filter(
                models.UserNotification.user_id == suzuki_id,
                models.UserNotification.sender_id == sato["id"],
                models.UserNotification.notification_type == "mentor_gratitude",
            )
            .order_by(models.UserNotification.id.desc())
            .first()
        )
        if notif_row:
            db.delete(notif_row)
        db.commit()
    finally:
        db.close()


def test_single_jwt_decode_direct_call_and_dependency_override(monkeypatch):
    """JWT デコードが1リクエスト1回のみ実行され、直接呼び出しおよび dependency_overrides にも対応すること"""
    decode_calls = 0
    orig_decode = auth.jwt.decode

    def spy_decode(*args, **kwargs):
        nonlocal decode_calls
        decode_calls += 1
        return orig_decode(*args, **kwargs)

    monkeypatch.setattr(auth.jwt, "decode", spy_decode)

    headers, user = login_as(client, "sato@example.com")
    token = headers["Authorization"].split(" ", 1)[1]

    decode_calls = 0
    res = client.get("/api/auth/me", headers=headers)
    assert res.status_code == 200
    assert decode_calls == 1, f"Expected single jwt.decode per request, got {decode_calls}"

    # 直接呼び出し (request=None) 互換確認
    db = SessionLocal()
    try:
        direct_user = get_current_user(token=token, db=db)
        assert direct_user.id == user["id"]
        direct_opt = get_current_user_optional(token=token, db=db)
        assert direct_opt is not None and direct_opt.id == user["id"]
        assert get_current_user_optional(token=None, db=db) is None
    finally:
        db.close()

    # dependency_overrides 互換確認
    db = SessionLocal()
    try:
        admin = db.query(models.User).filter(models.User.email == "admin@example.com").first()
        assert admin is not None
        app.dependency_overrides[get_current_user] = lambda: admin
        try:
            me_override = client.get("/api/auth/me", headers=headers)
            assert me_override.status_code == 200
            assert me_override.json()["email"] == "admin@example.com"
        finally:
            app.dependency_overrides.pop(get_current_user, None)
    finally:
        db.close()
