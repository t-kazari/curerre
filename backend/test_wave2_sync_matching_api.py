import io
import uuid
import zipfile
from datetime import date, timedelta

from fastapi.testclient import TestClient
from sqlalchemy import inspect, text

from app import auth, models
from app.core.database import SessionLocal, engine
from app.core.migrations import run_schema_migrations
from app.main import app
from conftest import login_as

client = TestClient(app)


def _unique_tag(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


def _create_user(email: str, name: str, role: str = "general", department: str = "開発部", is_active: bool = True) -> int:
    db = SessionLocal()
    try:
        u = models.User(
            name=name,
            email=email,
            role=role,
            department=department,
            is_active=is_active,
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


def test_wave2_schema_migrations_and_null_backfill():
    """Wave 2 カラム (source_assignment_id, required_level, is_mandatory) が存在し冪等マイグレーションで NULL 補正されること"""
    inspector = inspect(engine)
    hist_cols = {c["name"] for c in inspector.get_columns("user_project_history")}
    ps_cols = {c["name"] for c in inspector.get_columns("project_skill")}
    assert "source_assignment_id" in hist_cols
    assert "required_level" in ps_cols
    assert "is_mandatory" in ps_cols

    run_schema_migrations(engine)
    with engine.connect() as conn:
        null_req = conn.execute(text("SELECT COUNT(*) FROM project_skill WHERE required_level IS NULL")).scalar()
        null_mand = conn.execute(text("SELECT COUNT(*) FROM project_skill WHERE is_mandatory IS NULL")).scalar()
        assert null_req == 0
        assert null_mand == 0


def test_career_sync_preview_upsert_bulk_sync_and_pr_draft():
    """③ 参画案件×経歴書: sync-preview / import-assignment upsert / sync-assignments / save保持 / generate-pr-draft / 顧客実名非転記"""
    admin_headers, _ = login_as(client, "admin@example.com")
    sales_headers, _ = login_as(client, "sales@example.com")
    yamada_headers, _ = login_as(client, "yamada@example.com")

    tag = _unique_tag("sync")
    u_email = f"{tag}@example.com"
    uid = _create_user(u_email, f"同期テスト {tag}", role="general", department="開発1部")
    other_uid = _create_user(f"{tag}_other@example.com", "他者ユーザー", role="general")

    created_account_id = None
    created_project_id = None
    try:
        u_headers, _ = login_as(client, u_email)
        other_headers, _ = login_as(client, f"{tag}_other@example.com")

        # 既存スキル・資格を取得
        skills = client.get("/api/skills", headers=admin_headers).json()
        certs = client.get("/api/certifications", headers=admin_headers).json()
        job_types = client.get("/api/job-types", headers=admin_headers).json()
        assert len(skills) >= 2
        sk1, sk2 = skills[0], skills[1]

        # ユーザーに資格・目標職種・スキルを設定
        db = SessionLocal()
        try:
            u_obj = db.query(models.User).filter(models.User.id == uid).first()
            if job_types:
                u_obj.target_job_type_id = job_types[0]["id"]
            if certs:
                db.add(models.UserCertification(user_id=uid, certification_id=certs[0]["id"], acquired_date=date(2024, 6, 1)))
            db.add(models.UserSkill(user_id=uid, skill_id=sk1["id"], total_point=50, level=3))
            db.commit()
        finally:
            db.close()

        # 顧客アカウント & 案件 & アサインを作成
        secret_client_name = f"極秘顧客株式会社_{tag}"
        acc_res = client.post(
            "/api/accounts",
            headers=admin_headers,
            json={"name": secret_client_name, "importance": "S", "industry": "金融・決済"},
        )
        assert acc_res.status_code == 200, acc_res.text
        created_account_id = acc_res.json()["id"]

        proj_res = client.post(
            "/api/projects",
            headers=admin_headers,
            json={
                "account_id": created_account_id,
                "name": f"決済基盤クラウド移行_{tag}",
                "industry": "金融・決済",
                "importance": "S",
                "status": "active",
                "contract_type": "ses",
                "work_style": "hybrid",
                "skill_requirements": [
                    {"skill_id": sk1["id"], "required_level": 3, "is_mandatory": True},
                    {"skill_id": sk2["id"], "required_level": 2, "is_mandatory": False},
                ],
                "custom_technologies": ["Kubernetes", "Terraform"],
                "environment": "AWS / Aurora PostgreSQL",
                "description": f"{secret_client_name} 向け基幹決済APIのクラウド移行支援。",
            },
        )
        assert proj_res.status_code == 200, proj_res.text
        created_project_id = proj_res.json()["id"]

        assign_res = client.post(
            f"/api/projects/{created_project_id}/assignments",
            headers=admin_headers,
            json={
                "user_id": uid,
                "status": "active",
                "allocation_percentage": 80,
                "role_name": "バックエンドリード",
                "phases": ["要件定義", "基本設計"],
                "start_date": (date.today() - timedelta(days=180)).isoformat(),
                "work_memo": "初期設計を担当",
            },
        )
        assert assign_res.status_code == 200, assign_res.text
        aid = assign_res.json()["id"]

        # 権限制御: 本人と admin 以外は sync-preview / sync-assignments / generate-pr-draft が 403
        for denied_headers in (sales_headers, yamada_headers, other_headers):
            assert client.get(f"/api/users/{uid}/career-sheet/sync-preview", headers=denied_headers).status_code == 403
            assert client.post(f"/api/users/{uid}/career-sheet/sync-assignments", headers=denied_headers, json={}).status_code == 403
            assert client.post(f"/api/users/{uid}/career-sheet/generate-pr-draft", headers=denied_headers).status_code == 403

        # 1. 初回 sync-preview: status == "new" かつ顧客実名がマスク/除外され、suggested_skills に sk1/sk2 が出る
        prev1 = client.get(f"/api/users/{uid}/career-sheet/sync-preview", headers=u_headers)
        assert prev1.status_code == 200, prev1.text
        p1 = prev1.json()
        assert p1["new_count"] == 1
        assert p1["outdated_count"] == 0
        assert p1["synced_count"] == 0
        assert len(p1["assignments"]) == 1
        assert p1["assignments"][0]["status"] == "new"
        assert secret_client_name not in prev1.text
        suggested_ids = {s["skill_id"] for s in p1["suggested_skills"]}
        assert sk1["id"] in suggested_ids and sk2["id"] in suggested_ids

        # 2. import-assignment の upsert 検証（2回実行しても重複せず更新されること）
        imp1 = client.post(f"/api/users/{uid}/career-sheet/import-assignment/{aid}", headers=u_headers)
        assert imp1.status_code == 200, imp1.text
        h1 = imp1.json()
        assert h1["source_assignment_id"] == aid
        assert secret_client_name not in imp1.text
        assert "初期設計を担当" in h1["project_summary"]

        # 本人メモ・フェーズを更新 -> sync-preview が "outdated" になり changed_fields に出る
        patch_res = client.patch(
            f"/api/projects/assignments/{aid}/self-note",
            headers=u_headers,
            json={"work_memo": "API性能改善と負荷試験を追加実施", "phases": ["要件定義", "基本設計", "製造", "テスト"]},
        )
        assert patch_res.status_code == 200

        prev2 = client.get(f"/api/users/{uid}/career-sheet/sync-preview", headers=u_headers)
        assert prev2.status_code == 200
        p2 = prev2.json()
        assert p2["outdated_count"] == 1
        assert "project_summary" in p2["assignments"][0]["changed_fields"]
        assert "phases" in p2["assignments"][0]["changed_fields"]

        # 再度 import-assignment -> 同じ履歴IDが更新され重複追加されない
        imp2 = client.post(f"/api/users/{uid}/career-sheet/import-assignment/{aid}", headers=u_headers)
        assert imp2.status_code == 200
        h2 = imp2.json()
        assert h2["id"] == h1["id"]
        assert h2["source_assignment_id"] == aid
        assert "API性能改善と負荷試験を追加実施" in h2["project_summary"]
        assert "テスト" in h2["phases"]

        # 3. アサイン終了に変更し、sync-assignments（一括同期 + スキル補完）を実行
        upd_assign = client.put(
            f"/api/projects/assignments/{aid}",
            headers=admin_headers,
            json={"status": "ended", "end_date": date.today().isoformat()},
        )
        assert upd_assign.status_code == 200

        sync_res = client.post(
            f"/api/users/{uid}/career-sheet/sync-assignments",
            headers=u_headers,
            json={"assignment_ids": [aid], "sync_skills": True},
        )
        assert sync_res.status_code == 200, sync_res.text
        sheet = sync_res.json()
        assert len([p for p in sheet["projects"] if p["source_assignment_id"] == aid]) == 1
        synced_proj = next(p for p in sheet["projects"] if p["source_assignment_id"] == aid)
        assert synced_proj["end_ym"] == date.today().strftime("%Y-%m")
        assert secret_client_name not in sync_res.text
        cs_skill_ids = {cs["skill_id"] for cs in sheet["career_skills"] if cs["skill_id"]}
        assert sk1["id"] in cs_skill_ids and sk2["id"] in cs_skill_ids

        # sync-preview は synced_count == 1、suggested_skills は空になる
        prev3 = client.get(f"/api/users/{uid}/career-sheet/sync-preview", headers=u_headers).json()
        assert prev3["synced_count"] == 1
        assert prev3["outdated_count"] == 0
        assert prev3["new_count"] == 0
        assert prev3["suggested_skills"] == []

        # save_career_sheet 経由で再保存しても source_assignment_id が維持されること
        save_payload = {
            "profile": {
                "full_name": f"同期テスト {tag}",
                "initial": "S.T.",
            },
            "career_skills": [
                {
                    "skill_id": cs["skill_id"],
                    "skill_name": cs["skill_name"],
                    "category_name": cs["category_name"],
                    "experience_years": cs["experience_years"],
                    "note": cs["note"],
                    "is_visible": cs["is_visible"],
                    "sort_order": cs["sort_order"],
                }
                for cs in sheet["career_skills"]
            ],
            "projects": [
                {
                    "sort_order": p["sort_order"],
                    "start_ym": p["start_ym"],
                    "end_ym": p["end_ym"],
                    "industry": p["industry"],
                    "project_title": p["project_title"],
                    "project_summary": p["project_summary"],
                    "environment": p["environment"],
                    "languages_tools": p["languages_tools"],
                    "role_name": p["role_name"],
                    "team_size": p["team_size"],
                    "phases": p["phases"],
                    "source_assignment_id": p["source_assignment_id"],
                }
                for p in sheet["projects"]
            ],
        }
        put_res = client.put(f"/api/users/{uid}/career-sheet", headers=u_headers, json=save_payload)
        assert put_res.status_code == 200, put_res.text
        assert put_res.json()["projects"][0]["source_assignment_id"] == aid

        # 4. 自己PRたたき台生成（顧客実名非混入）
        pr_res = client.post(f"/api/users/{uid}/career-sheet/generate-pr-draft", headers=u_headers)
        assert pr_res.status_code == 200, pr_res.text
        draft_text = pr_res.json()["draft_text"]
        assert len(draft_text) >= 40
        assert secret_client_name not in draft_text
        assert sk1["name"] in draft_text

        # 監査ログ SYNC_CAREER_ASSIGNMENTS が記録されていること
        logs_res = client.get("/api/admin/audit-logs?action=SYNC_CAREER_ASSIGNMENTS", headers=admin_headers)
        assert logs_res.status_code == 200
        assert any(log["target_id"] == uid for log in logs_res.json()["logs"])
    finally:
        if created_project_id is not None:
            client.delete(f"/api/projects/{created_project_id}", headers=admin_headers)
        if created_account_id is not None:
            client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)
        db = SessionLocal()
        try:
            db.query(models.AuditLog).filter(
                (models.AuditLog.operator_id.in_([uid, other_uid])) | (models.AuditLog.target_id.in_([uid, other_uid]))
            ).delete(synchronize_session=False)
            for del_id in (uid, other_uid):
                u = db.query(models.User).filter(models.User.id == del_id).first()
                if u:
                    db.delete(u)
            db.commit()
        finally:
            db.close()


def test_project_skill_requirements_matching_and_bundle_zip_export(monkeypatch):
    """④ 要件スキル互換・マッチングスコア順位/コース推薦・ZIP一括出力/マスク/403検証"""
    admin_headers, _ = login_as(client, "admin@example.com")
    sales_headers, _ = login_as(client, "sales@example.com")
    yamada_headers, _ = login_as(client, "yamada@example.com")
    sato_headers, _ = login_as(client, "sato@example.com")
    creator_headers, _ = login_as(client, "creator@example.com")

    tag = _unique_tag("match")
    u_top_email = f"{tag}_top@example.com"
    u_gap_email = f"{tag}_gap@example.com"
    u_inactive_email = f"{tag}_inactive@example.com"
    u_top_id = _create_user(u_top_email, f"高適合 太郎_{tag}", role="general", is_active=True)
    u_gap_id = _create_user(u_gap_email, f"育成候補 次郎_{tag}", role="general", is_active=True)
    u_inactive_id = _create_user(u_inactive_email, f"退職無効 三郎_{tag}", role="general", is_active=False)

    created_account_id = None
    created_project_ids = []
    created_course_id = None

    try:
        skills = client.get("/api/skills", headers=admin_headers).json()
        certs = client.get("/api/certifications", headers=admin_headers).json()
        assert len(skills) >= 2
        mand_skill = skills[0]
        pref_skill = skills[1]

        # 高適合ユーザー: 必須スキル Lv.4 + 歓迎スキル Lv.3 + 資格 + 経歴あり + bench
        # 育成候補ユーザー: 必須スキル Lv.1 (gap) + bench
        # 無効化ユーザー: 必須スキル Lv.5 だが is_active=False（候補除外されること）
        db = SessionLocal()
        try:
            db.add_all([
                models.UserSkill(user_id=u_top_id, skill_id=mand_skill["id"], total_point=80, level=4),
                models.UserSkill(user_id=u_top_id, skill_id=pref_skill["id"], total_point=40, level=3),
                models.UserSkill(user_id=u_gap_id, skill_id=mand_skill["id"], total_point=0, level=1),
                models.UserSkill(user_id=u_inactive_id, skill_id=mand_skill["id"], total_point=120, level=5),
                models.UserCareerProfile(
                    user_id=u_top_id,
                    full_name=f"高適合 太郎_{tag}",
                    initial="T.T.",
                    employee_code=f"EMP-{tag}",
                    self_pr="クラウド設計とAPI開発をリードしています。",
                ),
                models.UserCareerProfile(
                    user_id=u_gap_id,
                    full_name=f"育成候補 次郎_{tag}",
                    initial="J.I.",
                ),
                models.UserProjectHistory(
                    user_id=u_top_id,
                    sort_order=0,
                    start_ym="2023-04",
                    project_title="マイクロサービス開発",
                    project_summary="設計・製造を担当",
                ),
            ])
            if certs:
                db.add(models.UserCertification(user_id=u_top_id, certification_id=certs[0]["id"], acquired_date=date(2024, 1, 1)))

            # 必須スキルに紐づく公開コースを確実に用意
            course = models.Course(
                title=f"必須スキル克服コース_{tag}",
                description="テスト用公開コース",
                skill_id=mand_skill["id"],
                difficulty_level="beginner",
                estimated_minutes=30,
                is_published=True,
                is_archived=False,
            )
            db.add(course)
            db.commit()
            db.refresh(course)
            created_course_id = course.id
        finally:
            db.close()

        secret_client = f"非公開顧客_{tag}"
        acc_res = client.post(
            "/api/accounts",
            headers=sales_headers,
            json={"name": secret_client, "importance": "A", "industry": "通信"},
        )
        assert acc_res.status_code == 200
        created_account_id = acc_res.json()["id"]

        # 1. 後方互換: 旧 skill_ids 指定のみで作成 -> required_level=1, is_mandatory=True
        legacy_proj = client.post(
            "/api/projects",
            headers=sales_headers,
            json={
                "account_id": created_account_id,
                "name": f"互換案件_{tag}",
                "skill_ids": [mand_skill["id"]],
            },
        )
        assert legacy_proj.status_code == 200, legacy_proj.text
        lp_data = legacy_proj.json()
        created_project_ids.append(lp_data["id"])
        assert lp_data["skills"][0]["required_level"] == 1
        assert lp_data["skills"][0]["is_mandatory"] is True

        # 2. skill_requirements 指定で作成・更新
        req_proj = client.post(
            "/api/projects",
            headers=sales_headers,
            json={
                "account_id": created_account_id,
                "name": f"高度要件案件_{tag}",
                "industry": "通信",
                "work_style": "remote",
                "skill_requirements": [
                    {"skill_id": mand_skill["id"], "required_level": 4, "is_mandatory": True},
                    {"skill_id": pref_skill["id"], "required_level": 3, "is_mandatory": False},
                ],
            },
        )
        assert req_proj.status_code == 200, req_proj.text
        rp = req_proj.json()
        pid = rp["id"]
        created_project_ids.append(pid)
        sk_by_id = {s["skill_id"]: s for s in rp["skills"]}
        assert sk_by_id[mand_skill["id"]]["required_level"] == 4
        assert sk_by_id[mand_skill["id"]]["is_mandatory"] is True
        assert sk_by_id[pref_skill["id"]]["required_level"] == 3
        assert sk_by_id[pref_skill["id"]]["is_mandatory"] is False

        # 3. マッチング API 権限制御（未認証401, general/creator 403）
        assert client.get(f"/api/projects/{pid}/candidates").status_code == 401
        assert client.get(f"/api/projects/{pid}/candidates", headers=sato_headers).status_code == 403
        assert client.get(f"/api/projects/{pid}/candidates", headers=creator_headers).status_code == 403

        cand_res = client.get(
            f"/api/projects/{pid}/candidates?availability=bench&limit=50",
            headers=sales_headers,
        )
        assert cand_res.status_code == 200, cand_res.text
        cands = cand_res.json()["candidates"]
        cand_by_uid = {c["user_id"]: c for c in cands}

        # 無効化ユーザーは除外されていること
        assert u_inactive_id not in cand_by_uid
        assert u_top_id in cand_by_uid and u_gap_id in cand_by_uid

        top_c = cand_by_uid[u_top_id]
        gap_c = cand_by_uid[u_gap_id]
        assert top_c["score"] > gap_c["score"]
        assert top_c["score"] == 100
        assert len(top_c["matched_skills"]) == 2
        assert top_c["gap_skills"] == []
        assert any(g["skill_id"] == mand_skill["id"] for g in gap_c["gap_skills"])
        assert len(gap_c["recommended_courses"]) >= 1
        assert len(gap_c["recommended_courses"]) <= 3
        assert any(rc["skill_id"] == mand_skill["id"] for rc in gap_c["recommended_courses"])

        # include_assigned=False のデフォルトではアサイン済み社員を除外すること
        assign_res = client.post(
            f"/api/projects/{pid}/assignments",
            headers=sales_headers,
            json={
                "user_id": u_top_id,
                "status": "active",
                "allocation_percentage": 50,
                "start_date": date.today().isoformat(),
            },
        )
        assert assign_res.status_code == 200

        excl_res = client.get(f"/api/projects/{pid}/candidates?limit=50", headers=yamada_headers).json()
        assert all(c["user_id"] != u_top_id for c in excl_res["candidates"])
        incl_res = client.get(
            f"/api/projects/{pid}/candidates?include_assigned=true&limit=50",
            headers=yamada_headers,
        ).json()
        top_incl = next(c for c in incl_res["candidates"] if c["user_id"] == u_top_id)
        assert top_incl["is_already_assigned"] is True

        # 4. 営業提案バンドル ZIP 出力: RBAC (general/creator 403) + 閲覧権限外 403 + masked=True/False
        assert client.post("/api/career-sheets/export-bundle", json={"user_ids": [u_top_id]}).status_code == 401
        assert client.post(
            "/api/career-sheets/export-bundle",
            headers=sato_headers,
            json={"user_ids": [u_top_id]},
        ).status_code == 403
        assert client.post(
            "/api/career-sheets/export-bundle",
            headers=creator_headers,
            json={"user_ids": [u_top_id]},
        ).status_code == 403

        # check_career_sheet_view_permission が False を返す対象が含まれると 403 になること
        from app.services import career as career_service_mod

        monkeypatch.setattr(career_service_mod, "check_career_sheet_view_permission", lambda *a, **kw: False)
        denied_bundle = client.post(
            "/api/career-sheets/export-bundle",
            headers=yamada_headers,
            json={"user_ids": [u_top_id]},
        )
        assert denied_bundle.status_code == 403
        monkeypatch.undo()

        # masked=True (xlsx + project_id): 実名・顧客実名がファイル名にも proposal_summary.txt にも漏れないこと
        zip_res = client.post(
            "/api/career-sheets/export-bundle",
            headers=sales_headers,
            json={
                "user_ids": [u_top_id, u_gap_id],
                "format": "xlsx",
                "masked": True,
                "project_id": pid,
            },
        )
        assert zip_res.status_code == 200, zip_res.text
        assert zip_res.headers["content-type"] == "application/zip"
        assert "currere_proposal_bundle.zip" in zip_res.headers.get("content-disposition", "")

        with zipfile.ZipFile(io.BytesIO(zip_res.content), "r") as zf:
            names = zf.namelist()
            assert "proposal_summary.txt" in names
            xlsx_files = [n for n in names if n.endswith(".xlsx")]
            assert len(xlsx_files) == 2
            for fname in names:
                assert f"高適合" not in fname
                assert f"育成候補" not in fname
                assert secret_client not in fname
            summary_txt = zf.read("proposal_summary.txt").decode("utf-8")
            assert f"高適合 太郎_{tag}" not in summary_txt
            assert f"育成候補 次郎_{tag}" not in summary_txt
            assert secret_client not in summary_txt
            assert "T.T." in summary_txt and "J.I." in summary_txt

        # masked=True (pdf) も正常生成できること
        pdf_zip_res = client.post(
            "/api/career-sheets/export-bundle",
            headers=admin_headers,
            json={"user_ids": [u_top_id], "format": "pdf", "masked": True},
        )
        assert pdf_zip_res.status_code == 200
        with zipfile.ZipFile(io.BytesIO(pdf_zip_res.content), "r") as zf:
            pdf_names = zf.namelist()
            assert len(pdf_names) == 1 and pdf_names[0].endswith(".pdf")
            assert zf.read(pdf_names[0]).startswith(b"%PDF")

        # 監査ログ EXPORT_CAREER_BUNDLE が記録されていること
        audit_res = client.get("/api/admin/audit-logs?action=EXPORT_CAREER_BUNDLE", headers=admin_headers)
        assert audit_res.status_code == 200
        assert any(log["target_id"] == pid for log in audit_res.json()["logs"])
    finally:
        for del_pid in created_project_ids:
            client.delete(f"/api/projects/{del_pid}", headers=admin_headers)
        if created_account_id is not None:
            client.delete(f"/api/accounts/{created_account_id}", headers=admin_headers)
        db = SessionLocal()
        try:
            if created_course_id is not None:
                c = db.query(models.Course).filter(models.Course.id == created_course_id).first()
                if c:
                    db.delete(c)
            db.query(models.AuditLog).filter(
                models.AuditLog.target_id.in_([u_top_id, u_gap_id, u_inactive_id])
            ).delete(synchronize_session=False)
            for del_uid in (u_top_id, u_gap_id, u_inactive_id):
                u = db.query(models.User).filter(models.User.id == del_uid).first()
                if u:
                    db.delete(u)
            db.commit()
        finally:
            db.close()
