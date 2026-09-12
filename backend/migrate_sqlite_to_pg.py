#!/usr/bin/env python3
"""
Currere (クレレ) SQLite -> PostgreSQL データ移行スクリプト
既存の SQLite (skill_platform.db) 内の全テーブルデータを PostgreSQL へ安全に転送します。
主キーのシーケンスも自動的に同期します。

使用方法:
  python migrate_sqlite_to_pg.py --sqlite skill_platform.db --pg postgresql://user:pass@localhost:5432/currere_db
  python migrate_sqlite_to_pg.py --dry-run
"""

import sys
import argparse
from datetime import datetime
from sqlalchemy import create_engine, MetaData, Table, select, func, text
from sqlalchemy.orm import sessionmaker

# 外部キー制約の依存順に並べたテーブルリスト
TABLE_ORDER = [
    "department",
    "users",
    "supervisor_subordinate",
    "skill_category",
    "skill",
    "skill_item",
    "skill_threshold",
    "job_type",
    "job_type_skill",
    "user_skill",
    "user_skill_history",
    "user_skill_item",
    "certification",
    "user_certification",
    "badge",
    "user_badge",
    "course",
    "course_prerequisite",
    "learning_track",
    "track_course",
    "lesson",
    "course_quiz",
    "quiz_question",
    "quiz_choice",
    "user_course_progress",
    "user_lesson_progress",
    "user_quiz_attempt",
    "knowledge_article",
    "article_comment",
    "article_like",
    "user_bookmark",
    "mentor_gratitude",
    "user_notification",
    "study_group",
    "study_group_member",
    "study_event",
    "study_event_participant",
    "app_audit_log",
]


def migrate_data(sqlite_url: str, pg_url: str, dry_run: bool = False):
    print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] データ移行を開始します...")
    print(f"  Source (SQLite): {sqlite_url}")
    print(f"  Target (PostgreSQL): {pg_url}")
    print(f"  Dry Run: {dry_run}")
    print("-" * 60)

    # 1. エンジン接続
    sqlite_engine = create_engine(sqlite_url)
    sqlite_meta = MetaData()
    sqlite_meta.reflect(bind=sqlite_engine)

    pg_engine = create_engine(pg_url)

    if not dry_run:
        # PostgreSQL 側で models.py のスキーマを自動生成
        from app.database import Base
        import app.models  # 全モデルをロード
        print(">> PostgreSQL 側にテーブルスキーマを作成中...")
        Base.metadata.create_all(bind=pg_engine)
        print(">> スキーマ作成完了")

    pg_meta = MetaData()
    pg_meta.reflect(bind=pg_engine)

    total_migrated_records = 0

    with sqlite_engine.connect() as sqlite_conn:
        with pg_engine.begin() as pg_conn:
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

                # 既存データのクリーンアップ（同一テーブルの重複を防止）
                pg_conn.execute(pg_table.delete())

                # バッチインサート
                dict_rows = [dict(row) for row in rows]
                pg_conn.execute(pg_table.insert(), dict_rows)
                print(" -> 転送完了")
                total_migrated_records += row_count

                # 主キーのシーケンスを最大IDに合わせてリセット（ID衝突の防止）
                if "id" in pg_table.columns:
                    try:
                        seq_sql = text(
                            f"SELECT setval(pg_get_serial_sequence('{table_name}', 'id'), "
                            f"COALESCE(MAX(id), 1)) FROM {table_name};"
                        )
                        pg_conn.execute(seq_sql)
                    except Exception:
                        pass  # SERIALでないテーブルは無視

    print("-" * 60)
    if dry_run:
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] [Dry Run 完了] 移行対象レコード総数: {total_migrated_records} 件")
    else:
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] [移行完了] 合計 {total_migrated_records} レコードを PostgreSQL へ転送しました！")


def main():
    parser = argparse.ArgumentParser(description="Currere SQLite to PostgreSQL Migration Tool")
    parser.add_argument("--sqlite", default="sqlite:///./skill_platform.db", help="SQLite 接続URL")
    parser.add_argument("--pg", default=None, help="PostgreSQL 接続URL (未指定時は環境変数 DATABASE_URL)")
    parser.add_argument("--dry-run", action="store_true", help="書き込みを行わずレコード数のみ集計")

    args = parser.parse_args()

    import os
    pg_url = args.pg or os.environ.get("DATABASE_URL")
    if not pg_url and not args.dry_run:
        print("エラー: --pg オプションまたは環境変数 DATABASE_URL で PostgreSQL 接続URLを指定してください。")
        print("例: python migrate_sqlite_to_pg.py --pg postgresql://user:pass@localhost:5432/currere_db")
        sys.exit(1)

    if args.dry_run and not pg_url:
        # dry-runの場合はダミーURLでSQLite側のみスキャン可能
        sqlite_engine = create_engine(args.sqlite)
        sqlite_meta = MetaData()
        sqlite_meta.reflect(bind=sqlite_engine)
        total = 0
        print(f"[{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}] SQLite のデータをスキャン中...")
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
