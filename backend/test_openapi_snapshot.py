"""
OpenAPI ルート / MCP 19ルート / SQLAlchemy 53テーブル スナップショット回帰テスト（BE-0）
リファクタリング前後で公開 API 契約・DB スキーマ・後方互換エクスポートが一切壊れていないことを保証する。
"""

from app.main import app as fastapi_app, get_db as main_get_db, run_schema_migrations, UPLOAD_DIR
from app.database import Base, SessionLocal, engine, DATABASE_URL, get_db as db_get_db
from app import models, schemas, auth
from migrate_sqlite_to_pg import TABLE_ORDER

EXPECTED_OPENAPI_OPERATIONS = {
    ("GET", "/"),
    ("GET", "/api/accounts"),
    ("POST", "/api/accounts"),
    ("DELETE", "/api/accounts/{account_id}"),
    ("PUT", "/api/accounts/{account_id}"),
    ("GET", "/api/admin/audit-logs"),
    ("GET", "/api/admin/audit-logs/export-csv"),
    ("GET", "/api/admin/drafts"),
    ("GET", "/api/admin/masters/certifications"),
    ("POST", "/api/admin/masters/certifications"),
    ("DELETE", "/api/admin/masters/certifications/{cert_id}"),
    ("PUT", "/api/admin/masters/certifications/{cert_id}"),
    ("GET", "/api/admin/masters/departments"),
    ("POST", "/api/admin/masters/departments"),
    ("DELETE", "/api/admin/masters/departments/{dept_id}"),
    ("PUT", "/api/admin/masters/departments/{dept_id}"),
    ("GET", "/api/admin/masters/options"),
    ("POST", "/api/admin/masters/options"),
    ("DELETE", "/api/admin/masters/options/{option_id}"),
    ("PUT", "/api/admin/masters/options/{option_id}"),
    ("GET", "/api/admin/masters/study-groups"),
    ("DELETE", "/api/admin/masters/study-groups/{group_id}"),
    ("PUT", "/api/admin/masters/study-groups/{group_id}"),
    ("GET", "/api/admin/masters/tracks"),
    ("POST", "/api/admin/masters/tracks"),
    ("DELETE", "/api/admin/masters/tracks/{track_id}"),
    ("PUT", "/api/admin/masters/tracks/{track_id}"),
    ("PUT", "/api/admin/masters/tracks/{track_id}/courses"),
    ("GET", "/api/admin/users"),
    ("POST", "/api/admin/users"),
    ("PUT", "/api/admin/users/{user_id}"),
    ("POST", "/api/admin/users/{user_id}/deactivate"),
    ("POST", "/api/admin/users/{user_id}/reactivate"),
    ("POST", "/api/admin/users/{user_id}/reset-password"),
    ("GET", "/api/analytics/dashboard"),
    ("GET", "/api/analytics/summary"),
    ("GET", "/api/articles"),
    ("POST", "/api/articles"),
    ("GET", "/api/articles/badge/{user_id}"),
    ("GET", "/api/articles/ranking"),
    ("GET", "/api/articles/tags"),
    ("DELETE", "/api/articles/{article_id}"),
    ("GET", "/api/articles/{article_id}"),
    ("PUT", "/api/articles/{article_id}"),
    ("POST", "/api/articles/{article_id}/like"),
    ("PATCH", "/api/articles/{article_id}/publish"),
    ("POST", "/api/auth/change-password"),
    ("POST", "/api/auth/login"),
    ("GET", "/api/auth/me"),
    ("GET", "/api/bookmarks"),
    ("POST", "/api/bookmarks/toggle"),
    ("POST", "/api/career-sheets/export-bundle"),
    ("GET", "/api/certifications"),
    ("POST", "/api/cms/courses"),
    ("DELETE", "/api/cms/courses/{course_id}"),
    ("GET", "/api/cms/courses/{course_id}"),
    ("PUT", "/api/cms/courses/{course_id}"),
    ("DELETE", "/api/cms/courses/{course_id}/badge"),
    ("PUT", "/api/cms/courses/{course_id}/badge"),
    ("POST", "/api/cms/courses/{course_id}/lessons"),
    ("PUT", "/api/cms/courses/{course_id}/lessons/reorder"),
    ("PATCH", "/api/cms/courses/{course_id}/publish"),
    ("GET", "/api/cms/courses/{course_id}/quiz"),
    ("PUT", "/api/cms/courses/{course_id}/quiz"),
    ("DELETE", "/api/cms/courses/{course_id}/quiz"),
    ("POST", "/api/cms/courses/{course_id}/unarchive"),
    ("GET", "/api/cms/dashboard"),
    ("POST", "/api/cms/job-types"),
    ("DELETE", "/api/cms/job-types/{job_type_id}"),
    ("PUT", "/api/cms/job-types/{job_type_id}"),
    ("PUT", "/api/cms/job-types/{job_type_id}/benchmarks"),
    ("DELETE", "/api/cms/lessons/{lesson_id}"),
    ("PUT", "/api/cms/lessons/{lesson_id}"),
    ("GET", "/api/cms/lessons/{lesson_id}/quiz"),
    ("PUT", "/api/cms/lessons/{lesson_id}/quiz"),
    ("DELETE", "/api/cms/lessons/{lesson_id}/quiz"),
    ("POST", "/api/cms/skill-categories"),
    ("DELETE", "/api/cms/skill-categories/{category_id}"),
    ("PUT", "/api/cms/skill-categories/{category_id}"),
    ("DELETE", "/api/cms/skill-items/{item_id}"),
    ("PUT", "/api/cms/skill-items/{item_id}"),
    ("POST", "/api/cms/skills"),
    ("DELETE", "/api/cms/skills/{skill_id}"),
    ("PUT", "/api/cms/skills/{skill_id}"),
    ("POST", "/api/cms/skills/{skill_id}/items"),
    ("PUT", "/api/cms/skills/{skill_id}/thresholds"),
    ("GET", "/api/cms/tracks"),
    ("GET", "/api/courses/{course_id}"),
    ("GET", "/api/courses/{course_id}/quiz"),
    ("POST", "/api/courses/{course_id}/quiz/submit"),
    ("GET", "/api/growth/accessible-members"),
    ("GET", "/api/growth/goals"),
    ("POST", "/api/growth/goals"),
    ("DELETE", "/api/growth/goals/{goal_id}"),
    ("PUT", "/api/growth/goals/{goal_id}"),
    ("GET", "/api/growth/members/{user_id}/summary"),
    ("GET", "/api/growth/one-on-ones"),
    ("POST", "/api/growth/one-on-ones"),
    ("DELETE", "/api/growth/one-on-ones/{log_id}"),
    ("PUT", "/api/growth/one-on-ones/{log_id}"),
    ("GET", "/api/growth/skill-endorsements"),
    ("POST", "/api/growth/skill-endorsements"),
    ("POST", "/api/growth/skill-endorsements/{request_id}/review"),
    ("GET", "/api/job-types"),
    ("GET", "/api/lessons/{lesson_id}"),
    ("POST", "/api/lessons/{lesson_id}/complete"),
    ("GET", "/api/lessons/{lesson_id}/quiz"),
    ("POST", "/api/lessons/{lesson_id}/quiz/submit"),
    ("GET", "/api/masters/options"),
    ("GET", "/api/matrix/department-heatmap"),
    ("GET", "/api/matrix/export-csv"),
    ("GET", "/api/matrix/skills"),
    ("GET", "/api/mcp/tokens"),
    ("POST", "/api/mcp/tokens"),
    ("DELETE", "/api/mcp/tokens/{token_id}"),
    ("GET", "/api/mcp/tools/articles"),
    ("POST", "/api/mcp/tools/articles/draft"),
    ("GET", "/api/mcp/tools/articles/{article_id}"),
    ("PUT", "/api/mcp/tools/articles/{article_id}/draft"),
    ("GET", "/api/mcp/tools/courses"),
    ("POST", "/api/mcp/tools/courses/draft"),
    ("GET", "/api/mcp/tools/courses/{course_id}"),
    ("POST", "/api/mcp/tools/courses/{course_id}/lessons/draft"),
    ("PUT", "/api/mcp/tools/courses/{course_id}/quiz/draft"),
    ("PUT", "/api/mcp/tools/lessons/{lesson_id}/quiz/draft"),
    ("GET", "/api/mcp/tools/my-drafts"),
    ("GET", "/api/mcp/tools/skills"),
    ("GET", "/api/mcp/tools/snippets"),
    ("POST", "/api/mcp/tools/snippets/draft"),
    ("GET", "/api/mcp/tools/snippets/{snippet_id}"),
    ("PUT", "/api/mcp/tools/snippets/{snippet_id}/draft"),
    ("POST", "/api/mcp/tools/tracks/draft"),
    ("PUT", "/api/mcp/tools/tracks/{track_id}/draft"),
    ("GET", "/api/mcp/tools/verify"),
    ("POST", "/api/mentors/gratitude"),
    ("GET", "/api/notifications"),
    ("POST", "/api/notifications/read-all"),
    ("POST", "/api/notifications/{notification_id}/read"),
    ("GET", "/api/projects"),
    ("POST", "/api/projects"),
    ("DELETE", "/api/projects/assignments/{assignment_id}"),
    ("PUT", "/api/projects/assignments/{assignment_id}"),
    ("PATCH", "/api/projects/assignments/{assignment_id}/self-note"),
    ("GET", "/api/projects/my"),
    ("DELETE", "/api/projects/{project_id}"),
    ("GET", "/api/projects/{project_id}"),
    ("PUT", "/api/projects/{project_id}"),
    ("POST", "/api/projects/{project_id}/assignments"),
    ("GET", "/api/projects/{project_id}/candidates"),
    ("GET", "/api/skills"),
    ("GET", "/api/skills/categories"),
    ("GET", "/api/snippets"),
    ("POST", "/api/snippets"),
    ("DELETE", "/api/snippets/{snippet_id}"),
    ("PUT", "/api/snippets/{snippet_id}"),
    ("PATCH", "/api/snippets/{snippet_id}/publish"),
    ("GET", "/api/study-events"),
    ("POST", "/api/study-events"),
    ("GET", "/api/study-events/{event_id}"),
    ("POST", "/api/study-events/{event_id}/complete"),
    ("POST", "/api/study-events/{event_id}/participate"),
    ("GET", "/api/study-groups"),
    ("POST", "/api/study-groups"),
    ("GET", "/api/study-groups/{group_id}"),
    ("POST", "/api/study-groups/{group_id}/join"),
    ("POST", "/api/study-groups/{group_id}/leave"),
    ("POST", "/api/supervisors/assign"),
    ("GET", "/api/supervisors/relations"),
    ("POST", "/api/supervisors/unassign"),
    ("GET", "/api/talent"),
    ("GET", "/api/tracks"),
    ("POST", "/api/uploads/image"),
    ("GET", "/api/users"),
    ("GET", "/api/users/departments"),
    ("GET", "/api/users/me/next-actions"),
    ("POST", "/api/users/me/onboarding"),
    ("GET", "/api/users/{target_id}"),
    ("GET", "/api/users/{user_id}/badges"),
    ("GET", "/api/users/{user_id}/career-sheet"),
    ("PUT", "/api/users/{user_id}/career-sheet"),
    ("GET", "/api/users/{user_id}/career-sheet/export"),
    ("POST", "/api/users/{user_id}/career-sheet/generate-pr-draft"),
    ("POST", "/api/users/{user_id}/career-sheet/import-assignment/{assignment_id}"),
    ("POST", "/api/users/{user_id}/career-sheet/sync-assignments"),
    ("GET", "/api/users/{user_id}/career-sheet/sync-preview"),
    ("POST", "/api/users/{user_id}/certifications"),
    ("DELETE", "/api/users/{user_id}/certifications/{user_cert_id}"),
    ("GET", "/api/users/{user_id}/history"),
    ("PUT", "/api/users/{user_id}/profile"),
    ("POST", "/api/users/{user_id}/skills/check"),
    ("GET", "/uploads/{filename}"),
}

