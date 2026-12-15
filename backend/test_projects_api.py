from datetime import date, timedelta
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text

from app.main import app, run_schema_migrations
from app.database import SessionLocal, Base
from app import models

client = TestClient(app)


def _login(email: str, password: str = "password123") -> tuple[dict, dict]:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, f"Login failed for {email}: {res.text}"
    data = res.json()
    return {"Authorization": f"Bearer {data['access_token']}"}, data["user"]


def test_projects_seeded_and_rbac_isolation():
    sales_headers, sales = _login("sales@example.com")
    sato_headers, sato = _login("sato@example.com")
    creator_headers, creator = _login("creator@example.com")

    # 1. 一般社員・作成者はアカウント管理・全社案件一覧へアクセス不可 (403)
    for headers in (sato_headers, creator_headers):
        assert client.get("/api/projects", headers=headers).status_code == 403
        assert client.get("/api/accounts", headers=headers).status_code == 403
        assert (
            client.post("/api/accounts", headers=headers, json={"name": "不正アカウント", "importance": "S"}).status_code
            == 403
        )

    # 2. 営業・管理職・管理者はアカウントツリー＆全社案件ダッシュボードを取得可能
    res_sales = client.get("/api/projects", headers=sales_headers)
    assert res_sales.status_code == 200
    dash = res_sales.json()
    assert dash["kpis"]["account_count"] >= 4
    assert dash["kpis"]["high_importance_account_count"] >= 2
    assert len(dash["accounts"]) >= 4
    assert len(dash["projects"]) >= 5

    importances = {p["importance"] for p in dash["projects"]}
    assert {"S", "A", "B", "C"}.issubset(importances)

    # 1 Account -> N Projects（株式会社アークリテール配下に2件、アカウントSと案件S/Bの独立重要度）
    acc_by_name = {a["name"]: a for a in dash["accounts"]}
    assert "株式会社アークリテール" in acc_by_name
    arc = acc_by_name["株式会社アークリテール"]
    assert arc["importance"] == "S"
    assert arc["project_count"] >= 2
    arc_proj_names = {p["name"]: p for p in arc["projects"]}
    assert "次世代ECクラウド基盤モダナイゼーション" in arc_proj_names
    assert "店舗POSレジ・決済連携保守" in arc_proj_names
    assert arc_proj_names["次世代ECクラウド基盤モダナイゼーション"]["importance"] == "S"
    assert arc_proj_names["店舗POSレジ・決済連携保守"]["importance"] == "B"

    # 自社アカウントが存在すること
    assert any(a["is_inhouse"] is True for a in dash["accounts"])

    # シードされた佐藤の兼務 (60% + 40% = 100%) / 鈴木の過負荷 (50% + 70% = 120%) / 新人の待機を確認
    util_by_email = {m["email"]: m for m in dash["member_utilizations"]}
    assert util_by_email["sato@example.com"]["total_allocation_pct"] >= 100
    assert util_by_email["suzuki@example.com"]["availability_status"] == "overloaded"
    assert util_by_email["newcomer@example.com"]["availability_status"] == "bench"

    # 3. 一般社員・作成者が /api/projects/my を呼ぶと account_name は返り、重要度・金額は必ず None
    for headers, u in ((sato_headers, sato), (creator_headers, creator)):
        res_my = client.get("/api/projects/my", headers=headers)
        assert res_my.status_code == 200
        my_data = res_my.json()
        all_my = my_data["active_assignments"] + my_data["planned_assignments"] + my_data["ended_assignments"]
        assert len(all_my) >= 1
        for a in all_my:
            assert a["user_id"] == u["id"]
            assert a["account_name"]
            assert a["account_importance"] is None
            assert a["project_importance"] is None
            assert a["billing_unit_price"] is None
            assert a["cost_unit_price"] is None

    # 4. 一般社員が /api/users/{id} (自分自身) を呼ぶと account_name は返り、importance 系は None
    self_prof_res = client.get(f"/api/users/{sato['id']}?viewer_id={sato['id']}", headers=sato_headers)
    assert self_prof_res.status_code == 200
    self_summary = self_prof_res.json()["assignment_summary"]
    assert self_summary is not None
    assert len(self_summary["active_projects"]) >= 2
    for ap in self_summary["active_projects"]:
        assert ap["account_name"]
        assert ap["account_importance"] is None
        assert ap["importance"] is None

    # 営業・管理職が /api/users/{id} を呼ぶと importance 系も取得可能
    mgr_prof_res = client.get(f"/api/users/{sato['id']}?viewer_id={sales['id']}", headers=sales_headers)
    assert mgr_prof_res.status_code == 200
    mgr_summary = mgr_prof_res.json()["assignment_summary"]
    assert mgr_summary is not None
    for ap in mgr_summary["active_projects"]:
        assert ap["account_name"]
        assert ap["account_importance"] in ("S", "A", "B", "C")
        assert ap["importance"] in ("S", "A", "B", "C")


