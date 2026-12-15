"""
マスタ管理 CRUD API・RBAC・参照系 API・シード冪等性・感謝バッジ文言の統合テスト
"""

from fastapi.testclient import TestClient

from app import models
from app.core.database import SessionLocal
from app.main import app
from app.seeds.masters import seed_master_data
from conftest import login_as

client = TestClient(app)


def test_master_seed_initial_data_and_idempotency():
    """初期シードで部署・汎用選択肢が投入され、再実行しても重複・上書きされないこと"""
    db = SessionLocal()
    try:
        seed_master_data(db)
        depts_before = db.query(models.Department).count()
        phases_before = (
            db.query(models.MasterOption)
            .filter(models.MasterOption.category_key == "project_phase")
            .count()
        )
        industries_before = (
            db.query(models.MasterOption)
            .filter(models.MasterOption.category_key == "industry")
            .count()
        )
        roles_before = (
            db.query(models.MasterOption)
            .filter(models.MasterOption.category_key == "project_role")
            .count()
        )

        assert depts_before >= 6
        assert phases_before == 19
        assert industries_before == 10
        assert roles_before == 11

        # 2回目実行でも件数が変わらない（冪等）
        seed_master_data(db)
        assert db.query(models.Department).count() == depts_before
        assert (
            db.query(models.MasterOption)
            .filter(models.MasterOption.category_key == "project_phase")
            .count()
            == phases_before
        )
    finally:
        db.close()


def test_master_endpoints_rbac():
    """未認証401・一般/営業/作成者403・管理職/管理者200であること"""
    # 未認証は401
    assert client.get("/api/masters/options").status_code == 401
    assert client.get("/api/admin/masters/departments").status_code == 401

    sato_h, _ = login_as(client, "sato@example.com")
    sales_h, _ = login_as(client, "sales@example.com")
    creator_h, _ = login_as(client, "creator@example.com")
    yamada_h, _ = login_as(client, "yamada@example.com")
    admin_h, _ = login_as(client, "admin@example.com")

    # 参照APIは一般ロールでも200
    assert client.get("/api/masters/options", headers=sato_h).status_code == 200
    assert client.get("/api/users/departments", headers=sato_h).status_code == 200

    admin_get_paths = [
        "/api/admin/masters/departments",
        "/api/admin/masters/certifications",
        "/api/admin/masters/tracks",
        "/api/admin/masters/study-groups",
        "/api/admin/masters/options",
    ]
    for path in admin_get_paths:
        for h in (sato_h, sales_h, creator_h):
            res = client.get(path, headers=h)
            assert res.status_code == 403, f"Expected 403 for {path}, got {res.status_code}"
        for h in (yamada_h, admin_h):
            res = client.get(path, headers=h)
            assert res.status_code == 200, f"Expected 200 for {path}, got {res.status_code}"

    # 書き込み系RBAC
    assert (
        client.post(
            "/api/admin/masters/departments",
            headers=sato_h,
            json={"name": "権限なしテスト部署"},
        ).status_code
        == 403
    )


