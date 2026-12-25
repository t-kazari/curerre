from sqlalchemy import inspect, text

from app.core.database import Base, engine


def run_schema_migrations(target_engine=None):
    """SQLite / PostgreSQL 16 両対応の冪等なカラム自動マイグレーション＆既存データ保護バックフィル"""
    eng = target_engine or engine
    is_pg = eng.dialect.name == "postgresql"
    dt_type = "TIMESTAMP" if is_pg else "DATETIME"
    bool_false = "FALSE" if is_pg else "0"
    bool_true = "TRUE" if is_pg else "1"

    inspector = inspect(eng)
    existing_tables = set(inspector.get_table_names())

    migrations = {
        "app_user": [
            ("name_kana", "VARCHAR(120)"),
            ("hashed_password", "VARCHAR(255)"),
            ("is_mentor", f"BOOLEAN DEFAULT {bool_false}"),
            ("is_active", f"BOOLEAN NOT NULL DEFAULT {bool_true}"),
            ("deactivated_at", dt_type),
            ("teams_id", "VARCHAR(120)"),
            ("target_job_type_id", "INTEGER"),
            ("target_career_notes", "TEXT"),
            ("onboarding_status", "VARCHAR(30) NOT NULL DEFAULT 'not_started'"),
            ("onboarding_completed_at", dt_type),
            ("login_count", "INTEGER NOT NULL DEFAULT 0"),
            ("last_login_at", dt_type),
        ],
        "article": [
            ("tags", "VARCHAR(255) DEFAULT ''"),
        ],
        "study_event": [
            ("status", "VARCHAR(20) DEFAULT 'upcoming'"),
            ("completed_at", dt_type),
        ],
        "project": [
            ("account_id", "INTEGER"),
        ],
        "user_project_history": [
            ("source_assignment_id", "INTEGER"),
        ],
        "project_skill": [
            ("required_level", "INTEGER NOT NULL DEFAULT 1"),
            ("is_mandatory", f"BOOLEAN NOT NULL DEFAULT {bool_true}"),
        ],
        "user_skill": [
            ("endorsed_level", "INTEGER"),
            ("endorsed_by_id", "INTEGER"),
            ("endorsed_at", dt_type),
            ("endorsement_note", "TEXT"),
        ],
        "quiz_question": [
            ("question_type", "VARCHAR(20) NOT NULL DEFAULT 'single'"),
        ],
    }

    added_onboarding_status = False

    with eng.begin() as conn:
        for table_name, col_defs in migrations.items():
            if table_name not in existing_tables:
                continue
            existing_cols = {c["name"] for c in inspector.get_columns(table_name)}
            for col_name, col_type in col_defs:
                if col_name not in existing_cols:
                    conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_type}"))
                    if table_name == "app_user" and col_name == "onboarding_status":
                        added_onboarding_status = True

        # app_user.is_active が NULL の既存行を True に補正（SQLite/PG両対応・冪等）
        if "app_user" in existing_tables:
            conn.execute(text(f"UPDATE app_user SET is_active = {bool_true} WHERE is_active IS NULL"))

        # project_skill.required_level / is_mandatory の NULL 補正（SQLite/PG両対応・冪等）
        if "project_skill" in existing_tables:
            conn.execute(text("UPDATE project_skill SET required_level = 1 WHERE required_level IS NULL"))
            conn.execute(text(f"UPDATE project_skill SET is_mandatory = {bool_true} WHERE is_mandatory IS NULL"))

        # quiz_question.question_type の NULL 補正（SQLite/PG両対応・冪等）
        if "quiz_question" in existing_tables:
            conn.execute(text("UPDATE quiz_question SET question_type = 'single' WHERE question_type IS NULL"))

        # 本番・既存ユーザー保護の1回限りバックフィル（onboarding_status 列を新設したタイミングのみ）
        if added_onboarding_status and "app_user" in existing_tables:
            has_user_skill_item = "user_skill_item" in existing_tables
            if has_user_skill_item:
                conn.execute(
                    text(
                        """
                        UPDATE app_user
                        SET onboarding_status = 'completed',
                            onboarding_completed_at = COALESCE(created_at, CURRENT_TIMESTAMP),
                            login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                        WHERE target_job_type_id IS NOT NULL
                           OR EXISTS (
                               SELECT 1 FROM user_skill_item
                               WHERE user_skill_item.user_id = app_user.id
                           )
                        """
                    )
                )
            else:
                conn.execute(
                    text(
                        """
                        UPDATE app_user
                        SET onboarding_status = 'completed',
                            onboarding_completed_at = COALESCE(created_at, CURRENT_TIMESTAMP),
                            login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                        WHERE target_job_type_id IS NOT NULL
                        """
                    )
                )

            # 目標職種もスキルも未設定の既存ユーザー（例: admin@example.com）は強制表示なし＋バナー表示の skipped 扱い
            conn.execute(
                text(
                    """
                    UPDATE app_user
                    SET onboarding_status = 'skipped',
                        login_count = CASE WHEN login_count < 1 THEN 1 ELSE login_count END
                    WHERE onboarding_status = 'not_started'
                    """
                )
            )

        # Phase 15+: 既存の project 行に account_id が未設定の場合は client_account を自動生成して紐付け
        if "project" in existing_tables and "client_account" in existing_tables:
            null_proj_rows = (
                conn.execute(
                    text(
                        """
                        SELECT id,
                               COALESCE(NULLIF(TRIM(client_name), ''), '自社（社内）') AS acc_name,
                               industry,
                               importance,
                               sales_owner_id
                        FROM project
                        WHERE account_id IS NULL
                        ORDER BY id ASC
                        """
                    )
                )
                .mappings()
                .all()
            )
            if null_proj_rows:
                grouped = {}
                for r in null_proj_rows:
                    acc_name = r["acc_name"]
                    if acc_name not in grouped:
                        grouped[acc_name] = {
                            "industry": r["industry"],
                            "importance": r["importance"] if r["importance"] in ("S", "A", "B", "C") else "B",
                            "sales_owner_id": r["sales_owner_id"],
                            "project_ids": [],
                        }
                    else:
                        if not grouped[acc_name]["industry"] and r["industry"]:
                            grouped[acc_name]["industry"] = r["industry"]
                        if not grouped[acc_name]["sales_owner_id"] and r["sales_owner_id"]:
                            grouped[acc_name]["sales_owner_id"] = r["sales_owner_id"]
                    grouped[acc_name]["project_ids"].append(r["id"])

                for acc_name, meta in grouped.items():
                    existing_acc = conn.execute(
                        text("SELECT id FROM client_account WHERE name = :name"),
                        {"name": acc_name},
                    ).first()
                    if existing_acc:
                        acc_id = existing_acc[0]
                    else:
                        is_inhouse = acc_name in ("自社プロダクト", "自社（社内）")
                        conn.execute(
                            text(
                                """
                                INSERT INTO client_account
                                    (name, importance, industry, is_inhouse, sales_owner_id, created_at, updated_at)
                                VALUES
                                    (:name, :importance, :industry, :is_inhouse, :sales_owner_id, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                                """
                            ),
                            {
                                "name": acc_name,
                                "importance": meta["importance"],
                                "industry": meta["industry"],
                                "is_inhouse": bool(is_inhouse),
                                "sales_owner_id": meta["sales_owner_id"],
                            },
                        )
                        acc_id = conn.execute(
                            text("SELECT id FROM client_account WHERE name = :name"),
                            {"name": acc_name},
                        ).scalar()

                    for pid in meta["project_ids"]:
                        conn.execute(
                            text("UPDATE project SET account_id = :acc_id, client_name = :acc_name WHERE id = :pid"),
                            {"acc_id": acc_id, "acc_name": acc_name, "pid": pid},
                        )


