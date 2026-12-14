import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# 環境変数から DATABASE_URL を取得（未設定時またはCloud Run環境でSQLite利用時は書き込み可能な /tmp をサポート）
raw_db_url = os.environ.get("DATABASE_URL", "").strip()

# PostgreSQL 等の明示指定がない場合のみ SQLite へフォールバック
if raw_db_url and (raw_db_url.startswith("postgresql") or raw_db_url.startswith("postgres://")):
    DATABASE_URL = raw_db_url
elif os.environ.get("K_SERVICE") and (not raw_db_url or "skill_platform.db" in raw_db_url):
    DATABASE_URL = "sqlite:////tmp/skill_platform.db"
elif not raw_db_url:
    DATABASE_URL = "sqlite:///./skill_platform.db"
else:
    DATABASE_URL = raw_db_url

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
        pool_size=int(os.environ.get("DB_POOL_SIZE", "5")),
        max_overflow=int(os.environ.get("DB_MAX_OVERFLOW", "5")),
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