def test_public_master_options_and_departments_ordering():
    """GET /api/masters/options と GET /api/users/departments の並び順・無効除外・未登録部署フォールバック"""
    admin_h, _ = login_as(client, "admin@example.com")
    sato_h, _ = login_as(client, "sato@example.com")

    # 無効オプションを作成し、デフォルトでは除外され include_inactive=true で含まれることを確認
    opt_res = client.post(
        "/api/admin/masters/options",
        headers=admin_h,
        json={
            "category_key": "industry",
            "label": "宇宙・航空テスト",
            "sort_order": 999,
            "is_active": False,
        },
    )
    assert opt_res.status_code == 200
    opt_id = opt_res.json()["id"]

    try:
        active_opts = client.get(
            "/api/masters/options?category_key=industry", headers=sato_h
        ).json()
        assert all(o["is_active"] is True for o in active_opts)
        assert all(o["id"] != opt_id for o in active_opts)

        all_opts = client.get(
            "/api/masters/options?category_key=industry&include_inactive=true",
            headers=sato_h,
        ).json()
        assert any(o["id"] == opt_id for o in all_opts)

        # 不正な category_key は 400
        bad_res = client.get("/api/masters/options?category_key=invalid_key", headers=sato_h)
        assert bad_res.status_code == 400
    finally:
        client.delete(f"/api/admin/masters/options/{opt_id}", headers=admin_h)

    # 部署マスタ順序と未登録部署の末尾追加確認
    d1 = client.post(
        "/api/admin/masters/departments",
        headers=admin_h,
        json={"name": "最優先テスト部", "sort_order": -100, "is_active": True},
    ).json()
    d2 = client.post(
        "/api/admin/masters/departments",
        headers=admin_h,
        json={"name": "無効テスト部", "sort_order": -50, "is_active": False},
    ).json()

    db = SessionLocal()
    temp_user = models.User(
        name="未登録部署ユーザー",
        email="unregistered_dept_user@example.com",
        role="general",
        department="ZZ未登録部署",
        is_active=True,
    )
    db.add(temp_user)
    db.commit()
    temp_uid = temp_user.id
    db.close()

    try:
        depts = client.get("/api/users/departments", headers=sato_h).json()
        assert depts[0] == "最優先テスト部"
        assert "無効テスト部" not in depts
        assert depts[-1] == "ZZ未登録部署"
    finally:
        db = SessionLocal()
        db.query(models.User).filter(models.User.id == temp_uid).delete()
        db.commit()
        db.close()
        client.delete(f"/api/admin/masters/departments/{d1['id']}", headers=admin_h)
        client.delete(f"/api/admin/masters/departments/{d2['id']}", headers=admin_h)