def ensure_default_passwords(target_engine=None):
    """既存ユーザーで hashed_password が未設定の場合は初期パスワード password123 を設定（0件時は bcrypt 計算をスキップ）"""
    eng = target_engine or engine
    with eng.connect() as conn:
        try:
            missing = conn.execute(
                text("SELECT COUNT(*) FROM app_user WHERE hashed_password IS NULL OR hashed_password = ''")
            ).scalar()
            if not missing:
                return
            import bcrypt
            default_hash = bcrypt.hashpw("password123".encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
            conn.execute(
                text("UPDATE app_user SET hashed_password = :h WHERE hashed_password IS NULL OR hashed_password = ''"),
                {"h": default_hash},
            )
            conn.commit()
        except Exception:
            conn.rollback()


def init_database():
    """テーブル自動生成・スキーママイグレーション・初期パスワード補完・シード投入を一括実行する。
    注: 既存 pytest が `with` なしでトップレベル `TestClient(app)` を生成しているため、
    第1弾ではモジュールロード時呼び出し互換を維持する。
    """
    from app import models  # noqa: F401 - 全モデルを Base.metadata へ確実に登録
    from app.seed import seed_database

    run_schema_migrations()
    Base.metadata.create_all(bind=engine)
    run_schema_migrations()
    ensure_default_passwords()
    seed_database()
