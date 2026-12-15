from datetime import date, timedelta
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from app import auth, models
from app.core.database import SessionLocal, engine
from app.core.deps import get_current_user_optional
from app.core.migrations import run_schema_migrations
from app.main import app
from conftest import login_as

client = TestClient(app)


def _unique_email(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"


def test_schema_migration_adds_user_lifecycle_columns_and_backfills_nulls():
    """conftest.py の一時コピーDBに is_active / deactivated_at が適用され、冪等マイグレーションでNULL補正されること"""
    inspector = inspect(engine)
    col_names = {c["name"] for c in inspector.get_columns("app_user")}
    assert "name_kana" in col_names
    assert "is_active" in col_names
    assert "deactivated_at" in col_names

    # 再実行してもエラーにならず、NULL行があれば True に補正される
    run_schema_migrations(engine)
    with engine.connect() as conn:
        null_count = conn.execute(
            text("SELECT COUNT(*) FROM app_user WHERE is_active IS NULL")
        ).scalar()
        assert null_count == 0


def test_admin_endpoints_rbac_and_unauthenticated_blocked():
    """未認証は401、非adminロール（general/sales/creator/manager）は全admin APIで403となること"""
    # 未認証
    for method, path, body in [
        ("GET", "/api/users/departments", None),
        ("GET", "/api/admin/users", None),
        ("POST", "/api/admin/users", {"name": "X", "email": "x@example.com", "role": "general"}),
        ("PUT", "/api/admin/users/1", {"name": "X"}),
        ("POST", "/api/admin/users/2/deactivate", {}),
        ("POST", "/api/admin/users/2/reactivate", None),
        ("POST", "/api/admin/users/2/reset-password", {}),
        ("GET", "/api/admin/audit-logs", None),
        ("GET", "/api/admin/audit-logs/export-csv", None),
    ]:
        res = client.request(method, path, json=body)
        assert res.status_code == 401, f"Expected 401 for {method} {path}, got {res.status_code}"

    # 非adminロールで403確認（general: sato, manager: yamada, creator, sales）
    sato_headers, _ = login_as(client, "sato@example.com")
    yamada_headers, _ = login_as(client, "yamada@example.com")
    creator_headers, _ = login_as(client, "creator@example.com")
    sales_headers, _ = login_as(client, "sales@example.com")

    # 認証済み一般ユーザーは部署一覧を取得可能
    dept_res = client.get("/api/users/departments", headers=sato_headers)
    assert dept_res.status_code == 200
    depts = dept_res.json()
    assert isinstance(depts, list)
    assert len(depts) > 0
    assert all(isinstance(d, str) and d.strip() == d and len(d) > 0 for d in depts)
    assert len(depts) == len(set(depts))

    for headers in (sato_headers, yamada_headers, creator_headers, sales_headers):
        for method, path, body in [
            ("GET", "/api/admin/users", None),
            ("POST", "/api/admin/users", {"name": "X", "email": "x@example.com", "role": "general"}),
            ("PUT", "/api/admin/users/2", {"name": "X"}),
            ("POST", "/api/admin/users/2/deactivate", {}),
            ("POST", "/api/admin/users/2/reactivate", None),
            ("POST", "/api/admin/users/2/reset-password", {}),
            ("GET", "/api/admin/audit-logs", None),
            ("GET", "/api/admin/audit-logs/export-csv", None),
        ]:
            res = client.request(method, path, headers=headers, json=body)
            assert res.status_code == 403, f"Expected 403 for {method} {path}, got {res.status_code}"
            assert "管理者権限が必要です" in res.json()["detail"]


def test_admin_user_lifecycle_and_audit_logs():
    """社員登録・更新・自己降格/自己無効化防止・退職無効化(JWT/PAT/アサイン/一覧遮断)・再有効化・PWリセット・監査ログ/CSVを一貫検証"""
    admin_headers, admin_user = login_as(client, "admin@example.com")
    admin_id = admin_user["id"]

    # 1. バリデーションエラー（8文字未満PW / 無効ロール）
    short_pw_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "name": "テスト太郎",
            "email": _unique_email("shortpw"),
            "role": "general",
            "initial_password": "short",
        },
    )
    assert short_pw_res.status_code == 400

    bad_role_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "name": "テスト太郎",
            "email": _unique_email("badrole"),
            "role": "superuser",
        },
    )
    assert bad_role_res.status_code == 400

    # 2. 新規社員登録（initial_password 未指定 -> 12文字自動生成）
    unique_dept = f"特殊監査テスト部_{uuid.uuid4().hex[:6]}"
    target_email = _unique_email("lifecycle")
    create_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "name": "ライフサイクル検証社員",
            "name_kana": "ライフサイクル ケンショウシャイン",
            "email": f"  {target_email.upper()}  ",
            "role": "sales",
            "department": unique_dept,
            "is_mentor": False,
            "teams_id": "lifecycle@example.onmicrosoft.com",
        },
    )
    assert create_res.status_code == 200, create_res.text
    created_data = create_res.json()
    gen_pw = created_data["generated_password"]
    assert isinstance(gen_pw, str) and len(gen_pw) == 12
    user_obj = created_data["user"]
    target_user_id = user_obj["id"]
    assert user_obj["email"] == target_email
    assert user_obj["name_kana"] == "ライフサイクル ケンショウシャイン"
    assert user_obj["role"] == "sales"
    assert user_obj["is_active"] is True
    assert user_obj["deactivated_at"] is None

    # メール重複登録は 409
    dup_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "name": "重複社員",
            "email": target_email,
            "role": "general",
        },
    )
    assert dup_res.status_code == 409

    # 明示的初期パスワード指定時は generated_password=None
    explicit_email = _unique_email("explicit")
    explicit_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={
            "name": "明示PW社員",
            "email": explicit_email,
            "role": "creator",
            "initial_password": "ValidPassword123",
        },
    )
    assert explicit_res.status_code == 200
    assert explicit_res.json()["generated_password"] is None
    _, _ = login_as(client, explicit_email, password="ValidPassword123")

    # 3. 作成した社員でログイン & PAT発行 & 稼働中アサイン & 過去記事を作成
    user_headers, _ = login_as(client, target_email, password=gen_pw)

    pat_res = client.post(
        "/api/mcp/tokens",
        headers=user_headers,
        json={"name": "lifecycle-pat", "expires_in_days": 30},
    )
    assert pat_res.status_code == 200
    plain_pat = pat_res.json()["plain_token"]
    pat_headers = {"Authorization": f"Bearer {plain_pat}"}
    assert client.get("/api/mcp/tools/verify", headers=pat_headers).status_code == 200

    # 過去記事（履歴データ）を作成
    article_res = client.post(
        "/api/articles",
        headers=user_headers,
        json={
            "title": "退職前ナレッジ記事",
            "content": "履歴保持確認用本文",
            "tags": ["テスト"],
        },
    )
    assert article_res.status_code == 200
    article_id = article_res.json()["id"]

    # DBへ稼働中アサインを1件作成（end_date=None）
    db = SessionLocal()
    try:
        proj = db.query(models.Project).first()
        assert proj is not None
        assign = models.ProjectAssignment(
            project_id=proj.id,
            user_id=target_user_id,
            status="active",
            allocation_percentage=50,
            role_name="営業担当",
            start_date=date.today() - timedelta(days=10),
            end_date=None,
        )
        db.add(assign)
        db.commit()
        db.refresh(assign)
        assignment_id = assign.id
    finally:
        db.close()

    # 部署一覧・/api/users・/api/talent・/api/admin/users に出現することを確認
    assert unique_dept in client.get("/api/users/departments", headers=admin_headers).json()
    assert any(u["id"] == target_user_id for u in client.get("/api/users", headers=admin_headers).json())
    assert any(
        u["id"] == target_user_id
        for u in client.get(f"/api/talent?department={unique_dept}", headers=admin_headers).json()
    )

    admin_list_res = client.get(
        f"/api/admin/users?keyword={target_email}",
        headers=admin_headers,
    )
    assert admin_list_res.status_code == 200
    list_data = admin_list_res.json()
    assert list_data["total_count"] >= list_data["active_count"] + list_data["inactive_count"]
    assert len(list_data["users"]) == 1
    assert list_data["users"][0]["active_pat_count"] == 1
    assert list_data["users"][0]["active_assignment_count"] == 1

    # 4. ユーザー属性更新 & 自己降格防止 400
    self_demote = client.put(
        f"/api/admin/users/{admin_id}",
        headers=admin_headers,
        json={"role": "general"},
    )
    assert self_demote.status_code == 400

    update_res = client.put(
        f"/api/admin/users/{target_user_id}",
        headers=admin_headers,
        json={
            "name": "ライフサイクル更新後",
            "name_kana": "ライフサイクル コウシンゴ",
            "role": "manager",
            "is_mentor": True,
        },
    )
    assert update_res.status_code == 200
    assert update_res.json()["name"] == "ライフサイクル更新後"
    assert update_res.json()["name_kana"] == "ライフサイクル コウシンゴ"
    assert update_res.json()["role"] == "manager"
    assert update_res.json()["is_mentor"] is True

    # ヨミガナ検索が /api/admin/users と /api/talent の双方でヒットすること
    kana_admin_res = client.get("/api/admin/users?keyword=コウシンゴ", headers=admin_headers)
    assert kana_admin_res.status_code == 200
    assert any(u["id"] == target_user_id for u in kana_admin_res.json()["users"])
    kana_talent_res = client.get("/api/talent?keyword=コウシンゴ", headers=admin_headers)
    assert kana_talent_res.status_code == 200
    assert any(u["id"] == target_user_id for u in kana_talent_res.json())

    # 他ユーザーのメールへ変更しようとすると409
    dup_update = client.put(
        f"/api/admin/users/{target_user_id}",
        headers=admin_headers,
        json={"email": "sato@example.com"},
    )
    assert dup_update.status_code == 409

    # 5. 自己無効化防止 400
    self_deact = client.post(
        f"/api/admin/users/{admin_id}/deactivate",
        headers=admin_headers,
        json={"end_active_assignments": True},
    )
    assert self_deact.status_code == 400

    # 6. 論理無効化（PAT自動失効 + 稼働中アサイン終了）
    deact_res = client.post(
        f"/api/admin/users/{target_user_id}/deactivate",
        headers=admin_headers,
        json={"end_active_assignments": True},
    )
    assert deact_res.status_code == 200, deact_res.text
    deact_data = deact_res.json()
    assert deact_data["user"]["is_active"] is False
    assert deact_data["user"]["deactivated_at"] is not None
    assert deact_data["revoked_token_count"] == 1
    assert deact_data["ended_assignment_count"] == 1

    # ログイン拒否 403
    login_blocked = client.post(
        "/api/auth/login",
        json={"email": target_email, "password": gen_pw},
    )
    assert login_blocked.status_code == 403
    assert "無効化されています" in login_blocked.json()["detail"]

    # 既存 JWT 即時遮断 401
    assert client.get("/api/auth/me", headers=user_headers).status_code == 401
    assert client.get("/api/users", headers=user_headers).status_code == 401

    # get_current_user_optional も None を返すこと
    db = SessionLocal()
    try:
        raw_token = user_headers["Authorization"].split(" ", 1)[1]
        assert get_current_user_optional(token=raw_token, db=db) is None
    finally:
        db.close()

    # 既存 PAT 即時遮断 401
    assert client.get("/api/mcp/tools/verify", headers=pat_headers).status_code == 401

    # /api/users, /api/talent, /api/users/departments から除外
    assert not any(
        u["id"] == target_user_id for u in client.get("/api/users", headers=admin_headers).json()
    )
    assert not any(
        u["id"] == target_user_id
        for u in client.get(f"/api/talent?department={unique_dept}", headers=admin_headers).json()
    )
    assert unique_dept not in client.get("/api/users/departments", headers=admin_headers).json()

    # include_inactive=false 時は admin 一覧から除外、true 時は表示
    assert len(
        client.get(
            f"/api/admin/users?keyword={target_email}&include_inactive=false",
            headers=admin_headers,
        ).json()["users"]
    ) == 0
    assert len(
        client.get(
            f"/api/admin/users?keyword={target_email}&include_inactive=true",
            headers=admin_headers,
        ).json()["users"]
    ) == 1

    # 履歴データ（アサインended化・過去記事）は削除されないこと
    db = SessionLocal()
    try:
        assign_row = (
            db.query(models.ProjectAssignment)
            .filter(models.ProjectAssignment.id == assignment_id)
            .first()
        )
        assert assign_row is not None
        assert assign_row.status == "ended"
        assert assign_row.end_date == date.today()

        art_row = db.query(models.Article).filter(models.Article.id == article_id).first()
        assert art_row is not None
    finally:
        db.close()

    # 7. 再有効化（PATは自動復活しない）
    react_res = client.post(
        f"/api/admin/users/{target_user_id}/reactivate",
        headers=admin_headers,
    )
    assert react_res.status_code == 200
    assert react_res.json()["is_active"] is True
    assert react_res.json()["deactivated_at"] is None

    # 再有効化後も失効済み PAT は引き続き 401
    assert client.get("/api/mcp/tools/verify", headers=pat_headers).status_code == 401

    # ログイン復活 & 一覧復活
    _, _ = login_as(client, target_email, password=gen_pw)
    assert unique_dept in client.get("/api/users/departments", headers=admin_headers).json()

    # 8. 一時パスワード再発行
    short_reset = client.post(
        f"/api/admin/users/{target_user_id}/reset-password",
        headers=admin_headers,
        json={"new_password": "123"},
    )
    assert short_reset.status_code == 400

    reset_res = client.post(
        f"/api/admin/users/{target_user_id}/reset-password",
        headers=admin_headers,
        json={},
    )
    assert reset_res.status_code == 200
    new_pw = reset_res.json()["generated_password"]
    assert isinstance(new_pw, str) and len(new_pw) == 12
    assert new_pw != gen_pw

    # 旧PWでは401、新PWでログイン成功
    old_login = client.post("/api/auth/login", json={"email": target_email, "password": gen_pw})
    assert old_login.status_code == 401
    _, _ = login_as(client, target_email, password=new_pw)

    # 9. 監査ログ検索・集計 & UTF-8 BOM CSV エクスポート
    today_str = date.today().isoformat()
    audit_res = client.get(
        f"/api/admin/audit-logs?target_entity=user&keyword={target_email}&date_from={today_str}&date_to={today_str}&limit=20&offset=0",
        headers=admin_headers,
    )
    assert audit_res.status_code == 200, audit_res.text
    audit_data = audit_res.json()
    recorded_actions = {log["action"] for log in audit_data["logs"]}
    assert {
        "ADMIN_CREATE_USER",
        "ADMIN_DEACTIVATE_USER",
        "ADMIN_REACTIVATE_USER",
        "ADMIN_RESET_PASSWORD",
    }.issubset(recorded_actions)
    assert "ADMIN_CREATE_USER" in audit_data["available_actions"]
    assert "ADMIN_UPDATE_USER" in audit_data["available_actions"]
    assert "user" in audit_data["available_entities"]
    assert audit_data["logs"][0]["operator_name"] == admin_user["name"]
    assert audit_data["logs"][0]["operator_email"] == admin_user["email"]

    csv_res = client.get(
        f"/api/admin/audit-logs/export-csv?target_entity=user&keyword={target_email}",
        headers=admin_headers,
    )
    assert csv_res.status_code == 200
    assert csv_res.headers.get("content-disposition") == 'attachment; filename="currere_audit_logs.csv"'
    assert csv_res.content.startswith(b"\xef\xbb\xbf")
    csv_text = csv_res.content.decode("utf-8-sig")
    assert "ADMIN_CREATE_USER" in csv_text
    assert target_email in csv_text


