from typing import Optional, Set
from fastapi import HTTPException
from sqlalchemy.orm import Session

from app import models

PROJECT_MANAGER_ROLES = ("admin", "manager", "sales")


def check_access_permission(db: Session, target_user_id: int, viewer_user_id: int) -> bool:
    if target_user_id == viewer_user_id:
        return True

    viewer = db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not viewer:
        return False

    # 管理者および管理職は全ユーザーの詳細を閲覧可能
    if viewer.role in ["admin", "manager"]:
        return True

    # viewerがtargetの上司関係にあるか確認
    is_supervisor = (
        db.query(models.UserSupervisor)
        .filter(
            models.UserSupervisor.subordinate_id == target_user_id,
            models.UserSupervisor.supervisor_id == viewer_user_id,
        )
        .first()
    )
    if is_supervisor:
        return True

    return False


def get_all_supervisor_ids(db: Session, subordinate_id: int) -> Set[int]:
    """循環参照対策付き BFS で対象ユーザーの全階層上長IDを再帰取得（SQLite / PostgreSQL 16 両対応）"""
    visited: Set[int] = set()
    frontier: Set[int] = {subordinate_id}
    while frontier:
        rows = (
            db.query(models.UserSupervisor.supervisor_id)
            .filter(models.UserSupervisor.subordinate_id.in_(list(frontier)))
            .all()
        )
        next_frontier = {r[0] for r in rows} - visited - {subordinate_id}
        visited.update(next_frontier)
        frontier = next_frontier
    return visited


def get_all_subordinate_ids(db: Session, supervisor_id: int) -> Set[int]:
    """循環参照対策付き逆方向 BFS で閲覧者配下の全階層部下IDを一括取得（/api/talent N+1 防止用）"""
    visited: Set[int] = set()
    frontier: Set[int] = {supervisor_id}
    while frontier:
        rows = (
            db.query(models.UserSupervisor.subordinate_id)
            .filter(models.UserSupervisor.supervisor_id.in_(list(frontier)))
            .all()
        )
        next_frontier = {r[0] for r in rows} - visited - {supervisor_id}
        visited.update(next_frontier)
        frontier = next_frontier
    return visited


def is_recursive_supervisor(db: Session, subordinate_id: int, potential_supervisor_id: int) -> bool:
    """potential_supervisor_id が subordinate_id の直属または上位階層の上長であるかを判定"""
    if subordinate_id == potential_supervisor_id:
        return False
    return potential_supervisor_id in get_all_supervisor_ids(db, subordinate_id)


def check_career_sheet_view_permission(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer: Optional[models.User] = None,
    viewer_all_subordinate_ids: Optional[Set[int]] = None,
) -> bool:
    """業務経歴書の閲覧・出力権限チェック（本人 / admin / manager / sales / 全階層上長）"""
    if target_user_id == viewer_user_id:
        return True
    v = viewer or db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not v:
        return False
    if v.role in ("admin", "manager", "sales"):
        return True
    if viewer_all_subordinate_ids is not None:
        return target_user_id in viewer_all_subordinate_ids
    return is_recursive_supervisor(db, subordinate_id=target_user_id, potential_supervisor_id=viewer_user_id)


def check_career_sheet_edit_permission(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer: Optional[models.User] = None,
) -> bool:
    """業務経歴書の編集権限チェック（本人のみ + 管理者 admin 代理編集可。sales/上長/managerは403）"""
    if target_user_id == viewer_user_id:
        return True
    v = viewer or db.query(models.User).filter(models.User.id == viewer_user_id).first()
    return bool(v and v.role == "admin")


def check_cms_permission(user: models.User, course: Optional[models.Course] = None) -> bool:
    """
    CMS操作権限の検証:
    - admin, manager: 全コースの作成・編集・公開・アーカイブが可能
    - creator:
      - 新規作成は可能
      - 既存コース編集: 自身が作成したコース（author_id == user.id、または初期シード等でauthor_idがNoneのもの）のみ可能
    - is_mentor == True (一般社員でもメンター認定者):
      - コース作成が可能、自身作成コースのみ編集可能
    - 一般社員 (general かつ is_mentor == False): 403 Forbidden
    """
    if user.role in ("admin", "manager"):
        return True

    is_author_eligible = (user.role == "creator") or user.is_mentor

    if not is_author_eligible:
        raise HTTPException(
            status_code=403,
            detail="コース作成・管理（CMS）を利用する権限がありません。管理者、管理職、またはコンテンツ作成者（creator/メンター）のみ利用可能です。",
        )

    if course is not None:
        # 作成者ロールの場合、自分が作成したコースか未割当コースのみ編集可能
        if course.author_id is not None and course.author_id != user.id:
            raise HTTPException(
                status_code=403,
                detail=f"他の作成者（ID: {course.author_id}）が作成したコースを編集・管理する権限はありません。",
            )

    return True


def is_project_manager_role(user: Optional[models.User]) -> bool:
    return bool(user and user.role in PROJECT_MANAGER_ROLES)


def _require_project_manager(user: models.User):
    if not is_project_manager_role(user):
        raise HTTPException(
            status_code=403,
            detail="この操作には営業担当（sales）・管理職（manager）・管理者（admin）のいずれかの権限が必要です。",
        )


def resolve_viewer_user(
    db: Session,
    viewer_id: Optional[int] = None,
    token_user: Optional[models.User] = None,
) -> models.User:
    if token_user:
        return token_user
    if viewer_id:
        u = db.query(models.User).filter(models.User.id == viewer_id).first()
        if u:
            return u
    raise HTTPException(status_code=401, detail="認証情報またはviewer_idが必要です")


def get_current_viewer(db: Session, viewer_id: int) -> models.User:
    user = db.query(models.User).filter(models.User.id == viewer_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="指定されたユーザーが見つかりません。")
    return user


def check_cms_manager_permission(viewer: models.User):
    if viewer.role not in ("admin", "manager"):
        raise HTTPException(
            status_code=403,
            detail="スキルおよび職種要件の編集権限がありません（管理者または管理職のみ）",
        )


def check_growth_view_permission(
    db: Session,
    target_user_id: int,
    viewer_user_id: int,
    viewer: Optional[models.User] = None,
) -> bool:
    """1on1ログ・目標設定の閲覧/操作権限チェック（本人・admin・全階層上長のみ True、sales や非上長 manager は False）"""
    if target_user_id == viewer_user_id:
        return True
    v = viewer or db.query(models.User).filter(models.User.id == viewer_user_id).first()
    if not v:
        return False
    if v.role == "admin":
        return True
    return is_recursive_supervisor(
        db,
        subordinate_id=target_user_id,
        potential_supervisor_id=viewer_user_id,
    )


def can_review_skill_endorsement(
    db: Session,
    target_user_id: int,
    reviewer: Optional[models.User],
) -> bool:
    """スキル公認申請の承認/差し戻し権限チェック（自己承認は常に False。admin / 全階層上長 / メンターのみ True）"""
    if not reviewer or not reviewer.is_active:
        return False
    if reviewer.id == target_user_id:
        return False
    if reviewer.role == "admin":
        return True
    if bool(reviewer.is_mentor):
        return True
    return is_recursive_supervisor(
        db,
        subordinate_id=target_user_id,
        potential_supervisor_id=reviewer.id,
    )
