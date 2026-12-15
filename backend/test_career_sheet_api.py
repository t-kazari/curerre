import io
from datetime import date
from urllib.parse import unquote
import openpyxl
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app import models, auth

client = TestClient(app)


def _login_headers(email: str, password: str = "password123") -> dict:
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, f"Login failed for {email}: {res.text}"
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


def _create_temp_user(email: str, name: str, role: str = "general") -> int:
    db = SessionLocal()
    try:
        existing = db.query(models.User).filter(models.User.email == email).first()
        if existing:
            db.delete(existing)
            db.commit()
        u = models.User(
            name=name,
            email=email,
            role=role,
            department="テスト検証部",
            hashed_password=auth.get_password_hash("password123"),
            onboarding_status="completed",
            login_count=1,
        )
        db.add(u)
        db.commit()
        db.refresh(u)
        return u.id
    finally:
        db.close()


def _cleanup_users(emails: list[str]):
    db = SessionLocal()
    try:
        users = db.query(models.User).filter(models.User.email.in_(emails)).all()
        uids = [u.id for u in users]
        if uids:
            db.query(models.UserSupervisor).filter(
                (models.UserSupervisor.subordinate_id.in_(uids))
                | (models.UserSupervisor.supervisor_id.in_(uids))
            ).delete(synchronize_session=False)
            db.query(models.AuditLog).filter(
                (models.AuditLog.operator_id.in_(uids)) | (models.AuditLog.target_id.in_(uids))
            ).delete(synchronize_session=False)
            for u in users:
                db.delete(u)
            db.commit()
    finally:
        db.close()


def test_sales_role_seeded_and_minimal_permissions():
    login_res = client.post("/api/auth/login", json={"email": "sales@example.com", "password": "password123"})
    assert login_res.status_code == 200
    sales_user = login_res.json()["user"]
    assert sales_user["role"] == "sales"
    sales_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}

    # タレント検索: 全社員に対して can_view_career_sheet=True、かつ他者の生スキル素点 (has_full_access) は False
    talent_res = client.get(f"/api/talent?viewer_id={sales_user['id']}", headers=sales_headers)
    assert talent_res.status_code == 200
    talents = talent_res.json()
    assert len(talents) >= 5
    sato_entry = next(t for t in talents if t["email"] == "sato@example.com")
    assert sato_entry["can_view_career_sheet"] is True
    assert sato_entry["has_full_access"] is False

    # 管理系APIはすべて 403 で遮断される（最小権限）
    assert client.get(f"/api/analytics/dashboard?viewer_id={sales_user['id']}", headers=sales_headers).status_code == 403
    assert client.get("/api/matrix/skills", headers=sales_headers).status_code == 403
    assert client.post(
        "/api/cms/skill-categories",
        json={"name": "不正カテゴリ", "sort_order": 99},
        headers=sales_headers,
    ).status_code == 403

    # 業務経歴書: 閲覧OK (can_edit=False)、編集は403
    cs_res = client.get(f"/api/users/{sato_entry['id']}/career-sheet", headers=sales_headers)
    assert cs_res.status_code == 200
    cs_data = cs_res.json()
    assert cs_data["can_view"] is True
    assert cs_data["can_edit"] is False
    assert cs_data["profile"]["initial"] == "K.S."
    assert len(cs_data["projects"]) >= 2

    put_res = client.put(
        f"/api/users/{sato_entry['id']}/career-sheet",
        json={"profile": {"full_name": "改ざんテスト"}, "career_skills": [], "projects": []},
        headers=sales_headers,
    )
    assert put_res.status_code == 403


