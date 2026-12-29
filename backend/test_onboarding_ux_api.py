import pytest
from datetime import date, datetime
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, text

from app.main import app, run_schema_migrations
from app.database import SessionLocal
from app import models, auth

client = TestClient(app)


def _create_temp_user(email: str, role: str = "general", onboarding_status: str = "not_started", login_count: int = 0) -> int:
    db = SessionLocal()
    try:
        existing = db.query(models.User).filter(models.User.email == email).first()
        if existing:
            db.delete(existing)
            db.commit()
        user = models.User(
            name="テスト オンボ太郎",
            email=email,
            role=role,
            department="テスト開発部",
            target_job_type_id=None,
            target_career_notes=None,
            is_mentor=False,
            teams_id=None,
            hashed_password=auth.get_password_hash("password123"),
            onboarding_status=onboarding_status,
            onboarding_completed_at=None,
            login_count=login_count,
            last_login_at=None,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        return user.id
    finally:
        db.close()


def _delete_user_by_email(email: str):
    db = SessionLocal()
    try:
        user = db.query(models.User).filter(models.User.email == email).first()
        if user:
            db.query(models.UserSkillHistory).filter(models.UserSkillHistory.user_id == user.id).delete()
            db.query(models.AuditLog).filter(models.AuditLog.operator_id == user.id).delete()
            db.delete(user)
            db.commit()
    finally:
        db.close()


def test_existing_users_protected_and_newcomer_seeded():
    # 既存設定済みユーザー (sato) は completed で強制表示されない
    res_sato = client.post("/api/auth/login", json={"email": "sato@example.com", "password": "password123"})
    assert res_sato.status_code == 200
    sato_user = res_sato.json()["user"]
    assert sato_user["onboarding_status"] == "completed"
    assert sato_user["should_show_onboarding"] is False
    assert sato_user["login_count"] >= 1

    # 既存未設定ユーザー (admin) は skipped 等で強制表示されない
    res_admin = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "password123"})
    assert res_admin.status_code == 200
    admin_user = res_admin.json()["user"]
    assert admin_user["onboarding_status"] in ("skipped", "completed")
    assert admin_user["should_show_onboarding"] is False

    # 初回体験用シードユーザー (newcomer@example.com) が存在する
    db = SessionLocal()
    try:
        newcomer = db.query(models.User).filter(models.User.email == "newcomer@example.com").first()
        # 初回体験用シードユーザー (newcomer@example.com) が存在する
        # （手動ブラウザ検証済みのローカルDBでも落ちないよう、存在・属性・有効ステータスを検証）
        assert newcomer is not None
        assert newcomer.role == "general"
        assert newcomer.department == "プロダクト開発部"
        assert newcomer.onboarding_status in ("not_started", "skipped", "completed")
    finally:
        db.close()


def test_first_login_shows_onboarding_and_second_login_does_not():
    email = "pytest_onb_first_login@example.com"
    _create_temp_user(email, onboarding_status="not_started", login_count=0)
    try:
        # 1回目ログイン: should_show_onboarding=True、login_count=1
        res1 = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        assert res1.status_code == 200
        data1 = res1.json()
        assert data1["user"]["onboarding_status"] == "not_started"
        assert data1["user"]["should_show_onboarding"] is True
        assert data1["user"]["login_count"] == 1

        # /api/auth/me では should_show_onboarding は False、永続状態が返る
        headers = {"Authorization": f"Bearer {data1['access_token']}"}
        me_res = client.get("/api/auth/me", headers=headers)
        assert me_res.status_code == 200
        me = me_res.json()
        assert me["onboarding_status"] == "not_started"
        assert me["login_count"] == 1
        assert me["should_show_onboarding"] is False

        # 操作せずタブを閉じて2回目ログイン: should_show_onboarding=False（強制表示なし）
        res2 = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        assert res2.status_code == 200
        data2 = res2.json()
        assert data2["user"]["onboarding_status"] == "not_started"
        assert data2["user"]["should_show_onboarding"] is False
        assert data2["user"]["login_count"] == 2
    finally:
        _delete_user_by_email(email)


