import os
import shutil
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

from app.core.config import DB_MAX_OVERFLOW, DB_POOL_SIZE, K_SERVICE, RAW_DATABASE_URL


def prepare_sqlite_file() -> None:
    """SQLite 利用時のみ、Cloud Run 等で /tmp/skill_platform.db が無ければ同梱 DB から安全に複製"""
    raw_db_url = os.environ.get("DATABASE_URL", "").strip()
    if not raw_db_url or raw_db_url.startswith("sqlite"):
        for src_candidate in ["/app/skill_platform.db", "./skill_platform.db"]:
            if os.path.exists(src_candidate) and not os.path.exists("/tmp/skill_platform.db"):
                try:
                    shutil.copyfile(src_candidate, "/tmp/skill_platform.db")
                except Exception:
                    pass
                break


# Engine 生成前に同梱 SQLite の /tmp 複製を実施
prepare_sqlite_file()

# PostgreSQL 等の明示指定がない場合のみ SQLite へフォールバック
if RAW_DATABASE_URL and (
    RAW_DATABASE_URL.startswith("postgresql") or RAW_DATABASE_URL.startswith("postgres://")
):
    DATABASE_URL = RAW_DATABASE_URL
elif K_SERVICE and (not RAW_DATABASE_URL or "skill_platform.db" in RAW_DATABASE_URL):
    DATABASE_URL = "sqlite:////tmp/skill_platform.db"
elif not RAW_DATABASE_URL:
    DATABASE_URL = "sqlite:///./skill_platform.db"
else:
    DATABASE_URL = RAW_DATABASE_URL

# 一部のPaaSや旧式表記 (postgres://) を SQLAlchemy 2.0 準拠 (postgresql://) に自動変換
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql://", 1)

if DATABASE_URL.startswith("sqlite"):
    # SQLite 用接続設定（スレッド分離フラグ）
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
    )
else:
    # PostgreSQL / Cloud SQL 用接続設定（db-f1-micro の接続数上限を考慮したプール設定 ＆ pre-ping）
    engine = create_engine(
        DATABASE_URL,
        pool_size=DB_POOL_SIZE,
        max_overflow=DB_MAX_OVERFLOW,
        pool_pre_ping=True,      # 切断されたコネクションを検知して自動再接続
        pool_recycle=300,        # 5分でコネクションを再利用（タイムアウト防止）
    )

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
