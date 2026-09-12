import os
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

# 環境変数から DATABASE_URL を取得（未設定時またはCloud Run環境時は書き込み可能な /tmp をサポート）
raw_db_url = os.environ.get("DATABASE_URL", "")

# Cloud Run などのコンテナ環境 (K_SERVICE が自動設定される) または /tmp/skill_platform.db が指定された場合
if os.environ.get("K_SERVICE") and (not raw_db_url or "skill_platform.db" in raw_db_url):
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
    # PostgreSQL / Cloud SQL 用接続設定（コネクションプール ＆ 自動再接続 pre-ping）
    engine = create_engine(
        DATABASE_URL,
        pool_size=int(os.environ.get("DB_POOL_SIZE", "10")),
        max_overflow=int(os.environ.get("DB_MAX_OVERFLOW", "20")),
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

