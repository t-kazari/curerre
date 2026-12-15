"""後方互換シム: 実体は app.seeds パッケージへ移行済み"""

from app.seeds import (
    seed_career_sheet_data,
    seed_database,
    seed_growth_data,
    seed_knowledge_data,
    seed_lms_data,
    seed_master_data,
    seed_notification_data,
    seed_projects,
    seed_study_groups_and_events,
)

__all__ = [
    "seed_database",
    "seed_lms_data",
    "seed_knowledge_data",
    "seed_notification_data",
    "seed_study_groups_and_events",
    "seed_career_sheet_data",
    "seed_projects",
    "seed_growth_data",
    "seed_master_data",
]

if __name__ == "__main__":
    seed_database()