def test_deactivate_keeps_assignments_when_flag_false():
    """end_active_assignments=false の場合は稼働中アサインが維持されること"""
    admin_headers, _ = login_as(client, "admin@example.com")
    email = _unique_email("keepassign")
    create_res = client.post(
        "/api/admin/users",
        headers=admin_headers,
        json={"name": "アサイン維持社員", "email": email, "role": "general"},
    )
    assert create_res.status_code == 200
    uid = create_res.json()["user"]["id"]

    db = SessionLocal()
    try:
        proj = db.query(models.Project).first()
        assert proj is not None
        assign = models.ProjectAssignment(
            project_id=proj.id,
            user_id=uid,
            status="active",
            allocation_percentage=30,
            role_name="開発",
            start_date=date.today(),
        )
        db.add(assign)
        db.commit()
        db.refresh(assign)
        assign_id = assign.id
    finally:
        db.close()

    deact = client.post(
        f"/api/admin/users/{uid}/deactivate",
        headers=admin_headers,
        json={"end_active_assignments": False},
    )
    assert deact.status_code == 200
    assert deact.json()["ended_assignment_count"] == 0

    db = SessionLocal()
    try:
        row = (
            db.query(models.ProjectAssignment)
            .filter(models.ProjectAssignment.id == assign_id)
            .first()
        )
        assert row is not None
        assert row.status == "active"
    finally:
        db.close()