def test_account_crud_hierarchy_and_filters():
    admin_headers, _ = _login("admin@example.com")
    sales_headers, sales = _login("sales@example.com")

    created_account_id = None
    created_p1_id = None
    created_p2_id = None

    try:
        # 1. アカウント作成
        acc_res = client.post(
            "/api/accounts",
            headers=sales_headers,
            json={
                "name": "テスト階層確認株式会社",
                "importance": "A",
                "industry": "情報通信・IT",
                "is_inhouse": False,
                "sales_owner_id": sales["id"],
                "location": "東京都渋谷区",
                "website_url": "https://example.invalid",
                "description": "アカウント階層テスト用",
                "internal_notes": "テスト社内メモ",
            },
        )
        assert acc_res.status_code == 200, acc_res.text
        acc = acc_res.json()
        created_account_id = acc["id"]
        assert acc["importance"] == "A"

        # 2. 重複アカウント名は 400
        dup_res = client.post(
            "/api/accounts",
            headers=sales_headers,
            json={"name": "テスト階層確認株式会社", "importance": "B"},
        )
        assert dup_res.status_code == 400

        # 3. 存在しない account_id で案件作成は 404
        bad_proj = client.post(
            "/api/projects",
            headers=sales_headers,
            json={"account_id": 9999999, "name": "不正アカウント案件", "importance": "B"},
        )
        assert bad_proj.status_code == 404

        # 4. 同一アカウント配下に重要度の異なる2案件を作成（industry 省略時は account.industry にフォールバック）
        p1_res = client.post(
            "/api/projects",
            headers=sales_headers,
            json={"account_id": created_account_id, "name": "配下案件その1", "importance": "S", "status": "active"},
        )
        assert p1_res.status_code == 200, p1_res.text
        p1 = p1_res.json()
        created_p1_id = p1["id"]
        assert p1["account_id"] == created_account_id
        assert p1["account_importance"] == "A"
        assert p1["importance"] == "S"
        assert p1["industry"] == "情報通信・IT"

        p2_res = client.post(
            "/api/projects",
            headers=sales_headers,
            json={"account_id": created_account_id, "name": "配下案件その2", "importance": "C", "status": "planned"},
        )
        assert p2_res.status_code == 200, p2_res.text
        created_p2_id = p2_res.json()["id"]

        # 5. GET /api/projects の account_id / account_importance フィルタ
        f_res = client.get(f"/api/projects?account_id={created_account_id}&account_importance=A", headers=sales_headers)
        assert f_res.status_code == 200
        f_dash = f_res.json()
        assert len(f_dash["accounts"]) == 1
        assert f_dash["accounts"][0]["id"] == created_account_id
        assert f_dash["accounts"][0]["project_count"] == 2
        assert len(f_dash["projects"]) == 2

        # 6. PUT /api/accounts/{id} で名称変更すると配下案件の client_name / account_name が同期される
        upd_res = client.put(
            f"/api/accounts/{created_account_id}",
            headers=admin_headers,
            json={"name": "改名テスト階層株式会社", "importance": "S"},
        )
        assert upd_res.status_code == 200, upd_res.text
        p1_detail = client.get(f"/api/projects/{created_p1_id}", headers=admin_headers).json()
        assert p1_detail["account_name"] == "改名テスト階層株式会社"
        assert p1_detail["client_name"] == "改名テスト階層株式会社"
        assert p1_detail["account_importance"] == "S"

        # 7. 配下案件があるアカウント削除は 400
        del_blocked = client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)
        assert del_blocked.status_code == 400

        # 8. 配下案件を削除後ならアカウント削除成功
        assert client.delete(f"/api/projects/{created_p1_id}", headers=admin_headers).status_code == 200
        created_p1_id = None
        assert client.delete(f"/api/projects/{created_p2_id}", headers=admin_headers).status_code == 200
        created_p2_id = None
        del_ok = client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)
        assert del_ok.status_code == 200
        created_account_id = None

    finally:
        if created_p1_id is not None:
            client.delete(f"/api/projects/{created_p1_id}", headers=admin_headers)
        if created_p2_id is not None:
            client.delete(f"/api/projects/{created_p2_id}", headers=admin_headers)
        if created_account_id is not None:
            client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)


