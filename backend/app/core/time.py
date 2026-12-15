from datetime import datetime, timezone


def utc_now() -> datetime:
    """SQLite / PostgreSQL の naive UTC カラム互換を維持した現在 UTC 時刻を返す"""
    return datetime.now(timezone.utc).replace(tzinfo=None)