def test_onboarding_skip_save_progress_and_complete_with_skills_and_certs():
    email = "pytest_onb_full_flow@example.com"
    user_id = _create_temp_user(email, onboarding_status="not_started", login_count=0)
    try:
        login_res = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        assert login_res.status_code == 200
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # マスタから職種・スキル項目・資格IDを取得
        job_types = client.get("/api/job-types", headers=headers).json()
        categories = client.get("/api/skills/categories", headers=headers).json()
        certs = client.get("/api/certifications", headers=headers).json()
        assert len(job_types) >= 1
        assert len(categories) >= 1 and len(categories[0]["skills"]) >= 1
        assert len(certs) >= 2

        target_jt_id = job_types[0]["id"]
        target_skill = categories[0]["skills"][0]
        checked_ids = [item["id"] for item in target_skill["items"][:3]]
        cert_id_1 = certs[0]["id"]
        cert_id_2 = certs[1]["id"]

        # 1. 不正アクションは 400
        bad_res = client.post("/api/users/me/onboarding", json={"action": "invalid_action"}, headers=headers)
        assert bad_res.status_code == 400

        # 2. スキップ
        skip_res = client.post("/api/users/me/onboarding", json={"action": "skip"}, headers=headers)
        assert skip_res.status_code == 200
        assert skip_res.json()["onboarding_status"] == "skipped"

        # 3. 途中保存 (save_progress): 目標職種・メモを保存、ステータスは skipped のまま
        prog_res = client.post(
            "/api/users/me/onboarding",
            json={
                "action": "save_progress",
                "target_job_type_id": target_jt_id,
                "target_career_notes": "半年以内にWebバックエンドのリードを目指します",
            },
            headers=headers,
        )
        assert prog_res.status_code == 200
        assert prog_res.json()["onboarding_status"] == "skipped"
        assert prog_res.json()["target_job_type_id"] == target_jt_id

        # 4. 一括完了 (complete): スキル・保有資格・メンター・Teams ID を一括保存
        comp_res = client.post(
            "/api/users/me/onboarding",
            json={
                "action": "complete",
                "target_job_type_id": target_jt_id,
                "target_career_notes": "クラウドとTypeScriptを重点強化します",
                "is_mentor": True,
                "teams_id": "onb.taro@example.com",
                "skills": [{"skill_id": target_skill["id"], "checked_item_ids": checked_ids}],
                "certifications": [
                    {"certification_id": cert_id_1, "acquired_date": "2024-06-01"},
                    {"certification_id": cert_id_2},
                ],
            },
            headers=headers,
        )
        assert comp_res.status_code == 200
        comp_data = comp_res.json()
        assert comp_data["onboarding_status"] == "completed"
        assert comp_data["onboarding_completed_at"] is not None
        assert comp_data["is_mentor"] is True
        assert comp_data["target_job_type_id"] == target_jt_id

        # プロフィール取得で反映確認
        prof_res = client.get(f"/api/users/{user_id}?viewer_id={user_id}", headers=headers)
        assert prof_res.status_code == 200
        prof = prof_res.json()
        assert prof["onboarding_status"] == "completed"
        assert prof["onboarding_completed_at"] is not None
        assert prof["teams_id"] == "onb.taro@example.com"
        assert prof["is_mentor"] is True
        assert {c["certification_id"] for c in prof["certifications"]} == {cert_id_1, cert_id_2}
        skill_entry = next(s for s in prof["skills"] if s["skill_id"] == target_skill["id"])
        assert set(skill_entry["checked_item_ids"]) == set(checked_ids)

        # 5. 完了後に certifications 省略で再保存しても既存資格が消えない＆skipでcompletedがダウングレードされない
        skip_after = client.post("/api/users/me/onboarding", json={"action": "skip"}, headers=headers)
        assert skip_after.status_code == 200
        assert skip_after.json()["onboarding_status"] == "completed"

        prof_after = client.get(f"/api/users/{user_id}?viewer_id={user_id}", headers=headers).json()
        assert {c["certification_id"] for c in prof_after["certifications"]} == {cert_id_1, cert_id_2}
    finally:
        _delete_user_by_email(email)