def test_recursive_supervisor_multilevel_and_cycle_safe():
    emails = [
        "pytest_cs_leaf@example.com",
        "pytest_cs_mid@example.com",
        "pytest_cs_top@example.com",
        "pytest_cs_other@example.com",
    ]
    _cleanup_users(emails)
    leaf_id = _create_temp_user(emails[0], "階層 リーフ", "general")
    mid_id = _create_temp_user(emails[1], "階層 ミドル", "general")
    top_id = _create_temp_user(emails[2], "階層 トップ", "general")
    other_id = _create_temp_user(emails[3], "無関係 社員", "general")

    try:
        # 階層: leaf -> mid -> top さらに循環参照 top -> leaf を張る
        db = SessionLocal()
        db.add_all([
            models.UserSupervisor(subordinate_id=leaf_id, supervisor_id=mid_id),
            models.UserSupervisor(subordinate_id=mid_id, supervisor_id=top_id),
            models.UserSupervisor(subordinate_id=top_id, supervisor_id=leaf_id),  # 循環参照
        ])
        db.commit()
        db.close()

        mid_headers = _login_headers(emails[1])
        top_headers = _login_headers(emails[2])
        other_headers = _login_headers(emails[3])

        # 直属上長 (mid) -> 閲覧200, 編集403
        r_mid = client.get(f"/api/users/{leaf_id}/career-sheet", headers=mid_headers)
        assert r_mid.status_code == 200
        assert r_mid.json()["can_edit"] is False
        assert client.put(
            f"/api/users/{leaf_id}/career-sheet",
            json={"profile": {}, "career_skills": [], "projects": []},
            headers=mid_headers,
        ).status_code == 403

        # 2階層上長 (top) -> 循環参照があっても無限ループせず閲覧200, 編集403
        r_top = client.get(f"/api/users/{leaf_id}/career-sheet", headers=top_headers)
        assert r_top.status_code == 200
        assert r_top.json()["can_edit"] is False
        assert client.put(
            f"/api/users/{leaf_id}/career-sheet",
            json={"profile": {}, "career_skills": [], "projects": []},
            headers=top_headers,
        ).status_code == 403

        # タレント検索 (top 視点) でも N+1 なしで leaf/mid=True, other=False
        talent_top = client.get(f"/api/talent?viewer_id={top_id}", headers=top_headers).json()
        by_id = {t["id"]: t for t in talent_top}
        assert by_id[leaf_id]["can_view_career_sheet"] is True
        assert by_id[mid_id]["can_view_career_sheet"] is True
        assert by_id[other_id]["can_view_career_sheet"] is False

        # 無関係社員 (other) -> GET / PUT / Export すべて 403
        assert client.get(f"/api/users/{leaf_id}/career-sheet", headers=other_headers).status_code == 403
        assert client.put(
            f"/api/users/{leaf_id}/career-sheet",
            json={"profile": {}, "career_skills": [], "projects": []},
            headers=other_headers,
        ).status_code == 403
        assert client.get(
            f"/api/users/{leaf_id}/career-sheet/export?format=xlsx&masked=true",
            headers=other_headers,
        ).status_code == 403
        assert client.get(
            f"/api/users/{leaf_id}/career-sheet/export?format=pdf&masked=true",
            headers=other_headers,
        ).status_code == 403
    finally:
        _cleanup_users(emails)


def test_manager_view_only_and_admin_proxy_edit():
    email = "pytest_cs_proxy@example.com"
    _cleanup_users([email])
    uid = _create_temp_user(email, "代理編集 テスト", "general")
    try:
        mgr_headers = _login_headers("yamada@example.com")
        admin_headers = _login_headers("admin@example.com")

        # manager: 閲覧OK / 編集403
        r_mgr = client.get(f"/api/users/{uid}/career-sheet", headers=mgr_headers)
        assert r_mgr.status_code == 200
        assert r_mgr.json()["can_edit"] is False
        assert client.put(
            f"/api/users/{uid}/career-sheet",
            json={"profile": {"company_name": "NG社"}, "career_skills": [], "projects": []},
            headers=mgr_headers,
        ).status_code == 403

        # admin: 閲覧OK (can_edit=True) ＆ 代理編集 200
        r_adm = client.get(f"/api/users/{uid}/career-sheet", headers=admin_headers)
        assert r_adm.status_code == 200
        assert r_adm.json()["can_edit"] is True

        put_adm = client.put(
            f"/api/users/{uid}/career-sheet",
            json={
                "profile": {
                    "company_name": "株式会社テスト代理",
                    "full_name": "代理編集 テスト",
                    "initial": "T.D.",
                    "address_prefecture": "東京都",
                },
                "career_skills": [],
                "projects": [],
            },
            headers=admin_headers,
        )
        assert put_adm.status_code == 200
        assert put_adm.json()["profile"]["company_name"] == "株式会社テスト代理"
        assert put_adm.json()["profile"]["initial"] == "T.D."
    finally:
        _cleanup_users([email])


