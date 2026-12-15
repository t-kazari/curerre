"""後方互換シム: 実体は app.core.database に移行済み"""

from app.core.database import (
    Base,
    DATABASE_URL,
    SessionLocal,
    engine,
    get_db,
    prepare_sqlite_file,
)

__all__ = [
    "DATABASE_URL",
    "engine",
    "SessionLocal",
    "Base",
    "get_db",
    "prepare_sqlite_file",
]
