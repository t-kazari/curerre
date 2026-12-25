#!/usr/bin/env python3
"""
Currere (クレレ) SQLite -> PostgreSQL データ移行スクリプト
既存の SQLite (skill_platform.db) 内の全テーブルデータを PostgreSQL へ安全に転送します。
主キーのシーケンスも自動的に同期します。

使用方法:
  python migrate_sqlite_to_pg.py --sqlite sqlite:///../skill_platform.db --pg postgresql://user:pass@localhost:5432/currere_db
  python migrate_sqlite_to_pg.py --dry-run
"""

import argparse
import os
import sys
from datetime import date, datetime
from sqlalchemy import Boolean, Date, DateTime, MetaData, create_engine, func, select, text

# 外部キー制約の依存順に並べた全53テーブルリスト (models.py と完全一致)
TABLE_ORDER = [
    "job_type",
    "department",
    "master_option",
    "app_user",
    "user_supervisor",
    "skill_category",
    "skill",
    "job_type_skill",
    "skill_item",
    "skill_threshold",
    "user_skill_item",
    "user_skill",
    "certification",
    "user_certification",
    "user_skill_history",
    "audit_log",
    "mentor_gratitude",
    "learning_track",
    "course",
    "learning_track_course",
    "lesson",
    "lesson_quiz",
    "lesson_quiz_question",
    "lesson_quiz_choice",
    "user_lesson_quiz_attempt",
    "course_quiz",
    "quiz_question",
    "quiz_choice",
    "user_lesson_progress",
    "user_course_progress",
    "user_quiz_attempt",
    "badge",
    "user_badge",
    "article",
    "article_like",
    "code_snippet",
    "user_notification",
    "user_bookmark",
    "study_group",
    "study_group_member",
    "study_event",
    "study_event_participant",
    "user_career_profile",
    "user_career_skill",
    "user_project_history",
    "user_api_token",
    "client_account",
    "project",
    "project_skill",
    "project_assignment",
    "user_goal",
    "one_on_one_log",
    "skill_endorsement_request",
]


def _default_sqlite_url() -> str:
    """ルート直下の skill_platform.db が存在すれば優先し、なければ ./skill_platform.db を返す"""
    root_db = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "skill_platform.db"))
    if os.path.exists(root_db):
        return f"sqlite:///{root_db}"
    return "sqlite:///./skill_platform.db"


def _convert_row_for_postgres(row_dict: dict, pg_table) -> dict:
    """SQLite の緩い型（0/1 や ISO文字列）を PostgreSQL の厳格なカラム型へ変換する"""
    not_null_defaults = {
        "onboarding_status": "not_started",
        "login_count": 0,
        "sort_order": 0,
        "is_active": True,
        "required_level": 1,
        "is_mandatory": True,
        "question_type": "single",
        "is_required": True,
    }
    converted = {}
    for col in pg_table.columns:
        val = row_dict.get(col.name)
        if val is None:
            if not col.nullable and col.name in not_null_defaults:
                converted[col.name] = not_null_defaults[col.name]
            else:
                converted[col.name] = None
            continue

        if isinstance(col.type, Boolean):
            converted[col.name] = bool(val)
        elif isinstance(col.type, DateTime):
            if isinstance(val, str):
                converted[col.name] = datetime.fromisoformat(val.replace("Z", "+00:00")).replace(tzinfo=None)
            else:
                converted[col.name] = val
        elif isinstance(col.type, Date):
            if isinstance(val, str):
                converted[col.name] = date.fromisoformat(val[:10])
            elif isinstance(val, datetime):
                converted[col.name] = val.date()
            else:
                converted[col.name] = val
        else:
            converted[col.name] = val
    return converted