def test_next_actions_api_structure_and_role_summary():
    # 一般社員 (sato)
    res_login = client.post("/api/auth/login", json={"email": "sato@example.com", "password": "password123"})
    assert res_login.status_code == 200
    headers = {"Authorization": f"Bearer {res_login.json()['access_token']}"}

    na_res = client.get("/api/users/me/next-actions", headers=headers)
    assert na_res.status_code == 200
    data = na_res.json()
    assert data["onboarding"]["status"] == "completed"
    assert data["onboarding"]["has_target_job_type"] is True
    assert data["onboarding"]["checked_skills_count"] >= 1
    assert isinstance(data["in_progress_courses"], list)
    assert isinstance(data["recommended_courses"], list)
    assert isinstance(data["upcoming_events"], list)
    assert isinstance(data["skill_gaps"], list)
    assert isinstance(data["skill_course_map"], dict)
    assert len(data["skill_course_map"]) >= 1
    assert data["role_summary"]["role"] == "general"
    for field in (
        "pending_endorsements_count",
        "overloaded_members_count",
        "releasing_soon_count",
        "unassigned_supervisor_users_count",
    ):
        assert isinstance(data["role_summary"][field], int)
        assert data["role_summary"][field] >= 0

    # 管理職 (yamada) のロール別サマリ確認
    res_mgr = client.post("/api/auth/login", json={"email": "yamada@example.com", "password": "password123"})
    assert res_mgr.status_code == 200
    mgr_headers = {"Authorization": f"Bearer {res_mgr.json()['access_token']}"}

    mgr_na = client.get("/api/users/me/next-actions", headers=mgr_headers)
    assert mgr_na.status_code == 200
    mgr_summary = mgr_na.json()["role_summary"]
    assert mgr_summary["role"] == "manager"
    assert mgr_summary["subordinates_count"] >= 1
    assert "incomplete_onboarding_subordinates_count" in mgr_summary
    assert "draft_courses_count" in mgr_summary
    for field in (
        "pending_endorsements_count",
        "overloaded_members_count",
        "releasing_soon_count",
        "unassigned_supervisor_users_count",
    ):
        assert isinstance(mgr_summary[field], int)
        assert mgr_summary[field] >= 0


def test_tracks_filter_by_skill_id():
    login_res = client.post("/api/auth/login", json={"email": "sato@example.com", "password": "password123"})
    assert login_res.status_code == 200
    headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # TypeScript スキルIDを取得
    skills = client.get("/api/skills", headers=headers).json()
    ts_skill = next((s for s in skills if s["name"] == "TypeScript"), None)
    assert ts_skill is not None

    res = client.get(f"/api/tracks?skill_id={ts_skill['id']}", headers=headers)
    assert res.status_code == 200
    tracks = res.json()
    assert len(tracks) >= 1
    total_courses = 0
    for tr in tracks:
        assert len(tr["courses"]) >= 1
        for c in tr["courses"]:
            assert c["skill_id"] == ts_skill["id"]
            total_courses += 1
    assert total_courses >= 1

    # 存在しない skill_id は空配列
    res_empty = client.get("/api/tracks?skill_id=999999", headers=headers)
    assert res_empty.status_code == 200
    assert res_empty.json() == []


