"""Currere バックエンド共通コア基盤パッケージ（設定・DB・認証・DI・マイグレーション・ストレージ・時刻）"""

from app.core.time import utc_now

__all__ = ["utc_now"]