def test_department_crud_sync_users_and_delete_guard():
    """部署CRUD・重複409・社員所属リネーム一括反映・削除409ガード・監査ログ"""
    admin_h, _ = login_as(client, "admin@example.com")

    # 作成
    create_res = client.post(
        "/api/admin/masters/departments",
        headers=admin_h,
        json={"name": "テスト開発部_A", "sort_order": 50, "is_active": True},
    )
    assert create_res.status_code == 200
    dept_id = create_res.json()["id"]

    # 重複作成は409
    dup_res = client.post(
        "/api/admin/masters/departments",
        headers=admin_h,
        json={"name": "テスト開発部_A"},
    )
    assert dup_res.status_code == 409

    # 所属社員を作成
    db = SessionLocal()
    u = models.User(
        name="部署変更テスト社員",
        email="dept_sync_test@example.com",
        role="general",
        department="テスト開発部_A",
        is_active=True,
    )
    db.add(u)
    db.commit()
    uid = u.id
    db.close()

    try:
        # 一覧で user_count=1
        list_res = client.get("/api/admin/masters/departments", headers=admin_h).json()
        target = next(d for d in list_res if d["id"] == dept_id)
        assert target["user_count"] == 1

        # 所属社員がいるため削除は409
        del_fail = client.delete(f"/api/admin/masters/departments/{dept_id}", headers=admin_h)
        assert del_fail.status_code == 409

        # sync_users=True で名称変更すると社員の department も一括更新
        upd_res = client.put(
            f"/api/admin/masters/departments/{dept_id}",
            headers=admin_h,
            json={"name": "テスト開発部_B", "sync_users": True},
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["name"] == "テスト開発部_B"
        assert upd_res.json()["user_count"] == 1

        db = SessionLocal()
        refreshed_u = db.query(models.User).filter(models.User.id == uid).first()
        assert refreshed_u.department == "テスト開発部_B"
        # 社員を別部署へ移動させて削除可能にする
        refreshed_u.department = "第一システム開発部"
        db.commit()
        db.close()

        del_ok = client.delete(f"/api/admin/masters/departments/{dept_id}", headers=admin_h)
        assert del_ok.status_code == 200

        # 監査ログ確認
        logs_res = client.get(
            "/api/admin/audit-logs?target_entity=department&limit=20", headers=admin_h
        ).json()
        actions = {l["action"] for l in logs_res["logs"]}
        assert {"MASTER_CREATE_DEPARTMENT", "MASTER_UPDATE_DEPARTMENT", "MASTER_DELETE_DEPARTMENT"} <= actions
    finally:
        db = SessionLocal()
        db.query(models.User).filter(models.User.id == uid).delete()
        db.commit()
        db.close()


def test_certification_crud_and_delete_guard():
    """資格マスタCRUD・重複409・保有者あり削除409ガード"""
    yamada_h, _ = login_as(client, "yamada@example.com")
    admin_h, _ = login_as(client, "admin@example.com")

    # 既存資格（保有者あり）の削除は409
    certs = client.get("/api/admin/masters/certifications", headers=yamada_h).json()
    used_cert = next(c for c in certs if c["holder_count"] > 0)
    assert client.delete(
        f"/api/admin/masters/certifications/{used_cert['id']}", headers=yamada_h
    ).status_code == 409

    # 新規作成
    c_res = client.post(
        "/api/admin/masters/certifications",
        headers=yamada_h,
        json={"name": "テスト認定資格X", "issuer": "テスト協会"},
    )
    assert c_res.status_code == 200
    cid = c_res.json()["id"]

    # 重複は409
    assert (
        client.post(
            "/api/admin/masters/certifications",
            headers=yamada_h,
            json={"name": "テスト認定資格X"},
        ).status_code
        == 409
    )

    # 更新
    u_res = client.put(
        f"/api/admin/masters/certifications/{cid}",
        headers=yamada_h,
        json={"name": "テスト認定資格Y", "issuer": None},
    )
    assert u_res.status_code == 200
    assert u_res.json()["name"] == "テスト認定資格Y"
    assert u_res.json()["issuer"] is None

    # 削除
    d_res = client.delete(f"/api/admin/masters/certifications/{cid}", headers=yamada_h)
    assert d_res.status_code == 200

    logs_res = client.get(
        "/api/admin/audit-logs?target_entity=certification&limit=20", headers=admin_h
    ).json()
    actions = {l["action"] for l in logs_res["logs"]}
    assert {"MASTER_CREATE_CERTIFICATION", "MASTER_UPDATE_CERTIFICATION", "MASTER_DELETE_CERTIFICATION"} <= actions


def test_learning_track_crud_courses_reorder_and_delete_guard():
    """ラーニングトラックCRUD・コース順序置換・紐づけあり削除409ガード"""
    admin_h, _ = login_as(client, "admin@example.com")

    # 既存コースIDを取得
    cms_dash = client.get("/api/cms/dashboard", headers=admin_h).json()
    course_ids = [c["id"] for c in cms_dash["courses"][:2]]
    assert len(course_ids) >= 2

    t_res = client.post(
        "/api/admin/masters/tracks",
        headers=admin_h,
        json={
            "title": "テスト新規トラック",
            "description": "説明テスト",
            "icon_name": "cloud",
            "sort_order": 99,
            "is_published": False,
        },
    )
    assert t_res.status_code == 200
    tid = t_res.json()["id"]

    try:
        # 更新
        upd_res = client.put(
            f"/api/admin/masters/tracks/{tid}",
            headers=admin_h,
            json={"title": "テスト新規トラック改", "is_published": True},
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["title"] == "テスト新規トラック改"
        assert upd_res.json()["is_published"] is True

        # コース紐づけ置換（逆順）
        reversed_ids = list(reversed(course_ids))
        c_upd = client.put(
            f"/api/admin/masters/tracks/{tid}/courses",
            headers=admin_h,
            json={"course_ids": reversed_ids},
        )
        assert c_upd.status_code == 200
        returned_ids = [c["course_id"] for c in c_upd.json()["courses"]]
        assert returned_ids == reversed_ids

        # 紐づけ残存時は削除409
        assert client.delete(f"/api/admin/masters/tracks/{tid}", headers=admin_h).status_code == 409

        # コース紐づけ解除後に削除200
        clear_res = client.put(
            f"/api/admin/masters/tracks/{tid}/courses",
            headers=admin_h,
            json={"course_ids": []},
        )
        assert clear_res.status_code == 200
        assert clear_res.json()["courses"] == []
        assert client.delete(f"/api/admin/masters/tracks/{tid}", headers=admin_h).status_code == 200
    finally:
        # 念のための掃除
        client.put(
            f"/api/admin/masters/tracks/{tid}/courses",
            headers=admin_h,
            json={"course_ids": []},
        )
        client.delete(f"/api/admin/masters/tracks/{tid}", headers=admin_h)


def test_study_group_management_and_delete_guard():
    """勉強会グループ一覧(休止含む)・更新・イベントあり削除409・イベントなし削除200"""
    admin_h, admin_user = login_as(client, "admin@example.com")

    groups = client.get("/api/admin/masters/study-groups", headers=admin_h).json()
    assert len(groups) >= 1
    used_group = next(g for g in groups if g["event_count"] > 0)

    # イベント参照ありは409
    assert (
        client.delete(
            f"/api/admin/masters/study-groups/{used_group['id']}", headers=admin_h
        ).status_code
        == 409
    )

    # 休止・再開トグル確認
    orig_active = used_group["is_active"]
    toggled = client.put(
        f"/api/admin/masters/study-groups/{used_group['id']}",
        headers=admin_h,
        json={"is_active": False},
    )
    assert toggled.status_code == 200
    assert toggled.json()["is_active"] is False
    # 復元
    client.put(
        f"/api/admin/masters/study-groups/{used_group['id']}",
        headers=admin_h,
        json={"is_active": orig_active},
    )

    # イベントなしグループを作成して削除200確認（メンバー紐づけも削除される）
    db = SessionLocal()
    temp_g = models.StudyGroup(
        name="削除テストグループ",
        description="一時テスト用",
        leader_id=admin_user["id"],
        icon_name="users",
        is_active=True,
    )
    db.add(temp_g)
    db.flush()
    db.add(models.StudyGroupMember(group_id=temp_g.id, user_id=admin_user["id"], role="leader"))
    db.commit()
    gid = temp_g.id
    db.close()

    del_res = client.delete(f"/api/admin/masters/study-groups/{gid}", headers=admin_h)
    assert del_res.status_code == 200


def test_master_option_crud():
    """汎用選択肢マスタ CRUD・重複409"""
    yamada_h, _ = login_as(client, "yamada@example.com")

    res = client.post(
        "/api/admin/masters/options",
        headers=yamada_h,
        json={
            "category_key": "project_phase",
            "group_name": "IT・開発工程",
            "label": "性能チューニングテスト",
            "sort_order": 500,
            "is_active": True,
        },
    )
    assert res.status_code == 200
    oid = res.json()["id"]

    # 重複409
    assert (
        client.post(
            "/api/admin/masters/options",
            headers=yamada_h,
            json={
                "category_key": "project_phase",
                "label": "性能チューニングテスト",
            },
        ).status_code
        == 409
    )

    upd = client.put(
        f"/api/admin/masters/options/{oid}",
        headers=yamada_h,
        json={"label": "負荷テスト検証", "is_active": False},
    )
    assert upd.status_code == 200
    assert upd.json()["label"] == "負荷テスト検証"
    assert upd.json()["is_active"] is False

    admin_list = client.get(
        "/api/admin/masters/options?category_key=project_phase", headers=yamada_h
    ).json()
    assert any(o["id"] == oid and o["is_active"] is False for o in admin_list)

    assert client.delete(f"/api/admin/masters/options/{oid}", headers=yamada_h).status_code == 200


def test_mentor_gratitude_badge_labels_in_notification():
    """感謝バッジ送信時の通知文言に日本語ラベルが反映されること"""
    sato_h, _ = login_as(client, "sato@example.com")
    suzuki_h, suzuki_user = login_as(client, "suzuki@example.com")

    expected_labels = {
        "helpful": "的確な助言",
        "expert": "エキスパート",
        "kind": "親身なサポート",
        "inspiring": "刺激・モチベーション",
    }

    for badge_type, expected_ja in expected_labels.items():
        res = client.post(
            "/api/mentors/gratitude",
            headers=sato_h,
            json={
                "mentor_id": suzuki_user["id"],
                "badge_type": badge_type,
                "message": f"テスト感謝 ({badge_type})",
            },
        )
        assert res.status_code == 200

        notifs = client.get("/api/notifications", headers=suzuki_h).json()["notifications"]
        assert any(expected_ja in n["message"] for n in notifs), (
            f"Expected '{expected_ja}' in notification messages for {badge_type}"
        )