def test_change_password_flow():
    email = "pytest_change_pw@example.com"
    _create_temp_user(email, onboarding_status="completed", login_count=1)
    try:
        login_res = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        assert login_res.status_code == 200
        headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

        # 現在のパスワード不一致 -> 400
        r1 = client.post(
            "/api/auth/change-password",
            json={"current_password": "wrongpassword", "new_password": "newPassword123"},
            headers=headers,
        )
        assert r1.status_code == 400

        # 8文字未満 -> 400
        r2 = client.post(
            "/api/auth/change-password",
            json={"current_password": "password123", "new_password": "short"},
            headers=headers,
        )
        assert r2.status_code == 400

        # 同じパスワード -> 400
        r3 = client.post(
            "/api/auth/change-password",
            json={"current_password": "password123", "new_password": "password123"},
            headers=headers,
        )
        assert r3.status_code == 400

        # 正常変更 -> 200
        r4 = client.post(
            "/api/auth/change-password",
            json={"current_password": "password123", "new_password": "newSecurePass123"},
            headers=headers,
        )
        assert r4.status_code == 200
        assert r4.json()["success"] is True

        # 旧パスワードで失敗、新パスワードで成功
        old_login = client.post("/api/auth/login", json={"email": email, "password": "password123"})
        assert old_login.status_code == 401
        new_login = client.post("/api/auth/login", json={"email": email, "password": "newSecurePass123"})
        assert new_login.status_code == 200
    finally:
        _delete_user_by_email(email)


def test_run_schema_migrations_idempotency_and_backfill():
    # 旧スキーマを模したインメモリ SQLite でマイグレーション＆1回限りバックフィル＆冪等性を検証
    mem_engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    with mem_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE app_user (
                    id INTEGER PRIMARY KEY,
                    name VARCHAR(100) NOT NULL,
                    email VARCHAR(120) NOT NULL,
                    role VARCHAR(50) NOT NULL,
                    target_job_type_id INTEGER,
                    created_at DATETIME NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                CREATE TABLE user_skill_item (
                    id INTEGER PRIMARY KEY,
                    user_id INTEGER NOT NULL,
                    skill_item_id INTEGER NOT NULL
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO app_user (id, name, email, role, target_job_type_id, created_at)
                VALUES
                    (1, 'UserA', 'a@example.com', 'general', 1, '2026-01-01 00:00:00'),
                    (2, 'UserB', 'b@example.com', 'general', NULL, '2026-01-01 00:00:00'),
                    (3, 'UserC', 'c@example.com', 'admin', NULL, '2026-01-01 00:00:00')
                """
            )
        )
        conn.execute(text("INSERT INTO user_skill_item (id, user_id, skill_item_id) VALUES (1, 2, 10)"))

    # 1回目マイグレーション実行
    run_schema_migrations(target_engine=mem_engine)

    cols = {c["name"] for c in inspect(mem_engine).get_columns("app_user")}
    assert {"onboarding_status", "onboarding_completed_at", "login_count", "last_login_at"}.issubset(cols)

    with mem_engine.connect() as conn:
        rows = {
            r[0]: (r[1], r[2], r[3])
            for r in conn.execute(
                text("SELECT id, onboarding_status, login_count, onboarding_completed_at FROM app_user")
            ).fetchall()
        }
    # UserA (job_typeあり) と UserB (skill_itemあり) は completed / login_count=1
    assert rows[1][0] == "completed" and rows[1][1] == 1 and rows[1][2] is not None
    assert rows[2][0] == "completed" and rows[2][1] == 1 and rows[2][2] is not None
    # UserC (未設定) は skipped / login_count=1
    assert rows[3][0] == "skipped" and rows[3][1] == 1

    # 新規ユーザー追加後に2回目実行（冪等性＋新規ユーザーを上書きしないこと）
    with mem_engine.begin() as conn:
        conn.execute(
            text(
                """
                INSERT INTO app_user (id, name, email, role, target_job_type_id, created_at, onboarding_status, login_count)
                VALUES (4, 'Newcomer', 'new@example.com', 'general', NULL, '2026-02-01 00:00:00', 'not_started', 0)
                """
            )
        )

    run_schema_migrations(target_engine=mem_engine)

    with mem_engine.connect() as conn:
        r4 = conn.execute(
            text("SELECT onboarding_status, login_count FROM app_user WHERE id = 4")
        ).fetchone()
    assert r4[0] == "not_started"
    assert r4[1] == 0