def test_project_crud_nn_assignments_and_career_import():
    admin_headers, admin = _login("admin@example.com")
    sato_headers, sato = _login("sato@example.com")
    yamada_headers, yamada = _login("yamada@example.com")
    sales_headers, sales = _login("sales@example.com")

    skills_res = client.get("/api/skills", headers=sales_headers)
    assert skills_res.status_code == 200
    all_skills = skills_res.json()
    skill_ids = [s["id"] for s in all_skills[:3]]
    assert len(skill_ids) >= 2

    created_account_id = None
    created_project_id = None
    created_history_id = None
    today = date.today()

    try:
        acc_res = client.post(
            "/api/accounts",
            headers=sales_headers,
            json={"name": "秘密のテスト株式会社", "importance": "A", "industry": "情報通信・IT"},
        )
        assert acc_res.status_code == 200, acc_res.text
        created_account_id = acc_res.json()["id"]

        # 1. 一般社員による案件作成は 403
        forbidden_create = client.post(
            "/api/projects",
            headers=sato_headers,
            json={"account_id": created_account_id, "name": "不正作成テスト", "importance": "S"},
        )
        assert forbidden_create.status_code == 403

        # 2. 営業/管理者による複数技術・重要度S案件の新規作成
        create_res = client.post(
            "/api/projects",
            headers=sales_headers,
            json={
                "account_id": created_account_id,
                "name": "E2Eテスト用クラウド移行案件",
                "industry": "情報通信・IT",
                "importance": "S",
                "status": "active",
                "contract_type": "ses",
                "work_style": "remote",
                "location": "フルリモート",
                "start_date": str(today - timedelta(days=30)),
                "end_date": str(today + timedelta(days=40)),
                "contract_amount": 12000000,
                "sales_owner_id": sales["id"],
                "manager_id": yamada["id"],
                "skill_ids": skill_ids,
                "custom_technologies": ["FastMCP", "Cloud Run", "PostgreSQL 16"],
                "environment": "GCP / Cloud Run / Cloud SQL",
                "description": "統合テスト用の検証プロジェクトです。",
                "internal_notes": "社外秘メモ：単価交渉中",
            },
        )
        assert create_res.status_code == 200, create_res.text
        proj = create_res.json()
        created_project_id = proj["id"]
        assert proj["account_id"] == created_account_id
        assert proj["account_name"] == "秘密のテスト株式会社"
        assert proj["account_importance"] == "A"
        assert proj["importance"] == "S"
        assert len(proj["skills"]) == len(skill_ids)
        assert "FastMCP" in proj["custom_technologies"]
        assert proj["internal_notes"] == "社外秘メモ：単価交渉中"

        # 3. 1案件に複数人アサイン（佐藤 25% + 山田 20%）
        assign1_res = client.post(
            f"/api/projects/{created_project_id}/assignments",
            headers=sales_headers,
            json={
                "user_id": sato["id"],
                "status": "active",
                "allocation_percentage": 25,
                "role_name": "テックリード",
                "phases": ["要件定義", "基本設計", "製造"],
                "start_date": str(today - timedelta(days=30)),
                "end_date": str(today + timedelta(days=40)),
                "billing_unit_price": 900000,
                "cost_unit_price": 600000,
                "work_memo": "初期構築メモ",
            },
        )
        assert assign1_res.status_code == 200, assign1_res.text
        a1 = assign1_res.json()
        assert a1["is_releasing_soon"] is True  # 40日後 <= 60日

        assign2_res = client.post(
            f"/api/projects/{created_project_id}/assignments",
            headers=admin_headers,
            json={
                "user_id": yamada["id"],
                "status": "active",
                "allocation_percentage": 20,
                "role_name": "PM",
                "phases": ["プロジェクト管理"],
                "start_date": str(today - timedelta(days=30)),
                "end_date": str(today + timedelta(days=40)),
                "billing_unit_price": 1000000,
                "cost_unit_price": 700000,
            },
        )
        assert assign2_res.status_code == 200, assign2_res.text

        # 案件詳細で複数人＋金額自動集計を確認
        detail_res = client.get(f"/api/projects/{created_project_id}", headers=admin_headers)
        assert detail_res.status_code == 200
        detail = detail_res.json()
        assert detail["active_member_count"] == 2
        assert detail["total_allocation_fte"] == 0.45
        assert detail["monthly_revenue_estimate"] == 425000
        assert detail["monthly_cost_estimate"] == 290000
        assert detail["monthly_gross_profit"] == 135000

        # 4. 本人による業務メモ・担当フェーズ更新（OK・重要度と金額は None）＆ 他人の更新は拒否（403）
        self_upd = client.patch(
            f"/api/projects/assignments/{a1['id']}/self-note",
            headers=sato_headers,
            json={"work_memo": "本人が追記した実務メモ", "phases": ["基本設計", "詳細設計", "製造", "テスト"]},
        )
        assert self_upd.status_code == 200
        self_upd_json = self_upd.json()
        assert self_upd_json["work_memo"] == "本人が追記した実務メモ"
        assert self_upd_json["account_name"] == "秘密のテスト株式会社"
        assert self_upd_json["account_importance"] is None
        assert self_upd_json["project_importance"] is None
        assert self_upd_json["billing_unit_price"] is None
        assert self_upd_json["cost_unit_price"] is None

        other_upd = client.patch(
            f"/api/projects/assignments/{assign2_res.json()['id']}/self-note",
            headers=sato_headers,
            json={"work_memo": "勝手に書き換え"},
        )
        assert other_upd.status_code == 403

        # 5. 業務経歴書へのワンクリック取り込み（顧客実名/アカウント名が絶対に含まれないこと）
        imp_res = client.post(
            f"/api/users/{sato['id']}/career-sheet/import-assignment/{a1['id']}",
            headers=sato_headers,
        )
        assert imp_res.status_code == 200, imp_res.text
        imported = imp_res.json()
        created_history_id = imported["id"]
        assert imported["project_title"] == "E2Eテスト用クラウド移行案件"
        assert "秘密のテスト株式会社" not in str(imported)
        assert "FastMCP" in (imported["languages_tools"] or "")
        assert "本人が追記した実務メモ" in imported["project_summary"]
        assert "テスト" in imported["phases"]

        # 6. タレント検索連携（管理職は稼働状況フィルタ＆サマリ閲覧可、一般社員は他者のサマリ秘匿）
        t_mgr = client.get(
            f"/api/talent?viewer_id={yamada['id']}&project_id={created_project_id}",
            headers=yamada_headers,
        )
        assert t_mgr.status_code == 200
        mgr_emails = {u["email"] for u in t_mgr.json()}
        assert "sato@example.com" in mgr_emails
        assert "yamada@example.com" in mgr_emails
        for u in t_mgr.json():
            assert u["assignment_summary"] is not None

        t_gen = client.get(
            f"/api/talent?viewer_id={sato['id']}&project_id={created_project_id}",
            headers=sato_headers,
        )
        assert t_gen.status_code == 200
        for u in t_gen.json():
            if u["id"] != sato["id"]:
                assert u["assignment_summary"] is None

    finally:
        if created_history_id is not None:
            db = SessionLocal()
            try:
                hist = db.query(models.UserProjectHistory).filter(models.UserProjectHistory.id == created_history_id).first()
                if hist:
                    db.delete(hist)
                    db.commit()
            finally:
                db.close()
        if created_project_id is not None:
            client.delete(f"/api/projects/{created_project_id}", headers=admin_headers)
        if created_account_id is not None:
            client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)


