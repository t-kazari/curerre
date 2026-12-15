from sqlalchemy import func
from sqlalchemy.orm import Session

from app import models

STANDARD_DEPARTMENTS = [
    "第一システム開発部",
    "クラウド推進部",
    "システム開発本部",
    "人事情報システム部",
    "プロダクト開発部",
    "法人営業部",
]

DEFAULT_PROJECT_PHASE_IT = [
    "要件定義",
    "基本設計",
    "詳細設計",
    "実装・開発",
    "単体テスト",
    "結合・総合テスト",
    "運用・保守",
    "PM",
    "PL",
    "SE",
    "PG",
]

DEFAULT_PROJECT_PHASE_NON_IT = [
    "企画・立案",
    "営業提案",
    "顧客折衝",
    "プロジェクト推進",
    "マネジメント",
    "業務改善",
    "事務・バックオフィス",
    "研修・教育",
]

DEFAULT_INDUSTRIES = [
    "金融",
    "製造",
    "通信",
    "小売・流通",
    "公共・官公庁",
    "IT・Web",
    "医療・ヘルスケア",
    "不動産",
    "物流",
    "サービス",
]

DEFAULT_PROJECT_ROLES = [
    "PM",
    "PL",
    "SE",
    "PG",
    "テックリード",
    "アーキテクト",
    "SRE・インフラ",
    "コンサルタント",
    "営業担当",
    "ディレクター",
    "バックオフィス",
]


def _seed_departments(db: Session) -> int:
    existing_depts = db.query(models.Department).all()
    existing_names = {d.name.strip() for d in existing_depts if d.name and d.name.strip()}
    max_sort = max((d.sort_order for d in existing_depts), default=0)

    user_dept_rows = (
        db.query(models.User.department)
        .filter(models.User.department.isnot(None))
        .distinct()
        .all()
    )
    extra_user_depts = sorted(
        {
            r[0].strip()
            for r in user_dept_rows
            if r[0] and r[0].strip() and r[0].strip() not in STANDARD_DEPARTMENTS
        }
    )

    candidate_names = [*STANDARD_DEPARTMENTS, *extra_user_depts]
    added = 0
    for name in candidate_names:
        if name in existing_names:
            continue
        max_sort += 1
        db.add(
            models.Department(
                name=name,
                sort_order=max_sort,
                is_active=True,
            )
        )
        existing_names.add(name)
        added += 1

    if added:
        db.commit()
    return added


def _seed_option_category_if_empty(
    db: Session,
    category_key: str,
    items: list[tuple[str | None, str]],
) -> int:
    count = (
        db.query(func.count(models.MasterOption.id))
        .filter(models.MasterOption.category_key == category_key)
        .scalar()
        or 0
    )
    if count > 0:
        return 0

    for idx, (group_name, label) in enumerate(items, start=1):
        db.add(
            models.MasterOption(
                category_key=category_key,
                group_name=group_name,
                label=label,
                sort_order=idx,
                is_active=True,
            )
        )
    db.commit()
    return len(items)


def seed_master_data(db: Session) -> None:
    """部署・汎用選択肢マスタを冪等にシード投入する（既存手動編集は上書きしない）"""
    _seed_departments(db)

    phase_items: list[tuple[str | None, str]] = [
        *[("IT・開発工程", label) for label in DEFAULT_PROJECT_PHASE_IT],
        *[("営業・企画・バックオフィス", label) for label in DEFAULT_PROJECT_PHASE_NON_IT],
    ]
    _seed_option_category_if_empty(db, "project_phase", phase_items)
    _seed_option_category_if_empty(
        db,
        "industry",
        [(None, label) for label in DEFAULT_INDUSTRIES],
    )
    _seed_option_category_if_empty(
        db,
        "project_role",
        [(None, label) for label in DEFAULT_PROJECT_ROLES],
    )