def migrate_data(sqlite_url: str, pg_url: str, dry_run: bool = False):
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] データ移行を開始します...")
    print(f"  Source (SQLite): {sqlite_url}")
    print(f"  Target (PostgreSQL): {pg_url.split('@')[-1] if '@' in pg_url else pg_url}")
    print(f"  Dry Run: {dry_run}")
    print("-" * 60)

    if pg_url.startswith("postgres://"):
        pg_url = pg_url.replace("postgres://", "postgresql://", 1)

    # 1. エンジン接続
    sqlite_engine = create_engine(sqlite_url)
    sqlite_meta = MetaData()
    sqlite_meta.reflect(bind=sqlite_engine)

    pg_engine = create_engine(pg_url)

    if not dry_run:
        # PostgreSQL 側で models.py のスキーマを自動生成
        from app.database import Base
        import app.models  # noqa: F401 - 全モデルをロード
        print(">> PostgreSQL 側にテーブルスキーマを作成中...")
        Base.metadata.create_all(bind=pg_engine)
        print(">> スキーマ作成完了")

    pg_meta = MetaData()
    pg_meta.reflect(bind=pg_engine)

    total_migrated_records = 0

    with sqlite_engine.connect() as sqlite_conn:
        with pg_engine.begin() as pg_conn:
            if not dry_run:
                # 既存データのクリーンアップは外部キー依存の逆順で実施（再実行可能にする）
                print(">> 既存データをクリーンアップ中（外部キー依存逆順）...")
                for table_name in reversed(TABLE_ORDER):
                    if table_name in pg_meta.tables:
                        pg_conn.execute(pg_meta.tables[table_name].delete())

            for table_name in TABLE_ORDER:
                if table_name not in sqlite_meta.tables:
                    continue

                sqlite_table = sqlite_meta.tables[table_name]
                rows = sqlite_conn.execute(select(sqlite_table)).mappings().all()
                row_count = len(rows)

                if row_count == 0:
                    print(f"  - {table_name:<28} : 0 レコード (スキップ)")
                    continue

                print(f"  * {table_name:<28} : {row_count:>4} レコード", end="")

                if dry_run:
                    print(" [Dry-run OK]")
                    total_migrated_records += row_count
                    continue

                if table_name not in pg_meta.tables:
                    print(" [PostgreSQL側テーブルなし]")
                    continue

                pg_table = pg_meta.tables[table_name]
                dict_rows = [_convert_row_for_postgres(dict(row), pg_table) for row in rows]
                pg_conn.execute(pg_table.insert(), dict_rows)
                print(" -> 転送完了")
                total_migrated_records += row_count

                # 主キーのシーケンスを最大IDに合わせてリセット（ID衝突の防止）
                if "id" in pg_table.columns:
                    max_id = pg_conn.execute(text(f'SELECT MAX(id) FROM "{table_name}"')).scalar()
                    if max_id is not None:
                        seq_sql = text(
                            f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), :max_id, true);"
                        )
                        pg_conn.execute(seq_sql, {"max_id": max_id})

    print("-" * 60)
    if dry_run:
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] [Dry Run 完了] 移行対象レコード総数: {total_migrated_records} 件")
    else:
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] [移行完了] 合計 {total_migrated_records} レコードを PostgreSQL へ転送しました！")


def main():
    parser = argparse.ArgumentParser(description="Currere SQLite to PostgreSQL Migration Tool")
    parser.add_argument("--sqlite", default=_default_sqlite_url(), help="SQLite 接続URL")
    parser.add_argument("--pg", default=None, help="PostgreSQL 接続URL (未指定時は環境変数 DATABASE_URL)")
    parser.add_argument("--dry-run", action="store_true", help="書き込みを行わずレコード数のみ集計")

    args = parser.parse_args()

    pg_url = args.pg or os.environ.get("DATABASE_URL")
    if not pg_url and not args.dry_run:
        print("エラー: --pg オプションまたは環境変数 DATABASE_URL で PostgreSQL 接続URLを指定してください。")
        print("例: python migrate_sqlite_to_pg.py --pg postgresql://user:pass@localhost:5432/currere_db")
        sys.exit(1)

    if args.dry_run and not pg_url:
        sqlite_engine = create_engine(args.sqlite)
        sqlite_meta = MetaData()
        sqlite_meta.reflect(bind=sqlite_engine)
        total = 0
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] SQLite ({args.sqlite}) のデータをスキャン中...")
        with sqlite_engine.connect() as conn:
            for t_name in TABLE_ORDER:
                if t_name in sqlite_meta.tables:
                    cnt = conn.execute(select(func.count()).select_from(sqlite_meta.tables[t_name])).scalar()
                    print(f"  - {t_name:<28} : {cnt:>4} レコード")
                    total += cnt
        print("-" * 60)
        print(f"移行対象総レコード数: {total} 件 (SQLite 正常確認済み)")
        return

    migrate_data(args.sqlite, pg_url, args.dry_run)


if __name__ == "__main__":
    main()