def test_schema_migration_backfills_legacy_projects_without_account_id(tmp_path):
    db_file = tmp_path / "legacy_projects.db"
    test_engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})

    # account_id を持たない旧 project テーブルを作成
    Base.metadata.tables["job_type"].create(bind=test_engine)
    Base.metadata.tables["app_user"].create(bind=test_engine)
    with test_engine.begin() as conn:
        conn.execute(
            text(
                """
                CREATE TABLE project (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    name VARCHAR(150) NOT NULL,
                    client_name VARCHAR(150),
                    industry VARCHAR(100),
                    importance VARCHAR(10) NOT NULL DEFAULT 'B',
                    status VARCHAR(20) NOT NULL DEFAULT 'active',
                    contract_type VARCHAR(30) NOT NULL DEFAULT 'ses',
                    work_style VARCHAR(20) NOT NULL DEFAULT 'hybrid',
                    sales_owner_id INTEGER
                )
                """
            )
        )
        conn.execute(
            text(
                """
                INSERT INTO project (name, client_name, industry, importance)
                VALUES
                    ('レガシー案件A', 'レガシー顧客株式会社', '製造・物流', 'A'),
                    ('レガシー社内案件', '自社プロダクト', '情報通信・IT', 'C'),
                    ('レガシー社名空案件', '', '情報通信・IT', 'B')
                """
            )
        )

    # 1回目: project.account_id を ALTER で追加
    run_schema_migrations(test_engine)
    # client_account テーブルを新規作成
    Base.metadata.tables["client_account"].create(bind=test_engine)
    # 2回目: client_account を自動生成し project.account_id をバックフィル
    run_schema_migrations(test_engine)

    with test_engine.connect() as conn:
        accounts = conn.execute(text("SELECT id, name, is_inhouse FROM client_account ORDER BY id ASC")).mappings().all()
        acc_by_name = {a["name"]: a for a in accounts}
        assert "レガシー顧客株式会社" in acc_by_name
        assert bool(acc_by_name["レガシー顧客株式会社"]["is_inhouse"]) is False
        assert "自社プロダクト" in acc_by_name
        assert bool(acc_by_name["自社プロダクト"]["is_inhouse"]) is True
        assert "自社（社内）" in acc_by_name
        assert bool(acc_by_name["自社（社内）"]["is_inhouse"]) is True

        null_cnt = conn.execute(text("SELECT COUNT(*) FROM project WHERE account_id IS NULL")).scalar()
        assert null_cnt == 0
    test_engine.dispose()