EXPECTED_MCP_TOOL_OPERATIONS = {
    op for op in EXPECTED_OPENAPI_OPERATIONS if op[1].startswith("/api/mcp/tools/")
}


def _collect_openapi_operations() -> set[tuple[str, str]]:
    schema = fastapi_app.openapi()
    ops: set[tuple[str, str]] = set()
    for path, methods in schema.get("paths", {}).items():
        for method in methods.keys():
            if method.lower() in {"get", "post", "put", "patch", "delete", "options", "head"}:
                ops.add((method.upper(), path))
    return ops


def test_openapi_routes_and_methods_snapshot():
    """全HTTPルート（191オペレーション）がスナップショットと完全一致すること"""
    actual_ops = _collect_openapi_operations()
    assert len(EXPECTED_OPENAPI_OPERATIONS) == 191
    assert actual_ops == EXPECTED_OPENAPI_OPERATIONS, (
        f"OpenAPI差分検出: missing={EXPECTED_OPENAPI_OPERATIONS - actual_ops}, "
        f"unexpected={actual_ops - EXPECTED_OPENAPI_OPERATIONS}"
    )


def test_mcp_tool_routes_snapshot():
    """currere-mcp 用の 19 ルートが完全一致し、公開・削除ルートが混入していないこと"""
    actual_mcp_ops = {
        op for op in _collect_openapi_operations() if op[1].startswith("/api/mcp/tools/")
    }
    assert len(EXPECTED_MCP_TOOL_OPERATIONS) == 19
    assert actual_mcp_ops == EXPECTED_MCP_TOOL_OPERATIONS
    for method, path in actual_mcp_ops:
        assert method != "DELETE"
        assert "publish" not in path.lower()