def test_career_sheet_bulk_save_calculations_and_export_masking_and_audit():
    email = "pytest_cs_export@example.com"
    _cleanup_users([email])
    uid = _create_temp_user(email, "架空 太郎", "general")

    try:
        self_headers = _login_headers(email)
        sales_headers = _login_headers("sales@example.com")

        # 既存資格・スキルを取得して紐付け
        skills = client.get("/api/skills", headers=self_headers).json()
        certs = client.get("/api/certifications", headers=self_headers).json()
        assert len(skills) >= 1 and len(certs) >= 1
        target_skill = skills[0]
        target_cert = certs[0]

        db = SessionLocal()
        db.add(models.UserCertification(user_id=uid, certification_id=target_cert["id"], acquired_date=date(2024, 4, 1)))
        db.commit()
        db.close()

        # 終了年月 < 開始年月 のバリデーションエラー確認 (400)
        bad_put = client.put(
            f"/api/users/{uid}/career-sheet",
            json={
                "profile": {},
                "career_skills": [],
                "projects": [
                    {
                        "sort_order": 0,
                        "start_ym": "2024-06",
                        "end_ym": "2024-04",
                        "project_summary": "不正期間テスト",
                    }
                ],
            },
            headers=self_headers,
        )
        assert bad_put.status_code == 400

        # 一括保存（正常系）
        payload = {
            "profile": {
                "company_name": "株式会社架空ソリューションズ",
                "full_name": "架空 太郎",
                "full_name_kana": "カクウ タロウ",
                "initial": "T.K.",
                "employee_code": "EMP-9999",
                "gender": "男性",
                "birth_date": "1995-05-10",
                "address_prefecture": "大阪府",
                "address_detail": "大阪市中央区秘密町9-9-9",
                "nearest_station": "大阪メトロ本町駅",
                "education": "架空大学 情報学部 卒",
                "career_start_ym": "2021-04",
                "self_pr": "フロントエンド・バックエンド双方の設計開発経験があります。",
            },
            "career_skills": [
                {
                    "skill_id": target_skill["id"],
                    "skill_name": target_skill["name"],
                    "category_name": "プログラミング言語",
                    "experience_years": 3.5,
                    "note": "実務メイン",
                    "is_visible": True,
                    "sort_order": 0,
                },
                {
                    "skill_id": None,
                    "skill_name": "非表示テストスキル",
                    "category_name": "その他",
                    "experience_years": 1.0,
                    "note": "出力非表示",
                    "is_visible": False,
                    "sort_order": 1,
                },
            ],
            "projects": [
                {
                    "sort_order": 0,
                    "start_ym": "2024-04",
                    "end_ym": "2024-06",
                    "industry": "金融",
                    "project_title": "勘定系APIモダナイズ",
                    "project_summary": "マイクロサービスAPI設計とテスト自動化を担当",
                    "environment": "AWS / PostgreSQL",
                    "languages_tools": "Python, FastAPI, Docker",
                    "role_name": "SE",
                    "team_size": "6名",
                    "phases": ["基本設計", "詳細設計", "製造", "テスト"],
                },
                {
                    "sort_order": 1,
                    "start_ym": "2023-04",
                    "end_ym": "2024-03",
                    "industry": "法人営業支援",
                    "project_title": "CRM導入コンサルティング",
                    "project_summary": "業務フロー改善と営業提案資料標準化を実施",
                    "environment": None,
                    "languages_tools": None,
                    "role_name": "コンサルタント",
                    "team_size": "3名",
                    "phases": ["企画", "顧客折衝", "業務改善"],
                },
            ],
        }
        put_res = client.put(f"/api/users/{uid}/career-sheet", json=payload, headers=self_headers)
        assert put_res.status_code == 200
        saved = put_res.json()

        # 自動計算＆既存データ連携検証
        assert saved["profile"]["age"] is not None and saved["profile"]["age"] >= 25
        assert saved["profile"]["total_experience_months"] is not None and saved["profile"]["total_experience_months"] >= 12
        assert len(saved["certifications"]) == 1
        assert saved["certifications"][0]["certification_id"] == target_cert["id"]
        assert saved["career_skills"][0]["currere_level"] is not None
        # 両端含む期間計算: 2024-04〜2024-06 = 3ヶ月, 2023-04〜2024-03 = 12ヶ月 (1年0ヶ月)
        assert saved["projects"][0]["duration_months"] == 3
        assert saved["projects"][0]["duration_label"] == "3ヶ月"
        assert saved["projects"][1]["duration_months"] == 12
        assert saved["projects"][1]["duration_label"] == "1年0ヶ月"
        assert saved["projects"][0]["phases"] == ["基本設計", "詳細設計", "製造", "テスト"]

        # 営業による閲覧（監査ログ VIEW_CAREER_SHEET 記録）
        view_res = client.get(f"/api/users/{uid}/career-sheet", headers=sales_headers)
        assert view_res.status_code == 200

        # Excel エクスポート (masked=True)
        xlsx_masked_res = client.get(
            f"/api/users/{uid}/career-sheet/export?format=xlsx&masked=true",
            headers=sales_headers,
        )
        assert xlsx_masked_res.status_code == 200
        assert "spreadsheetml" in xlsx_masked_res.headers["content-type"]
        cd_masked = unquote(xlsx_masked_res.headers["content-disposition"])
        assert "T.K" in cd_masked
        assert "架空" not in cd_masked and "太郎" not in cd_masked

        wb_masked = openpyxl.load_workbook(io.BytesIO(xlsx_masked_res.content))
        assert wb_masked.sheetnames == ["アピール・スキルセット", "業務経歴書"]

        s1_text = "\n".join(
            str(cell.value) for row in wb_masked["アピール・スキルセット"].iter_rows() for cell in row if cell.value is not None
        )
        s2_text = "\n".join(
            str(cell.value) for row in wb_masked["業務経歴書"].iter_rows() for cell in row if cell.value is not None
        )
        assert target_skill["name"] in s1_text
        assert "非表示テストスキル" not in s1_text  # is_visible=False は出力除外
        assert "T.K." in s2_text
        assert "大阪府" in s2_text
        assert "架空大学 情報学部 卒" in s2_text  # 学歴はそのまま表示
        assert target_cert["name"] in s2_text  # 資格自動連携
        # マスク対象が漏れていないこと
        assert "架空 太郎" not in s2_text
        assert "カクウ タロウ" not in s2_text
        assert "EMP-9999" not in s2_text
        assert "1995/05/10" not in s2_text
        assert "大阪市中央区秘密町9-9-9" not in s2_text

        # Excel エクスポート (masked=False)
        xlsx_raw_res = client.get(
            f"/api/users/{uid}/career-sheet/export?format=xlsx&masked=false",
            headers=sales_headers,
        )
        assert xlsx_raw_res.status_code == 200
        wb_raw = openpyxl.load_workbook(io.BytesIO(xlsx_raw_res.content))
        s2_raw_text = "\n".join(
            str(cell.value) for row in wb_raw["業務経歴書"].iter_rows() for cell in row if cell.value is not None
        )
        assert "架空 太郎" in s2_raw_text
        assert "カクウ タロウ" in s2_raw_text
        assert "EMP-9999" in s2_raw_text
        assert "1995/05/10" in s2_raw_text
        assert "大阪府大阪市中央区秘密町9-9-9" in s2_raw_text

        # PDF エクスポート (masked=True / False)
        pdf_masked_res = client.get(
            f"/api/users/{uid}/career-sheet/export?format=pdf&masked=true",
            headers=sales_headers,
        )
        assert pdf_masked_res.status_code == 200
        assert pdf_masked_res.headers["content-type"] == "application/pdf"
        assert pdf_masked_res.content.startswith(b"%PDF-")
        assert len(pdf_masked_res.content) > 1000
        cd_pdf = unquote(pdf_masked_res.headers["content-disposition"])
        assert "T.K" in cd_pdf
        assert "架空" not in cd_pdf

        pdf_raw_res = client.get(
            f"/api/users/{uid}/career-sheet/export?format=pdf&masked=false",
            headers=sales_headers,
        )
        assert pdf_raw_res.status_code == 200
        assert pdf_raw_res.content.startswith(b"%PDF-")

        # 不正フォーマット -> 400
        bad_fmt = client.get(
            f"/api/users/{uid}/career-sheet/export?format=docx&masked=true",
            headers=sales_headers,
        )
        assert bad_fmt.status_code == 400

        # 監査ログ確認（VIEW / UPDATE / EXPORT）
        db = SessionLocal()
        try:
            logs = (
                db.query(models.AuditLog)
                .filter(models.AuditLog.target_entity == "career_sheet", models.AuditLog.target_id == uid)
                .all()
            )
            actions = {l.action for l in logs}
            assert "UPDATE_CAREER_SHEET" in actions
            assert "VIEW_CAREER_SHEET" in actions
            assert "EXPORT_CAREER_SHEET" in actions
            export_details = " ".join(l.details or "" for l in logs if l.action == "EXPORT_CAREER_SHEET")
            assert "format=xlsx, masked=True" in export_details
            assert "format=pdf, masked=True" in export_details
        finally:
            db.close()
    finally:
        _cleanup_users([email])
