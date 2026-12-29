from datetime import date, timedelta
import uuid

from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app import auth, models
from app.core.database import SessionLocal, engine
from app.core.migrations import run_schema_migrations
from app.main import app
from app.seeds.growth import seed_growth_data
from conftest import login_as

client = TestClient(app)


def _create_user(
    prefix: str,
    role: str = "general",
    is_mentor: bool = False,
    department: str = "テスト部",
) -> tuple[int, str, dict]:
    email = f"{prefix}_{uuid.uuid4().hex[:8]}@example.com"
    db = SessionLocal()
    try:
        user = models.User(
            name=f"テスト_{prefix}",
            email=email,
            role=role,
            department=department,
            is_mentor=is_mentor,
            is_active=True,
            hashed_password=auth.get_password_hash("password123"),
            onboarding_status="completed",
            login_count=1,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
        user_id = user.id
    finally:
        db.close()

    headers, user_payload = login_as(client, email)
    return user_id, email, headers


def test_growth_schema_migration_and_seed_idempotency():
    """user_skill 4カラムと Wave3 3テーブルが存在し、マイグレーション・シードが冪等であること"""
    inspector = inspect(engine)
    user_skill_cols = {c["name"] for c in inspector.get_columns("user_skill")}
    assert {"endorsed_level", "endorsed_by_id", "endorsed_at", "endorsement_note"}.issubset(user_skill_cols)

    tables = set(inspector.get_table_names())
    assert {"user_goal", "one_on_one_log", "skill_endorsement_request"}.issubset(tables)

    run_schema_migrations(engine)

    db = SessionLocal()
    try:
        before_goals = db.query(models.UserGoal).count()
        before_logs = db.query(models.OneOnOneLog).count()
        before_reqs = db.query(models.SkillEndorsementRequest).count()
        assert before_goals >= 2
        assert before_logs >= 2
        assert before_reqs >= 2

        seed_growth_data(db)
        assert db.query(models.UserGoal).count() == before_goals
        assert db.query(models.OneOnOneLog).count() == before_logs
        assert db.query(models.SkillEndorsementRequest).count() == before_reqs
    finally:
        db.close()


def test_growth_unauthenticated_and_view_permissions():
    """未認証401と、本人/直属上長/上位上長/admin OK・sales/非上長manager/他社員 403 を検証"""
    for method, path, body in [
        ("GET", "/api/growth/accessible-members", None),
        ("GET", "/api/growth/members/1/summary", None),
        ("GET", "/api/growth/goals", None),
        ("POST", "/api/growth/goals", {"period_label": "2026-Q4", "title": "X"}),
        ("GET", "/api/growth/one-on-ones", None),
        ("POST", "/api/growth/one-on-ones", {"meeting_date": "2026-12-15", "summary": "X"}),
        ("GET", "/api/growth/skill-endorsements", None),
        ("POST", "/api/growth/skill-endorsements", {"skill_id": 1, "requested_level": 2}),
    ]:
        res = client.request(method, path, json=body)
        assert res.status_code == 401, f"Expected 401 for {method} {path}, got {res.status_code}"

    sato_headers, sato_user = login_as(client, "sato@example.com")
    yamada_headers, yamada_user = login_as(client, "yamada@example.com")
    admin_headers, _ = login_as(client, "admin@example.com")
    sales_headers, _ = login_as(client, "sales@example.com")
    suzuki_headers, _ = login_as(client, "suzuki@example.com")

    non_sup_mgr_id, _, non_sup_mgr_headers = _create_user("non_sup_mgr", role="manager", is_mentor=False)
    top_mgr_id, _, top_mgr_headers = _create_user("top_mgr", role="manager", is_mentor=False)

    # yamada の上長として top_mgr を紐付け -> sato に対して上位階層上長
    db = SessionLocal()
    try:
        db.add(models.UserSupervisor(subordinate_id=yamada_user["id"], supervisor_id=top_mgr_id))
        db.commit()
    finally:
        db.close()

    sato_id = sato_user["id"]

    # 本人・直属上長・上位上長・admin は accessible-members と summary/goals/one-on-ones を閲覧可
    for headers in (sato_headers, yamada_headers, top_mgr_headers, admin_headers):
        members_res = client.get("/api/growth/accessible-members", headers=headers)
        assert members_res.status_code == 200
        sato_entry = next((m for m in members_res.json() if m["id"] == sato_id), None)
        assert sato_entry is not None
        assert isinstance(sato_entry["pending_endorsements_count"], int)
        assert isinstance(sato_entry["goals_in_progress_count"], int)
        assert "latest_condition_score" in sato_entry

        sum_res = client.get(f"/api/growth/members/{sato_id}/summary", headers=headers)
        assert sum_res.status_code == 200
        sum_body = sum_res.json()
        assert sum_body["user_id"] == sato_id
        assert isinstance(sum_body["active_projects"], list)
        assert isinstance(sum_body["total_allocation_pct"], int)
        assert isinstance(sum_body["has_releasing_soon_project"], bool)

        goals_res = client.get(f"/api/growth/goals?user_id={sato_id}", headers=headers)
        assert goals_res.status_code == 200

        logs_res = client.get(f"/api/growth/one-on-ones?user_id={sato_id}", headers=headers)
        assert logs_res.status_code == 200

    # sales / 非上長 manager / 他一般社員（mentor含む）は 403
    for blocked_headers in (sales_headers, non_sup_mgr_headers, suzuki_headers):
        assert client.get(f"/api/growth/members/{sato_id}/summary", headers=blocked_headers).status_code == 403
        assert client.get(f"/api/growth/goals?user_id={sato_id}", headers=blocked_headers).status_code == 403
        assert client.post(
            "/api/growth/goals",
            headers=blocked_headers,
            json={"user_id": sato_id, "period_label": "2026-Q4", "title": "不正作成"},
        ).status_code == 403
        assert client.get(f"/api/growth/one-on-ones?user_id={sato_id}", headers=blocked_headers).status_code == 403
        assert client.post(
            "/api/growth/one-on-ones",
            headers=blocked_headers,
            json={"member_id": sato_id, "meeting_date": "2026-12-15", "summary": "不正記録"},
        ).status_code == 403
        assert client.get(
            f"/api/growth/skill-endorsements?scope=user&user_id={sato_id}",
            headers=blocked_headers,
        ).status_code == 403


def test_goals_and_one_on_ones_crud_notifications_and_audit():
    """目標CRUD・1on1 CRUD・相手側通知・監査ログ・統合サマリ反映を検証"""
    member_id, _, member_headers = _create_user("growth_member", role="general")
    sup_id, _, sup_headers = _create_user("growth_sup", role="manager")
    other_headers, _ = login_as(client, "sales@example.com")

    db = SessionLocal()
    try:
        db.add(models.UserSupervisor(subordinate_id=member_id, supervisor_id=sup_id))
        skill = db.query(models.Skill).first()
        skill_id = skill.id
        db.commit()
    finally:
        db.close()

    # 1. 目標作成 -> 更新 -> 削除
    create_goal_res = client.post(
        "/api/growth/goals",
        headers=member_headers,
        json={
            "period_label": "2026-Q4",
            "title": "FastAPI 設計スキル習得",
            "description": "実務APIを1本設計・実装する",
            "category": "skill",
            "target_skill_id": skill_id,
            "key_results": [
                {"title": "エンドポイント実装", "current": 1, "target": 2, "unit": "本", "done": False},
                {"title": "テスト作成", "current": 1, "target": 1, "unit": "式", "done": True},
            ],
            "status": "in_progress",
            "due_date": (date.today() + timedelta(days=30)).isoformat(),
        },
    )
    assert create_goal_res.status_code == 200
    goal = create_goal_res.json()
    assert goal["progress_pct"] == 50
    assert goal["target_skill_id"] == skill_id
    goal_id = goal["id"]

    # 他社員(sales)による目標更新・削除は 403
    assert client.put(f"/api/growth/goals/{goal_id}", headers=other_headers, json={"progress_pct": 90}).status_code == 403
    assert client.delete(f"/api/growth/goals/{goal_id}", headers=other_headers).status_code == 403

    update_goal_res = client.put(
        f"/api/growth/goals/{goal_id}",
        headers=sup_headers,
        json={"progress_pct": 100, "status": "achieved"},
    )
    assert update_goal_res.status_code == 200
    assert update_goal_res.json()["status"] == "achieved"
    assert update_goal_res.json()["progress_pct"] == 100

    # 2. 1on1 ログ作成（上長が部下分を作成 -> 部下へアプリ内通知）
    create_log_res = client.post(
        "/api/growth/one-on-ones",
        headers=sup_headers,
        json={
            "member_id": member_id,
            "meeting_date": date.today().isoformat(),
            "agenda": "目標進捗の確認",
            "summary": "順調に進捗しています。来週テストを仕上げる予定。",
            "action_items": [
                {"title": "統合テストを提出する", "owner": "本人", "due_date": date.today().isoformat(), "done": False},
            ],
            "condition_score": 4,
            "next_meeting_date": (date.today() + timedelta(days=14)).isoformat(),
        },
    )
    assert create_log_res.status_code == 200
    log = create_log_res.json()
    log_id = log["id"]
    assert log["supervisor_id"] == sup_id

    # 部下に 1on1 通知が届いていること
    notif_res = client.get("/api/notifications", headers=member_headers)
    assert notif_res.status_code == 200
    assert any(n["notification_type"] == "one_on_one" for n in notif_res.json()["notifications"])

    # サマリに反映されること
    sum_res = client.get(f"/api/growth/members/{member_id}/summary", headers=member_headers)
    assert sum_res.status_code == 200
    summary = sum_res.json()
    assert summary["goals_total"] == 1
    assert summary["goals_achieved"] == 1
    assert summary["avg_goal_progress_pct"] == 100
    assert summary["pending_action_items_count"] == 1
    assert summary["latest_condition_score"] == 4
    assert summary["active_projects"] == []
    assert summary["total_allocation_pct"] == 0
    assert summary["has_releasing_soon_project"] is False

    # accessible-members のバッチ集計フィールドにも最新コンディションが反映されること
    acc_res = client.get("/api/growth/accessible-members", headers=sup_headers)
    assert acc_res.status_code == 200
    member_entry = next((m for m in acc_res.json() if m["id"] == member_id), None)
    assert member_entry is not None
    assert member_entry["latest_condition_score"] == 4
    assert member_entry["goals_in_progress_count"] == 0
    assert member_entry["pending_endorsements_count"] == 0

    # 1on1 更新 & 削除
    upd_log_res = client.put(
        f"/api/growth/one-on-ones/{log_id}",
        headers=member_headers,
        json={
            "action_items": [
                {"title": "統合テストを提出する", "owner": "本人", "due_date": date.today().isoformat(), "done": True},
            ],
            "condition_score": 5,
        },
    )
    assert upd_log_res.status_code == 200
    assert upd_log_res.json()["action_items"][0]["done"] is True

    del_log_res = client.delete(f"/api/growth/one-on-ones/{log_id}", headers=sup_headers)
    assert del_log_res.status_code == 200

    del_goal_res = client.delete(f"/api/growth/goals/{goal_id}", headers=member_headers)
    assert del_goal_res.status_code == 200

    # 監査ログ確認
    db = SessionLocal()
    try:
        actions = {
            row.action
            for row in db.query(models.AuditLog)
            .filter(models.AuditLog.target_id.in_([goal_id, log_id]))
            .all()
        }
        assert {"CREATE_USER_GOAL", "UPDATE_USER_GOAL", "DELETE_USER_GOAL"}.issubset(actions)
        assert {"CREATE_ONE_ON_ONE_LOG", "UPDATE_ONE_ON_ONE_LOG", "DELETE_ONE_ON_ONE_LOG"}.issubset(actions)
    finally:
        db.close()


def test_skill_endorsement_workflow_coexistence_and_rbac():
    """スキル公認申請・重複409・自己承認403・無関係社員403・承認/差し戻し・自己チェック非阻害・通知・監査ログを検証"""
    # 自己承認テスト用に mentor 属性を持つ一般ユーザーを作成
    applicant_id, _, applicant_headers = _create_user("endorse_user", role="general", is_mentor=True)
    sup_id, _, sup_headers = _create_user("endorse_sup", role="manager", is_mentor=False)
    unrelated_id, _, unrelated_headers = _create_user("endorse_other", role="general", is_mentor=False)
    sales_headers, _ = login_as(client, "sales@example.com")
    admin_headers, _ = login_as(client, "admin@example.com")

    db = SessionLocal()
    try:
        db.add(models.UserSupervisor(subordinate_id=applicant_id, supervisor_id=sup_id))
        skill = db.query(models.Skill).filter(models.Skill.name == "Python").first()
        assert skill is not None
        skill_id = skill.id
        skill_items = db.query(models.SkillItem).filter(models.SkillItem.skill_id == skill_id).all()
        all_skill_item_ids = [item.id for item in skill_items]
        checked_ids = all_skill_item_ids[:2]
        db.commit()
    finally:
        db.close()

    # 事前に自己評価チェックを実施（Lv計算が動くこと）
    chk_res = client.post(
        f"/api/users/{applicant_id}/skills/check",
        headers=applicant_headers,
        json={"skill_id": skill_id, "checked_item_ids": checked_ids},
    )
    assert chk_res.status_code == 200
    before_skill = next(s for s in chk_res.json()["skills"] if s["skill_id"] == skill_id)
    initial_self_level = before_skill["level"]

    # 1. 公認申請作成
    req_res = client.post(
        "/api/growth/skill-endorsements",
        headers=applicant_headers,
        json={
            "skill_id": skill_id,
            "requested_level": 4,
            "evidence_note": "FastAPI マイクロサービスの本番設計・運用を主導",
            "evidence_url": "https://example.com/evidence/123",
        },
    )
    assert req_res.status_code == 200
    req_data = req_res.json()
    req_id = req_data["id"]
    assert req_data["status"] == "pending"

    # 重複 pending 申請は 409
    dup_res = client.post(
        "/api/growth/skill-endorsements",
        headers=applicant_headers,
        json={"skill_id": skill_id, "requested_level": 4},
    )
    assert dup_res.status_code == 409

    # 直属上長に申請通知が届いていること
    sup_notif = client.get("/api/notifications", headers=sup_headers).json()["notifications"]
    assert any(n["notification_type"] == "skill_endorsement_request" for n in sup_notif)

    # プロフィール上に pending_endorsement_id が載ること
    prof_res = client.get(f"/api/users/{applicant_id}", headers=applicant_headers)
    assert prof_res.status_code == 200
    prof_skill = next(s for s in prof_res.json()["skills"] if s["skill_id"] == skill_id)
    assert prof_skill["pending_endorsement_id"] == req_id

    # 上長の reviewable キューに含まれること
    rev_list = client.get("/api/growth/skill-endorsements?scope=reviewable&status=pending", headers=sup_headers)
    assert rev_list.status_code == 200
    assert any(r["id"] == req_id for r in rev_list.json())

    # 自己承認(mentorであっても不可) & 無関係一般/sales による承認は 403
    for bad_headers in (applicant_headers, unrelated_headers, sales_headers):
        res = client.post(
            f"/api/growth/skill-endorsements/{req_id}/review",
            headers=bad_headers,
            json={"decision": "approved", "review_comment": "NG"},
        )
        assert res.status_code == 403

    # 2. 上長が承認 -> UserSkill.endorsed_level が反映され、自己評価Lvは維持
    app_res = client.post(
        f"/api/growth/skill-endorsements/{req_id}/review",
        headers=sup_headers,
        json={"decision": "approved", "review_comment": "実務実績十分のため Lv.4 を公認"},
    )
    assert app_res.status_code == 200
    approved_body = app_res.json()
    assert approved_body["status"] == "approved"
    assert approved_body["reviewer_id"] == sup_id

    prof_after = client.get(f"/api/users/{applicant_id}", headers=applicant_headers).json()
    sk_after = next(s for s in prof_after["skills"] if s["skill_id"] == skill_id)
    assert sk_after["level"] == initial_self_level
    assert sk_after["endorsed_level"] == 4
    assert sk_after["endorsed_by_name"] is not None
    assert sk_after["endorsed_at"] is not None
    assert sk_after["pending_endorsement_id"] is None

    # 本人に承認通知が届いていること
    app_notif = client.get("/api/notifications", headers=applicant_headers).json()["notifications"]
    assert any(n["notification_type"] == "skill_endorsement_approved" for n in app_notif)

    # 3. 併用型検証：承認後に本人が自己チェックを追加更新しても endorsed_level 等が維持されること
    more_checked = all_skill_item_ids[:5]
    recheck_res = client.post(
        f"/api/users/{applicant_id}/skills/check",
        headers=applicant_headers,
        json={"skill_id": skill_id, "checked_item_ids": more_checked},
    )
    assert recheck_res.status_code == 200
    recheck_skill = next(s for s in recheck_res.json()["skills"] if s["skill_id"] == skill_id)
    assert recheck_skill["endorsed_level"] == 4
    assert recheck_skill["endorsement_note"] == "実務実績十分のため Lv.4 を公認"

    # 4. 差し戻しフロー（admin による差し戻し、自己評価Lvおよび既存公認Lvは維持）
    req2_res = client.post(
        "/api/growth/skill-endorsements",
        headers=applicant_headers,
        json={"skill_id": skill_id, "requested_level": 5, "evidence_note": "Lv.5申請"},
    )
    assert req2_res.status_code == 200
    req2_id = req2_res.json()["id"]

    rej_res = client.post(
        f"/api/growth/skill-endorsements/{req2_id}/review",
        headers=admin_headers,
        json={"decision": "rejected", "review_comment": "アーキテクチャ設計実績の証跡を追記してください"},
    )
    assert rej_res.status_code == 200
    assert rej_res.json()["status"] == "rejected"

    prof_rej = client.get(f"/api/users/{applicant_id}", headers=applicant_headers).json()
    sk_rej = next(s for s in prof_rej["skills"] if s["skill_id"] == skill_id)
    assert sk_rej["endorsed_level"] == 4
    assert sk_rej["pending_endorsement_id"] is None

    rej_notif = client.get("/api/notifications", headers=applicant_headers).json()["notifications"]
    assert any(n["notification_type"] == "skill_endorsement_rejected" for n in rej_notif)

    # 監査ログ確認
    db = SessionLocal()
    try:
        actions = {
            row.action
            for row in db.query(models.AuditLog)
            .filter(models.AuditLog.target_id.in_([req_id, req2_id]))
            .all()
        }
        assert {
            "REQUEST_SKILL_ENDORSEMENT",
            "APPROVE_SKILL_ENDORSEMENT",
            "REJECT_SKILL_ENDORSEMENT",
        }.issubset(actions)
    finally:
        db.close()