def test_sqlalchemy_metadata_53_tables_and_migration_order():
    """Base.metadata が全53テーブルを保持し migrate_sqlite_to_pg.TABLE_ORDER と完全一致すること"""
    metadata_tables = set(Base.metadata.tables.keys())
    expected_tables = set(TABLE_ORDER)
    assert len(TABLE_ORDER) == 53
    assert len(metadata_tables) == 53
    assert metadata_tables == expected_tables


def test_backward_compatible_exports():
    """既存テスト・スクリプトが依存する re-export 境界が維持されていること"""
    assert main_get_db is db_get_db
    assert callable(run_schema_migrations)
    assert isinstance(UPLOAD_DIR, str) and len(UPLOAD_DIR) > 0
    assert SessionLocal is not None and engine is not None and DATABASE_URL

    # models パッケージからの代表クラス＆全53モデル数確認
    assert len(models.__all__) == 53
    assert hasattr(models, "LessonQuiz")
    assert hasattr(models, "LessonQuizQuestion")
    assert hasattr(models, "LessonQuizChoice")
    assert hasattr(models, "UserLessonQuizAttempt")
    assert hasattr(models, "User")
    assert hasattr(models, "ClientAccount")
    assert hasattr(models, "Project")
    assert hasattr(models, "UserApiToken")
    assert hasattr(models, "UserGoal")
    assert hasattr(models, "OneOnOneLog")
    assert hasattr(models, "SkillEndorsementRequest")
    assert hasattr(models, "Department")
    assert hasattr(models, "MasterOption")

    # schemas パッケージからの代表クラス・エイリアス・定数確認
    assert len(schemas.__all__) == 244
    assert hasattr(schemas, "UserPublicProfile")
    assert schemas.SkillResponse is schemas.SkillBase
    assert schemas.SkillItemResponse is schemas.SkillItemBase
    assert schemas.SkillThresholdResponse is schemas.SkillThresholdBase
    assert schemas.VALID_PROJECT_IMPORTANCE == ("S", "A", "B", "C")

    # auth 互換シンボル確認
    for sym in (
        "SECRET_KEY",
        "ALGORITHM",
        "jwt",
        "JWTError",
        "verify_password",
        "get_password_hash",
        "create_access_token",
        "get_current_user",
        "get_current_user_optional",
        "get_mcp_pat_context",
        "generate_pat_token",
        "hash_pat_token",
    ):
        assert hasattr(auth, sym), f"app.auth missing symbol: {sym}"


def test_cors_allow_origins_env_support(monkeypatch):
    """ALLOW_ALL_ORIGINS / ALLOWED_ORIGINS 環境変数が正しく解釈されること"""
    from app.core.config import get_cors_allow_origins

    monkeypatch.delenv("ALLOW_ALL_ORIGINS", raising=False)
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    assert get_cors_allow_origins() == ["*"]

    monkeypatch.setenv("ALLOW_ALL_ORIGINS", "true")
    assert get_cors_allow_origins() == ["*"]

    monkeypatch.setenv("ALLOW_ALL_ORIGINS", "false")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://app.example.com, https://admin.example.com")
    assert get_cors_allow_origins() == ["https://app.example.com", "https://admin.example.com"]


def test_seeds_backward_compatible_exports_and_utc_now():
    """BE-6: seeds パッケージ分割・seed.py シム互換・utc_now naive UTC 互換"""
    from datetime import datetime
    from app import seed, seeds
    from app.core.time import utc_now

    for fn_name in (
        "seed_database",
        "seed_lms_data",
        "seed_knowledge_data",
        "seed_notification_data",
        "seed_study_groups_and_events",
        "seed_career_sheet_data",
        "seed_projects",
        "seed_growth_data",
        "seed_master_data",
    ):
        assert hasattr(seeds, fn_name), f"app.seeds missing {fn_name}"
        assert getattr(seed, fn_name) is getattr(seeds, fn_name), f"app.seed.{fn_name} shim mismatch"

    now = utc_now()
    assert isinstance(now, datetime)
    assert now.tzinfo is None


def test_ensure_default_passwords_skips_bcrypt_when_zero_missing(monkeypatch):
    """BE-6: 未設定パスワードが0件なら bcrypt.hashpw を呼び出さないこと"""
    import bcrypt
    from app.core.migrations import ensure_default_passwords

    called = False

    def fail_if_called(*args, **kwargs):
        nonlocal called
        called = True
        raise AssertionError("bcrypt.hashpw should not be called when 0 missing passwords")

    monkeypatch.setattr(bcrypt, "hashpw", fail_if_called)
    ensure_default_passwords()
    assert called is False
